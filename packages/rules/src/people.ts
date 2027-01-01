// What somebody has from their people: the usual traits, and those they have instead of them.
import type { Content } from './content.ts'
import type { Trade } from './schema.ts'
import type { CreatureState } from './state.ts'

export interface Birthright {
  /** How many scores are 2 higher by the player's choice. */
  freeScores: number
  bonusFeats: number
  bonusSkills: number
  /** Trait features. */
  features: string[]
}
/** Traits their people does not have (any more) count for nothing. */
export function birthright(content: Content, ancestry: string, traits: readonly string[] = []): Birthright {
  const people = content.ancestry(ancestry)
  const trades = people.alternates.filter((it) => traits.includes(it.feature))
  const gone = new Set<string>(trades.flatMap((it) => it.instead))
  return {
    freeScores: (people.freeScore && !gone.has('free-score') ? 1 : 0) + trades.reduce((sum, it) => sum + it.freeScores, 0),
    bonusFeats: (gone.has('bonus-feats') ? 0 : people.bonusFeats) + trades.reduce((sum, it) => sum + it.bonusFeats, 0),
    bonusSkills: gone.has('bonus-skills') ? 0 : people.bonusSkills,
    features: [...people.features.filter((f) => !gone.has(f)), ...trades.map((it) => it.feature)],
  }
}
export const birthrightOf = (content: Content, creature: CreatureState): Birthright | null => (creature.ancestry ? birthright(content, creature.ancestry, creature.traits) : null)

/** What is given up for a trait, in words. */
export const insteadOf = (content: Content, trade: Trade): string[] =>
  trade.instead.map((it) => (it === 'free-score' ? 'the score that is 2 higher' : it === 'bonus-feats' ? 'the extra feat' : it === 'bonus-skills' ? 'the extra skill points' : content.feature(it).name))
/** Two traits cannot take the place of the same thing. */
export const tradesClash = (a: Trade, b: Trade): boolean => a.instead.some((it) => (b.instead as readonly string[]).includes(it))
/** Takes a trait or gives it back. Others that take the place of the same go. */
export function toggleTrait(content: Content, ancestry: string, traits: readonly string[], feature: string): string[] {
  if (traits.includes(feature)) return traits.filter((it) => it !== feature)
  const { alternates } = content.ancestry(ancestry)
  const one = alternates.find((it) => it.feature === feature)
  if (!one) return [...traits]
  return [...traits.filter((it) => { const other = alternates.find((o) => o.feature === it); return other !== undefined && !tradesClash(one, other) }), feature]
}
