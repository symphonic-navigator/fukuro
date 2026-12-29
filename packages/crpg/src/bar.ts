// A row of the action bar: twelve places. A place is empty, holds one skill, or a group of them. Groups lie in no other group.
// What lies in the two rows by itself, and which groups fill themselves: bars.ts.
// Plain data that knows no screen and no button. Every function gives back a new bar, or null if it cannot be done. Recipe: docs/cookbook/change-the-action-bar.md.
import { z } from 'zod'
import { keyOf, ShortcutSchema, type Shortcut } from './kit.ts'

export const PLACES = 12
/** The most a group can hold. */
export const MOST = 12
/** So many lie above each other before the next column begins. */
export const COLUMN = 4

/** `last` is the one in front: what the player chose. `family`: the group fills itself, and may begin with a single skill. */
export const SkillGroupSchema = z.strictObject({ kind: z.literal('group'), of: z.array(ShortcutSchema).min(1).max(MOST), last: z.number().int().min(0), family: z.string().optional() })
  .refine((g) => g.last < g.of.length, 'nothing of the group is in front').refine((g) => g.of.length > 1 || g.family !== undefined, 'one alone is no group')
export type SkillGroup = z.infer<typeof SkillGroupSchema>
export type What = Shortcut | SkillGroup
export type Bar = (What | null)[]
export const BarSchema = z.array(z.union([ShortcutSchema, SkillGroupSchema]).nullable()).length(PLACES)
/** `i` is the place inside a group. */
export interface BarPlace { slot: number; i?: number | undefined }

const same = (a: Shortcut, b: Shortcut): boolean => keyOf(a) === keyOf(b)
export const isGroup = (it: What | null | undefined): it is SkillGroup => it?.kind === 'group'
/** A group of one is not opened: it waits for the next one that belongs into it, and until then it is that one skill. */
export const opens = (it: What | null | undefined): it is SkillGroup => isGroup(it) && it.of.length > 1
export const everything = (it: What | null | undefined): Shortcut[] => (!it ? [] : isGroup(it) ? it.of : [it])
/** What a place shows, and does first: in a group whatever the player chose. */
export const front = (it: What | null | undefined): Shortcut | null => (!it ? null : isGroup(it) ? it.of[it.last]! : it)
/** One alone is no group, and none is nothing. */
export function bundle(of: readonly Shortcut[], last?: Shortcut | null): What | null {
  const each = of.filter((it, i) => of.findIndex((o) => same(o, it)) === i)
  if (each.length < 2) return each[0] ?? null
  return { kind: 'group', of: each, last: Math.max(0, last ? each.findIndex((it) => same(it, last)) : 0) }
}
export const whatAt = (bar: Bar, { slot, i }: BarPlace): What | null => (i === undefined ? bar[slot] ?? null : everything(bar[slot])[i] ?? null)
const put = (bar: Bar, slot: number, what: What | null): Bar => bar.map((it, n) => (n === slot ? what : it))

/** Off the bar. A group that loses all but one is a single skill again, and one that has filled itself is from then on the player's own. */
export function offBar(bar: Bar, { slot, i }: BarPlace): Bar {
  const it = bar[slot]
  if (i === undefined || !isGroup(it)) return put(bar, slot, null)
  return put(bar, slot, bundle(it.of.filter((_, n) => n !== i), front(it)))
}
/** Lays something down. What lay there goes to where it came from. From the book there is no such place, so it comes back as `hand`. */
export function lay(bar: Bar, what: What, to: BarPlace, from: BarPlace | null): { bar: Bar; hand: What | null } | null {
  if (to.slot < 0 || to.slot >= bar.length) return null
  const there = bar[to.slot]
  if (to.i !== undefined && isGroup(there)) {
    // Inside a group: two of the same one change places, everything else joins at that place.
    if (from?.slot === to.slot && from.i !== undefined) {
      const of = [...there.of]
      const [a, b] = [of[from.i]!, of[to.i]]
      if (!b) return { bar, hand: null }
      of[to.i] = a
      of[from.i] = b
      return { bar: put(bar, to.slot, { ...there, of, last: of.indexOf(front(there)!) }), hand: null }
    }
    const next = join(bar, what, to, from)
    return next && { bar: next, hand: null }
  }
  if (from?.slot === to.slot) return { bar, hand: null }
  if (!from) return { bar: put(bar, to.slot, what), hand: there ?? null }
  if (from.i === undefined) return { bar: put(put(bar, from.slot, there ?? null), to.slot, what), hand: null }
  // Out of a group onto a full place: what lay there comes into the hand, it was not asked to join.
  return { bar: put(offBar(bar, from), to.slot, what), hand: there ?? null }
}
/** Puts it together with what lies there. Null: there is nothing, it is in there already, or it would be too much. */
export function join(bar: Bar, what: What, to: BarPlace, from: BarPlace | null): Bar | null {
  const there = bar[to.slot]
  if (!there || from?.slot === to.slot) return null
  const old = everything(there)
  const add = everything(what).filter((it) => !old.some((o) => same(o, it)))
  if (add.length === 0 || old.length + add.length > MOST) return null
  const at = to.i ?? old.length
  return put(from ? offBar(bar, from) : bar, to.slot, bundle([...old.slice(0, at), ...add, ...old.slice(at)], front(there)))
}
export function placeOf(bar: Bar, what: Shortcut): BarPlace | null {
  for (const [slot, it] of bar.entries()) {
    const i = everything(it).findIndex((o) => same(o, what))
    if (i >= 0) return isGroup(it) ? { slot, i } : { slot }
  }
  return null
}

// ---- walking ----

export type Way = 'up' | 'down' | 'left' | 'right'
/** From one place to the next inside a group. Null: out at the bottom. The same number: there is nothing that way. `flip`: the columns go to the left. */
export function stepIn(count: number, i: number, way: Way, flip = false): number | null {
  const [column, row] = [Math.floor(i / COLUMN), i % COLUMN]
  if (way === 'down') return row === 0 ? null : i - 1
  if (way === 'up') return row === COLUMN - 1 || i + 1 >= count ? i : i + 1
  const next = column + ((way === 'right') !== flip ? 1 : -1)
  return next < 0 || next * COLUMN >= count ? i : Math.min(next * COLUMN + row, count - 1)
}
/** The next place of the same row. In play the light goes over empty ones. At the end it begins again. */
export function stepOn(bar: Bar, slot: number, by: 1 | -1, empty: boolean): number {
  const row = Math.floor(slot / PLACES) * PLACES
  for (let n = 1; n <= PLACES; n++) {
    const next = row + ((slot - row + by * n + PLACES * 2) % PLACES)
    if (empty || bar[next]) return next
  }
  return slot
}
/** To the other one of two rows: straight up or down, or to whatever is closest there. */
export function across(bar: Bar, slot: number, empty: boolean): number {
  const goal = (slot + PLACES) % (PLACES * 2)
  const row = Math.floor(goal / PLACES) * PLACES
  const some = Array.from({ length: PLACES }, (_, i) => row + i).filter((i) => empty || bar[i]).sort((a, b) => Math.abs(a - goal) - Math.abs(b - goal))
  return some[0] ?? slot
}

// ---- bars from before ----

/** What goes together when somebody has to be put with others. */
const sortOf = ({ kind }: Shortcut): string => (kind === 'full-attack' ? 'attack' : kind === 'order' || kind === 'delay' ? 'tactic' : kind === 'spell' || kind === 'potion' || kind === 'device' || kind === 'action' || kind === 'attack' ? kind : 'maneuver')
/** Until 2026-12-28 a bar had twenty places and no groups: eight in a large row, twelve in a small one above it. */
const OldBarSchema = z.array(ShortcutSchema.nullable()).length(20)
const FIRST = 8
/** The large row stays where it was. The small one comes into the free places, and if there are too many, together with its own kind. */
function fromTwenty(old: (Shortcut | null)[]): Bar {
  const bar: Bar = [...old.slice(0, FIRST), null, null, null, null]
  const rest = old.slice(FIRST).filter((it) => it !== null)
  const free = bar.filter((it) => it === null).length
  let piles = rest.map((it) => [it])
  if (rest.length > free) {
    piles = [...Map.groupBy(rest, sortOf).values()]
    while (piles.length > free) piles = [...piles.slice(0, -2), piles.slice(-2).flat()]
  }
  for (const pile of piles) bar[bar.indexOf(null)] = bundle(pile)
  return bar
}
/** Reads one row that was kept somewhere, also from before there were groups. Null: it is none. */
export function readBar(raw: unknown): Bar | null {
  const now = BarSchema.safeParse(raw)
  if (now.success) return now.data
  const old = OldBarSchema.safeParse(raw)
  return old.success ? fromTwenty(old.data) : null
}
