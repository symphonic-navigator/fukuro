// Who is their own master, and who is not: fear, charm, domination, and those who are lost for good.
import type { World } from './world.ts'

/** What can take over somebody. If several have, the first one here counts. */
export const CONTROLS = ['flees', 'comes', 'berserk', 'serves', 'befriended'] as const
export type ControlKind = (typeof CONTROLS)[number]
export interface Control {
  kind: ControlKind
  /** Who has caused it. Whoever has lost themselves is their own source. */
  by: string
  feature: string
  instance: string
}

/** An enemy whom this side has won over: they serve it, or see a friend in one of it. They are out of the fight. */
export function isWonOver(w: World, id: string, side: string): boolean {
  if (w.creature(id).side === side) return false
  const control = w.controlOf(id)
  return (control?.kind === 'serves' || control?.kind === 'befriended') && w.state.creatures[control.by]?.side === side
}

export interface Turning {
  source?: string
  /** On whose side they are from now on. */
  side?: string
  /** What stays on them for good, such as a blind rage. */
  feature?: string | null
}
/**
 * A hero is lost for good: they leave the party and are its enemy, with whoever belongs to them and with what they wear.
 * The main hero is the first one of the party. They are never lost: the moment is told, and what comes of it is up to the game.
 * False if nothing has changed.
 */
export function turnAgainst(w: World, who: string, { source = who, side = 'monsters', feature = null }: Turning = {}): boolean {
  w.mustWrite('turn against')
  const { party, creatures } = w.state
  if (!party.some((m) => m.creature === who) || w.creature(who).dead) return false
  const main = party[0]!.creature === who
  if (!main) {
    w.state.party = party.filter((m) => m.creature !== who)
    for (const c of Object.values(creatures)) if (c.id === who || c.link?.to === who) Object.assign(c, { side, controller: 'ai' })
    w.creature(who).lost = true
    w.touch()
  }
  w.log({ type: 'lost', who, by: source, main })
  if (!main && feature !== null) w.applyFeature(who, feature, { source: who })
  w.emit('hero.lost', { who, source, main })
  return !main
}
