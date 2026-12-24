// Bonus stacking, in one place.

export const BONUS_TYPES = [
  'untyped', 'ability', 'alchemical', 'armor', 'circumstance', 'competence', 'deflection', 'dodge',
  'enhancement', 'inherent', 'insight', 'luck', 'morale', 'natural-armor', 'natural-armor-enhancement',
  'armor-enhancement', 'shield-enhancement', 'profane', 'racial', 'resistance', 'sacred', 'shield', 'size', 'trait',
] as const
export type BonusType = (typeof BONUS_TYPES)[number]

const ALWAYS_STACK: ReadonlySet<BonusType> = new Set(['untyped', 'dodge', 'circumstance'])

export interface Part {
  value: number
  type: BonusType
  /** What the player reads in the breakdown. */
  label: string
  /** Bonuses with the same source never stack with each other. */
  source: string
}
export interface CountedPart extends Part { counts: boolean }
export interface Total { total: number; parts: CountedPart[] }

/**
 * Bonuses of the same type don't stack: only the highest counts. Untyped, dodge and circumstance
 * bonuses stack unless they have the same source. Penalties always stack unless they have the same source.
 */
export function stack(parts: Part[]): Total {
  const best = new Map<string, number>()
  parts.forEach((part, index) => {
    if (part.value === 0) return
    const group = part.value < 0
      ? `penalty/${part.source}`
      : ALWAYS_STACK.has(part.type) ? `${part.type}/${part.source}` : part.type
    const current = best.get(group)
    if (current === undefined || Math.abs(part.value) > Math.abs(parts[current]!.value)) best.set(group, index)
  })
  const counted = new Set(best.values())
  const result = parts.map((part, index) => ({ ...part, counts: counted.has(index) }))
  return { total: result.reduce((sum, part) => (part.counts ? sum + part.value : sum), 0), parts: result }
}
