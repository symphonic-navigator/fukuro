// Every place in the content where a condition, an effect or a hook stands.
import type { StoryContent } from './content.ts'
import { kindOf } from './names.ts'
import type { BarkDef, Condition, ContributionDef, Definition, DialogueDef, Effect, HookUse, MerchantDef, NodeDef, OptionDef, QuestDef } from './schema.ts'

type Path = readonly PropertyKey[]
/** Who can be meant there: "talk" knows a speaker, "derived" an owner, "world" neither. */
export type Where = 'talk' | 'derived' | 'world'
export type Site =
  | { is: 'condition'; value: Condition; path: Path; where: Where }
  | { is: 'effect'; value: Effect; path: Path; where: Where }
  | { is: 'hook'; value: HookUse; path: Path; at: 'options' | 'chosen' | 'preflight' | 'stock' | 'reaction' }

const condition = (value: Condition | undefined, path: Path, where: Where): Site[] => (value === undefined ? [] : [{ is: 'condition', value, path, where }])
const effects = (list: readonly Effect[], path: Path, where: Where): Site[] => list.map((value, i) => ({ is: 'effect', value, path: [...path, i], where }))
const hooks = (list: readonly HookUse[], path: Path, at: 'options' | 'chosen' = 'options'): Site[] => list.map((value, i) => ({ is: 'hook', value, path: [...path, i], at }))
export const optionSites = (o: OptionDef, path: Path): Site[] => [...condition(o.when, [...path, 'when'], 'talk'), ...effects(o.effects, [...path, 'effects'], 'talk'), ...(o.deeds ?? []).map((deed, i): Site => ({ is: 'effect', value: { deed }, path: [...path, 'deeds', i], where: 'talk' })), ...hooks(o.hooks, [...path, 'hooks'], 'chosen')]
export const nodeSites = (n: NodeDef, path: Path): Site[] => [
  ...effects(n.effects, [...path, 'effects'], 'talk'), ...hooks(n.hooks, [...path, 'hooks']),
  ...n.lines.flatMap((l, i) => condition(l.when, [...path, 'lines', i, 'when'], 'talk')),
  ...n.options.flatMap((o, i) => optionSites(o, [...path, 'options', i])),
]
export function sitesOf(def: Definition): Site[] {
  switch (kindOf(def.id)) {
    case 'state': return condition((def as { when?: Condition }).when, ['when'], 'derived')
    case 'place': return condition((def as { when?: Condition }).when, ['when'], 'world')
    case 'item': return (def as { sources: { when?: Condition }[] }).sources.flatMap((s, i) => condition(s.when, ['sources', i, 'when'], 'world'))
    case 'dialogue': {
      const d = def as DialogueDef
      return [...condition(d['wants-to-talk']?.when, ['wants-to-talk', 'when'], 'world'), ...condition(d['wants-to-talk']?.until, ['wants-to-talk', 'until'], 'world'), ...condition(d['speech-bubble']?.when, ['speech-bubble', 'when'], 'world'), ...condition(d['speech-bubble']?.until, ['speech-bubble', 'until'], 'world'), ...d.start.flatMap((s, i) => condition(s.when, ['start', i, 'when'], 'talk')), ...effects(d.early.effects, ['early', 'effects'], 'talk'), ...d.nodes.flatMap((n, i) => nodeSites(n, ['nodes', i]))]
    }
    case 'quest': {
      const q = def as QuestDef
      return [
        ...condition(q.start, ['start'], 'world'),
        ...q.names.flatMap((it, i) => condition(it.when, ['names', i, 'when'], 'world')),
        ...q.stages.flatMap((s, i) => [...s.objectives.flatMap((o, j) => [...condition(o.done, ['stages', i, 'objectives', j, 'done'], 'world'), ...(o.where ?? []).flatMap((it, k) => condition(it.when, ['stages', i, 'objectives', j, 'where', k, 'when'], 'world'))]), ...(s.then ?? []).flatMap((b, j) => condition(b.when, ['stages', i, 'then', j, 'when'], 'world'))]),
        ...q.outcomes.flatMap((o, i) => effects(o.effects, ['outcomes', i, 'effects'], 'world')),
        ...q['lock-outs'].flatMap((l, i) => condition(l.when, ['lock-outs', i, 'when'], 'world')),
        ...q['lock-outs'].flatMap((l, i) => effects(l.effects, ['lock-outs', i, 'effects'], 'world')),
      ]
    }
    case 'reaction': {
      const r = def as { when: Condition; effects: Effect[]; hooks: HookUse[] }
      return [...condition(r.when, ['when'], 'world'), ...effects(r.effects, ['effects'], 'world'), ...r.hooks.map((value, i): Site => ({ is: 'hook', value, path: ['hooks', i], at: 'reaction' }))]
    }
    case 'bark': return (def as BarkDef).lines.flatMap((l, i) => condition(l.when, ['lines', i, 'when'], 'talk'))
    case 'contribution': {
      const c = def as ContributionDef
      return [
        ...condition(c.when, ['when'], 'talk'), ...c.lines.flatMap((l, i) => condition(l.when, ['lines', i, 'when'], 'talk')), ...c.add.flatMap((o, i) => optionSites(o, ['add', i])), ...c.replace.flatMap((r, i) => optionSites(r.by, ['replace', i, 'by'])),
        ...c.nodes.flatMap((n, i) => nodeSites(n, ['nodes', i])), ...hooks(c.hooks, ['hooks']),
        ...(c.preflight?.hook ? [{ is: 'hook' as const, value: c.preflight.hook, path: ['preflight', 'hook'], at: 'preflight' as const }] : []),
      ]
    }
    case 'merchant': {
      const m = def as MerchantDef
      return [
        ...m.stock.flatMap((s, i) => condition(s.when, ['stock', i, 'when'], 'world')), ...m.articles.flatMap((a, i) => condition(a.when, ['articles', i, 'when'], 'world')),
        ...m.hooks.map((value, i): Site => ({ is: 'hook', value, path: ['hooks', i], at: 'stock' })),
      ]
    }
    case 'playthrough': {
      const p = def as { do: ({ expect: Condition[] } | Extract<Effect, { do: string }> | object)[]; expect: Condition[] }
      return [...p.do.flatMap((s, i): Site[] => ('expect' in s ? s.expect.flatMap((c, j) => condition(c, ['do', i, 'expect', j], 'talk')) : 'do' in s ? [{ is: 'effect', value: s, path: ['do', i], where: 'talk' }] : [])), ...p.expect.flatMap((c, i) => condition(c, ['expect', i], 'talk'))]
    }
    default: return []
  }
}
export const allDefinitions = (content: StoryContent): Definition[] => content.ids().map((id) => content.get(kindOf(id)!, id) as Definition)
