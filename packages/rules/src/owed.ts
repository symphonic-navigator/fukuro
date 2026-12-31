// What a thing lends belongs to the thing: a belt that helps once a day helps once a day, whoever wears it. So its uses go along with it when it changes hands.
// While somebody wears it, everything counts with them. When it comes off, it takes along what was used of it; the next one begins with that.
import { bookState, spellbooks } from './build.ts'
import { slotsNeeded } from './prepare.ts'
import type { ItemState } from './state.ts'
import type { World } from './world.ts'

/** One count of somebody that lasts until the next night. `name`: what it is called on the thing, `key`: whose it is, as one person can have slots in several books. */
interface Tally { name: string; key: string; most: number; used: number; add(n: number): void }

function talliesOf(w: World, id: string): Tally[] {
  const creature = w.creature(id)
  const names = new Map<string, boolean>()
  // What comes back sooner, or begins empty, is nothing a thing has to remember.
  for (const { feature } of w.actives(id)) for (const [name, it] of Object.entries(feature.resources)) names.set(name, (names.get(name) ?? true) && it.per === 'rest' && !it.empty)
  const uses = [...names].filter(([, lasts]) => lasts).map(([name]): Tally => ({
    name, key: name, most: Math.max(0, w.stat(id, `resource.${name}`).total), used: creature.resources[name] ?? 0,
    add: (n) => { const now = Math.max(0, (creature.resources[name] ?? 0) + n); if (now > 0) creature.resources[name] = now; else delete creature.resources[name] },
  }))
  const slots = spellbooks(w, id).flatMap((book) => {
    const known = creature.spellbooks[book.id]
    return book.slots.flatMap((most, level): Tally[] => (level === 0 ? [] : [{
      name: `slots.${level}`, key: `slots.${level} ${book.id}`, most,
      used: (known?.spent[level] ?? 0) + (known?.prepared ?? []).reduce((sum, p) => sum + (p.level === level && p.used ? slotsNeeded(w, id, book, p.spell) : 0), 0),
      add: (n) => { const state = bookState(creature, book.id); while (state.spent.length <= level) state.spent.push(0); state.spent[level] = Math.max(0, state.spent[level]! + n) },
    }]))
  })
  return [...uses, ...slots]
}
const over = (used: number, most: number): number => Math.max(0, used - most)

/** Puts a thing somewhere else, with what was used of it. Everything that may be worn goes this way. */
export function moveItem(w: World, id: string, where: ItemState['where']): void {
  const item = w.itemState(id)
  const from = item.where.at === 'worn' && w.state.creatures[item.where.creature] ? item.where.creature : null
  const to = where.at === 'worn' ? where.creature : null
  if (from === to) {
    item.where = where
    return w.touch()
  }
  const wore = from === null ? [] : talliesOf(w, from)
  const had = to !== null && item.owed ? new Map(talliesOf(w, to).map((t) => [t.key, t.most])) : null
  item.where = where
  w.touch()
  if (from !== null) comesOff(item, wore, new Map(talliesOf(w, from).map((t) => [t.key, t.most])))
  if (to !== null && had) goesOn(item, talliesOf(w, to), had)
  w.touch()
}
function comesOff(item: ItemState, wore: readonly Tally[], left: ReadonlyMap<string, number>): void {
  const owed = { ...item.owed }
  const lent = new Map<string, { gave: number; more: number }>()
  for (const { name, key, most, used, add } of wore) {
    // First what it came with, then what is more than they have without it.
    const came = Math.min(used, item.counted?.[key] ?? 0)
    const without = left.get(key) ?? 0
    const more = Math.max(0, over(used - came, without) - over(used - came, most))
    // A used spell that was prepared stays in its slot, for tomorrow.
    if (came + more > 0) add(-came - more)
    const all = lent.get(name) ?? { gave: 0, more: 0 }
    lent.set(name, { gave: all.gave + Math.max(0, most - without), more: all.more + more })
  }
  for (const [name, { gave, more }] of lent) {
    const was = owed[name] ?? 0
    const now = Math.min(Math.max(gave, was), was + more)
    if (now > 0) owed[name] = now
  }
  delete item.counted
  if (Object.keys(owed).length > 0) item.owed = owed
}
function goesOn(item: ItemState, wears: readonly Tally[], had: ReadonlyMap<string, number>): void {
  const rest = { ...item.owed }
  const counted: Record<string, number> = {}
  for (const { name, key, most, add } of wears) {
    const n = Math.min(rest[name] ?? 0, Math.max(0, most - (had.get(key) ?? 0)))
    if (n === 0) continue
    rest[name]! -= n
    counted[key] = n
    add(n)
  }
  if (Object.keys(counted).length > 0) item.counted = counted
}
/** After a night: `worth` says how many of so many come back. What somebody wears who got nothing back stays as it is. */
export function forgive(w: World, rested: (creature: string) => boolean, worth: (n: number) => number): void {
  const less = (all: Record<string, number>) => Object.fromEntries(Object.entries(all).map(([name, n]): [string, number] => [name, n - worth(n)]).filter(([, n]) => n > 0))
  for (const item of Object.values(w.state.items)) {
    if (!item.owed || (item.where.at === 'worn' && !rested(item.where.creature))) continue
    const [owed, counted] = [less(item.owed), less(item.counted ?? {})]
    delete item.owed
    delete item.counted
    if (Object.keys(owed).length > 0) item.owed = owed
    if (Object.keys(counted).length > 0) item.counted = counted
  }
  w.touch()
}
