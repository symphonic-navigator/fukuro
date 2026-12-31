// What a part of the story depends on. The search tells two situations apart only by this.
import { pick, type StoryContent } from './content.ts'
import { broughtUpBy, dialoguesWith, edgesOf, gatesOf, reach, touches, type Edge } from './graph.ts'
import { canonical, keyOf, kindOf, nameOf, sameId } from './names.ts'
import { refsOf, refsOfEffect, type Ref } from './refs.ts'
import type { Condition, ContributionDef, DialogueDef, Effect, EventQuery, HookUse } from './schema.ts'
import { sitesOf } from './sites.ts'
import { askedOf, mindedBy } from './steps.ts'

export interface Slice {
  /** A roll has a say in it, so it depends on who is there and what they can do. */
  rolls: boolean
  /** Definitions by ID, "option:" and "event:" with a key, "fact:" with a name, and "world" and "company" for what only the game knows. */
  tokens: Set<string>
  conditions: Condition[]
  /** Options that can be picked only once: it matters whether they were. */
  spent: Set<string>
  /** The hooks that have a say in it. */
  hooks: Set<string>
  /** States of which only the steps matter here. They are taken as given: who has done which deeds does not count. */
  given: Set<string>
}
/** Remembers what hooks have asked so far. A question counts wherever the hook is used with the same parameters. */
export class Questions {
  readonly #of = new Map<string, Map<string, Condition>>()
  static key({ hook, params }: HookUse): string {
    return canonical([hook, params])
  }
  /** Whether it is a new one. */
  add(use: HookUse, condition: Condition): boolean {
    const key = Questions.key(use)
    const text = canonical(condition)
    const mine = this.#of.get(key) ?? new Map<string, Condition>()
    if (mine.has(text)) return false
    this.#of.set(key, mine.set(text, JSON.parse(text) as Condition))
    return true
  }
  of(key: string): Condition[] {
    return [...(this.#of.get(key)?.values() ?? [])]
  }
}

interface Unit { rolls?: boolean; conditions: Condition[]; writes: Set<string>; reads: string[]; /** Their questions count, too. */ hooks?: readonly HookUse[]; /** The node of a dialogue it stands in. */ at?: { dialogue: DialogueDef; node: string }; contribution?: ContributionDef; once?: string; option?: string }

/** What only the game knows: about people, and which people there are. The main character stays the same whoever joins. */
const WORLD = ['world', 'company']

function tokensOf(content: StoryContent, ref: Ref): string[] {
  switch (ref.kind) {
    case 'group': return [ref.id, ...content.members(ref.id)]
    case 'option': return [`option:${keyOf(ref.id)}`]
    case 'node': return [`node:${keyOf(ref.id)}`]
    case 'objective': return [content.objective(ref.id)?.quest.id ?? ref.id]
    case 'event': return [`event:${ref.id}`]
    case 'fact': return [...(ref.of === 'main' && !content.vocabulary.facts[ref.id]?.company ? ['world'] : WORLD), `fact:${ref.id}`]
    case 'effect': {
      const changes = content.vocabulary.effects[ref.id]?.changes ?? 'world'
      return typeof changes === 'string' ? { nothing: [], party: ['company'], world: WORLD }[changes] : changes.map((fact) => `fact:${fact}`)
    }
    case 'action': return ['event:action']
    default: return [ref.id]
  }
}
const written = (content: StoryContent, effects: readonly Effect[]): string[] => [
  ...effects.flatMap((e) => refsOfEffect(e)).filter((r) => r.writes).flatMap((r) => tokensOf(content, r)),
  ...effects.flatMap((e) => ('deed' in e ? ['event:deed', ...mindedBy(content, e.deed).map((m) => m.state)] : [])),
  // Effects of the game can bring somebody along, or send them away, unless they only change a fact.
  ...effects.flatMap((e) => ('do' in e && 'with' in e && !Array.isArray(content.vocabulary.effects[e.do]?.changes) ? Object.values(e.with ?? {}).filter((v): v is string => typeof v === 'string' && kindOf(v) === 'character') : [])),
  // Somebody may speak up only because something begins the conversation.
  ...effects.flatMap((e) => ('start' in e && kindOf(e.start) === 'dialogue' ? [e.start] : [])),
]

export function sliceOf(content: StoryContent, wanted: readonly string[], asked = new Questions()): Slice {
  const hookTokens = (uses: readonly HookUse[], write: boolean) => uses.flatMap((u) => { const h = content.hooks.get(u.hook); return h ? [...h.reads, ...h.writes] : [] })
    .flatMap((id) => (kindOf(id) ? content.members(id) : write ? (content.vocabulary.effects[id] ? tokensOf(content, { kind: 'effect', id, path: [], writes: true }) : []) : [...WORLD, `option:${keyOf(id)}`]))
  const units: Unit[] = []
  const graphs = new Map(content.all('dialogue').map((d) => [d.id, edgesOf(content, d)]))
  for (const d of content.all('dialogue')) {
    units.push({ conditions: [], writes: new Set([d.id, ...written(content, d.early.effects)]), reads: [], at: { dialogue: d, node: '' } })
    const seen = new Set<string>()
    for (const { from, option, contribution } of graphs.get(d.id)!) {
      const at = { dialogue: d, node: keyOf(from.node.id) }
      if (!seen.has(at.node)) {
        seen.add(at.node)
        units.push({ conditions: [], writes: new Set([`node:${at.node}`, ...written(content, from.node.effects), ...hookTokens(from.node.hooks, true)]), reads: [], hooks: from.node.hooks, at })
      }
      if (!option || seen.has(option.id)) continue
      seen.add(option.id)
      const once = option.once ?? (option.check ? 'ever' : 'no')
      units.push({
        option: keyOf(option.id), conditions: option.when ? [option.when] : [], at, hooks: option.hooks, reads: option.check ? WORLD : [], rolls: option.check !== undefined, ...(contribution ? { contribution } : {}), ...(once === 'ever' ? { once: keyOf(option.id) } : {}),
        writes: new Set([`option:${keyOf(option.id)}`, ...(option.check ? ['event:check'] : []), ...written(content, [...option.effects, ...(option.deeds ?? []).map((deed) => ({ deed }))]), ...hookTokens(option.hooks, true)]),
      })
    }
  }
  for (const r of content.all('reaction')) units.push({ conditions: [r.when], writes: new Set([r.id, ...written(content, r.effects), ...hookTokens(r.hooks, true)]), reads: [], hooks: r.hooks })
  for (const s of content.all('state')) if (s.when) units.push({ conditions: [s.when], writes: new Set([s.id]), reads: [] })
  for (const i of content.all('item')) units.push({ conditions: i.sources.flatMap((s) => s.when ?? []), writes: new Set([i.id]), reads: [] })
  for (const m of content.all('merchant')) {
    // One thing at a time: whoever needs the rope does not care about the powder beside it. What one can sell changes nothing here.
    const hooks = m.hooks.flatMap((u) => content.hooks.get(u.hook) ?? [])
    const all = (ids: readonly string[]) => ids.flatMap((id) => (kindOf(id) ? content.members(id) : [...WORLD, `option:${keyOf(id)}`]))
    const reads = m.character ? [m.character] : []
    for (const s of m.stock) units.push({ conditions: s.when ? [s.when] : [], writes: new Set([s.item]), reads, hooks: m.hooks })
    for (const h of hooks) for (const id of all(h.writes)) if (kindOf(id) === 'item') units.push({ conditions: [], writes: new Set([id]), reads, hooks: m.hooks })
  }
  for (const p of content.all('place')) units.push({ conditions: p.when ? [p.when] : [], writes: new Set([p.id]), reads: [] })
  for (const q of content.all('quest')) {
    // What it is called changes nothing, and nor does where the arrow points.
    const sites = sitesOf(q).filter((s) => s.path[0] !== 'names' && s.path[4] !== 'where')
    units.push({ conditions: sites.flatMap((s) => (s.is === 'condition' ? [s.value] : [])), writes: new Set([q.id, ...written(content, [...q.outcomes, ...q['lock-outs']].flatMap((o) => o.effects))]), reads: [...q.needs.map((n) => n.character), ...(q['part-of'] === undefined ? [] : [q['part-of']])] })
  }

  // Only once everything is known that is asked, it is clear whether somebody asks for a bare number. Then the deeds have to be counted after all.
  const given = new Set(content.all('state').filter((s) => s.steps.length > 0).map((s) => s.id))
  for (;;) {
    const slice = cut(content, wanted, asked, units, graphs, hookTokens, given)
    const bare = [...slice.conditions.flatMap(askedOf).filter((it) => it.bare).map((it) => it.state), ...[...slice.hooks].flatMap((key) => content.hooks.get((JSON.parse(key) as [string])[0])?.reads ?? [])].filter((id) => given.has(id))
    if (bare.length === 0) return slice
    bare.forEach((id) => given.delete(id))
  }
}
function cut(content: StoryContent, wanted: readonly string[], asked: Questions, units: readonly Unit[], graphs: ReadonlyMap<string, readonly Edge[]>, hookTokens: (uses: readonly HookUse[], write: boolean) => string[], given: ReadonlySet<string>): Slice {
  const slice: Slice = { tokens: new Set(), conditions: [], spent: new Set(), hooks: new Set(), given: new Set(), rolls: false }
  const { tokens } = slice
  const known = new Set<Condition>()
  const add = (id: string) => void tokens.add(id)
  const ask = (c: Condition) => {
    if (known.has(c)) return
    known.add(c)
    slice.conditions.push(c)
    for (const ref of refsOf(c)) if (!ref.owner) tokensOf(content, ref).forEach(add)
    // Events that are asked for without a name can come from anywhere.
    const text = JSON.stringify(c)
    if (text.includes('"entered"')) content.all('place').map((p) => p.id).forEach(add)
    for (const q of queriesOf(c)) {
      const about = q.with?.['dialogue']
      const dialogues = content.all('dialogue').filter((d) => about === undefined || d.id === about)
      if (['said', 'talk', 'left', 'chosen', 'check'].includes(q.happened) && q.with?.['node'] === undefined && q.with?.['option'] === undefined) for (const d of dialogues) {
        add(d.id)
        if (q.happened === 'said') d.nodes.forEach((n) => add(`node:${keyOf(n.id)}`))
        if (q.happened === 'chosen') d.nodes.flatMap((n) => n.options).forEach((o) => add(`option:${keyOf(o.id)}`))
      }
    }
  }
  /** Whatever a hook reads matters, and what it has asked counts like a condition in YAML. */
  const heed = (uses: readonly HookUse[]) => {
    for (const use of uses) {
      const key = Questions.key(use)
      if (slice.hooks.has(key)) continue
      slice.hooks.add(key)
      hookTokens([use], false).forEach(add)
      asked.of(key).forEach(ask)
    }
  }
  const used = new Set<Unit>()
  const nodes = new Set<string>()
  /** Options that matter here. What others do to them matters, too; what they add elsewhere does not. */
  const onTrack = new Set<string>()
  const enterNode = ({ dialogue, node }: { dialogue: DialogueDef; node: string }) => {
    const key = `${dialogue.id} ${node}`
    if (nodes.has(key)) return
    nodes.add(key)
    add(dialogue.id)
    for (const c of content.all('character')) if (dialoguesWith(content, c).includes(dialogue.id) || c.id === dialogue.voice) add(c.id)
    for (const s of dialogue.start) if (s.when) ask(s.when)
    const wish = dialogue['wants-to-talk']
    if (wish) { ask(wish.when); if (wish.until) ask(wish.until); wish.with.forEach(add) }
    // What somebody has on their mind stands before what is wanted here.
    for (const c of content.all('character')) if (c.dialogue === dialogue.id || dialoguesWith(content, c).includes(dialogue.id)) broughtUpBy(content, c.id).forEach(add)
    for (const c of gatesOf(content, dialogue)) { if (c.when) ask(c.when); if (c.preflight?.hook) heed([c.preflight.hook]) }
    if (node === '') return
    const ways = onTheWay(graphs.get(dialogue.id)!, dialogue, node)
    // Where no edge leads, only an option made by a hook can.
    if (!startsOf(dialogue).includes(node) && !graphs.get(dialogue.id)!.some((e) => e.to && e.to !== 'end' && keyOf(e.to.node.id) === node)) for (const other of dialogue.nodes) if (other.hooks.length > 0 && keyOf(other.id) !== node) {
      heed(other.hooks)
      hookTokens(other.hooks, true).forEach(add)
      enterNode({ dialogue, node: keyOf(other.id) })
    }
    for (const edge of ways) {
      if (edge.option?.check) slice.rolls = true
      if (edge.option) onTrack.add(keyOf(edge.option.id))
      if (edge.option?.when) ask(edge.option.when)
      if (edge.option && (edge.option.once === 'ever' || (edge.option.check && edge.option.once === undefined))) slice.spent.add(keyOf(edge.option.id))
      if (edge.contribution?.when) ask(edge.contribution.when)
    }
    // The hooks of others may take options away there.
    const home = content.node(node)
    if (home) for (const c of content.all('contribution')) if (c.hooks.length > 0 && touches(c, dialogue, home)) {
      if (c.when) ask(c.when)
      heed(c.hooks)
    }
  }
  wanted.forEach(add)
  for (let size = -1; size !== tokens.size + known.size + used.size + onTrack.size;) {
    size = tokens.size + known.size + used.size + onTrack.size
    for (const unit of units) {
      if (used.has(unit) || ![...unit.writes].some((w) => tokens.has(w) && !given.has(w))) continue
      used.add(unit)
      unit.conditions.forEach(ask)
      unit.reads.forEach(add)
      if (unit.rolls) slice.rolls = true
      if (unit.hooks) heed(unit.hooks)
      if (unit.at) enterNode(unit.at)
      if (unit.contribution?.when) ask(unit.contribution.when)
      if (unit.option) onTrack.add(unit.option)
      if (unit.once) slice.spent.add(unit.once)
    }
    for (const c of content.all('contribution')) if (c.when && [...c.remove, ...c.lock.map((x) => x.option), ...c.replace.map((x) => x.option)].some((o) => onTrack.has(keyOf(o)))) ask(c.when)
    // Whoever takes offence for others drags them in.
    for (const c of content.all('character')) if (tokens.has(c.id)) for (const g of c.groups) if (content.aggro(g)) content.members(g).filter((m) => kindOf(m) === 'character').forEach(add)
  }
  slice.given = new Set([...given].filter((id) => tokens.has(id)))
  return slice
}
/** What a condition asks the log, in all its parts. */
export function queriesOf(c: Condition): EventQuery[] {
  const parts = ['all', 'any', 'none', 'count'].flatMap((head) => { const list = (c as Record<string, unknown>)[head]; return Array.isArray(list) ? (list as Condition[]) : [] })
  return [...parts.flatMap(queriesOf), ...('happened' in c ? [c, ...(c.before ? [c.before] : [])] : []), ...('since' in c && typeof c.since !== 'string' ? [c.since] : [])]
}
/** Whether a condition asks if somebody has noticed the help with a roll: any, or this one. */
export const asksNoticed = (condition: Condition, option?: string): boolean => queriesOf(condition).some((q) => {
  const { noticed, check } = q.with ?? {}
  return q.happened === 'check' && noticed !== undefined && (option === undefined || typeof check !== 'string' || sameId(check, option) || nameOf(option) === check)
})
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
