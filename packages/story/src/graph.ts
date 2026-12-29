// Dialogues as graphs, contributions included.
import { pick, type NodeHome, type StoryContent } from './content.ts'
import { keyOf, kindOf, sameId } from './names.ts'
import type { CharacterDef, ContributionDef, DialogueDef, OptionDef } from './schema.ts'

export interface Edge { from: NodeHome; /** "end" leaves; null leads nowhere we know. */ to: NodeHome | 'end' | null; ref: string; option: OptionDef | null; contribution: ContributionDef | null }

export function targetOf(content: StoryContent, dialogue: DialogueDef | null, from: ContributionDef | null, ref: string): NodeHome | 'end' | null {
  if (ref === 'end') return 'end'
  const own = from && pick(from.nodes, ref)
  if (own) return { node: own, dialogue: null, contribution: from }
  const node = dialogue && pick(dialogue.nodes, ref)
  return node ? { node, dialogue, contribution: null } : (content.node(ref) ?? null)
}
export const touches = (c: ContributionDef, dialogue: DialogueDef, { node }: NodeHome): boolean =>
  c.to !== undefined && ('node' in c.to ? sameId(c.to.node, node.id) : node.tags.includes(c.to.tag) || dialogue.tags.includes(c.to.tag))
/** Where an option leads, in every case. */
export const refsFrom = (o: OptionDef): string[] => [...(o.to === undefined ? [] : [o.to]), ...(o.check ? [o.check.success, o.check.failure, o.check['critical-success'], o.check['critical-failure']].filter((ref) => ref !== undefined) : []), ...Object.values(o.then ?? {}), ...(o.leave ? ['end'] : [])]

/** What a character comes up with by themselves, on the road as well. Until somebody has listened, it comes before everything else they have to say. */
export const broughtUpBy = (content: StoryContent, character: string): string[] => content.all('dialogue').filter((d) => d.voice === character && d['wants-to-talk'] && !d['wants-to-talk']['only-at-rest']).map((d) => d.id)

/** Dialogues that begin when somebody talks to a character: their own, and wherever contributions send them instead. A hook says it in "writes". */
export function dialoguesWith(content: StoryContent, character: CharacterDef): string[] {
  const about = [character.id, ...character.groups]
  const elsewhere = content.all('contribution').flatMap(({ preflight: rule }) => {
    if (rule?.on !== 'talk' || (rule.with !== undefined && !about.includes(rule.with) && rule.with !== character.dialogue)) return []
    return rule.redirect !== undefined ? [rule.redirect] : rule.hook ? (content.hooks.get(rule.hook.hook)?.writes ?? []).filter((id) => kindOf(id) === 'dialogue') : []
  })
  return [...new Set([...(character.dialogue === undefined ? [] : [character.dialogue]), ...elsewhere, ...broughtUpBy(content, character.id)])]
}

/** Contributions that can have a say in whether somebody gets into this dialogue. The others only concern talks with somebody else. */
export function gatesOf(content: StoryContent, dialogue: DialogueDef): ContributionDef[] {
  const rules = content.all('contribution').filter((c) => c.preflight?.on === 'talk')
  const leadHere = rules.filter(({ preflight: rule }) => rule!.redirect === dialogue.id || (rule!.hook && content.hooks.get(rule!.hook.hook)?.writes.includes(dialogue.id)))
  const people = content.all('character').filter((c) => c.id === dialogue.voice || dialoguesWith(content, c).includes(dialogue.id))
  const about = new Set([dialogue.id, ...leadHere.map((c) => c.preflight!.with), ...people.flatMap((c) => [c.id, c.dialogue, ...c.groups])])
  return rules.filter((c) => c.preflight!.with === undefined || leadHere.includes(c) || about.has(c.preflight!.with))
}

/** All ways through a dialogue, whatever the conditions say. */
export function edgesOf(content: StoryContent, dialogue: DialogueDef): Edge[] {
  const edges: Edge[] = []
  const seen = new Set<string>()
  const queue: NodeHome[] = dialogue.nodes.map((node) => ({ node, dialogue, contribution: null }))
  while (queue.length > 0) {
    const from = queue.shift()!
    if (seen.has(keyOf(from.node.id))) continue
    seen.add(keyOf(from.node.id))
    const add = (ref: string, option: OptionDef | null, contribution: ContributionDef | null) => {
      const to = targetOf(content, dialogue, contribution, ref)
      edges.push({ from, to, ref, option, contribution })
      if (to && to !== 'end') queue.push(to)
    }
    if (from.node.to !== undefined) add(from.node.to, null, from.contribution)
    for (const o of from.node.options) for (const ref of refsFrom(o)) add(ref, o, from.contribution)
    for (const c of content.all('contribution')) if (touches(c, dialogue, from)) for (const o of [...c.add, ...c.replace.map((r) => r.by)]) for (const ref of refsFrom(o)) add(ref, o, c)
  }
  return edges
}
/** Nodes that can be reached from some, without passing one of them. */
export function reach(edges: readonly Edge[], from: Iterable<string>, avoid?: string): Set<string> {
  const out = new Set([...from].filter((k) => k !== avoid))
  for (const key of out) for (const e of edges) if (keyOf(e.from.node.id) === key && e.to && e.to !== 'end' && keyOf(e.to.node.id) !== avoid) out.add(keyOf(e.to.node.id))
  return out
}
