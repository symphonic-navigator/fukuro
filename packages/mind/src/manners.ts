// The chain of settings of one creature, made from the definitions of its kinds and traits.
import { mainWeapon, profile, type Content, type World } from '@fukuro/rules'
import { dialProblem, resolve, valuesOf, type DialId, type Dials, type Difficulty, type DialValue, type Layer, type Resolved } from './dials.ts'

/** What a scene, a group or a phase says about how somebody behaves. */
export interface Manners { kind?: string | undefined; traits?: readonly string[] | undefined; values?: Readonly<Record<string, unknown>> | undefined; pinned?: readonly string[] | undefined }
export interface Extra { from: string; manners: Manners }

const ROOT = 'kind.anything'
function level(content: Content, from: string, { traits = [], values = {}, pinned = [] }: Manners): Layer[] {
  return [
    ...traits.map((id): Layer => { const t = content.trait(id); return { from: id, values: t.values, pinned: t.pinned } }),
    ...(Object.keys(values).length + pinned.length > 0 ? [{ from, values, pinned }] : []),
  ]
}
/** The kinds above this one, the topmost first, itself last. */
export function kindsAbove(content: Content, kind: string): string[] {
  const chain: string[] = []
  for (let id: string | undefined = kind; id !== undefined && content.has(id) && !chain.includes(id); id = content.kind(id).under) chain.unshift(id)
  return chain[0] === ROOT || !content.has(ROOT) ? chain : [ROOT, ...chain]
}
/** Which kind a creature is of, if nobody says so: that of its stat block, or one with the name of its type. */
export function kindOf(w: World, id: string): string {
  const { definition, type } = w.creature(id)
  const own = definition === null ? undefined : w.content.creature(definition).kind
  return own ?? (w.content.has(`kind.${type}`) ? `kind.${type}` : ROOT)
}
/** What somebody with classes is made for, if nobody has said anything about them. */
export function callingOf(w: World, id: string): string | null {
  const creature = w.creature(id)
  if (creature.definition !== null || creature.progressions.length === 0) return null
  const level = w.stat(id, 'level').total
  const calling = Object.values(creature.spellbooks).some((b) => b.known.length + b.prepared.length > 0) && w.stat(id, 'bab').total * 2 <= level && !Object.values(w.state.items).some((i) => i.where.at === 'worn' && i.where.creature === id && ['medium', 'heavy'].includes(w.content.item(i.base).armor?.kind ?? '')) ? 'trait.caster'
    : profile(w, id, mainWeapon(w, id)).ranged ? 'trait.archer' : null
  return calling !== null && w.content.has(calling) ? calling : null
}
/** The kind, then its stat block, then whatever the scene adds: its group, itself, the phase of the fight. */
export function layersOf(w: World, id: string, extras: readonly Extra[] = []): Layer[] {
  const { content } = w
  const { definition } = w.creature(id)
  const calling = callingOf(w, id)
  const kind = extras.findLast((e) => e.manners.kind !== undefined)?.manners.kind ?? kindOf(w, id)
  return [
    ...kindsAbove(content, kind).flatMap((k) => level(content, k, content.kind(k))),
    ...(definition === null ? [] : level(content, definition, content.creature(definition))),
    ...(calling === null ? [] : level(content, calling, { traits: [calling] })),
    ...extras.flatMap((e) => level(content, e.from, e.manners)),
  ]
}
export interface MannersOf { extras?: readonly Extra[]; difficulty?: Difficulty; script?: Readonly<Record<string, DialValue>> }
export const explain = (w: World, id: string, more: MannersOf = {}): Record<DialId, Resolved> => resolve(layersOf(w, id, more.extras), more)
export const dialsOf = (w: World, id: string, more: MannersOf = {}): Dials => valuesOf(explain(w, id, more))

/** Everything in the content that does not fit the dials, and every ability nobody could judge. */
export function checkManners(content: Content): string[] {
  const problems: string[] = []
  const all = [...content.ofKind('kind'), ...content.ofKind('trait'), ...content.ofKind('creature')]
  for (const { id, values, pinned } of all) {
    for (const [dial, value] of Object.entries(values)) { const problem = dialProblem(dial, value); if (problem) problems.push(`${id}: ${problem}`) }
    for (const dial of pinned) { const problem = dialProblem(dial, null); if (problem?.startsWith('there is no dial')) problems.push(`${id}: ${problem}`) }
  }
  return problems
}
