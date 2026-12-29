// Sets for the hands: several ready pairs of what somebody holds, changed as a whole.
// A set only names things. The same thing can be in several sets of one creature, and what is not in the hands lies in the bag.
import type { Content } from './content.ts'
import { equip, inSlot, isTwoHanded, slotsFor, unequip } from './build.ts'
import { isAtHand } from './containers.ts'
import type { Slot } from './schema.ts'
import type { GameState, HandSet } from './state.ts'
import type { World } from './world.ts'

/** How many sets everybody has if the game says nothing. */
export const SETS = 4
/** More than that would not fit around a wheel. */
export const MOST_SETS = 8
export interface HandSets { list: HandSet[]; active: number }

/** How many sets everybody has in this game. With 1 there is nothing to change. */
export const setCount = (state: GameState): number => state.weaponSets ?? SETS
export function setWeaponSets(w: World, count: number): void {
  w.mustWrite('set the number of weapon sets')
  if (count === setCount(w.state)) return
  if (count === SETS) delete w.state.weaponSets
  else w.state.weaponSets = count
  w.touch()
}
/** The slots a set is made of: those that can be changed in a fight. */
export const handSlots = (content: Content): Slot[] => content.slots.filter((it) => it.quick).map((it) => it.id.slice('slot.'.length))
/** What somebody holds right now, whatever their sets say. */
export const handsOf = (w: World, id: string): HandSet => Object.fromEntries(handSlots(w.content).flatMap((slot) => { const item = inSlot(w, id, slot); return item ? [[slot, item.id]] : [] }))

/** All sets of somebody, as many as the game allows. Whoever never made any has one: what they hold. A thing that lies elsewhere keeps its place. */
export function setsOf(w: World, id: string): HandSets {
  const count = setCount(w.state)
  const said = w.creature(id).sets
  const there = (set: HandSet): HandSet => Object.fromEntries(Object.entries(set).filter(([, item]) => w.state.items[item]))
  const known = said && said.active < count
  return {
    list: Array.from({ length: count }, (_, i) => (!said ? (i === 0 ? handsOf(w, id) : {}) : !known && i === 0 ? handsOf(w, id) : there(said.list[i] ?? {}))),
    active: known ? said.active : 0,
  }
}
export const sameSet = (a: HandSet, b: HandSet): boolean => { const keys = Object.keys(a); return keys.length === Object.keys(b).length && keys.every((slot) => a[slot] === b[slot]) }

export interface Keeper { creature: string; /** Which of their sets, from 0. */ sets: number[] }
/** Whose sets need this thing. Only the party shares a bag, so only theirs count. */
export function keeperOf(state: GameState, item: string): Keeper | null {
  const count = setCount(state)
  if (count < 2) return null
  for (const { creature } of state.party) {
    const sets = (state.creatures[creature]?.sets?.list ?? []).slice(0, count).flatMap((set, i) => (Object.values(set).includes(item) ? [i] : []))
    if (sets.length > 0) return { creature, sets }
  }
  return null
}

// ---- making other sets of them; nothing happens yet ----

/** The set with this thing in it. What is in the way is left out: whatever a weapon for two hands needs, and the same thing in the other hand. */
export function withPiece(w: World, set: HandSet, slot: Slot, item: string): HandSet {
  const next = Object.fromEntries(Object.entries(set).filter(([at, it]) => at !== slot && it !== item))
  const both = (id: string | undefined) => id !== undefined && w.state.items[id] !== undefined && isTwoHanded(w, w.itemState(id))
  if (slot === 'main-hand' && both(item)) delete next['off-hand']
  if (slot === 'off-hand' && both(next['main-hand'])) delete next['main-hand']
  return { ...next, [slot]: item }
}
export const withoutPiece = (set: HandSet, item: string): HandSet => Object.fromEntries(Object.entries(set).filter(([, it]) => it !== item))
/** The set with another thing in the place of this one. Where the new one does not go, the set stays as it is. */
export function swapPiece(w: World, set: HandSet, old: string, item: string): HandSet {
  const slot = Object.keys(set).find((at) => set[at] === old)
  return slot !== undefined && slotsFor(w, item).includes(slot) ? withPiece(w, set, slot, item) : set
}

// ---- keeping them right when something else moves things ----

/** Writes the sets of somebody down, so that a thing that leaves their hands is remembered. */
export function rememberSets(w: World, id: string): void {
  const creature = w.creature(id)
  if (!creature.sets && setCount(w.state) > 1 && w.state.party.some((m) => m.creature === id)) creature.sets = trimmed(setsOf(w, id))
}
/** Somebody has taken this into a hand: their set in use has it now, and nobody else's. */
export function noteTaken(w: World, id: string, item: string, slot: Slot): void {
  for (const other of Object.values(w.state.creatures)) if (other.id !== id && other.sets) other.sets.list = other.sets.list.map((set) => withoutPiece(set, item))
  const { sets } = w.creature(id)
  const set = sets?.list[sets.active]
  if (sets && set && handSlots(w.content).includes(slot)) sets.list[sets.active] = withPiece(w, set, slot, item)
}
export function notePutAway(w: World, id: string, item: string): void {
  const { sets } = w.creature(id)
  const set = sets?.list[sets.active]
  if (sets && set) sets.list[sets.active] = withoutPiece(set, item)
}
/** Things of the set in use that are at hand but not in the hands. */
export function missingPieces(w: World, id: string): [Slot, string][] {
  const { list, active } = setsOf(w, id)
  return Object.entries(list[active]!).filter(([slot, item]) => inSlot(w, id, slot)?.id !== item && isAtHand(w, id, w.itemState(item)))
}
/** What was lost and lies in the bag again goes back into the hands it belongs in. */
export function takeBack(w: World, id: string): void {
  for (const [slot, item] of missingPieces(w, id)) equip(w, id, item, slot)
}
const isTool = (w: World, item: string | undefined): boolean => item !== undefined && w.state.items[item] !== undefined && w.content.item(w.itemState(item).base).weapon?.tool === true
/** Whoever is made with a tool in their hands gets their weapons laid out in the next sets, in the order in which they were given. */
export function layOutWeapons(w: World, id: string, given: readonly string[]): void {
  const hands = handsOf(w, id)
  if (setCount(w.state) < 2 || !Object.values(hands).some((it) => isTool(w, it))) return
  const goes = (item: string) => slotsFor(w, item).filter((slot) => handSlots(w.content).includes(slot))
  const held = given.filter((item) => goes(item).length > 0)
  const isWeapon = (item: string) => w.content.item(w.itemState(item).base).weapon !== undefined
  const ready: HandSet[] = held.filter((item) => isWeapon(item) && !Object.values(hands).includes(item)).slice(0, setCount(w.state) - 1).map((item) => ({ [goes(item)[0]!]: item }))
  // A shield goes beside the first weapon that leaves a hand free, also when it is worn beside the tool.
  for (const item of held.filter((it) => !isWeapon(it))) {
    const beside = ready.find((set) => !isTwoHanded(w, w.itemState(set['main-hand']!)) && goes(item).some((slot) => set[slot] === undefined))
    if (beside) beside[goes(item).find((slot) => beside[slot] === undefined)!] = item
  }
  const list = [hands, ...ready]
  if (list.length > 1) w.creature(id).sets = { list, active: 0 }
}
/** A fight begins: nobody fights with a tool who has a weapon ready. */
export function takeUpArms(w: World, id: string): void {
  if (!w.creature(id).sets || !Object.values(handsOf(w, id)).some((it) => isTool(w, it))) return
  const { list } = setsOf(w, id)
  const armed = list.findIndex((set) => { const main = set['main-hand']; return main !== undefined && !isTool(w, main) && isAtHand(w, id, w.itemState(main)) })
  if (armed >= 0) arrange(w, { actor: id, sets: list, active: armed, draw: true })
}
const trimmed = ({ list, active }: HandSets): HandSets => {
  let length = list.length
  while (length > active + 1 && Object.keys(list[length - 1]!).length === 0) length--
  return { list: list.slice(0, length), active }
}

// ---- the command ----

export interface Arranging { actor: string; sets: readonly HandSet[]; active: number; draw?: boolean | undefined }
/** What would be in the hands then. Things that lie elsewhere are not. */
function handsThen(w: World, { actor, sets, active, draw }: Arranging): HandSet {
  const before = setsOf(w, actor)
  const next = sets[active] ?? {}
  // Whoever only changes another set does not take up what they had put aside.
  if (!draw && active === before.active && sameSet(next, before.list[active]!)) return handsOf(w, actor)
  return Object.fromEntries(Object.entries(next).filter(([, item]) => isAtHand(w, actor, w.itemState(item))))
}
export function arrangeProblem(w: World, c: Arranging): string | null {
  const count = setCount(w.state)
  if (c.sets.length > count || c.active >= count) return count === 1 ? 'there is only one set in this game' : `there are only ${count} sets in this game`
  const before = setsOf(w, c.actor).list
  const slots = handSlots(w.content)
  for (const set of c.sets) {
    const items = Object.values(set)
    if (new Set(items).size < items.length) return 'one thing cannot be in both hands'
    for (const [slot, item] of Object.entries(set)) {
      if (!slots.includes(slot)) return 'only what is held belongs to a set'
      if (!w.state.items[item] || !(isAtHand(w, c.actor, w.itemState(item)) || before.some((it) => Object.values(it).includes(item)))) return 'does not have this item'
      if (!slotsFor(w, item).includes(slot)) return 'does not go there'
    }
    const main = set['main-hand']
    if (set['off-hand'] !== undefined && main !== undefined && isTwoHanded(w, w.itemState(main))) return 'this needs both hands'
  }
  return null
}
export const changesHands = (w: World, c: Arranging): boolean => !sameSet(handsThen(w, c), handsOf(w, c.actor))
/** Whether this puts everything back into the hands that was there before the first change of this turn. */
export function undoesHands(w: World, c: Arranging): boolean {
  const before = w.state.encounter?.turns[c.actor]?.arranged
  return before !== undefined && sameSet(handsThen(w, c), before.hands)
}
export function arrange(w: World, c: Arranging): void {
  w.mustWrite('arrange')
  const then = handsThen(w, c)
  const now = handsOf(w, c.actor)
  // Nobody else needs what is in these sets from now on.
  const used = new Set(c.sets.flatMap((set) => Object.values(set)))
  for (const other of Object.values(w.state.creatures)) if (other.id !== c.actor && other.sets) other.sets.list = other.sets.list.map((set) => Object.fromEntries(Object.entries(set).filter(([, item]) => !used.has(item))))
  for (const [slot, item] of Object.entries(now)) if (then[slot] !== item) unequip(w, item)
  for (const [slot, item] of Object.entries(then)) if (now[slot] !== item) equip(w, c.actor, item, slot)
  w.creature(c.actor).sets = trimmed({ list: c.sets.length > c.active ? c.sets.map((set) => ({ ...set })) : [...c.sets.map((set) => ({ ...set })), ...Array.from({ length: c.active + 1 - c.sets.length }, () => ({}))], active: c.active })
  w.touch()
}
