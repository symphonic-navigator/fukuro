// What the party has seen of a scene, for the player's map. It never hands out what they do not know.
import { findWay, lightAt, sees, squareKey, WALKER, type Location, type Way } from '@fukuro/world'
import { storeyAt, storeysOf } from './atlas.ts'
import { placeShown, squaresWith } from './fixtures.ts'
import { lightOf, settingsOf } from './meet.ts'
import { marching, nameOfObject, type Draft, type RunDeps } from './run.ts'
import type { StoryWorld } from './story.ts'
import { passageShown } from './elsewhere.ts'

/** Layer of the ground → one hexadecimal digit for every four squares, row by row. */
export type Explored = Record<string, string>
const bit = (width: number, x: number, y: number) => { const at = y * width + x; return [at >> 2, 1 << (at & 3)] as const }
export function isExplored(explored: Explored | null, width: number, x: number, y: number, layer: number): boolean {
  const [digit, mask] = bit(width, x, y)
  return (parseInt(explored?.[layer]?.[digit] ?? '0', 16) & mask) !== 0
}
/** The leader, and heroes who are on their own, look around where they have come to. */
export function explore(draft: Draft): void {
  const { world, deps, before } = draft
  const { ground, scene: { size: [width, height] }, content } = deps
  const lead = marching(world, content)
  const eyes = lead.filter((id, i) => i === 0 || world.march.alone.includes(id)).filter((id) => {
    const [was, is] = [before[id], world.places[id]!]
    return !world.explored || !was || Math.floor(was.x) !== Math.floor(is.x) || Math.floor(was.y) !== Math.floor(is.y) || was.layer !== is.layer
  })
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

export interface MapSpot { kind: 'hero' | 'object' | 'camp' | 'place' | 'secret' | 'pile' | 'story' | 'passage'; key: string; name: string; at: Location }
export interface PlayerMap {
  size: [number, number]
  floors: { name: string; height: number; /** `wall`: something one cannot walk through, next to what is known. */ squares: { x: number; y: number; layer: number; kind: 'floor' | 'wall' }[]; spots: MapSpot[] }[]
  /** Index of the floor the leader is on. */
  here: number
}
/** Everything for drawing the player's map. Only what the party has seen or found is in it. */
export function playerMap(world: StoryWorld, deps: RunDeps): PlayerMap {
  const { scene, ground, content } = deps
  const [width, height] = scene.size
  const storeys = storeysOf(scene)
  const { map, spots } = squaresWith(ground, world.objects)
  const known = (at: Location) => isExplored(world.explored, width, Math.floor(at.x), Math.floor(at.y), at.layer)
  const floors: PlayerMap['floors'] = storeys.map(({ name, height: up }) => ({ name, height: up, squares: [], spots: [] }))
  const floorOf = (at: Location) => floors[storeyAt(storeys, ground.heightAt(at))]!
  const seen = new Set<string>()
  for (const [key, at] of spots) if (known(at)) { seen.add(key); floorOf(at).squares.push({ x: Math.floor(at.x), y: Math.floor(at.y), layer: at.layer, kind: 'floor' }) }
  const solid = new Set([...map.walls, ...map.obstacles])
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!solid.has(squareKey(x, y))) continue
    if ([-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => seen.has(squareKey(x + dx, y + dy))))) floors[0]!.squares.push({ x, y, layer: 0, kind: 'wall' })
  }
  const near = (at: readonly [number, number], up = 0): Location => ground.locate(at[0], at[1], up) ?? { x: at[0], y: at[1], layer: 0 }
  /** Things stand in walls and on squares nobody can stand on: it is enough to know what is beside them. */
  const around = (at: Location) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => { const [x, y] = [Math.floor(at.x) + dx, Math.floor(at.y) + dy]; return x >= 0 && y >= 0 && x < width && y < height && isExplored(world.explored, width, x, y, at.layer) }))
  const put = (kind: MapSpot['kind'], key: string, name: string, at: Location) => { if (around(at)) floorOf(at).spots.push({ kind, key, name, at }) }
  for (const id of marching(world, content)) put('hero', id, world.game.creatures[id]!.name, world.places[id]!)
  for (const o of scene.objects) {
    const [secret] = ['hidden' in o ? o.hidden : undefined]
    if (secret === true || (typeof secret === 'string' && (world.game.secrets[secret]?.found ?? null) === null)) continue
    put('object', o.key, nameOfObject(o), near(o.kind === 'door' ? [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2] : o.at, o.height))
  }
  for (const c of scene.camps) put('camp', c.key, c.name, near(c.at, c.height))
  for (const p of scene.places) if (p.name !== undefined && placeShown(p, world.game)) put('place', p.key, p.name, near(p.at, p.height))
  for (const s of scene.secrets) if ((world.game.secrets[s.key]?.found ?? null) !== null) put('secret', s.key, s.name, near([Math.floor(s.at[0]) + 0.5, Math.floor(s.at[1]) + 0.5], s.height))
  for (const s of scene.spots) put('story', s.key, s.name, near([Math.floor(s.at[0]) + 0.5, Math.floor(s.at[1]) + 0.5], s.height))
  for (const p of scene.passages) if (passageShown(p, world.game)) put('passage', p.key, p.name, near(p.at, p.height))
  for (const [key, pile] of Object.entries(world.piles)) put('pile', key, pile.name, pile)
  const leader = world.places[marching(world, content)[0] ?? '']
  return { size: [width, height], floors, here: leader ? storeyAt(storeys, leader.height) : 0 }
}
/** The way the leader would take to a spot on the map. Null: there is none, or nobody knows the place. */
export function wayOnMap(world: StoryWorld, deps: RunDeps, to: Location): Way | null {
  const from = world.places[marching(world, deps.content)[0] ?? '']
  if (!from || !isExplored(world.explored, deps.scene.size[0], Math.floor(to.x), Math.floor(to.y), to.layer)) return null
  const way = findWay(deps.ground, from, to, { objects: world.objects }, WALKER)
  // Through a part nobody has seen: they would not know of it.
  return way?.points.every((p) => isExplored(world.explored, deps.scene.size[0], Math.floor(p.x), Math.floor(p.y), p.layer)) ? way : null
}
