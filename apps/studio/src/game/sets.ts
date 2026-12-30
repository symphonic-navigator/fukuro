// The weapon sets of a hero as the player handles them: which one is in use, what changing would cost, and the way back.
// One idea stands behind all of it: the set in use is the one the page of gear works on. Nothing here knows how it looks.
import { roman } from '@fukuro/crpg'
import { change, changesHands, currentActor, handsOf, look, missingPieces, sameSet, setCount, setsOf, slotsFor, swapPiece, whyNot, withoutPiece, withPiece, type AnyCommand, type GameState, type HandSet, type HandSets, type Slot, type World } from '@fukuro/rules'
import type { Studio } from '../studio.ts'

const stateOf = (studio: Studio): GameState => studio.session!.snapshot.state
/** Whether this game has weapon sets, and the hero can use them: only the party has the bag they need. */
export function hasSets(studio: Studio, id: string | null = studio.desk?.selected ?? null): boolean {
  const state = studio.session?.snapshot.state
  return Boolean(state && id !== null && setCount(state) > 1 && state.party.some((m) => m.creature === id))
}
const read = <T>(studio: Studio, get: (w: World) => T): T => look(stateOf(studio), studio.session!.content, get)
export const setsNow = (studio: Studio, id: string): HandSets => read(studio, (w) => setsOf(w, id))
export const arranging = (id: string, { list, active }: HandSets, draw = false): AnyCommand => ({ type: 'arrange', actor: id, sets: list, active, ...(draw ? { draw } : {}) })
/** Does it, and says why not. */
export function arrangeSets(studio: Studio, id: string, sets: HandSets, draw = false): string | null {
  const command = arranging(id, sets, draw)
  return whyNot(stateOf(studio), command, studio.session!.content) ?? studio.dress(command)
}
/** What taking this set would mean for the turn: words for what it costs, or why it is not possible. */
export function costOfSet(studio: Studio, id: string, index: number): { note: string; problem: string | null } {
  const { list, active } = setsNow(studio, id)
  if (index === active && read(studio, (w) => missingPieces(w, id)).length === 0) return { note: 'In use', problem: null }
  const command = arranging(id, { list, active: index }, true)
  const problem = whyNot(stateOf(studio), command, studio.session!.content)
  return { note: problem ? '' : priceOf(studio, id, command), problem }
}
function priceOf(studio: Studio, id: string, command: AnyCommand): string {
  const turn = stateOf(studio).encounter?.turns[id]
  if (!turn) return 'Take it in hand'
  return read(studio, (w) => {
    if (!changesHands(w, command as Parameters<typeof changesHands>[1])) return 'Costs nothing'
    if (turn.arranged) return turn.arranged.paid === 'none' ? 'Costs nothing' : 'The action is spent already'
    return w.rule(id, 'draws-freely') ? 'Costs nothing: drawn in no time' : turn.move >= 1 ? 'Takes the move action' : 'Takes the standard action'
  })
}
export function takeSet(studio: Studio, index: number): void {
  const desk = studio.desk!
  const id = desk.selected!
  const { list, active } = setsNow(studio, id)
  if (index < 0 || index >= list.length) return
  if (index === active && read(studio, (w) => missingPieces(w, id)).length === 0) return
  const no = arrangeSets(studio, id, { list, active: index }, true)
  if (no) desk.complain(`Set ${roman(index)}: ${no}.`)
}
export const nextSet = (studio: Studio, by: 1 | -1 = 1): void => { const { list, active } = setsNow(studio, studio.desk!.selected!); takeSet(studio, (active + by + list.length) % list.length) }

/** Outside of a fight, with one press: the next set that has something in it. */
export function nextFilledSet(studio: Studio): void {
  const { list, active } = setsNow(studio, studio.desk!.selected!)
  const next = list.map((_, i) => (active + 1 + i) % list.length).find((i) => i !== active && Object.keys(list[i]!).length > 0)
  if (next === undefined) studio.desk!.complain('There is only one weapon set. The others are filled on the page Gear.')
  else takeSet(studio, next)
}

/** The sets with this piece in the one in use, or without it if it is there already. */
export function toggled(studio: Studio, id: string, item: string, slot: Slot, index?: number): HandSets {
  const { list, active } = setsNow(studio, id)
  const at = index ?? active
  const has = Object.entries(list[at]!).some(([where, it]) => it === item && (index !== undefined || where === slot))
  const next = read(studio, (w) => (has ? withoutPiece(list[at]!, item) : withPiece(w, list[at]!, slot, item)))
  return { list: list.map((set, i) => (i === at ? next : set)), active }
}
export const holds = (set: HandSet, item: string): boolean => Object.values(set).includes(item)
/** The sets with the new piece wherever the old one was, and which of them change. `only`: these alone. */
export function swapped(studio: Studio, id: string, old: string, item: string, only?: readonly number[]): { sets: HandSets; where: number[] } {
  const { list, active } = setsNow(studio, id)
  const next = read(studio, (w) => list.map((set, i) => (only && !only.includes(i) ? set : swapPiece(w, set, old, item))))
  return { sets: { list: next, active }, where: next.flatMap((set, i) => (sameSet(set, list[i]!) ? [] : [i])) }
}
/** Every piece in the sets of this hero that this one could take the place of. */
export function replaceable(studio: Studio, id: string, item: string): { old: string; where: number[] }[] {
  const { list } = setsNow(studio, id)
  return [...new Set(list.flatMap((set) => Object.values(set)))].filter((old) => old !== item).flatMap((old) => { const { where } = swapped(studio, id, old, item); return where.length > 0 ? [{ old, where }] : [] })
}
export const fitsHands = (studio: Studio, item: string): Slot[] => read(studio, (w) => { const quick = w.content.slots.filter((it) => it.quick).map((it) => it.id.slice('slot.'.length)); return slotsFor(w, item).filter((slot) => quick.includes(slot)) })
/** The world with another set in use, for showing its numbers. */
export const underSet = (studio: Studio, id: string, set: HandSet): GameState => change(stateOf(studio), studio.session!.content, (w) => dressIn(w, id, set)).state
function dressIn(w: World, id: string, set: HandSet): void {
  for (const item of Object.values(handsOf(w, id))) w.itemState(item).where = { at: 'carried', creature: id }
  for (const [slot, item] of Object.entries(set)) { const thing = w.itemState(item); if (thing.where.at !== 'ground') thing.where = { at: 'worn', creature: id, slot } }
  w.touch()
}

// ---- the way back ----

/** What stands beside the sets in a fight: whether what has been changed so far has cost the action. */
export function turnOfSets(studio: Studio, id: string): { spent: boolean; words: string } | null {
  const { encounter } = stateOf(studio)
  if (!encounter || encounter.winner !== null) return null
  if (currentActor(encounter) !== id) return { spent: false, words: 'Not their turn: only sets that are not in use can be changed.' }
  const turn = encounter.turns[id]!
  const free = read(studio, (w) => Boolean(w.rule(id, 'draws-freely')))
  if (turn.arranged) {
    const { paid } = turn.arranged
    if (paid === 'none') return { spent: false, words: 'Changed, and it cost nothing.' }
    if (paid === 'over') return { spent: true, words: 'The full attack is over. More changes are free.' }
    return { spent: true, words: `The ${paid} action is spent. More changes are free.` }
  }
  if (free) return { spent: false, words: 'Changing costs nothing.' }
  if (turn.move < 1 && turn.standard < 1) return { spent: true, words: 'No action left: only sets that are not in use can be changed.' }
  return { spent: false, words: `Nothing spent yet. Changing what is in hand takes the ${turn.move >= 1 ? 'move' : 'standard'} action, once.` }
}
/** The sets as they were before the player began to change them, or null if there is nothing to go back to. */
export function wayBack(studio: Studio, id: string): { sets: HandSets; refunds: boolean } | null {
  const now = setsNow(studio, id)
  const other = (it: HandSets) => it.active !== now.active || it.list.some((set, i) => !sameSet(set, now.list[i] ?? {}))
  const possible = (sets: HandSets) => whyNot(stateOf(studio), arranging(id, sets), studio.session!.content) === null
  const { encounter } = stateOf(studio)
  const arranged = encounter?.turns[id]?.arranged
  if (arranged) {
    const sets = { list: arranged.sets, active: arranged.active }
    if (other(sets) && possible(sets)) return { sets, refunds: arranged.paid === 'move' || arranged.paid === 'standard' }
  }
  const first = studio.desk!.outset.get(id)
  if (!first || !other(first) || !possible(first)) return null
  // What has been settled in a fight stays: going back further would cost an action again.
  if (encounter && read(studio, (w) => changesHands(w, { actor: id, sets: first.list, active: first.active }))) return null
  return { sets: first, refunds: false }
}
export function resetSets(studio: Studio): void {
  const id = studio.desk!.selected!
  const back = wayBack(studio, id)
  if (!back) return
  const no = arrangeSets(studio, id, back.sets)
  if (no) studio.desk!.complain(`Not possible: ${no}.`)
}
