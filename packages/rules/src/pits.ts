// Pits: who falls in, who climbs out, and what happens to those inside when a pit closes. What a pit is like says its ground, with `deep`. docs/cookbook/dig-a-pit.md
import { fall } from './combat.ts'
import { groundsUnder, groundIndex, makerOf, memoryOf, movedOnGround, roundSince, stampOf, type Patch } from './ground.ts'
import type { Ground } from './schema.ts'
import type { Instance, Point } from './state.ts'
import { distanceOf, fits, gridDistance, hasLine, isAdjacent, keyOf, map as mapOf, fromKey, nearestFree, pits, squaresAt, squaresOf, sideOf, surface } from './space.ts'
import type { Active, World } from './world.ts'
import type { MoveKind } from './events.ts'

type Deep = NonNullable<Ground['deep']>
export type Pit = Patch & { deep: Deep }
/** Nobody falls less deep than this. */
const LEAST = 10

/** How deep it is once somebody has made it, whole steps of 5 feet. */
export function depthOnLaying(w: World, ground: Ground, state: Instance['state']): number {
  return Math.max(LEAST, Math.floor(valueIn(w, ground, { state } as Instance, ground.deep!.feet) / 5) * 5)
}
const valueIn = (w: World, ground: Ground, instance: Instance, expr: number | string): number =>
  w.value(expr, { feature: w.content.feature(ground.id), instance, bearer: '', owner: undefined as unknown as string, item: null, zone: null } satisfies Active)
export const depthOf = ({ instance }: Pick<Patch, 'instance'>): number => Number(instance.state['depth'] ?? LEAST)
/** The DC to get out of it, on whoever's skill it is. */
export const climbDc = (w: World, { ground, instance, deep }: Pit): number => valueIn(w, ground, instance, deep.climb.dc)
/** The DC of the Reflex save against falling in. 0: there is none. */
export const saveDc = (w: World, { ground, instance, deep }: Pit): number => valueIn(w, ground, instance, deep.save)
const asPit = (patch: Patch | undefined): Pit | null => (patch?.ground.deep ? { ...patch, deep: patch.ground.deep } : null)
const pitAt = (w: World, square: string): Pit | null => asPit(groundIndex(w).get(square)?.floor)
export const pitById = (w: World, zone: string): Pit | null => { const [square] = w.state.zones[zone]?.squares ?? []; return square === undefined ? null : pitAt(w, square) }

const downOf = (w: World, who: string): NonNullable<Point['down']> | undefined => w.state.encounter?.positions[who]?.down
/** The pit somebody is in, or null. */
export function pitOf(w: World, who: string): Pit | null {
  const down = downOf(w, who)
  return down ? pitById(w, down.in) : null
}
/** How far up its wall somebody has come, in feet. 0: they stand at the bottom, or are in no pit. */
export function climbedBy(w: World, who: string): number {
  const pit = pitOf(w, who)
  return pit ? Math.max(0, depthOf(pit) - downOf(w, who)!.feet) : 0
}
/** Feet that one move action takes them up: a quarter of their speed, or all of a speed of their own for climbing. */
export function climbSpeed(w: World, who: string): number {
  const own = Number(w.rule(who, 'climb-speed'))
  return own > 0 ? own : Math.max(0, w.stat(who, 'speed').total / 4)
}

function put(w: World, who: string, to: Point, kind: MoveKind): void {
  const { positions } = w.state.encounter!
  const from = positions[who]!
  positions[who] = to
  w.touch()
  w.log({ type: 'moved', who, from: { ...from }, to: { ...to }, kind })
}

// ---- in ----

/** The place at the bottom that is closest, or null: it is too narrow, or everything is taken. */
function bottom(w: World, who: string, pit: Pit): Point | null {
  const [m, side, own] = [mapOf(w), sideOf(w, who), squaresOf(w, who).map(surface)]
  const inside = new Set(pit.zone.squares)
  const taken = new Set(w.present().filter((id) => id !== who && !w.creature(id).dead && downOf(w, id)?.in === pit.zone.id).flatMap((id) => squaresOf(w, id).map(keyOf)))
  const free = pit.zone.squares.map(fromKey).filter((p) => squaresAt(m, p, side).every((s) => inside.has(keyOf(s)) && !taken.has(keyOf(s))))
  const far = (p: Point) => gridDistance(p.x - own[0]!.x, p.y - own[0]!.y)
  return free.sort((a, b) => far(a) - far(b) || a.y - b.y || a.x - b.x)[0] ?? null
}
/** The pit that gapes under somebody. Half of them has to be over it, and it has to be wide enough. */
export function pitUnder(w: World, who: string): Pit | null {
  if (Object.keys(w.state.zones).length === 0 || !w.state.encounter?.positions[who] || downOf(w, who)) return null
  const own = squaresOf(w, who)
  const found = own.map((p) => pitAt(w, keyOf(p))).filter((it) => it !== null)
  const pit = found.find((it) => found.filter((other) => other.zone.id === it.zone.id).length * 2 >= own.length)
  return pit && !w.rule(who, 'flies') && bottom(w, who, pit) ? pit : null
}
/** Down they go, without a save. Says whether they have fallen. */
export function fallIn(w: World, who: string): boolean {
  const pit = pitUnder(w, who)
  if (!pit) return false
  const { zone, ground, instance, deep } = pit
  const feet = depthOf(pit)
  put(w, who, { ...bottom(w, who, pit)!, down: { feet, in: zone.id } }, 'falls')
  if (w.creature(who).dead) return true
  fall(w, who, deep.soft ? feet - 10 : feet)
  if (w.state.creatures[who] && w.state.zones[zone.id]) w.emit('ground.fallen', { who, source: makerOf(w, instance), zone: zone.id, ground: ground.id, feet })
  return true
}
/** It opens under somebody: they jump to the edge, or fall in. */
export function openUnder(w: World, who: string): void {
  const pit = pitUnder(w, who)
  if (!pit) return
  const dc = saveDc(w, pit)
  if (dc > 0 && w.isUp(who) && !w.rule(who, 'helpless') && saves(w, who, pit, dc)) {
    const to = nearestFree(w, who, w.state.encounter!.positions[who]!)
    const open = pits(w)
    if (to && !squaresAt(mapOf(w), to, sideOf(w, who)).some((s) => open.has(keyOf(s)))) return put(w, who, to, 'jumps')
  }
  fallIn(w, who)
}
const saves = (w: World, who: string, { ground, instance }: Pit, dc: number): boolean => w.save(who, 'ref', dc, { source: makerOf(w, instance) ?? who, against: ground.name, tags: ['ground', 'pit'] })

/** How likely somebody fails that save, 0 to 1. */
export function fallChance(w: World, who: string, { instance }: Pit, dc: number): number {
  const { total } = w.stat(who, 'save.ref', { tags: ['ref', 'ground', 'pit'], target: makerOf(w, instance) ?? who })
  const [low, high] = [w.rule(who, 'natural-one-misses') ? 1 : 0, w.rule(who, 'natural-twenty-hits') ? 19 : 20]
  return Math.min(high, Math.max(low, dc - total - 1)) / 20
}
/** Pits with sloping edges beside a place where this one would stand, and the DC not to slide in. */
export function slopesAt(w: World, who: string, at?: Point): { pit: Pit; dc: number }[] {
  if (Object.keys(w.state.zones).length === 0 || !w.state.encounter?.positions[who] || (at ?? w.state.encounter.positions[who])!.down || w.rule(who, 'flies')) return []
  const m = mapOf(w)
  const own = squaresOf(w, who, at)
  const under = new Set(own.map(keyOf))
  return Object.keys(w.state.zones).flatMap((zone) => {
    const pit = pitById(w, zone)
    if (pit?.deep.edge === undefined || pit.zone.squares.some((k) => under.has(k))) return []
    const rim = pit.zone.squares.map(fromKey)
    const dc = saveDc(w, pit) - pit.deep.edge
    return dc > 0 && isAdjacent(m, own, rim) && hasLine(m, own, rim) ? [{ pit, dc }] : []
  })
}
/** The turn of somebody is over beside a pit. */
export function endAtEdge(w: World, who: string): void {
  if (w.creature(who).dead || !w.isUp(who)) return
  for (const { pit, dc } of slopesAt(w, who)) {
    const rim = pit.zone.squares.map(fromKey)
    const own = squaresOf(w, who)
    // Only somebody who fits slides in. They come over it first, and then it takes them.
    const to = rim.filter((p) => squaresAt(mapOf(w), p, sideOf(w, who)).every((s) => pit.zone.squares.includes(keyOf(s)))).sort((a, b) => distanceOf(mapOf(w), own, [a]) - distanceOf(mapOf(w), own, [b]))[0]
    if (!to || !bottom(w, who, pit) || saves(w, who, pit, dc)) continue
    const under = groundsUnder(w, who)
    const { positions } = w.state.encounter!
    const from = { ...positions[who]! }
    positions[who] = { ...to }
    w.touch()
    if (!pitUnder(w, who)) { positions[who] = from; w.touch(); continue }
    movedOnGround(w, who, under)
    return
  }
}

// ---- out ----

/** Once a round for whoever touches the wall. */
function touchWall(w: World, who: string): void {
  const pit = pitOf(w, who)
  if (!pit) return
  const memory = memoryOf(w, pit.instance, who)
  if (!roundSince(w, memory['$wall'])) return
  memory['$wall'] = stampOf(w)
  w.emit('ground.climbed', { who, source: makerOf(w, pit.instance), zone: pit.zone.id, ground: pit.ground.id })
}
/** Lets go of the wall. */
export function slipFrom(w: World, who: string): void {
  const [pit, height] = [pitOf(w, who), climbedBy(w, who)]
  if (!pit || height <= 0) return
  put(w, who, { ...w.state.encounter!.positions[who]!, down: { feet: depthOf(pit), in: pit.zone.id } }, 'slips')
  if (!w.creature(who).dead) fall(w, who, height)
}
/** One move action of climbing. Whoever has a speed for it needs no luck. */
export function climb(w: World, who: string): void {
  touchWall(w, who)
  const pit = pitOf(w, who)
  if (!pit || w.creature(who).dead) return
  if (!w.isUp(who) || !w.rule(who, 'can-act')) return slipFrom(w, who)
  const dc = climbDc(w, pit)
  const { success, total } = w.skillCheck(who, pit.deep.climb.skill, dc, { tags: ['climbing'], ...(Number(w.rule(who, 'climb-speed')) > 0 ? { ten: true } : {}) })
  if (!success) { if (total <= dc - 5) slipFrom(w, who); return }
  const feet = downOf(w, who)!.feet - climbSpeed(w, who)
  if (feet <= 0) return leavePit(w, who, 'climbs')
  put(w, who, { ...w.state.encounter!.positions[who]!, down: { feet, in: pit.zone.id } }, 'climbs')
}
/** Out of it, onto the closest square beside it. */
export function leavePit(w: World, who: string, kind: 'climbs' | 'lifted'): void {
  const to = nearestFree(w, who, w.state.encounter!.positions[who]!)
  if (!to) return
  const under = groundsUnder(w, who)
  put(w, who, to, kind)
  if (!w.creature(who).dead) movedOnGround(w, who, under)
}
/** Nobody is after them any more: there is time to help everybody out, and to fetch the fallen. */
export function allOut(w: World): void {
  const { positions } = w.state.encounter!
  for (const who of Object.keys(positions)) if (positions[who]!.down) leavePit(w, who, 'climbs')
}
/** Whoever is in a pit that is there no longer comes up with its bottom. */
export function liftOut(w: World): void {
  const { encounter } = w.state
  if (!encounter) return
  for (const who of Object.keys(encounter.positions)) {
    const at = encounter.positions[who]!
    if (!at.down || w.state.zones[at.down.in]?.squares.includes(keyOf(at))) continue
    const up = surface(at)
    put(w, who, w.creature(who).dead || fits(w, who, up) ? up : nearestFree(w, who, up) ?? up, 'lifted')
  }
}
/** Struck while they hang on the wall: they hold on with another check, or fall. */
export function holdOn(w: World, who: string): void {
  const pit = pitOf(w, who)
  if (!pit || climbedBy(w, who) <= 0) return
  if (!w.isUp(who) || !w.skillCheck(who, pit.deep.climb.skill, climbDc(w, pit), { tags: ['climbing'] }).success) slipFrom(w, who)
}
/** The turn of somebody begins: they may hang on the wall, or have nothing left that keeps them in the air. */
export function beginAtPit(w: World, who: string): void {
  if (climbedBy(w, who) <= 0) return
  touchWall(w, who)
  if (!w.creature(who).dead && (!w.isUp(who) || !w.rule(who, 'can-act'))) slipFrom(w, who)
}
