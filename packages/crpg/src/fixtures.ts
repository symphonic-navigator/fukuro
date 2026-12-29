// Things of the scene in a fight, and places that are good for something: from the scene to what the rules and the minds know.
import { BROKEN, space, type BattleMap, type Content, type Fixture, type GameState, type Point } from '@fukuro/rules'
import type { PlaceSeen, Post } from '@fukuro/mind'
import { cutSquares, type Ground, type Location, type ObjectStates, type Squares } from '@fukuro/world'
import { locationIn } from './ground.ts'
import { nameOfObject, pulled, SETTINGS, type RunDeps } from './run.ts'
import type { ObjectState, Scene, SceneObject, ScenePlace } from './scene.ts'
import type { StoryWorld } from './story.ts'

const cuts = new WeakMap<Ground, Map<string, Squares>>()
/** The squares with the doors as they are. The last few are remembered: they are asked for again and again. */
export function squaresWith(ground: Ground, objects: ObjectStates): Squares {
  let known = cuts.get(ground)
  if (!known) cuts.set(ground, (known = new Map()))
  const key = JSON.stringify(Object.entries(objects).sort(([a], [b]) => (a < b ? -1 : 1)))
  const old = known.get(key)
  if (old) return old
  if (known.size >= 12) known.delete(known.keys().next().value!)
  const cut = cutSquares(ground, { objects })
  known.set(key, cut)
  return cut
}
/** The square somebody stands on who takes up so many of them. Large creatures are named after their first one. */
export function squareUnder(squareOf: Squares['squareOf'], at: Location, side: number): Point | null {
  const square = squareOf(at)
  if (!square || side <= 1) return square
  const corner = { x: Math.max(0, Math.round(at.x - side / 2)), y: Math.max(0, Math.round(at.y - side / 2)) }
  return { ...corner, layer: squareOf({ x: corner.x + 0.5, y: corner.y + 0.5, layer: at.layer })?.layer ?? square.layer }
}
const keysAt = (ground: Ground, squareOf: Squares['squareOf'], spots: readonly { at: [number, number]; height?: number | undefined }[]): string[] =>
  [...new Set(spots.flatMap((s) => { const at = squareOf(locationIn(ground, s)); return at ? [space.keyOf(at)] : [] }))]

/** Squares whose floor is gone in the second map, and how far it is down from there. */
function dropsBetween(before: BattleMap, after: BattleMap): Record<string, number> {
  if (before === after) return {}
  const lost = [...Object.keys(before.heights ?? {}), ...(after.holes ?? [])]
  return Object.fromEntries([...new Set(lost)].flatMap((key): [string, number][] => {
    const at = space.fromKey(key)
    if (!space.isOpen(before, at) || space.isOpen(after, at)) return []
    const height = space.heightOf(before, at)
    const below = space.floorsAt(after, at.x, at.y).map((p) => space.heightOf(after, p)).filter((h) => h < height - 1)
    return below.length > 0 ? [[key, height - Math.max(...below)]] : []
  }))
}
const hatches = (scene: Scene, keys: readonly string[]) => keys.some((key) => scene.objects.find((o) => o.key === key)?.kind === 'trapdoor')

/** Everything of the scene that can be used or broken in a fight. `sides`: those who fight, without the heroes. */
export function fixturesOf(world: StoryWorld, { scene, ground }: RunDeps, sides: readonly string[]): Record<string, Fixture> {
  const now = squaresWith(ground, world.objects)
  const all: Record<string, Fixture> = {}
  const add = (object: SceneObject, squares: string[], more: Partial<Fixture>, hidden: boolean | string | undefined) => {
    const secret = hidden === true || (typeof hidden === 'string' && (world.game.secrets[hidden]?.found ?? null) === null)
    if (squares.length > 0) all[object.key] = { name: nameOfObject(object), squares, state: world.objects[object.key] ?? object.state, use: null, breaks: null, sides: secret ? [...sides] : null, worth: {}, ...more }
  }
  const after = (changed: Record<string, ObjectState>) => (hatches(scene, Object.keys(changed)) ? dropsBetween(now.map, squaresWith(ground, { ...world.objects, ...changed }).map) : {})
  for (const object of scene.objects) {
    const { height } = object
    if (object.kind === 'door') {
      const [[ax, ay], [bx, by]] = [object.from, object.to]
      const long = Math.max(0.01, Math.hypot(bx - ax, by - ay))
      const [nx, ny] = [(-(by - ay) / long) * 0.45, ((bx - ax) / long) * 0.45]
      const count = Math.max(1, Math.round(long * 2))
      const spots = Array.from({ length: count }, (_, i) => (i + 0.5) / count)
        .flatMap((s) => [1, -1].map((side) => ({ at: [ax + (bx - ax) * s + nx * side, ay + (by - ay) * s + ny * side] as [number, number], height })))
      add(object, keysAt(ground, now.squareOf, spots), { use: { cost: 'move', next: { closed: 'open', open: 'closed' }, passage: 'open' } }, false)
    }
    if (object.kind === 'trapdoor') {
      const spots = Array.from({ length: Math.ceil(object.size[0]) * Math.ceil(object.size[1]) }, (_, i) => {
        const [w, d] = [Math.ceil(object.size[0]), Math.ceil(object.size[1])]
        const [x, y] = [((i % w) + 0.5 - w / 2), (Math.floor(i / w) + 0.5 - d / 2)]
        const turn = (object.turn * Math.PI) / 180
        return { at: [object.at[0] + x * Math.cos(turn) - y * Math.sin(turn), object.at[1] + x * Math.sin(turn) + y * Math.cos(turn)] as [number, number], height }
      })
      // An open hatch has no squares of its own any more; those of the closed one still say where it is.
      const shut = squaresWith(ground, { ...world.objects, [object.key]: 'closed' })
      add(object, keysAt(ground, shut.squareOf, spots), { use: { cost: 'move', next: { closed: 'open', open: 'closed' }, drops: { open: after({ [object.key]: 'open' }) } } }, false)
    }
    if (object.kind === 'lever' || object.kind === 'device') {
      const { action, target, cost, uses, worth } = object
      const at = target ? now.squareOf(locationIn(ground, { at: [target[0], target[1]], height: target[2] })) : null
      const drops = object.kind === 'lever' ? Object.fromEntries((['up', 'down'] as const).map((to) => [to, after(pulled(scene, object, to))])) : undefined
      const own = `${Math.floor(object.at[0])},${Math.floor(object.at[1])}`
      add(object, now.map.obstacles.includes(own) || now.map.walls.includes(own) ? [own] : keysAt(ground, now.squareOf, [{ at: object.at, height }]), {
        use: { cost: cost ?? (object.kind === 'lever' ? 'move' : 'standard'), ...(object.kind === 'lever' ? { next: { up: 'down', down: 'up' } } : {}), ...(action === undefined ? {} : { action }), ...(at ? { at } : {}), ...(uses === undefined ? {} : { uses: world.worn[object.key]?.uses ?? uses }), ...(drops ? { drops } : {}) },
        ...(worth === undefined ? {} : { worth: Object.fromEntries(sides.map((s) => [s, worth])) }),
        ...(object.kind === 'device' && object.breaks ? { breaks: wornBreaks(object, object.breaks, world) } : {}),
      }, object.hidden)
    }
    if (object.kind === 'barrel') add(object, blocked(object), { breaks: wornBreaks(object, object.breaks, world) }, object.hidden)
  }
  return all
}
type Breaks = Extract<SceneObject, { kind: 'barrel' }>['breaks']
const wornBreaks = (object: SceneObject, { action, ...rest }: Breaks, world: StoryWorld): NonNullable<Fixture['breaks']> => ({ ...rest, ...(action === undefined ? {} : { action }), hp: world.worn[object.key]?.hp ?? rest.hp })
/** Something in the way stands on its own square, although nobody else can. */
const blocked = (object: Extract<SceneObject, { kind: 'barrel' }>): string[] => [`${Math.floor(object.at[0])},${Math.floor(object.at[1])}`]

/** What the fight has done to the things of the scene. */
export function thingsAfter(world: StoryWorld, fought: GameState, { scene }: Pick<RunDeps, 'scene'>): { world: StoryWorld; changed: { object: string; state: ObjectState }[]; /** Traps that a lever has armed, disarmed or set off. */ traps: { trap: string; to: ObjectState }[] } {
  const { encounter } = fought
  if (!encounter) return { world, changed: [], traps: [] }
  const objects = { ...world.objects }
  const worn = { ...world.worn }
  const changed: { object: string; state: ObjectState }[] = []
  const traps: { trap: string; to: ObjectState }[] = []
  const set = (object: string, state: ObjectState) => {
    if (scene.traps.some((t) => t.key === object)) { traps.push({ trap: object, to: state }); return }
    if (objects[object] !== state) { objects[object] = state; changed.push({ object, state }) } }
  for (const object of scene.objects) {
    const thing = encounter.fixtures[object.key]
    if (!thing) continue
    const state = thing.state as ObjectState
    if (state !== world.objects[object.key]) {
      set(object.key, state)
      if (object.kind === 'lever') for (const [other, to] of Object.entries(pulled(scene, object, state))) set(other, to)
    }
    const left = { ...(thing.breaks && state !== BROKEN ? { hp: thing.breaks.hp } : {}), ...(thing.use?.uses === undefined ? {} : { uses: thing.use.uses }) }
    if (Object.keys(left).length > 0 && JSON.stringify(left) !== JSON.stringify(worn[object.key])) worn[object.key] = left
  }
  return changed.length === 0 && JSON.stringify(worn) === JSON.stringify(world.worn) ? { world, changed, traps } : { world: { ...world, objects, worn }, changed, traps }
}

// ---- places ----

const spots = new WeakMap<ScenePlace, WeakMap<Ground, string[]>>()
/** The squares of a place: those whose middle lies in it, at least the one it is on. */
export function squaresOfPlace(ground: Ground, objects: ObjectStates, place: ScenePlace): string[] {
  let mine = spots.get(place)
  if (!mine) spots.set(place, (mine = new WeakMap()))
  const old = mine.get(ground)
  if (old) return old
  const { squareOf } = squaresWith(ground, objects)
  const [w, d] = place.size
  const turn = (-place.turn * Math.PI) / 180
  const far = Math.ceil(Math.hypot(w, d) / 2)
  const inside: { at: [number, number]; height?: number | undefined }[] = [{ at: place.at, height: place.height }]
  const [cx, cy] = [Math.floor(place.at[0]), Math.floor(place.at[1])]
  for (let y = cy - far; y <= cy + far; y++) for (let x = cx - far; x <= cx + far; x++) {
    const [dx, dy] = [x + 0.5 - place.at[0], y + 0.5 - place.at[1]]
    if (Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn)) <= w / 2 && Math.abs(dx * Math.sin(turn) + dy * Math.cos(turn)) <= d / 2) inside.push({ at: [x + 0.5, y + 0.5], height: place.height })
  }
  const found = keysAt(ground, squareOf, inside.filter(({ at: [x, y] }) => { const at = ground.locate(x, y, place.height ?? 0); return at !== null && Math.abs(ground.heightAt(at) - (place.height ?? 0)) < 5 }))
  mine.set(ground, found)
  return found
}
export const meaningId = (means: string): string => (means.includes('.') ? means : `meaning.${means}`)
/** Keys of creatures, of groups, or "heroes". */
export function whoIs(scene: Pick<Scene, 'groups'>, ids: Readonly<Record<string, string>>, names: string | readonly string[], game?: GameState): string[] {
  return [names].flat().flatMap((name) => {
    if (name === 'heroes') return game?.party.filter((m) => m.as !== 'reserve').map((m) => m.creature) ?? []
    const group = scene.groups.find((g) => g.key === name)
    return (group?.members ?? [name]).flatMap((key) => ids[key] ?? [])
  })
}
const stands = (place: ScenePlace, game: GameState): boolean => place.object === undefined || (game.encounter?.fixtures[place.object]?.state ?? 'ready') !== BROKEN
/** The places somebody may use. Heroes only those that players see. */
export function placesFor({ scene, ground }: RunDeps, ids: Readonly<Record<string, string>>, objects: ObjectStates, game: GameState, id: string): PlaceSeen[] {
  const ours = game.creatures[id]?.side === 'heroes'
  return scene.places.filter((p) => stands(p, game) && (ours ? placeShown(p, game) : p.who === undefined || whoIs(scene, ids, p.who).includes(id)))
    .map((p) => ({ key: p.key, means: p.means.map(meaningId), squares: squaresOfPlace(ground, objects, p), room: p['room-for'] }))
}
export function postFor({ scene, ground }: RunDeps, ids: Readonly<Record<string, string>>, objects: ObjectStates, game: GameState, id: string): Post | null {
  const place = scene.places.find((p) => p.post.length > 0 && stands(p, game) && whoIs(scene, ids, p.post).includes(id))
  const squares = place ? squaresOfPlace(ground, objects, place) : []
  return squares.length > 0 ? { squares, reach: place!.reach } : null
}
/** How clearly the party sees places here. */
export const placesHow = ({ scene, settings }: Pick<RunDeps, 'scene' | 'settings'>): 'clear' | 'faint' | 'off' => scene['show-places'] ?? settings?.places ?? SETTINGS.places
/** What a place is good for, for whoever points at it. */
export const meaningWords = (place: ScenePlace, content: Content): string => place.means.map((m) => { const known = content.has(meaningId(m)) ? content.meaning(meaningId(m)) : undefined; return known?.name ?? m }).join(', ')
/** Whether players may know of it. */
export const placeShown = (place: ScenePlace, game: GameState): boolean => place.shown === 'open' || (place.shown === 'found' && place.secret !== undefined && (game.secrets[place.secret]?.found ?? null) !== null)
