// How far something goes that works all around its bearer, such as a song or a magic circle, and whom it reaches. docs/cookbook/say-on-whom-a-skill-works.md
import { sees } from './combat.ts'
import { look } from './commands.ts'
import type { Content } from './content.ts'
import * as space from './space.ts'
import type { Action } from './schema.ts'
import type { GameState, Instance, Point } from './state.ts'
import type { World } from './world.ts'

export interface AuraReach {
  who: string
  /** The feature that has the aura. */
  feature: string
  /** Every floor it reaches. Walls do not stop it. Empty if it goes over the whole map: then there is no edge to show. */
  squares: Point[]
  /** On whom it works right now, the bearer included if it does. */
  reached: string[]
  /** Those of them it is not meant for: enemies who hear the same song. */
  besides: string[]
  /** Who is near enough and one of those it is meant for, and yet has nothing of it, with the reason. */
  cold: Record<string, string>
}
/** Whether something reaches all around its bearer. What ties somebody only to their animal does not. */
const goesAround = (content: Content, feature: string): boolean => { const { aura } = content.feature(feature); return aura !== undefined && aura.affects !== 'linked' }
/** What an action puts around whoever uses it on themselves: a song, a stance, a spell. */
export const auraOf = (content: Content, action: Action): string | null =>
  [...(action.toggle ? [action.toggle] : []), ...(action.target.kind === 'self' ? action.apply.map((it) => it.feature) : [])].find((it) => goesAround(content, it)) ?? null
/** What goes around somebody right now and will end: songs, stances and spells, not what they always have. */
export const aurasAround = (w: World, who: string): string[] =>
  [...new Set(w.actives(who).filter((a) => a.owner === who && a.instance.source !== 'build' && goesAround(w.content, a.feature.id)).map((a) => a.feature.id))]

/**
 * How far an aura goes and whom it reaches, in a fight. One that is not on yet is looked at as if it were: nothing happens and no die falls.
 * Whom nobody of `seenBy` sees is left out, so that nothing is given away.
 */
export function auraReach(state: GameState, content: Content, who: string, feature: string, { seenBy, casterLevel = 0 }: { seenBy?: readonly string[]; casterLevel?: number } = {}): AuraReach | null {
  if (!state.encounter?.positions[who] || !goesAround(content, feature)) return null
  const isOn = Object.values(state.instances).some((i) => i.feature === feature && i.bearer.kind === 'creature' && i.bearer.id === who) || look(state, content, (w) => w.actives(who).some((a) => a.owner === who && a.feature.id === feature))
  const would: Instance = { id: 'would-be', feature, bearer: { kind: 'creature', id: who }, source: who, ends: [], state: { ...structuredClone(content.feature(feature).state), casterLevel } }
  return look(isOn ? state : { ...state, instances: { ...state.instances, [would.id]: would } }, content, (w) => {
    const active = w.actives(who).find((a) => a.owner === who && a.feature.id === feature)
    if (!active || !w.holds(active.feature.when, active, {})) return null
    const aura = active.feature.aura!
    const reached = w.present().filter((id) => !w.creature(id).dead && w.actives(id).some((a) => a.owner === who && a.feature.id === aura.feature && a.instance.id === active.instance.id)
      && (id === who || !seenBy || seenBy.some((by) => by === id || sees(w, by, id))))
    const radius = aura.radius === undefined ? Infinity : w.value(aura.radius, active)
    const meant = (id: string) => w.isAlly(who, id) === (aura.affects !== 'enemies')
    const missed = w.present().filter((id) => id !== who && !w.creature(id).dead && meant(id) && !reached.includes(id) && w.distance(who, id) <= radius && (!seenBy || seenBy.some((by) => by === id || sees(w, by, id))))
    const spared = aura.when && 'not' in aura.when && 'is' in (aura.when.not as object) ? [(aura.when.not as { is: string | string[] }).is].flat() : []
    return {
      who, feature, reached, cold: Object.fromEntries(missed.map((id) => [id, spared.find((kind) => w.is(id, [kind])) ?? 'unaffected'])),
      squares: Number.isFinite(radius) ? space.withinFeet(w, who, radius) : [],
      besides: aura.affects === 'everyone' ? reached.filter((id) => id !== who && !w.isAlly(who, id)) : [],
    }
  })
}
