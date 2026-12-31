// What the party has seen of a scene, for the player's map. It never hands out what they do not know.
import { isGround, space } from '@fukuro/rules'
import { findWay, lightAt, sees, squareKey, WALKER, type Ground, type Location, type ObjectStates, type Way } from '@fukuro/world'
import { storeyAt, storeysOf } from './atlas.ts'
import { placeShown, squaresWith } from './fixtures.ts'
import { isHidden, lightOf, settingsOf } from './meet.ts'
import { isOurs } from './sides.ts'
import { trapShown } from './traps.ts'
import { marching, nameOfObject, type Draft, type RunDeps } from './run.ts'
import { groupsOf } from './march.ts'
import type { StoryWorld } from './story.ts'
import { passageShown } from './elsewhere.ts'

/** Layer of the ground → one hexadecimal digit for every four squares, row by row. */
export type Explored = Record<string, string>
const bit = (width: number, x: number, y: number) => { const at = y * width + x; return [at >> 2, 1 << (at & 3)] as const }
export function isExplored(explored: Explored | null, width: number, x: number, y: number, layer: number): boolean {
  const [digit, mask] = bit(width, x, y)
  return (parseInt(explored?.[layer]?.[digit] ?? '0', 16) & mask) !== 0
}
/** The leader, whoever goes first of the others, and heroes on their own look around where they have come to. */
export function explore(draft: Draft): void {
  const { world, deps, before } = draft
  const { ground, scene: { size: [width, height] }, content } = deps
  const lead = marching(world, content)
  const { main, lone } = groupsOf(world, content)
  const first = new Set([lead[0], main?.head, ...lone.map((group) => group.head)])
  const eyes = lead.filter((id) => first.has(id)).filter((id) => {
    const [was, is] = [before[id], world.places[id]!]
    return !world.explored || !was || Math.floor(was.x) !== Math.floor(is.x) || Math.floor(was.y) !== Math.floor(is.y) || was.layer !== is.layer
  })
  spotGrounds(draft, lead.filter((id) => first.has(id)))
  const opened = draft.events.slice(draft.looked).some((e) => e.type === 'object')
  draft.looked = draft.events.length
  const looking = opened ? [...new Set([...lead.slice(0, 1), ...eyes])] : eyes
  if (looking.length === 0) return
  const layers = new Map<string, number[]>()
  const now = { objects: world.objects }
  const lighting = lightOf(world, deps)
  const reach = settingsOf(deps).sight / 5
  const { spots } = squaresWith(ground, world.objects)
  let any = false
  for (const id of looking) {
    const eye = world.places[id]!
    const [x0, y0, x1, y1] = [Math.max(0, Math.floor(eye.x - reach)), Math.max(0, Math.floor(eye.y - reach)), Math.min(width - 1, Math.floor(eye.x + reach)), Math.min(height - 1, Math.floor(eye.y + reach))]
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let layer = 0; layer < Math.max(1, ground.layerCount); layer++) {
      if (isExplored(world.explored, width, x, y, layer)) continue
      const at = spots.get(squareKey(x, y, layer))
      if (!at) continue
      const far = Math.hypot(at.x - eye.x, at.y - eye.y)
      if (far > reach || sees(ground, eye, at, now) === 'blocked') continue
      // In the dark one knows only what one could touch.
      if (far > 2 && lightAt(ground, at, lighting, now) === 'dark') continue
      const digits = layers.get(String(layer)) ?? Array.from({ length: Math.ceil((width * height) / 4) }, (_, i) => parseInt(world.explored?.[layer]?.[i] ?? '0', 16))
      const [digit, mask] = bit(width, x, y)
      digits[digit] = digits[digit]! | mask
      layers.set(String(layer), digits)
      any = true
    }
  }
  if (any || !world.explored) world.explored = { ...world.explored, ...Object.fromEntries([...layers].map(([layer, digits]) => [layer, digits.map((d) => d.toString(16)).join('')])) }
}

/** The same eyes note down which kinds of ground there are: rules/ground.ts does it in a fight. */
function spotGrounds({ world, deps }: Draft, eyes: readonly string[]): void {
  const { zones, instances, groundsMet } = world.game
  const fresh = Object.values(zones).flatMap(({ id, squares }) => { const it = instances[`${id}/effect`]; return it && isGround(it) && !groundsMet.includes(it.feature) ? [{ kind: it.feature, squares }] : [] })
  if (fresh.length === 0) return
  const { ground } = deps
  const now = { objects: world.objects }
  let lighting: ReturnType<typeof lightOf> | null = null
  const reach = settingsOf(deps).sight / 5
  const { spots } = squaresWith(ground, world.objects)
  const seen = (key: string) => {
    const at = spots.get(key)
    return at !== undefined && eyes.some((id) => {
      const eye = world.places[id]!
      const far = Math.hypot(at.x - eye.x, at.y - eye.y)
      return far <= reach && sees(ground, eye, at, now) !== 'blocked' && (far <= 2 || lightAt(ground, at, (lighting ??= lightOf(world, deps)), now) !== 'dark')
    })
  }
  const met = [...new Set(fresh.filter((it) => it.squares.some(seen)).map((it) => it.kind))]
  if (met.length > 0) world.game = { ...world.game, groundsMet: [...groundsMet, ...met] }
}

// ---- how the land lies ----

const lands = new WeakMap<Ground, { key: string; known: Set<string> }[]>()
/** Every square somebody could walk to from here if all doors were open. A room nobody has found a way into is not among them. */
function landAround(ground: Ground, objects: ObjectStates, doors: readonly string[], from: Location): ReadonlySet<string> {
  const states = { ...objects, ...Object.fromEntries(doors.map((key) => [key, 'open'])) }
  const { map, squareOf } = squaresWith(ground, states)
  const start = squareOf(from)
  if (!start) return new Set()
  const key = JSON.stringify(Object.entries(states).sort(([a], [b]) => (a < b ? -1 : 1)))
  const old = lands.get(ground) ?? []
  const found = old.find((it) => it.key === key && it.known.has(space.keyOf(start)))
  if (found) return found.known
  const links = new Map<string, string[]>()
  for (const { from: a, to: b, oneWay } of map.links ?? []) for (const [x, y] of oneWay ? [[a, b]] : [[a, b], [b, a]]) links.set(x!, [...(links.get(x!) ?? []), y!])
  // A Set hands out what is added while it is read.
  const known = new Set([space.keyOf(start)])
  const usable = (m: typeof map, p: Parameters<typeof space.isOpen>[1]) => space.isOpen(m, p) || space.isTight(m, p)
  for (const here of known) {
    const at = space.fromKey(here)
    for (const [dx, dy] of space.NEIGHBOURS.slice(0, 4)) { const next = space.stepFrom(map, at, dx, dy, usable); if (next) known.add(space.keyOf(next)) }
    for (const next of links.get(here) ?? []) known.add(next)
  }
  lands.set(ground, [{ key, known }, ...old].slice(0, 4))
  return known
}

export interface MapSpot { kind: 'hero' | 'person' | 'object' | 'camp' | 'place' | 'secret' | 'pile' | 'story' | 'passage' | 'landmark'; key: string; name: string; at: Location; /** Of a landmark: its symbol. */ sign?: string }
export interface PlayerMap {
  size: [number, number]
  floors: { name: string; height: number; /** `wall`: something one cannot walk through, next to what is known. `seen`: the party has been close enough to look. */ squares: { x: number; y: number; layer: number; kind: 'floor' | 'wall'; seen: boolean }[]; spots: MapSpot[]; /** Where one can stand, and the party knows nothing of it. A picture of the scene has to be covered there. */ hidden: { x: number; y: number }[] }[]
  /** Index of the floor the leader is on. */
  here: number
}
/** Everything for drawing the player's map. Only what the party has seen or found is in it, and how the land lies, if the scene tells that from the beginning. */
export function playerMap(world: StoryWorld, deps: RunDeps): PlayerMap {
  const { scene, ground, content } = deps
  const [width, height] = scene.size
  const storeys = storeysOf(scene)
  const { map, spots } = squaresWith(ground, world.objects)
  const leader = world.places[marching(world, content)[0] ?? '']
  const land = scene.map === 'known' && leader ? landAround(ground, world.objects, scene.objects.filter((o) => o.kind === 'door').map((o) => o.key), leader) : null
  const seenAt = (x: number, y: number, layer: number) => x >= 0 && y >= 0 && x < width && y < height && isExplored(world.explored, width, x, y, layer)
  const floors: PlayerMap['floors'] = storeys.map(({ name, height: up }) => ({ name, height: up, squares: [], spots: [], hidden: [] }))
  const floorOf = (at: Location) => floors[storeyAt(storeys, ground.heightAt(at))]!
  /** Square → has somebody seen it? */
  const known = new Map<string, boolean>()
  for (const [key, at] of spots) {
    const [x, y] = [Math.floor(at.x), Math.floor(at.y)]
    const seen = seenAt(x, y, at.layer)
    if (!seen && !land?.has(key)) { floorOf(at).hidden.push({ x, y }); continue }
    known.set(key, seen)
    floorOf(at).squares.push({ x, y, layer: at.layer, kind: 'floor', seen })
  }
  const beside = (x: number, y: number, layer: number) => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => known.get(squareKey(x + dx, y + dy, layer))))
  const solid = new Set([...map.walls, ...map.obstacles])
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!solid.has(squareKey(x, y))) continue
    const near = beside(x, y, 0)
    if (near.some((it) => it !== undefined)) floors[0]!.squares.push({ x, y, layer: 0, kind: 'wall', seen: near.includes(true) })
  }
  const near = (at: readonly [number, number], up = 0): Location => ground.locate(at[0], at[1], up) ?? { x: at[0], y: at[1], layer: 0 }
  /** Things stand in walls and on squares nobody can stand on: it is enough to know what is beside them. `far`: it is enough to know that there is something. */
  const put = (kind: MapSpot['kind'], key: string, name: string, at: Location, far = false, sign?: string) => {
    const [x, y] = [Math.floor(at.x), Math.floor(at.y)]
    const about = beside(x, y, at.layer)
    if (about.includes(true) || (far && land && (kind === 'landmark' || about.some((it) => it !== undefined)))) floorOf(at).spots.push({ kind, key, name, at, ...(sign === undefined ? {} : { sign }) })
  }
  const middle = ([x, y]: readonly [number, number]) => [Math.floor(x) + 0.5, Math.floor(y) + 0.5] as const
  for (const l of scene.landmarks) put('landmark', l.key, l.name, near(l.at, l.height), true, l.sign)
  for (const o of scene.objects) {
    const [secret] = ['hidden' in o ? o.hidden : undefined]
    if (world.objects[o.key] === 'gone' || secret === true || (typeof secret === 'string' && (world.game.secrets[secret]?.found ?? null) === null)) continue
    put('object', o.key, nameOfObject(o), near(o.kind === 'door' ? [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2] : o.at, o.height))
  }
  for (const c of scene.camps) put('camp', c.key, c.name, near(c.at, c.height), true)
  for (const p of scene.places) if (p.name !== undefined && placeShown(p, world.game)) put('place', p.key, p.name, near(p.at, p.height))
  for (const s of scene.secrets) if ((world.game.secrets[s.key]?.found ?? null) !== null) put('secret', s.key, s.name, near(middle(s.at), s.height))
  for (const zone of Object.values(world.game.zones)) {
    const at = zone.trap?.is === 'armed' && trapShown(world.game, zone) ? spots.get(zone.squares[Math.floor((zone.squares.length - 1) / 2)] ?? '') : undefined
    if (at) put('secret', zone.id, zone.name, at)
  }
  for (const s of scene.spots) put('story', s.key, s.name, near(middle(s.at), s.height), true)
  for (const p of scene.passages) if (passageShown(p, world.game)) put('passage', p.key, p.name, near(p.at, p.height), true)
  for (const [key, pile] of Object.entries(world.piles)) put('pile', key, pile.name, pile)
  const heroes = marching(world, content)
  for (const [character, id] of Object.entries(world.creatures)) {
    const [one, at] = [world.game.creatures[id], world.places[id]]
    if (one && !one.dead && at && world.here.includes(character) && !heroes.includes(id) && !isOurs(world, id) && !isHidden(world, deps, id)) put('person', id, one.name, at)
  }
  for (const id of heroes) put('hero', id, world.game.creatures[id]!.name, world.places[id]!, true)
  return { size: [width, height], floors, here: leader ? storeyAt(storeys, leader.height) : 0 }
}
/** The way the leader would take to a spot on the map. Null: there is none, or nobody knows of it. */
export function wayOnMap(world: StoryWorld, deps: RunDeps, to: Location): Way | null {
  const { scene, ground } = deps
  const from = world.places[marching(world, deps.content)[0] ?? '']
  const seen = (p: Location) => isExplored(world.explored, scene.size[0], Math.floor(p.x), Math.floor(p.y), p.layer)
  if (!from || (scene.map === 'explored' && !seen(to))) return null
  const way = findWay(ground, from, to, { objects: world.objects }, WALKER)
  // Through a part nobody has seen: they would not know of it.
  return way && (scene.map === 'known' || way.points.every(seen)) ? way : null
}
