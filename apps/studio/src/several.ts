// Several things of a scene at once: which of them lie in a frame, and how they move, go and are put down together.
import type { Scene } from '@fukuro/crpg'
import { BLOCKS, forget, freeKey, isBlock, pointAt, type BlockKind } from './blocks.ts'

export type Picked = { kind: 'creature'; key: string } | { kind: 'wall' | 'prop' | 'secret' | 'spot' | 'music' | 'trigger' | 'territory' | BlockKind; index: number }
type Kind = Picked['kind']
type Listed = Exclude<Kind, 'creature'>
/** A thing on its way: whatever it is, it lies somewhere. */
export type Carried = { key?: string; at?: number[]; from?: number[]; to?: number[]; size?: number[]; turn?: number; shapes?: { at: number[] }[]; squares?: string[]; outline?: number[][]; points?: { at: number[]; height?: number }[]; height?: number; bottom?: number; top?: number; belongsTo?: string; sits?: { on: string; seat: number }; who?: string[]; post?: string[]; object?: string; through?: string; guards?: string; area?: { at?: number[]; squares?: string[] }; does?: { set?: string }[]; 'with-item'?: { does: { set?: string }[] } }
export interface Copied { kind: Kind; thing: Carried }
/** x, y and the height in feet. */
export type Spot = [number, number, number]

/** Stand on whole squares. */
const ON_SQUARES: Kind[] = ['creature', 'secret', 'spot', 'patrol', 'trap']
/** Know their own heights. */
const BUILT: Kind[] = ['hill', 'floor', 'stairs', 'link', 'music', 'trigger', 'territory']
/** Belong to people of their scene and stay there. */
export const STAYS: Kind[] = ['group', 'fight', 'patrol']
/** What only the map shows. */
const DRAWN: Kind[] = ['patrol', 'link', 'camp', 'place']
const FRAMED: Listed[] = ['wall', 'prop', 'object', 'secret', 'spot', 'hill', 'floor', 'stairs', 'camp', 'passage', 'place', 'trap', 'patrol', 'link']

export function listOf(scene: Scene, kind: Listed): unknown[] {
  if (isBlock(kind)) return scene[BLOCKS[kind]]
  return { wall: scene.walls, prop: scene.props, secret: scene.secrets, spot: scene.spots, music: scene['music-areas'], trigger: scene.triggers, territory: scene.territories }[kind]
}
export const thingOf = (scene: Scene, picked: Picked): Carried | undefined => (picked.kind === 'creature' ? scene.creatures.find((c) => c.key === picked.key) : listOf(scene, picked.kind)[picked.index]) as Carried | undefined
export const samePick = (a: Picked, b: Picked): boolean => a.kind === b.kind && (a.kind === 'creature' ? a.key === (b as typeof a).key : a.index === (b as typeof a).index)

/** The places of a thing as they are written in the scene, to be changed there. */
const placesOf = (it: Carried): number[][] => [it.at, it.area?.at, it.from, it.to, ...(it.points ?? []).map((p) => p.at), ...(it.shapes ?? []).map((s) => s.at), ...(it.outline ?? [])].filter((at) => at !== undefined)
/** Where all of it is: both ends of a wall, the corners of a floor. */
export function spotsOf(kind: Kind, it: Carried): Spot[] {
  // A hill stands on the ground, however high it is.
  const height = kind === 'hill' ? 0 : it.height ?? 0
  if (kind === 'patrol') return (it.points ?? []).map((p) => [...pointAt(p.at), p.height ?? 0])
  if (kind === 'stairs') return [[it.from![0]!, it.from![1]!, it.bottom ?? 0], [it.to![0]!, it.to![1]!, it.top ?? 0]]
  if (it.from && it.to) return [it.from, it.to].map(([x, y, h]) => [x!, y!, h ?? height])
  if (!it.at) return (it.squares ?? []).map((key): Spot => { const [x, y] = key.split(',').map(Number); return [x! + 0.5, y! + 0.5, height] })
  const [x, y] = kind === 'creature' || kind === 'secret' || kind === 'spot' ? [it.at[0]! + 0.5, it.at[1]! + 0.5] : (it.at as [number, number])
  if (kind !== 'hill' && kind !== 'floor' && kind !== 'place' && kind !== 'trap') return [[x, y, height]]
  const [w, d] = it.size ?? [1, 1]
  const angle = ((it.turn ?? 0) * Math.PI) / 180
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => {
    const [dx, dy] = [(i! * w!) / 2, (j! * d!) / 2]
    return [x + dx * Math.cos(angle) + dy * Math.sin(angle), y - dx * Math.sin(angle) + dy * Math.cos(angle), height]
  })
}
/** Everything that lies in a frame as a whole. `drawn`: also what only the map shows. */
export function within(scene: Scene, inside: (x: number, y: number, height: number) => boolean, drawn: boolean): Picked[] {
  const all = (kind: Kind, it: Carried) => { const spots = spotsOf(kind, it); return spots.length > 0 && spots.every((spot) => inside(...spot)) }
  return [
    ...scene.creatures.filter((c) => all('creature', c as Carried)).map((c): Picked => ({ kind: 'creature', key: c.key })),
    ...FRAMED.filter((kind) => drawn || !DRAWN.includes(kind)).flatMap((kind) => (listOf(scene, kind) as Carried[]).flatMap((it, index): Picked[] => (all(kind, it) ? [{ kind, index } as Picked] : []))),
  ]
}

/** How finely these can be moved together, so that everything stays where such things belong. */
const stepOf = (kinds: readonly Kind[]) => (kinds.some((kind) => ON_SQUARES.includes(kind)) ? 1 : kinds.some((kind) => ['wall', 'stairs', 'link', 'object', 'music', 'trigger', 'territory'].includes(kind)) ? 0.5 : 0.25)
/** The same way for all of them, and no farther than the scene goes. */
function shift(size: readonly number[], things: readonly Copied[], by: readonly [number, number]): void {
  const cells = things.flatMap(({ thing }) => [thing, thing.area]).flatMap((it) => (it?.squares ? [{ it, all: it.squares.map((key) => key.split(',').map(Number)) }] : []))
  // Marked squares stay squares.
  const step = cells.some(({ all }) => all.length > 0) ? 1 : stepOf(things.map((it) => it.kind))
  const way = by.map((wish, axis) => {
    let [least, most] = [-Infinity, Infinity]
    for (const { kind, thing } of things) for (const at of placesOf(thing)) {
      least = Math.max(least, -at[axis]!)
      most = Math.min(most, size[axis]! - (ON_SQUARES.includes(kind) ? 1 : 0) - at[axis]!)
    }
    for (const { all } of cells) for (const at of all) { least = Math.max(least, -at[axis]!); most = Math.min(most, size[axis]! - 1 - at[axis]!) }
    // What lies outside already may stay there.
    const held = Math.max(Math.min(least, 0), Math.min(Math.max(most, 0), Math.round(wish / step) * step))
    return Math.trunc(held / step) * step
  })
  for (const { thing } of things) for (const at of placesOf(thing)) { at[0]! += way[0]!; at[1]! += way[1]! }
  for (const { it, all } of cells) it.squares = all.map(([x, y, ...layer]) => [x! + way[0]!, y! + way[1]!, ...layer].join())
}
export const moveAll = (scene: Scene, picked: readonly Picked[], dx: number, dy: number): void => shift(scene.size, picked.map((it) => ({ kind: it.kind, thing: thingOf(scene, it)! })), [dx, dy])

export function removeAll(scene: Scene, picked: readonly Picked[]): void {
  const gone: string[] = []
  // From behind, so that the numbers of the others still fit. Rounds may go with their people, so people go last.
  const listed = picked.filter((it): it is Exclude<Picked, { kind: 'creature' }> => it.kind !== 'creature').sort((a, b) => b.index - a.index)
  for (const { kind, index } of listed) {
    const [thing] = listOf(scene, kind).splice(index, 1) as Carried[]
    if (kind === 'object' || kind === 'trap') gone.push(thing!.key!)
  }
  const people = new Set(picked.flatMap((it) => (it.kind === 'creature' ? [it.key] : [])))
  scene.creatures = scene.creatures.filter((c) => !people.has(c.key))
  for (const entry of scene.creatures) if (entry.belongsTo !== undefined && people.has(entry.belongsTo)) delete entry.belongsTo
  for (const key of [...gone, ...people]) forget(scene, key)
}

/** Puts copies down: around a square, or beside where they were. Gives back what was added. */
export function putDown(scene: Scene, copied: readonly Copied[], on: { x: number; y: number } | null, height: number): Picked[] {
  const things = structuredClone(copied) as Copied[]
  const firsts = things.flatMap(({ thing }) => [...placesOf(thing), ...(thing.squares ?? []).map((key) => key.split(',').map(Number))].slice(0, 1))
  if (firsts.length === 0) return []
  const middle = (axis: number) => { const all = firsts.map((at) => at[axis]!); return Math.floor((Math.min(...all) + Math.max(...all)) / 2) }
  shift(scene.size, things, on ? [on.x - middle(0), on.y - middle(1)] : [1, 1])
  // The lowest one comes to the floor somebody works on, and the others stay as far above it as they were.
  const standing = things.filter(({ kind }) => !BUILT.includes(kind)).map(({ thing }) => thing.height ?? 0)
  const lift = on && standing.length > 0 ? height - Math.min(...standing) : 0
  if (lift !== 0) for (const { kind, thing } of things) {
    if (kind === 'stairs') { thing.bottom! += lift; thing.top! += lift } else if (kind === 'link') { thing.from![2]! += lift; thing.to![2]! += lift } else if (kind !== 'music' && kind !== 'trigger' && kind !== 'territory' && kind !== 'hill') {
      const now = (thing.height ?? 0) + lift
      if (now === 0 && kind !== 'floor') delete thing.height
      else thing.height = now
    }
  }
  const [people, objects, seats] = [new Map<string, string>(), new Map<string, string>(), new Map<string, string>()]
  const made = things.map(({ kind, thing }): Picked => {
    const list = (kind === 'creature' ? scene.creatures : listOf(scene, kind)) as Carried[]
    if (thing.key !== undefined) {
      const among = kind === 'trap' ? [...scene.traps, ...scene.objects, ...scene.secrets] : kind === 'object' || kind === 'secret' ? [...list, ...scene.traps] : list
      const key = freeKey(thing.key.replace(/-\d+$/, ''), among)
      if (kind === 'creature') people.set(thing.key, key)
      if (kind === 'object' || kind === 'trap') objects.set(thing.key, key)
      if (kind === 'prop') seats.set(thing.key, key)
      thing.key = key
    }
    list.push(thing)
    return kind === 'creature' ? { kind, key: thing.key! } : { kind, index: list.length - 1 }
  })
  // What came along together belongs together there as well.
  const named = (names: Map<string, string>) => (key: string) => names.get(key) ?? key
  for (const { thing } of things) {
    if (thing.belongsTo !== undefined) thing.belongsTo = named(people)(thing.belongsTo)
    if (thing.belongsTo !== undefined && !scene.creatures.some((c) => c.key === thing.belongsTo)) delete thing.belongsTo
    if (thing.sits) thing.sits.on = named(seats)(thing.sits.on)
    if (thing.who) thing.who = thing.who.map(named(people))
    if (thing.post) thing.post = thing.post.map(named(people))
    if (thing.object !== undefined) thing.object = named(objects)(thing.object)
    if (thing.guards !== undefined) thing.guards = named(objects)(thing.guards)
    if (thing.through !== undefined) thing.through = named(objects)(thing.through)
    for (const deed of [...(thing.does ?? []), ...(thing['with-item']?.does ?? [])]) if (deed.set !== undefined) deed.set = named(objects)(deed.set)
  }
  return made
}
