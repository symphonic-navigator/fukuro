// The action bar: twelve places in one row. A place is empty, holds one skill, or a group of them. Groups lie in no other group.
// Plain data that knows no screen and no button. Every function gives back a new bar, or null if it cannot be done. Recipe: docs/cookbook/change-the-action-bar.md.
import { z } from 'zod'
import { keyOf, ShortcutSchema, type Ability, type Group as AbilityGroup, type Shortcut } from './kit.ts'

export const PLACES = 12
/** The most a group can hold. */
export const MOST = 12
/** So many lie above each other before the next column begins. */
export const COLUMN = 4

/** `last` is the one in front: what was used last. */
export const SkillGroupSchema = z.strictObject({ kind: z.literal('group'), of: z.array(ShortcutSchema).min(2).max(MOST), last: z.number().int().min(0) }).refine((g) => g.last < g.of.length, 'nothing of the group is in front')
export type SkillGroup = z.infer<typeof SkillGroupSchema>
export type What = Shortcut | SkillGroup
export type Bar = (What | null)[]
export const BarSchema = z.array(z.union([ShortcutSchema, SkillGroupSchema]).nullable()).length(PLACES)
/** `i` is the place inside a group. */
export interface BarPlace { slot: number; i?: number | undefined }

const same = (a: Shortcut, b: Shortcut): boolean => keyOf(a) === keyOf(b)
export const isGroup = (it: What | null | undefined): it is SkillGroup => it?.kind === 'group'
export const everything = (it: What | null | undefined): Shortcut[] => (!it ? [] : isGroup(it) ? it.of : [it])
/** What a place shows, and does first: in a group whatever was used last. */
export const front = (it: What | null | undefined): Shortcut | null => (!it ? null : isGroup(it) ? it.of[it.last]! : it)
/** One alone is no group, and none is nothing. */
export function bundle(of: readonly Shortcut[], last?: Shortcut | null): What | null {
  const each = of.filter((it, i) => of.findIndex((o) => same(o, it)) === i)
  if (each.length < 2) return each[0] ?? null
  return { kind: 'group', of: each, last: Math.max(0, last ? each.findIndex((it) => same(it, last)) : 0) }
}
export const whatAt = (bar: Bar, { slot, i }: BarPlace): What | null => (i === undefined ? bar[slot] ?? null : everything(bar[slot])[i] ?? null)
const put = (bar: Bar, slot: number, what: What | null): Bar => bar.map((it, n) => (n === slot ? what : it))

/** Off the bar. A group that loses all but one is a single skill again. */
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
      return { bar: put(bar, to.slot, bundle(of, front(there))), hand: null }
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
/** Remembers what was used, so that it lies in front next time. The same bar, if nothing changes. */
export function used(bar: Bar, what: Shortcut): Bar {
  const changed = bar.some((it) => isGroup(it) && !same(front(it)!, what) && it.of.some((o) => same(o, what)))
  return changed ? bar.map((it) => (isGroup(it) && it.of.some((o) => same(o, what)) ? bundle(it.of, what) : it)) : bar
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
/** The next place of the bar. In play the light goes over empty ones. At the end it begins again. */
export function stepOn(bar: Bar, slot: number, by: 1 | -1, empty: boolean): number {
  for (let n = 1; n <= PLACES; n++) {
    const next = (slot + by * n + PLACES * 2) % PLACES
    if (empty || bar[next]) return next
  }
  return slot
}
/** A shoulder button goes on by four. */
export function leap(bar: Bar, slot: number, by: 1 | -1, empty: boolean): number {
  const goal = ((Math.floor(slot / 4) + by + 3) % 3) * 4
  if (empty) return goal
  for (let n = 0; n < PLACES; n++) if (bar[(goal + n) % PLACES]) return (goal + n) % PLACES
  return slot
}

// ---- filling it ----

/** What goes together when somebody has to be put with others. */
const sortOf = ({ kind }: Shortcut): string => (kind === 'full-attack' ? 'attack' : kind === 'order' || kind === 'delay' ? 'tactic' : kind === 'spell' || kind === 'potion' || kind === 'device' || kind === 'action' || kind === 'attack' ? kind : 'maneuver')
/** Something new comes to the first free place. Without one it goes to its own kind, and if there is no room either, it stays in the book. */
export function takeIn(bar: Bar, what: Shortcut): Bar {
  const free = bar.indexOf(null)
  if (free >= 0) return put(bar, free, what)
  const own = bar.map((it, slot) => ({ it, slot })).filter(({ it }) => everything(it).length < MOST && everything(it).every((o) => sortOf(o) === sortOf(what))).sort((a, b) => Number(isGroup(b.it)) - Number(isGroup(a.it)))[0]
  return (own && join(bar, what, { slot: own.slot }, null)) ?? bar
}
/** What a hero needs often comes first: how they strike, then the strongest spells or how to get at the enemy, then what else is their own. The rest lies behind it, in groups. */
export function defaultBar(abilities: readonly Ability[]): Bar {
  const of = (...groups: AbilityGroup[]) => abilities.filter((a) => groups.includes(a.group))
  // The same spell in several books or levels is there once.
  const spells = [...of('spell')].sort((a, b) => b.spell!.level - a.spell!.level).filter((a, i, all) => all.findIndex((b) => b.action === a.action) === i)
  const [blow, ...attacks] = of('attack')
  const maneuvers = of('maneuver')
  const casts = spells.length > 0
  const isNear = (a: Ability) => !casts && (a.shortcut.kind === 'charge' || a.shortcut.kind === 'step')
  const own = [...of('ability'), ...of('stance')]
  const lie = (list: readonly Ability[]): What[] => {
    const whole: What[] = []
    for (let i = 0; i < list.length; i += MOST) whole.push(bundle(list.slice(i, i + MOST).map((a) => a.shortcut))!)
    return whole
  }
  const before: What[] = [...(blow ? [blow.shortcut] : []), ...spells.slice(0, 4).map((a) => a.shortcut), ...(casts ? [] : lie(attacks)), ...maneuvers.filter(isNear).map((a) => a.shortcut)]
  const behind: What[] = [...lie(spells.slice(4)), ...(casts ? lie(attacks) : []), ...lie(of('potion')), ...lie(of('device').filter((a) => (a.chance ?? 100) >= 100)), ...lie(maneuvers.filter((a) => !isNear(a))), ...lie(of('tactic'))]
  // One place stays free for whatever comes next.
  const room = Math.max(1, PLACES - 1 - before.length - behind.length)
  const alone = own.length <= room ? own.length : room - 1
  const all: What[] = [...before, ...own.slice(0, alone).map((a) => a.shortcut), ...lie(own.slice(alone)), ...behind]
  return Array.from({ length: PLACES }, (_, i) => all[i] ?? null)
}

// ---- bars from before ----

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
/** Reads a bar that was kept somewhere, also one from before there were groups. Null: it is none. */
export function readBar(raw: unknown): Bar | null {
  const now = BarSchema.safeParse(raw)
  if (now.success) return now.data
  const old = OldBarSchema.safeParse(raw)
  return old.success ? fromTwenty(old.data) : null
}
/** The bars of several people. What cannot be read is left out. */
export function readBars(raw: unknown): Record<string, Bar> {
  if (typeof raw !== 'object' || raw === null) return {}
  return Object.fromEntries(Object.entries(raw).flatMap(([id, it]) => { const bar = readBar(it); return bar ? [[id, bar]] : [] }))
}
