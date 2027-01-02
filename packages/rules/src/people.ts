// What somebody has from their people: the usual traits, and those they have instead of them.
import type { Content } from './content.ts'
import type { Trade } from './schema.ts'
import type { CreatureState } from './state.ts'

export interface Birthright {
  /** How many scores are 2 higher by the player's choice. */
  freeScores: number
  bonusFeats: number
  bonusSkills: number
  /** Trait features. One that asks what it is for has the answer behind a colon, and the first there is as long as nobody has said. */
  features: string[]
  /** Those of them that ask what they are for, and nobody has said. */
  open: string[]
}
/** "feature.weapon-focus:item.longsword" → the feature and what was chosen for it. */
export function splitChoice(text: string): [string, string | null] {
  const at = text.indexOf(':')
  return at < 0 ? [text, null] : [text.slice(0, at), text.slice(at + 1)]
}
const named = (text: string): string => splitChoice(text)[0]
/** What was said about a trait, if it is something the trait knows. */
function answerTo(content: Content, feature: string, traits: readonly string[]): string | null {
  const said = traits.map(splitChoice).find(([trait, what]) => trait === feature && what !== null)?.[1] ?? null
  return said !== null && content.feature(feature).asks?.[said] ? said : null
}
/** Traits their people does not have (any more) count for nothing. */
export function birthright(content: Content, ancestry: string, traits: readonly string[] = []): Birthright {
  const people = content.ancestry(ancestry)
  const mine = traits.map(named)
  const trades = people.alternates.filter((it) => mine.includes(it.feature))
  const gone = new Set<string>(trades.flatMap((it) => it.instead))
  const features = [...people.features.filter((f) => !gone.has(f)), ...trades.map((it) => it.feature)]
  const asking = features.filter((f) => content.feature(f).asks)
  return {
    freeScores: (people.freeScore && !gone.has('free-score') ? 1 : 0) + trades.reduce((sum, it) => sum + it.freeScores, 0),
    bonusFeats: (gone.has('bonus-feats') ? 0 : people.bonusFeats) + trades.reduce((sum, it) => sum + it.bonusFeats, 0),
    bonusSkills: gone.has('bonus-skills') ? 0 : people.bonusSkills,
    features: features.map((f) => (asking.includes(f) ? `${f}:${answerTo(content, f, traits) ?? Object.keys(content.feature(f).asks!)[0]!}` : f)),
    open: asking.filter((f) => answerTo(content, f, traits) === null),
  }
}
export const birthrightOf = (content: Content, creature: CreatureState): Birthright | null => (creature.ancestry ? birthright(content, creature.ancestry, creature.traits) : null)

/** What is given up for a trait, in words. */
export const insteadOf = (content: Content, trade: Trade): string[] =>
  trade.instead.map((it) => (it === 'free-score' ? 'the score that is 2 higher' : it === 'bonus-feats' ? 'the extra feat' : it === 'bonus-skills' ? 'the extra skill points' : content.feature(it).name))
/** Two traits cannot take the place of the same thing. */
export const tradesClash = (a: Trade, b: Trade): boolean => a.instead.some((it) => (b.instead as readonly string[]).includes(it))
/** Takes a trait or gives it back. Others that take the place of the same go, and what was said about one that goes. */
export function toggleTrait(content: Content, ancestry: string, traits: readonly string[], feature: string): string[] {
  if (traits.some((it) => named(it) === feature)) return traits.filter((it) => named(it) !== feature)
  const { alternates, features } = content.ancestry(ancestry)
  const one = alternates.find((it) => it.feature === feature)
  if (!one) return [...traits]
  return [...traits.filter((it) => {
    const name = named(it)
    const other = alternates.find((o) => o.feature === name)
    return other ? !tradesClash(one, other) : (features as readonly string[]).includes(name) && !(one.instead as readonly string[]).includes(name)
  }), feature]
}
/** Says what a trait is for that they have. */
export function sayTrait(content: Content, ancestry: string, traits: readonly string[], feature: string, what: string): string[] {
  const has = birthright(content, ancestry, traits).features.some((it) => named(it) === feature)
  if (!has || !content.feature(feature).asks?.[what]) return [...traits]
  const at = traits.findIndex((it) => named(it) === feature)
  return at < 0 ? [...traits, `${feature}:${what}`] : traits.map((it, i) => (i === at ? `${feature}:${what}` : it))
}
