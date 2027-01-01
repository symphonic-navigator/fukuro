// Faces, health and conditions of the creatures in a fight, as the parts of the interface want them.
import { look, type GameState } from '@fukuro/rules'
import { dyingWords, lastingOn, lastingWords, plightOf, plightWords, settingsOf, type Plight } from '@fukuro/crpg'
import type { Effected } from '@fukuro/game'
import type { Look } from '@fukuro/render'
import type { Face, Picture } from '@fukuro/ui'
import { colorOf, lookOf } from '../game/looks.ts'
import { faceOf, symbolOfEffect, type Symbol } from '../game/symbols.ts'
import { signOf } from '../gui/screen.ts'
import { content, type Studio } from '../studio.ts'

export interface Person { id: string; name: string; face: Face; look: Look; hp: number; max: number; up: boolean; dead: boolean; hero: boolean; color: string; back: string; effects: Effected[]; /** How it stands with somebody dying, in words. Null: they are not. */ dying: string | null; /** What there is to choose for them, or null. */ level: string | null }
/** Reading a creature costs a little, and several parts of the screen ask for the same ones. While something plays they ask about two states in turn. */
const known = new WeakMap<GameState, Map<string, Person>>()
export function personOf(state: GameState, id: string): Person {
  let people = known.get(state)
  if (!people) known.set(state, (people = new Map()))
  const old = people.get(id)
  if (old) return old
  const creature = state.creatures[id]!
  const hero = creature.side === 'heroes'
  const person = look(state, content, (w): Person => ({
    id, name: creature.name, face: faceOf(w, id), look: lookOf(w, id), hp: w.hp(id), max: w.stat(id, 'hp').total, up: w.isUp(id), dead: creature.dead, hero, color: colorOf(w, creature), back: hero ? '#24403c' : creature.side === 'bystanders' ? '#4a3a1c' : '#4a2320',
    effects: lastingOn(w, id).map((it) => ({ name: it.name, harms: it.harms, serious: it.serious, left: it.left, brief: it.brief, rounds: it.rounds, gives: it.gives, words: lastingWords(it), ...symbolOfEffect(it.feature, it.harms, content) })),
    dying: dyingWords(w, id) || null,
    level: signOf(w, id).growth,
  }))
  people.set(id, person)
  return person
}
/** Whoever is not their own master, and what the player should know about it. `words` is all of it in one line. */
export function plightFor(studio: Studio, state: GameState, id: string): (Plight & Symbol & { words: string }) | null {
  const held = studio.tale ? settingsOf(studio.tale.deps).held : undefined
  return look(state, content, (w) => {
    const plight = w.state.creatures[id] ? plightOf(w, id, held) : null
    return plight && { ...plight, ...symbolOfEffect(plight.feature, true, content), words: plightWords(w, plight) }
  })
}
/** The portrait of somebody in the game: a painted one, or a photo of their figure. Wounds show on it. `whole` without the frame around the face. */
export const pictureOf = (studio: Studio, { id, look, face, hp, max }: Person, whole = false): Picture | undefined => studio.pictureOf({ id, look, face, health: hp / Math.max(1, max) }, whole)
export { healthColor } from '@fukuro/ui'
