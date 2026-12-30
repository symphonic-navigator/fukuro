// The scene from above, floor by floor, with everything the engine makes of it: as a picture for the editor, as text for agents.
// Whatever it shows comes from the same functions that walking, light and minds ask.
import { think } from '@fukuro/mind'
import { look, space, type Content } from '@fukuro/rules'
import { CELLS, Footing, lightAt, netOf, roomsFrom, roundAt, squareKey, WALKER, type Ground, type Light, type Location, type ObjectStates, type Walker } from '@fukuro/world'
import { BEATS_PER_ROUND } from './beats.ts'
import { meaningWords, squaresOfPlace, squaresWith } from './fixtures.ts'
import { ambientOf, statesOf } from './ground.ts'
import { groundHeight } from './hills.ts'
import { lightOf, regard, roundOf } from './meet.ts'
import { settingsFor, type Setting } from './minds.ts'
import type { FightScript } from './orders.ts'
import type { RunDeps } from './run.ts'
import { nameOfObject } from './run.ts'
import { prepare, type Faction, type Scene } from './scene.ts'
import { Stage } from './stage.ts'
import type { FootprintOf, LandOf } from './ground.ts'
import type { StoryWorld } from './story.ts'
import { sceneWorld } from './tale.ts'

export const OVERLAYS = {
  ground: 'What one can walk on, and how large somebody may be there.',
  net: 'Rooms as the engine knows them, and those nobody of the party gets to.',
  places: 'Places that are good for something, and the rounds of patrols.',
  light: 'How bright it is.',
  sight: 'What the chosen creature sees while nobody fights.',
  mind: 'Where the chosen creature would act from if the fight began now, the best first.',
} as const
export type OverlayName = keyof typeof OVERLAYS

const LETTERS: Record<OverlayName, string> = {
  ground: 'M room for medium, L large, H huge, G gigantic, % only squeezing.', net: 'A letter or number for each room, ! nobody of the party gets there.', places: 'The first letter of what it is good for.',
  light: '# dark, - dim, . normal, + bright.', sight: '+ plainly, ? only somebody who does not hide well, . not.', mind: '1 the best, 2 the next.',
}

/** One floor of the scene: everything from this height up to the next floor. */
export interface Storey { name: string; height: number; below: number }
export interface MapSquare extends Location { key: string; height: number; kind: 'free' | 'rough' | 'tight' | 'low' | 'wall' }
/** One square of an overlay: a letter for the text, a word for people, and a strength from 0 to 1 for the colour. */
export interface MapMark extends Location { sign: string; about: string; strength: number }

/** Floors closer together than this belong to the same one: a stage, a step, a cellar with a dent. */
const APART = 5
export function storeysOf(scene: Scene): Storey[] {
  const heights: { height: number; name?: string | undefined }[] = [{ height: 0, name: scene['ground-name'] }]
  for (const floor of [...scene.floors].sort((a, b) => a.height - b.height)) {
    const near = heights.find((h) => Math.abs(h.height - floor.height) < APART)
    if (near) near.name ??= floor.name
    else heights.push({ height: floor.height, name: floor.name })
  }
  heights.sort((a, b) => a.height - b.height)
  return heights.map(({ height, name }, i) => ({ name: name ?? (height === 0 ? 'Ground' : `${height} ft`), height, below: (heights[i + 1]?.height ?? Infinity) - 2 }))
}
/** On which floor something of this height is. */
export const storeyAt = (storeys: readonly Storey[], height: number): number => Math.max(0, storeys.findLastIndex((s) => height >= s.height - 2))

export interface AtlasOptions { landOf?: LandOf; factions?: Readonly<Record<string, Faction>>; scripts?: readonly FightScript[]; /** Doors and levers, if they are not as the scene begins. */ objects?: ObjectStates; seed?: number }
export class Atlas {
  readonly scene: Scene
  readonly ground: Ground
  readonly content: Content
  readonly objects: ObjectStates
  readonly storeys: Storey[]
  readonly #options: AtlasOptions
  readonly #footprintOf: FootprintOf
  #squares: MapSquare[][] | null = null
  #world: { world: StoryWorld; deps: RunDeps } | null = null
  constructor(scene: Scene, ground: Ground, content: Content, footprintOf: FootprintOf, options: AtlasOptions = {}) {
    this.scene = scene
    this.ground = ground
    this.content = content
    this.#footprintOf = footprintOf
    this.objects = { ...statesOf(scene), ...options.objects }
    this.storeys = storeysOf(scene)
    this.#options = options
  }
  /** The scene as it begins, with everybody where they stand. */
  get running(): { world: StoryWorld; deps: RunDeps } {
    if (this.#world) return this.#world
    const { scene, ground, content } = this
    const deps: RunDeps = { scene, ground, content, ...(this.#options.factions ? { factions: this.#options.factions } : {}) }
    const world = sceneWorld(deps, prepare(scene, content))
    return (this.#world = { world: { ...world, objects: { ...world.objects, ...this.objects } as StoryWorld['objects'] }, deps })
  }
  storeyOf(at: Location): number { return storeyAt(this.storeys, this.ground.heightAt(at)) }
  squares(storey: number): MapSquare[] {
    if (!this.#squares) {
      const { map } = squaresWith(this.ground, this.objects)
      const all: MapSquare[][] = this.storeys.map(() => [])
      const [walls, low, rough, tight, holes] = [map.walls, map.obstacles, map.difficult, map.tight ?? [], map.holes ?? []].map((list) => new Set(list)) as [Set<string>, Set<string>, Set<string>, Set<string>, Set<string>]
      const keys = new Set([...Object.keys(map.heights ?? {}), ...walls, ...low, ...rough, ...tight])
      for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (!holes.has(squareKey(x, y))) keys.add(squareKey(x, y))
      for (const key of keys) {
        const { x, y, layer = 0 } = space.fromKey(key)
        const height = map.heights?.[key] ?? 0
        const kind = walls.has(key) ? 'wall' : low.has(key) ? 'low' : tight.has(key) ? 'tight' : rough.has(key) ? 'rough' : 'free'
        all[storeyAt(this.storeys, height)]!.push({ key, x, y, layer, height, kind })
      }
      this.#squares = all
    }
    return this.#squares[storey] ?? []
  }
  /** Where somebody stands who is on this square. */
  #spot(square: MapSquare): Location { return squaresWith(this.ground, this.objects).spots.get(square.key) ?? { x: square.x + 0.5, y: square.y + 0.5, layer: square.layer } }
  /** Rooms one can get to from there. Doors that are only closed do not count, locked ones do, unless there is a key. */
  roomsFrom(from: readonly Location[], walker: Walker = { ...WALKER, tall: 5 }): Set<number> {
    const footing = new Footing(this.ground, { objects: this.objects }, walker, false)
    return new Set(from.flatMap((at) => { const s = this.ground.surfaceAt(at); return s >= 0 && netOf(this.ground).roomOf[s]! >= 0 ? [...roomsFrom(footing, s).keys()] : [] }))
  }
  /** Where the party begins. */
  get entrance(): Location[] { const { world } = this.running; return world.game.party.flatMap(({ creature }) => world.places[creature] ?? []) }
  overlay(name: OverlayName, options: { storey: number; /** Key of a creature. */ of?: string | undefined; /** Seconds after the beginning. */ at?: number | undefined; /** Another time of the day, for the light. */ light?: Light | 'day' | 'night' | undefined }): MapMark[] {
    const { ground, scene, objects } = this
    const squares = this.squares(options.storey).filter((s) => s.kind !== 'wall' && s.kind !== 'low')
    const mark = (square: MapSquare, sign: string, about: string, strength: number): MapMark => ({ x: square.x, y: square.y, layer: square.layer, sign, about, strength })
    switch (name) {
      case 'ground': return squares.map((square) => {
        let clear = 0
        for (let i = 0; i < CELLS ** 2; i++) {
          const s = ground.surfaceAt({ x: square.x + ((i % CELLS) + 0.5) / CELLS, y: square.y + (Math.floor(i / CELLS) + 0.5) / CELLS, layer: square.layer })
          if (s >= 0) clear = Math.max(clear, ground.clear[s]!)
        }
        const size = clear < 2 ? 0 : clear < 4 ? 1 : clear < 6 ? 2 : clear < 8 ? 3 : 4
        const words = ['only squeezing', 'medium', 'large', 'huge', 'gigantic'][size]!
        return mark(square, '%MLHG'[size]!, `${size === 0 ? words : `room for ${words}`}${square.kind === 'rough' ? ', rough ground' : ''}`, size / 4)
      })
      case 'net': {
        const { roomOf } = netOf(ground)
        const reached = this.roomsFrom(this.entrance)
        return squares.flatMap((square) => {
          const s = ground.surfaceAt(this.#spot(square))
          const room = s < 0 ? -1 : roomOf[s]!
          if (room < 0) return []
          return [reached.size > 0 && !reached.has(room) ? mark(square, '!', `room ${room}, nobody of the party gets there`, 1) : mark(square, room < 36 ? room.toString(36) : '*', `room ${room}`, ((room * 7) % 12) / 12)]
        })
      }
      case 'places': {
        const marks = new Map<string, MapMark>()
        for (const place of scene.places) for (const key of squaresOfPlace(ground, objects, place)) {
          const square = squares.find((s) => s.key === key)
          if (square) marks.set(key, mark(square, (place.means[0] ?? '?').slice(0, 1).toUpperCase(), `${place.name ?? place.key}: ${meaningWords(place, this.content)}${place.post.length > 0 ? `, post of ${place.post.join(', ')}` : ''}`, 0.5))
        }
        return [...marks.values()]
      }
      case 'light': {
        const { world, deps } = this.running
        const other = options.light
        const ambient = other === 'day' || other === 'night' ? ambientOf({ ...scene, light: undefined, mood: other }, this.content) : other ? { open: other, roofed: other } : null
        const lighting = { ...lightOf(world, deps), ...ambient }
        const signs = { dark: ['#', 0], dim: ['-', 0.33], normal: ['.', 0.66], bright: ['+', 1] } as const
        return squares.map((square) => { const light = lightAt(ground, this.#spot(square), lighting, { objects }); return mark(square, signs[light][0], light, signs[light][1]) })
      }
      case 'sight': {
        const { world, deps } = this.at(options.at ?? 0)
        const id = world.ids[options.of ?? '']
        if (id === undefined || !world.places[id]) return []
        const lighting = lightOf(world, deps)
        return look(world.game, this.content, (w) => squares.map((square) => {
          const { sight, why } = regard(w, world, deps, id, this.#spot(square), lighting)
          return sight === 'plain' ? mark(square, '+', 'sees it plainly', 1) : sight === 'hidden' ? mark(square, '?', `sees it badly: ${why}`, 0.5) : mark(square, '.', `does not see it: ${why}`, 0)
        }))
      }
      case 'mind': {
        const best = this.mind(options.of ?? '')
        const marks = new Map<string, MapMark>()
        best?.considered.forEach((c, i) => {
          const square = squares.find((s) => s.x === c.from.x && s.y === c.from.y && s.layer === (c.from.layer ?? 0))
          if (square && !marks.has(square.key)) marks.set(square.key, mark(square, String(i + 1), `${c.label}: ${c.points.toFixed(1)} points`, 1 - i / 8))
        })
        return [...marks.values()]
      }
    }
  }
  /** The scene so many seconds later, if nobody disturbs the patrols. */
  at(seconds: number): { world: StoryWorld; deps: RunDeps } {
    const { world, deps } = this.running
    if (seconds === 0) return { world, deps }
    const places = { ...world.places }
    for (const patrol of this.scene.patrols) {
      const round = roundOf(deps, patrol)
      if (round) patrol.who.forEach((key, i) => { const id = world.ids[key]; if (id && places[id]) { const on = roundAt(round, (seconds / 6) * BEATS_PER_ROUND - i * 9); places[id] = { ...on.at, height: this.ground.heightAt(on.at), facing: on.facing } } })
    }
    return { world: { ...world, places }, deps }
  }
  /** What a creature would think of at the beginning of its first turn, and every setting with where it comes from. Null: it does not think. */
  mind(key: string): { considered: { label: string; points: number; from: { x: number; y: number; layer?: number }; because: { why: string; points: number }[] }[]; settings: Setting[]; trouble: string | null } | null {
    const { scene, content } = this
    if (!scene.creatures.some((c) => c.key === key)) return null
    const entry = scene.creatures.map((c) => (c.key === key ? { ...c, away: false, unaware: false } : c))
    const { landOf, scripts, seed } = this.#options
    let stage: Stage | null = null
    let trouble: string | null = null
    try { stage = new Stage({ ...scene, creatures: entry }, content, this.#footprintOf, { ...(landOf ? { landOf } : {}), ...(scripts ? { scripts } : {}), ...(seed === undefined ? {} : { seed }) }) } catch (error) { trouble = (error as Error).message }
    if (!stage) return { considered: [], settings: [], trouble }
    const id = stage.ids[key]!
    const settings = settingsFor(stage.table, stage.state, id)
    if (!stage.state.encounter?.positions[id]) return { considered: [], settings, trouble: 'It would not be in that fight.' }
    // The others let their turns pass, so that everybody is where the scene has put them.
    for (let i = 0; i < 60 && stage.actor !== null && stage.actor !== id; i++) if (typeof stage.do({ type: 'end-turn', actor: stage.actor }) === 'string') break
    if (stage.actor !== id) return { considered: [], settings, trouble: 'Its turn does not come.' }
    return { considered: think(stage.state, id, stage.minds, stage.table).considered, settings, trouble: null }
  }
}

// ---- as text ----

const SIGNS = { free: '.', rough: '~', tight: '%', low: 'o', wall: '#' } as const
/** One floor as letters: two for each square, so that it looks square. Creatures are letters from a on, and named below. */
export function drawText(atlas: Atlas, options: { storey: number; overlay?: OverlayName | undefined; of?: string | undefined; at?: number | undefined; light?: Light | 'day' | 'night' | undefined }): string {
  const { scene } = atlas
  const { storey, overlay } = options
  const [width, height] = [Math.max(...atlas.storeys.flatMap((_, i) => atlas.squares(i).map((s) => s.x))) + 1, Math.max(...atlas.storeys.flatMap((_, i) => atlas.squares(i).map((s) => s.y))) + 1]
  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => '  '))
  for (const s of atlas.squares(storey)) grid[s.y]![s.x] = `${SIGNS[s.kind]} `
  const marks = overlay ? atlas.overlay(overlay, options) : []
  for (const m of marks) grid[m.y]![m.x] = `${m.sign} `
  const legend: string[] = []
  const name = (x: number, y: number, letter: string, text: string) => { if (grid[y]?.[x] === undefined) return; grid[y]![x] = grid[y]![x]![0] + letter; legend.push(`${letter} ${text}`) }
  const { world } = atlas.at(options.at ?? 0)
  let n = 0
  const next = () => 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[n++] ?? '*'
  for (const c of scene.creatures) {
    const place = world.places[world.ids[c.key] ?? '']
    if (place && storeyAt(atlas.storeys, place.height) === storey) name(Math.floor(place.x), Math.floor(place.y), next(), `${c.key} at ${Math.floor(place.x)},${Math.floor(place.y)}, looks ${compass(place.facing)}`)
  }
  for (const o of scene.objects) {
    if (storeyAt(atlas.storeys, o.height ?? 0) !== storey) continue
    const [x, y] = o.kind === 'door' ? [(o.from[0] + o.to[0]) / 2, (o.from[1] + o.to[1]) / 2] : o.at
    name(Math.floor(x), Math.floor(y), next(), `${o.key}, ${nameOfObject(o).toLowerCase()}, ${atlas.objects[o.key]}, at ${Math.floor(x)},${Math.floor(y)}`)
  }
  const { name: called, height: up } = atlas.storeys[storey]!
  const ruler = `    ${Array.from({ length: width }, (_, x) => `${x % 10} `).join('')}`
  return [
    `${scene.name}: ${called}, ${up} ft. Each square is 5 ft. ${overlay ? `${OVERLAYS[overlay]} ${LETTERS[overlay]}` : '. free, ~ rough, % squeeze through, o low, # wall.'}`,
    '', ruler, ...grid.map((row, y) => `${String(y).padStart(3)} ${row.join('').trimEnd()}`), '', ...legend,
    ...(overlay === 'places' ? [...new Set(marks.map((m) => m.about))].map((text) => `${text[0]!.toUpperCase()}${text.slice(1)}`) : []),
    ...(overlay === 'mind' ? (atlas.mind(options.of ?? '')?.considered ?? []).map((c, i) => `${i + 1} ${c.points.toFixed(2)} ${c.label} from ${c.from.x},${c.from.y}: ${c.because.map((b) => `${b.why} ${b.points.toFixed(2)}`).join(', ')}`) : []),
    ...(overlay === 'places' ? scene.groups.filter((g) => g.members.length > 1).map((g) => `Group ${g.key}: ${g.members.join(', ')}, ${g.alarm === 'by-ear' ? 'each comes to a fight if they hear it' : 'all of them fight if one does'}`) : []),
    ...(overlay === 'places' ? scene.patrols.map((p) => { const round = roundOf(atlas.running.deps, p); return `Patrol ${p.key}: ${p.who.join(', ')}, ${round ? `once around in ${Math.round((round.beats / BEATS_PER_ROUND) * 6)} seconds` : 'cannot be walked'}` }) : []),
  ].join('\n') + '\n'
}
const compass = (facing: number): string => ['south', 'southeast', 'east', 'northeast', 'north', 'northwest', 'west', 'southwest'][Math.round((((facing % 360) + 360) % 360) / 45) % 8]!

// ---- as a picture ----

const PAINT: Record<OverlayName, (mark: MapMark) => string> = {
  ground: ({ strength }) => ['#8d4a3c', '#8a7a3a', '#5e8a45', '#3f8f63', '#2f938a'][Math.round(strength * 4)]!,
  net: ({ sign, strength }) => (sign === '!' ? '#c23b3b' : `hsl(${Math.round(strength * 360)} 38% 42%)`),
  places: () => '#5fb8a4',
  light: ({ strength }) => ['#0b0d18', '#33405f', '#b79b5a', '#f6e7b0'][Math.round(strength * 3)]!,
  sight: ({ strength }) => (strength === 1 ? '#d9b45f' : strength > 0 ? '#7d6a44' : '#20222b'),
  mind: ({ strength }) => `hsl(${Math.round(strength * 120)} 55% 42%)`,
}
const safe = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
/** The inside of an SVG whose unit is one square: ground, walls, things, overlay and names. The editor lays its handles on top. */
export function drawPicture(atlas: Atlas, options: { storey: number; overlay?: OverlayName | undefined; of?: string | undefined; at?: number | undefined; light?: Light | 'day' | 'night' | undefined; people?: boolean }): string {
  const { scene, storeys } = atlas
  const { storey, overlay } = options
  const out: string[] = []
  const here = (height: number | undefined) => storeyAt(storeys, height ?? 0) === storey
  const colour = { free: '#4a4640', rough: '#5a4c36', tight: '#3c3a36', low: '#332f2b', wall: '#17161a' } as const
  // The floor below shines through, so that one knows where one is.
  if (storey > 0) for (const s of atlas.squares(storey - 1)) if (s.kind !== 'wall') out.push(`<rect x="${s.x}" y="${s.y}" width="1" height="1" fill="#26242a"/>`)
  for (const s of atlas.squares(storey)) out.push(`<rect x="${s.x}" y="${s.y}" width="1.01" height="1.01" fill="${colour[s.kind]}"/>`)
  out.push(...reliefOf(scene, atlas.squares(storey)))
  if (overlay) for (const m of atlas.overlay(overlay, options)) {
    out.push(`<rect x="${m.x}" y="${m.y}" width="1.01" height="1.01" fill="${PAINT[overlay](m)}" fill-opacity="${overlay === 'places' ? 0.55 : 0.85}"><title>${safe(m.about)}</title></rect>`)
    if (overlay === 'mind' || (overlay === 'net' && m.sign === '!')) out.push(`<text x="${m.x + 0.5}" y="${m.y + 0.72}" font-size="0.6" text-anchor="middle" fill="#fff" pointer-events="none">${m.sign}</text>`)
  }
  for (const w of scene.walls) if (here(w.height)) out.push(`<line x1="${w.from[0]}" y1="${w.from[1]}" x2="${w.to[0]}" y2="${w.to[1]}" stroke="#a59c8f" stroke-width="${Math.min(w.thickness, 0.6)}" stroke-linecap="square"/>`)
  for (const s of scene.stairs) if (here(s.bottom) || here(s.top)) {
    const [dx, dy] = [s.to[0] - s.from[0], s.to[1] - s.from[1]]
    const long = Math.max(0.1, Math.hypot(dx, dy))
    const [nx, ny] = [(-dy / long) * (s.width / 2), (dx / long) * (s.width / 2)]
    for (let i = 0; i <= long * 2; i++) { const [x, y] = [s.from[0] + (dx * i) / (long * 2), s.from[1] + (dy * i) / (long * 2)]; out.push(`<line x1="${x - nx}" y1="${y - ny}" x2="${x + nx}" y2="${y + ny}" stroke="#d8cdb8" stroke-width="0.06"/>`) }
    out.push(`<line x1="${s.from[0]}" y1="${s.from[1]}" x2="${s.to[0]}" y2="${s.to[1]}" stroke="#d8cdb8" stroke-width="0.08" marker-end="url(#up)"/>`)
  }
  for (const o of scene.objects) if (here(o.height)) {
    const shut = ['closed', 'locked'].includes(atlas.objects[o.key] ?? '')
    if (o.kind === 'door') out.push(`<line x1="${o.from[0]}" y1="${o.from[1]}" x2="${o.to[0]}" y2="${o.to[1]}" stroke="${atlas.objects[o.key] === 'locked' ? '#c2603b' : '#c8954a'}" stroke-width="0.28"${shut ? '' : ' stroke-dasharray="0.15 0.2"'}><title>${safe(nameOfObject(o))}</title></line>`)
    else {
      const [w, d] = o.kind === 'trapdoor' ? o.size : [0.7, 0.7]
      out.push(`<rect x="${o.at[0] - w / 2}" y="${o.at[1] - d / 2}" width="${w}" height="${d}" rx="0.08" fill="#c8954a" fill-opacity="0.75" stroke="#2a1e10" stroke-width="0.05" transform="rotate(${-o.turn} ${o.at[0]} ${o.at[1]})"><title>${safe(nameOfObject(o))}</title></rect>`)
    }
  }
  for (const l of scene.links) if (here(l.from[2]) || here(l.to[2])) out.push(`<line x1="${l.from[0]}" y1="${l.from[1]}" x2="${l.to[0]}" y2="${l.to[1]}" stroke="#9fb7d9" stroke-width="0.1" stroke-dasharray="0.2 0.15"><title>${l.kind}</title></line>`)
  if (options.people !== false) {
    const { world } = atlas.at(options.at ?? 0)
    for (const c of scene.creatures) {
      const id = world.ids[c.key]
      const place = world.places[id ?? '']
      if (!id || !place || !here(place.height)) continue
      const { side, name } = world.game.creatures[id]!
      const angle = (place.facing * Math.PI) / 180
      out.push(`<g data-creature="${safe(c.key)}"><circle cx="${place.x}" cy="${place.y}" r="0.42" fill="${side === 'heroes' ? '#4f9e7f' : side === 'bystanders' ? '#c9a24e' : '#b5483f'}" stroke="${c.key === options.of ? '#fff' : '#0e0d10'}" stroke-width="0.08"/><line x1="${place.x}" y1="${place.y}" x2="${place.x + Math.sin(angle) * 0.6}" y2="${place.y + Math.cos(angle) * 0.6}" stroke="#fff" stroke-width="0.09"/><title>${safe(name)}</title></g>`)
    }
  }
  return out.join('')
}
/** Hills: the higher the brighter, with a line where nobody walks up or down. */
function reliefOf(scene: Scene, squares: readonly MapSquare[]): string[] {
  if (!scene.hills || scene.hills.length === 0) return []
  const at = groundHeight(scene)
  const open = squares.filter((s) => s.layer === 0 || Math.abs(at(s.x + 0.5, s.y + 0.5) - s.height) < 4)
  const lines = open.flatMap(({ x, y }) => ([[1, 0], [0, 1]] as const).flatMap(([dx, dy]) => {
    // Just on both sides of the border, and half a square further in case the cliff stands inside of one.
    const [low, high] = [at(x + 0.5, y + 0.5), at(x + 0.5 + dx, y + 0.5 + dy)]
    if (Math.abs(high - low) <= 6.5) return []
    return [`<line x1="${x + dx}" y1="${y + dy}" x2="${x + 1}" y2="${y + 1}" stroke="#d8b98a" stroke-width="0.14" stroke-linecap="square"/>`]
  }))
  return [...open.flatMap(({ x, y, height }) => (height > 0.5 ? [`<rect x="${x}" y="${y}" width="1.01" height="1.01" fill="#e9d3a0" fill-opacity="${Math.min(0.45, 0.06 + height / 60).toFixed(2)}"/>`] : [])), ...lines]
}
/** A whole file, for whoever wants to look at it outside of the editor. */
export function pictureFile(atlas: Atlas, options: Parameters<typeof drawPicture>[1]): string {
  const [width, height] = atlas.scene.size
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width * 24}" height="${height * 24}"><defs><marker id="up" viewBox="0 0 4 4" refX="3" refY="2" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L4 2L0 4z" fill="#d8cdb8"/></marker></defs><rect width="${width}" height="${height}" fill="#0e0d10"/>${drawPicture(atlas, options)}</svg>\n`
}
