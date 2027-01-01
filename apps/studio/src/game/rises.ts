// The moment in which the player learns that somebody can go up a level: a sound, light around the figure, and their face flashes. It never comes over something else:
// a fight and its last word, dice, a conversation, a page. Afterwards the sign on the face goes on blinking until the level is taken. Recipe: docs/cookbook/set-the-pace-of-levels.md.
import { isOpen, lastingPicks, levelPreview, look, openPicks, progressOf, type Content, type GameState } from '@fukuro/rules'
import type { Studio } from '../studio.ts'
import type { Tale } from '../story/tale.ts'
import { goTo, openChapter } from './book.ts'

/** Whoever records it says how it sounds: sounds/sounds.yaml. */
export const RISE_SOUND = 'level-up'
/** Seconds the faces flash. */
export const FLASH = 2.7
/** Seconds of quiet before it, so that it does not come between two things that belong together, such as the end of a fight and its word. */
const QUIET = 0.4

export class Rises {
  /** Who has a level that the player has not heard of yet. */
  waiting: readonly string[] = []
  /** Whose face flashes. */
  now: readonly string[] = []
  #quiet = 0
  #left = 0
  add(ids: readonly string[]): void {
    this.waiting = [...new Set([...this.waiting, ...ids])]
    this.#quiet = 0
  }
  /** Time goes by, in seconds. `free`: nothing else has the player's eyes. `still`: who can really go up. Says what has changed: it begins, or it is over. */
  step(seconds: number, free: () => boolean, still: () => readonly string[]): 'begins' | 'missed' | 'over' | null {
    if (this.now.length > 0) {
      if ((this.#left -= seconds) > 0) return null
      this.now = []
      return 'over'
    }
    if (this.waiting.length === 0) return null
    if (!free()) return (this.#quiet = 0, null)
    if ((this.#quiet += seconds) < QUIET) return null
    // Whoever has opened the page by themselves knows already.
    const able = still()
    this.now = this.waiting.filter((id) => able.includes(id))
    this.waiting = []
    this.#left = FLASH
    return this.now.length > 0 ? 'begins' : 'missed'
  }
}

/** The controller asks in every picture, so it is worked out once for each state. */
const able = new WeakMap<GameState, ReadonlySet<string>>()
function ableIn(state: GameState, content: Content): ReadonlySet<string> {
  let all = able.get(state)
  if (!all) able.set(state, (all = look(state, content, (w) => new Set(state.party.map((m) => m.creature).filter((id) => state.creatures[id] && !state.creatures[id]!.dead && progressOf(w, id).ready > 0)))))
  return all
}
/** Companion → master, for those whose next level waits for the one of their master. */
const along = new WeakMap<GameState, ReadonlyMap<string, string>>()
export function goingAlong(state: GameState, content: Content): ReadonlyMap<string, string> {
  let all = along.get(state)
  if (!all) {
    const levelOf = (at: GameState, id: string) => at.creatures[id]?.progressions[0]?.level ?? 0
    along.set(state, (all = new Map([...ableIn(state, content)].flatMap((master): [string, string][] => {
      const pets = Object.values(state.creatures).filter((it) => it.link?.by !== undefined && it.link.to === master && !it.dead).map((it) => it.id)
      if (pets.length === 0) return []
      // Nobody knows yet which class it will be. One of those they have is enough.
      const next = state.creatures[master]!.progressions.filter((it) => it.id.startsWith('class.')).map((it) => levelPreview(state, content, master, { into: it.id }))
      return pets.filter((id) => next.some((after) => levelOf(after, id) > levelOf(state, id))).map((id) => [id, master])
    }))))
  }
  return all
}
/** Companions go up by themselves, and only some levels leave something to choose for them. */
const choosing = new WeakMap<GameState, readonly string[]>()
function choosingIn(state: GameState, content: Content): readonly string[] {
  let all = choosing.get(state)
  if (!all) choosing.set(state, (all = look(state, content, (w) => Object.values(state.creatures).filter((it) => it.link?.by !== undefined && !it.dead && state.party.some((m) => m.creature === it.link!.to) && isOpen(lastingPicks(openPicks(w, it.id)))).map((it) => it.id))))
  return all
}
/** Companions of the party for whom something is still to be chosen. */
export function whoChooses({ tale, desk, session }: Pick<Studio, 'tale' | 'desk' | 'session'>): string[] {
  if (!tale || tale.fighting || !desk || !session) return []
  const all = choosingIn(session.snapshot.state, session.content)
  return desk.party.filter((id) => all.includes(id))
}
/** Whoever walks with the party and has a level to take. The one who is selected comes first. */
export function whoRises({ tale, desk, session }: Pick<Studio, 'tale' | 'desk' | 'session'>): string[] {
  if (!tale || tale.fighting || !desk || !session) return []
  const { snapshot: { state }, content } = session
  const all = ableIn(state, content)
  // Whoever has a companion selected means the one who takes the level for both.
  const first = desk.selected === null ? null : goingAlong(state, content).get(desk.selected) ?? desk.selected
  return desk.party.filter((id) => all.has(id)).sort((a, b) => Number(b === first) - Number(a === first))
}
/** Straight to the page on which the next one of them takes the level, or a companion learns something. Says whether there is one. */
export function openLevel(studio: Studio): boolean {
  const { tale, desk } = studio
  const [who] = tale?.roaming ? [...whoRises(studio), ...whoChooses(studio)] : []
  if (!who || !desk) return false
  if (who !== desk.selected) desk.select(who)
  if (!goTo(studio, 'hero')) return false
  desk.open('level')
  return true
}
/** Nothing else has the player's eyes or ears. */
export function isFree(studio: Studio, tale: Tale): boolean {
  return tale.roaming && !tale.fighting && !tale.outcome && !tale.talk && !tale.asking && !tale.showing && !tale.goods && !tale.night && !tale.meeting && !tale.ready.open && !studio.curtain && !studio.dreams.holds
    && !studio.backstage.combat.banner && studio.tray.lanes.length === 0 && openChapter(studio) === null && !studio.desk?.wheel && !studio.menu?.showing
}
