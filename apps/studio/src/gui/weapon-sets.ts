// The weapon sets of a hero, ready to be shown: on the page of gear, on the wheel and beside the action bar.
import { kindOfWeapon, measures, roman, type Stack } from '@fukuro/crpg'
import type { ThingPicture, ThingReady } from '@fukuro/game'
import { bareId, isTwoHanded, keeperOf, look, setsOf, type HandSet, type ItemState } from '@fukuro/rules'
import { costOfSet, hasSets, holds, setsNow, underSet } from '../game/sets.ts'
import type { Studio } from '../studio.ts'
import { likeOf, nameOfThing, once, pictureOfThing } from './things.ts'

export interface SetShown { name: string; held: boolean; set: HandSet; words: string; pictures: ThingPicture[]; numbers: { attack: string; damage: string } | null; note: string; problem: string | null }
export function setsShown(studio: Studio, id: string): SetShown[] {
  const { content, snapshot: { state } } = studio.session!
  const { list, active } = setsNow(studio, id)
  const slots = [...content.slots].sort((a, b) => a.order - b.order).map((it) => bareId(it.id))
  return list.map((set, i) => {
    const items = slots.flatMap((slot) => (set[slot] === undefined ? [] : [state.items[set[slot]!]!]))
    const numbers = items.length === 0 ? null : once(state, `set ${id} ${JSON.stringify(set)}`, () => {
      const all = measures(underSet(studio, id, set), content, id)
      const text = (key: string) => all.find((m) => m.key === key)?.text ?? ''
      return { attack: text('attack'), damage: text('damage') }
    })
    return { name: roman(i), held: i === active, set, words: items.map((it) => { const kind = kindOfWeapon(content, { item: it.base, ...(it.name ? { name: it.name } : {}) }); return `${nameOfThing(likeOf(it), content)}${kind ? ` (${kind})` : ''}` }).join(' and ') || 'Bare hands', pictures: items.map((it) => pictureOfThing(likeOf(it), content)), numbers, ...costOfSet(studio, id, i) }
  })
}
/** Whose sets need a thing. What somebody holds without ever having made a set belongs to their first one. */
export function keeperIn(studio: Studio, who: string, item: ItemState): Stack['keeper'] | null {
  const { state } = studio.session!.snapshot
  const said = keeperOf(state, item.id)
  if (said || !hasSets(studio, who) || item.where.at !== 'worn' || item.where.creature !== who) return said
  const sets = setsNow(studio, who).list.flatMap((set, i) => (holds(set, item.id) ? [i] : []))
  return sets.length > 0 ? { creature: who, sets } : null
}
export function readyOf(studio: Studio, who: string | null, item: ItemState): ThingReady | null {
  const { state } = studio.session!.snapshot
  const keeper = who === null ? keeperOf(state, item.id) : keeperIn(studio, who, item)
  if (!keeper) return null
  const { active } = look(state, studio.session!.content, (w) => setsOf(w, keeper.creature))
  return { who: keeper.creature, name: state.creatures[keeper.creature]!.name, mine: keeper.creature === who, sets: keeper.sets.map((i) => ({ name: roman(i), held: i === active })) }
}
/** Both hands hold the weapon of this set. */
export const bothHands = (studio: Studio, set: HandSet): boolean => { const main = set['main-hand']; return main !== undefined && look(studio.session!.snapshot.state, studio.session!.content, (w) => isTwoHanded(w, w.itemState(main))) }
