// What a part of the story depends on. The search tells two situations apart only by this.
import { pick, type StoryContent } from './content.ts'
import { dialoguesWith, edgesOf, reach, touches, type Edge } from './graph.ts'
import { keyOf, kindOf } from './names.ts'
import { refsOf, refsOfEffect, type Ref } from './refs.ts'
import type { Condition, ContributionDef, DialogueDef, Effect, HookUse } from './schema.ts'
import { sitesOf } from './sites.ts'

export interface Slice {
  /** Definitions by ID, "option:" and "event:" with a key, and "world" for what only the game knows. */
  tokens: Set<string>
  conditions: Condition[]
  /** Options that can be picked only once: it matters whether they were. */
  spent: Set<string>
}

interface Unit { conditions: Condition[]; writes: Set<string>; reads: string[]; /** The node of a dialogue it stands in. */ at?: { dialogue: DialogueDef; node: string }; contribution?: ContributionDef; once?: string }

function tokensOf(content: StoryContent, ref: Ref): string[] {
  switch (ref.kind) {
    case 'group': return [ref.id, ...content.members(ref.id)]
    case 'option': return [`option:${keyOf(ref.id)}`]
    case 'objective': return [content.objective(ref.id)?.quest.id ?? ref.id]
    case 'event': return [`event:${ref.id}`]
    case 'fact': case 'effect': return ['world']
    case 'action': return ['event:action']
    default: return [ref.id]
  }
}
const written = (content: StoryContent, effects: readonly Effect[]): string[] => effects.flatMap((e) => refsOfEffect(e)).filter((r) => r.writes).flatMap((r) => tokensOf(content, r))

export function sliceOf(content: StoryContent, wanted: readonly string[]): Slice {
  const hookTokens = (uses: readonly HookUse[], write: boolean) => uses.flatMap((u) => { const h = content.hooks.get(u.hook); return h ? [...h.reads, ...h.writes] : [] })
    .flatMap((id) => (kindOf(id) ? content.members(id) : write ? [] : ['world', `option:${keyOf(id)}`]))
  const units: Unit[] = []
  const graphs = new Map(content.all('dialogue').map((d) => [d.id, edgesOf(content, d)]))
  for (const d of content.all('dialogue')) {
    units.push({ conditions: [], writes: new Set([d.id, ...written(content, d.early.effects)]), reads: [], at: { dialogue: d, node: '' } })
    const seen = new Set<string>()
    for (const { from, option, contribution } of graphs.get(d.id)!) {
      const at = { dialogue: d, node: keyOf(from.node.id) }
      if (!seen.has(at.node)) {
        seen.add(at.node)
        units.push({ conditions: [], writes: new Set([`node:${at.node}`, ...written(content, from.node.effects), ...hookTokens(from.node.hooks, true)]), reads: hookTokens(from.node.hooks, false), at })
      }
      if (!option || seen.has(option.id)) continue
      seen.add(option.id)
      const once = option.once ?? (option.check ? 'ever' : 'no')
      units.push({
        conditions: option.when ? [option.when] : [], at, reads: [...hookTokens(option.hooks, false), ...(option.check ? ['world'] : [])], ...(contribution ? { contribution } : {}), ...(once === 'ever' ? { once: keyOf(option.id) } : {}),
        writes: new Set([`option:${keyOf(option.id)}`, ...(option.check ? ['event:check'] : []), ...written(content, option.effects), ...hookTokens(option.hooks, true)]),
      })
    }
  }
  for (const r of content.all('reaction')) units.push({ conditions: [r.when], writes: new Set([r.id, ...written(content, r.effects)]), reads: [] })
  for (const s of content.all('state')) if (s.when) units.push({ conditions: [s.when], writes: new Set([s.id]), reads: [] })
  for (const i of content.all('item')) units.push({ conditions: i.sources.flatMap((s) => s.when ?? []), writes: new Set([i.id]), reads: [] })
  for (const p of content.all('place')) units.push({ conditions: p.when ? [p.when] : [], writes: new Set([p.id]), reads: [] })
  for (const q of content.all('quest')) {
    const sites = sitesOf(q)
    units.push({ conditions: sites.flatMap((s) => (s.is === 'condition' ? [s.value] : [])), writes: new Set([q.id, ...written(content, q.outcomes.flatMap((o) => o.effects))]), reads: q.needs.map((n) => n.character) })
  }

  const slice: Slice = { tokens: new Set(), conditions: [], spent: new Set() }
  const { tokens } = slice
  const known = new Set<Condition>()
  const add = (id: string) => void tokens.add(id)
  const ask = (c: Condition) => {
    if (known.has(c)) return
    known.add(c)
    slice.conditions.push(c)
    for (const ref of refsOf(c)) tokensOf(content, ref).forEach(add)
    if (JSON.stringify(c).includes('"entered"')) content.all('place').map((p) => p.id).forEach(add)
  }
  const used = new Set<Unit>()
  const nodes = new Set<string>()
  const enterNode = ({ dialogue, node }: { dialogue: DialogueDef; node: string }) => {
    const key = `${dialogue.id} ${node}`
    if (nodes.has(key)) return
    nodes.add(key)
    add(dialogue.id)
    for (const c of content.all('character')) if (dialoguesWith(content, c).includes(dialogue.id) || c.id === dialogue.voice) add(c.id)
    for (const s of dialogue.start) if (s.when) ask(s.when)
    for (const c of content.all('contribution')) if (c.preflight?.on === 'talk') { if (c.when) ask(c.when); if (c.preflight.hook) hookTokens([c.preflight.hook], false).forEach(add) }
    if (node === '') return
    const ways = onTheWay(graphs.get(dialogue.id)!, dialogue, node)
    // Where no edge leads, only an option made by a hook can.
    if (!startsOf(dialogue).includes(node) && !graphs.get(dialogue.id)!.some((e) => e.to && e.to !== 'end' && keyOf(e.to.node.id) === node)) for (const other of dialogue.nodes) if (other.hooks.length > 0 && keyOf(other.id) !== node) {
      hookTokens(other.hooks, false).forEach(add)
      hookTokens(other.hooks, true).forEach(add)
      enterNode({ dialogue, node: keyOf(other.id) })
    }
    for (const edge of ways) {
      if (edge.option?.when) ask(edge.option.when)
      if (edge.option && (edge.option.once === 'ever' || (edge.option.check && edge.option.once === undefined))) slice.spent.add(keyOf(edge.option.id))
      if (edge.contribution?.when) ask(edge.contribution.when)
    }
    // Others may take options away there.
    const home = content.node(node)
    if (home) for (const c of content.all('contribution')) if (c.when && touches(c, dialogue, home)) ask(c.when)
  }
  wanted.forEach(add)
  for (let size = -1; size !== tokens.size + known.size + used.size;) {
    size = tokens.size + known.size + used.size
    for (const unit of units) {
      if (used.has(unit) || ![...unit.writes].some((w) => tokens.has(w))) continue
      used.add(unit)
      unit.conditions.forEach(ask)
      unit.reads.forEach(add)
      if (unit.at) enterNode(unit.at)
      if (unit.contribution?.when) ask(unit.contribution.when)
      if (unit.once) slice.spent.add(unit.once)
    }
    // Whoever takes offence for others drags them in.
    for (const c of content.all('character')) if (tokens.has(c.id)) for (const g of c.groups) if (content.aggro(g)) content.members(g).filter((m) => kindOf(m) === 'character').forEach(add)
  }
  return slice
}
const startsOf = (dialogue: DialogueDef): string[] => dialogue.start.flatMap((s) => { const node = pick(dialogue.nodes, s.to); return node ? [keyOf(node.id)] : [] })
/** Edges on some way from the start to a node that visits nothing twice. */
function onTheWay(edges: readonly Edge[], dialogue: DialogueDef, node: string): Edge[] {
  const starts = startsOf(dialogue)
  return edges.filter((e) => {
    if (!e.to || e.to === 'end') return false
    const [from, to] = [keyOf(e.from.node.id), keyOf(e.to.node.id)]
    return from !== node && reach(edges, starts, to).has(from) && reach(edges, [to], from).has(node)
  })
}
