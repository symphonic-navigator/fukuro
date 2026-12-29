// The numbers of the rulebook bent for one side: what a difficulty level does to a fight. See OddsSchema.
import type { DiceState } from './dice.ts'
import type { GameState, Odds } from './state.ts'
import type { World } from './world.ts'

/** What an attack, a defence or a save of this one gets because of the odds. */
export const oddsOnRolls = (w: World, id: string): number => (against(w, id) ? (w.state.odds?.rolls ?? 0) : 0)
/** What changes the hit points of this one. */
export const oddsOnHitPoints = (w: World, id: string): number => (against(w, id) ? (w.state.odds?.toughness ?? 1) : 1)
/** What becomes of critical hits on this one. */
export const criticalsOn = (w: World, id: string): 'none' | 'half' | 'full' => (within(w, id) ? (w.state.odds?.criticals ?? 'full') : 'full')
/** What changes the damage this one takes. */
export const oddsOnDamage = (w: World, id: string): number => (within(w, id) ? (w.state.odds?.damage ?? 1) : 1)

// By the side somebody belongs to, not by whom they fight for this round: a charm does not change what somebody is made of.
const within = (w: World, id: string): boolean => w.state.odds !== undefined && w.creature(id).side === w.state.odds.side
const against = (w: World, id: string): boolean => w.state.odds !== undefined && w.creature(id).side !== w.state.odds.side

/** Bends the numbers, or with null takes that back. It works at any time: whoever has lost half of their hit points has lost half of them afterwards, and nobody falls from it. */
export function setOdds(w: World, odds: Odds | null): void {
  w.mustWrite('set the odds')
  const said = Object.fromEntries(Object.entries(odds ?? {}).filter(([key, value]) => key !== 'side' && value !== undefined && value !== USUAL[key]))
  const next = odds && Object.keys(said).length > 0 ? ({ side: odds.side, ...said } as Odds) : undefined
  if (JSON.stringify(next) === JSON.stringify(w.state.odds)) return
  const before = new Map(Object.values(w.state.creatures).filter((c) => !c.dead).map((c) => [c.id, w.stat(c.id, 'hp').total]))
  if (next) w.state.odds = next
  else delete w.state.odds
  w.touch()
  for (const [id, old] of before) {
    const creature = w.creature(id)
    const now = w.stat(id, 'hp').total
    if (now === old) continue
    creature.damage = creature.damage < old ? Math.min(now - 1, Math.round((creature.damage * now) / old)) : creature.damage + now - old
  }
  w.touch()
}
const USUAL: Readonly<Record<string, unknown>> = { rolls: 0, toughness: 1, damage: 1, criticals: 'full' }

/** The same game with dice that soften streaks of bad luck, or without. They roll on from where they are. */
export function withKarma(state: GameState, on: boolean): GameState {
  const { dice } = state
  const next: DiceState | null = on && dice.kind === 'seeded' ? { kind: 'karmic', s: dice.s, recent: [] } : !on && dice.kind === 'karmic' ? { kind: 'seeded', s: dice.s } : null
  return next ? { ...state, dice: next } : state
}
