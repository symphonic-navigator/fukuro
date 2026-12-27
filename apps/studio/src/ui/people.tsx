// Faces, health and conditions of the creatures in a fight, as the parts of the interface want them.
import { isOpen, look, openPicks, progressOf, type GameState } from '@fukuro/rules'
import type { Face, Picture } from '@fukuro/ui'
import { colorOf } from '../game/looks.ts'
import { faceOf, symbolOfEffect, type Symbol } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'

export interface Person { id: string; name: string; face: Face; hp: number; max: number; up: boolean; dead: boolean; hero: boolean; color: string; back: string; effects: ({ name: string; harms: boolean } & Symbol)[]; /** What there is to choose for them, or null. */ level: string | null }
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
    id, name: creature.name, face: faceOf(w, id), hp: w.hp(id), max: w.stat(id, 'hp').total, up: w.isUp(id), dead: creature.dead, hero, color: colorOf(w, creature), back: hero ? '#24403c' : creature.side === 'bystanders' ? '#4a3a1c' : '#4a2320',
    effects: Object.values(state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && i.source !== 'build').map((i) => content.feature(i.feature)).filter((f) => f.kind === 'condition' || f.kind === 'spell-effect' || f.kind === 'stance')
      .map((f) => ({ name: f.name, harms: f.kind === 'condition', ...symbolOfEffect(f.id, f.kind === 'condition') })),
    level: !member || creature.progressions.length === 0 ? null : progressOf(w, id).ready > 0 ? 'a level is ready' : isOpen(openPicks(w, id)) ? 'something is still to be chosen' : null,
  }))
  last.people.set(id, person)
  return person
}
/** The portrait of somebody in the fight, if there is one. Wounds can show on it. */
export const pictureOf = (studio: Studio, { id, hp, max }: Person): Picture | undefined => studio.pictureOf(id, hp / Math.max(1, max))
export const healthColor = (share: number): string => (share > 0.5 ? '#58c9b4' : share > 0.25 ? '#f0c35a' : '#ef6a55')
