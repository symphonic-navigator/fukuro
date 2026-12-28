// Changing movements. Everything gives a new library and leaves the old one as it was, so any step can be taken back.
import { CHANNELS, EXTRAS, PARTS, partOf, type Extra, type PartId } from './channels.ts'
import { basis, keysOf, usualOf, type Key, type Library, type Movement } from './movement.ts'

/** Closer than this to a key, that key is meant. */
export const NEAR = 0.05
/** The same moment. */
export const SAME = 0.012
const round = (n: number, by = 1000) => Math.round(n * by) / by + 0
const keyed = (all: Library, id: string, change: (own: Record<string, readonly Key[]>) => void): Library => {
  const own = { ...all[id]!.keys }
  change(own)
  return { ...all, [id]: { ...all[id]!, keys: own } }
}
/** In a loop the end is the beginning. `led`: which of both was changed. */
function closed(keys: Key[], seconds: number, loop: boolean, led: 'first' | 'last'): Key[] {
  if (!loop || keys.length < 2 || keys[0]![0] > 0.001) return keys
  const last = keys.at(-1)!
  if (last[0] < seconds - 0.002) return [...keys, [seconds, keys[0]![1]]]
  return led === 'last' ? [[0, last[1]], ...keys.slice(1)] : [...keys.slice(0, -1), [last[0], keys[0]![1]]]
}
/** Sets a number at a moment. On a recording, a first correction holds from start to end, until somebody sets a `key`. */
export function put(all: Library, id: string, channel: string, at: number, value: number, key = false): Library {
  const { seconds, loop, recording } = basis(all, id)
  const now = keysOf(all, id, channel)
  const [t, v] = [round(at), round(value)]
  const recorded = recording !== undefined
  if (recorded && !key && (now?.length ?? 0) < 2) return keyed(all, id, (own) => { own[channel] = [[0, v]] })
  const keys: Key[] = [...(now ?? [[0, usualOf(recorded, channel)]])]
  const far = keys.map(([when]) => Math.abs(when - t))
  let hit = far.indexOf(Math.min(...far))
  if (far[hit]! < NEAR) keys[hit] = [keys[hit]![0], v]
  else { keys.push([t, v]); keys.sort((a, b) => a[0] - b[0]); hit = keys.findIndex(([when]) => when === t) }
  return keyed(all, id, (own) => { own[channel] = closed(keys, seconds, loop, hit === keys.length - 1 && hit > 0 ? 'last' : 'first') })
}
/** The channels of a part that have a key at this moment. */
export const keyedAt = (all: Library, id: string, part: PartId, at: number): string[] =>
  partOf(part)!.channels.map((it) => it.key).filter((channel) => keysOf(all, id, channel)?.some(([when]) => Math.abs(when - at) < SAME))
/** The moments of all keys of a part. Numbers that never change have none, unless they belong to this movement. */
export function momentsOf(all: Library, id: string, part: PartId): number[] {
  const found = partOf(part)!.channels.flatMap(({ key }) => {
    const keys = keysOf(all, id, key) ?? []
    return keys.length > 1 || all[id]!.keys[key] ? keys.map(([at]) => round(at, 100)) : []
  })
  return [...new Set(found)].sort((a, b) => a - b)
}
export function dropKeys(all: Library, id: string, part: PartId, at: number): Library {
  const recorded = basis(all, id).recording !== undefined
  return keyed(all, id, (own) => {
    for (const channel of keyedAt(all, id, part, at)) {
      const keys = keysOf(all, id, channel)!
      if (keys.length > 1) own[channel] = keys.filter(([when]) => Math.abs(when - at) >= SAME)
      else if (recorded) delete own[channel]
    }
  })
}
/** Moves the keys of some channels from one moment to another. They stay between their neighbors, and the first and the last stay where they are. Says where they went. */
export function shiftKeys(all: Library, id: string, channels: readonly string[], from: number, to: number): { all: Library; at: number } {
  const { seconds } = basis(all, id)
  if (from < 0.01 || from > seconds - 0.01) return { all, at: from }
  const room = 0.04
  let at = Math.min(seconds - room, Math.max(room, to))
  const lists = channels.flatMap((channel) => {
    const keys = keysOf(all, id, channel) ?? []
    const i = keys.findIndex(([when]) => Math.abs(when - from) < SAME)
    return i < 0 ? [] : [{ channel, keys, i }]
  })
  for (const { keys, i } of lists) at = Math.min((keys[i + 1]?.[0] ?? seconds + room) - room, Math.max((keys[i - 1]?.[0] ?? -room) + room, at))
  at = round(at)
  return { at, all: keyed(all, id, (own) => { for (const { channel, keys, i } of lists) own[channel] = keys.map((key, k) => (k === i ? [at, key[1]] : key)) }) }
}
/** One number for the whole movement, as it is at this moment. On a recording: no correction any more. */
export function flatten(all: Library, id: string, part: PartId, value: (channel: string) => number): Library {
  const recorded = basis(all, id).recording !== undefined
  return keyed(all, id, (own) => { for (const { key } of partOf(part)!.channels) if (recorded) delete own[key]; else own[key] = [[0, round(value(key))]] })
}
/** A copy does again what its original does. */
export const followAgain = (all: Library, id: string, part: PartId): Library => keyed(all, id, (own) => { for (const { key } of partOf(part)!.channels) delete own[key] })

/** How much later than the hips a part arrives. Nothing alive moves in one block. */
const LATE: Partial<Record<PartId, number>> = { chest: 0.35, 'right-hand': 0.6, 'left-hand': 0.65, head: 0.75 }
/** Lets chest, hands and head arrive later (softer) or earlier (stiffer) than now, by up to `by` seconds. The first and the last key stay. */
export const soften = (all: Library, id: string, by: number): Library => keyed(all, id, (own) => {
  for (const { id: part, channels } of PARTS) for (const { key } of LATE[part] ? channels : []) {
    if (!own[key]) continue
    const keys = own[key].map(([at, value]): [number, number] => [at, value])
    const go = (i: number) => { keys[i]![0] = round(Math.min(keys[i + 1]![0] - 0.02, Math.max(keys[i - 1]![0] + 0.02, keys[i]![0] + by * LATE[part]!))) }
    if (by > 0) for (let i = keys.length - 2; i > 0; i--) go(i)
    else for (let i = 1; i < keys.length - 1; i++) go(i)
    own[key] = keys
  }
})
/** Everybody that follows this one, near or far. */
export function followersOf(all: Library, id: string): string[] {
  const found = [id]
  for (const it of found) for (const [other, { follows }] of Object.entries(all)) if (follows === it && !found.includes(other)) found.push(other)
  return found.slice(1)
}
/** Another length. Whoever follows is stretched along. */
export function stretch(all: Library, id: string, seconds: number): Library {
  const by = seconds / all[id]!.seconds
  const longer = (it: Movement): Movement => ({
    ...it, seconds: round(seconds),
    keys: Object.fromEntries(Object.entries(it.keys).map(([channel, keys]) => [channel, keys.map(([at, value]): Key => [round(at * by), value])])),
    marks: it.marks.map((mark) => ({ ...mark, at: round(mark.at * by) })), notes: it.notes.map((note) => ({ ...note, at: round(note.at * by) })),
  })
  return { ...all, ...Object.fromEntries([id, ...followersOf(all, id)].map((it) => [it, longer(all[it]!)])) }
}
/** The name of a file for a name. */
export function idFor(all: Library, name: string): string {
  const plain = name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'movement'
  const base = RESERVED.has(plain) ? `${plain}-2` : plain
  let id = base
  for (let i = 2; all[id]; i++) id = `${base}-${i}`
  return id
}
/** Files in the folder that are no movements. */
export const RESERVED: ReadonlySet<string> = new Set(['uses'])
/** The same movement with all it takes from others, on its own. */
export function alone(all: Library, id: string): Movement {
  const { follows: _, ...own } = all[id]!
  const keys = Object.fromEntries([...CHANNELS.keys()].flatMap((channel) => { const found = keysOf(all, id, channel); return found ? [[channel, found]] : [] }))
  return { ...own, ...basis(all, id), keys }
}
/** A copy that follows its original, or stands on its own. For a part the original knows nothing about it brings a first idea, so that there is something to correct. */
export function duplicate(all: Library, id: string, { name, follows, needs = [] }: { name: string; follows: boolean; needs?: readonly Extra[] }): { all: Library; id: string } {
  const { seconds, loop } = basis(all, id)
  const wave = (...values: number[]): Key[] => values.map((value, i) => [round((seconds * i) / (values.length - 1)), value])
  const ideas: Record<Extra, Record<string, Key[]>> = {
    tail: { 'tail.swing': wave(20, 0, -20, 0, 20), 'tail.lift': wave(0.4, 0.55, 0.4, 0.55, 0.4), 'tail.curl': [[0, 0.5]] },
    wings: { 'wings.beats': [[0, 2.2]], 'wings.reach': wave(0.16, 0.3, 0.16) },
  }
  const news = Object.assign({}, ...EXTRAS.filter((it) => needs.includes(it) && !partOf(it)!.channels.some(({ key }) => keysOf(all, id, key))).map((it) => ideas[it])) as Record<string, Key[]>
  const base: Omit<Movement, 'name'> = follows ? { follows: id, seconds, loop, marks: [], keys: {}, needs: [], notes: [] } : alone(all, id)
  const made = idFor(all, name)
  return { id: made, all: { ...all, [made]: { ...base, name, needs: EXTRAS.filter((it) => needs.includes(it) || base.needs.includes(it)), keys: { ...base.keys, ...news }, notes: [] } } }
}
/** Takes a movement away. Whoever followed it keeps what they had from it. */
export function drop(all: Library, id: string): Library {
  const rest = Object.fromEntries(Object.entries(all).map(([key, it]) => [key, it.follows === id ? alone(all, key) : it]))
  delete rest[id]
  return rest
}
