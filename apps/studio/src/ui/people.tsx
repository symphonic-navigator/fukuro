// Faces, health and conditions of the creatures in a fight, as the parts of the interface want them.
import { isOpen, look, openPicks, progressOf, type GameState } from '@fukuro/rules'
import { plightOf, plightWords, settingsOf, type Plight } from '@fukuro/crpg'
import type { Look } from '@fukuro/render'
import type { Face, Picture } from '@fukuro/ui'
import { colorOf, lookOf } from '../game/looks.ts'
import { faceOf, symbolOfEffect, type Symbol } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'

export interface Person { id: string; name: string; face: Face; look: Look; hp: number; max: number; up: boolean; dead: boolean; hero: boolean; color: string; back: string; effects: ({ name: string; harms: boolean } & Symbol)[]; /** What there is to choose for them, or null. */ level: string | null }
let last: { state: GameState; people: Map<string, Person> } | null = null
/** Reading a creature costs a little, and several parts of the screen ask for the same ones. */
export function personOf(state: GameState, id: string): Person {
  if (last?.state !== state) last = { state, people: new Map() }
  const old = last.people.get(id)
  if (old) return old
  const creature = state.creatures[id]!
  const hero = creature.side === 'heroes'
  const member = state.party.some((m) => m.creature === id) && !creature.dead
  const person = look(state, content, (w): Person => ({
    id, name: creature.name, face: faceOf(w, id), look: lookOf(w, id), hp: w.hp(id), max: w.stat(id, 'hp').total, up: w.isUp(id), dead: creature.dead, hero, color: colorOf(w, creature), back: hero ? '#24403c' : creature.side === 'bystanders' ? '#4a3a1c' : '#4a2320',
    effects: Object.values(state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && i.source !== 'build').map((i) => content.feature(i.feature)).filter((f) => f.kind === 'condition' || f.kind === 'spell-effect' || f.kind === 'stance')
      .map((f) => ({ name: f.name, harms: f.kind === 'condition', ...symbolOfEffect(f.id, f.kind === 'condition', content) })),
    level: !member || creature.progressions.length === 0 ? null : progressOf(w, id).ready > 0 ? 'a level is ready' : isOpen(openPicks(w, id)) ? 'something is still to be chosen' : null,
  }))
  last.people.set(id, person)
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
export const healthColor = (share: number): string => (share > 0.5 ? '#58c9b4' : share > 0.25 ? '#f0c35a' : '#ef6a55')
