// A scene as data: what stands where. Coordinates count squares, (0, 0) is the outer corner of the first one,
// and nothing has to sit on the grid. The grid for the fight is worked out from the shapes.
import { addHero, addMonster, change, execute, hide, removeItem, rest, HeroSpecSchema, ItemSpecSchema, newGame, PASSIVE, seededDice, karmicDice, type BattleMap, type Content, type GameEvent, type GameState, type HeroSpec, type Point, type World } from '@fukuro/rules'
import { PortraitSchema } from '@fukuro/portraits'
import { z } from 'zod'
import { joinParty, leaveParty } from './party.ts'

const Where = z.tuple([z.number(), z.number()])
const Track = z.string().regex(/^[a-z0-9-]+$/)
export const SceneCreatureSchema = z.strictObject({
  /** Name of this entry inside the scene. */
  key: z.string(),
  hero: HeroSpecSchema.optional(),
  monster: z.string().optional(),
  name: z.string().optional(),
  at: Where,
  /** Bystanders take no part in a fight. Whoever is a character of the story is one, if nothing else is said. */
  side: z.enum(['heroes', 'monsters', 'bystanders']).optional(),
  /** Who this is in the story of the scene, such as "character.innkeeper". */
  character: z.string().optional(),
  /** Not there at the beginning. The story lets them come with the effect "arrive". */
  away: z.boolean().optional(),
  controller: z.enum(['player', 'ai']).optional(),
  /** Replaces the usual equipment of a monster. */
  equipment: z.array(ItemSpecSchema).optional(),
  /** Key of the creature this one belongs to, as its pet. */
  belongsTo: z.string().optional(),
  /** Does not know that a fight is coming. */
  unaware: z.boolean().optional(),
  /** The rules know nothing about it. The pictures themselves lie beside the scene. */
  portrait: PortraitSchema.optional(),
})
export type SceneCreature = z.infer<typeof SceneCreatureSchema>

/** Something the heroes don't know of until they notice it in passing or search for it. */
export const SceneSecretSchema = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  /** What it is, for those who have found it. */
  text: z.string().default(''),
  at: Where,
  /** How hard it is to find up close. Every 10 feet make it harder by 1. */
  dc: z.number().int().default(20),
  /** From how far away it can be noticed in passing, in feet. 0: only by searching. */
  range: z.number().min(0).default(30),
  skill: z.string().default('perception'),
  /** Do players see the rolls made in passing? Without it the skill decides. */
  passive: z.enum(PASSIVE).optional(),
})
export type SceneSecret = z.infer<typeof SceneSecretSchema>

/** A place that means something in the story. */
export const SceneSpotSchema = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  at: Where,
  /** The dialogue that begins here, or the place of the story that is entered. */
  opens: z.string().regex(/^(dialogue|place)\./),
})
export type SceneSpot = z.infer<typeof SceneSpotSchema>

export const SceneSchema = z.strictObject({
  name: z.string().min(1),
  /** The folder in "stories" that this scene tells. */
  story: z.string().optional(),
  size: z.tuple([z.number().int().min(4).max(80), z.number().int().min(4).max(80)]),
  /** A whole landscape, such as a cave, in place of the floor. It brings its own size. */
  land: z.string().optional(),
  floor: z.string().default('floor.flagstones'),
  mood: z.enum(['cellar', 'night', 'day', 'cave', 'tavern']).default('cellar'),
  /** From where the camera looks at first, in degrees. 45 is from the lower right, 315 from the lower left. */
  rotation: z.number().min(0).max(360).optional(),
  /** Things of the landscape that look different when the story says so, such as a door. The first rule that holds wins. */
  parts: z.record(z.string(), z.array(z.strictObject({ state: z.string(), is: z.union([z.boolean(), z.number(), z.string()]).default(true), shows: z.string() }))).optional(),
  /** Recordings `music-<name>.mp3`: while nobody fights, in a fight, and what the place itself sounds like. */
  music: z.strictObject({ calm: Track.optional(), fight: Track.optional(), around: Track.optional() }).optional(),
  walls: z.array(z.strictObject({ asset: z.string(), from: Where, to: Where, thickness: z.number().min(0.2).max(3).default(1) })).default([]),
  props: z.array(z.strictObject({ asset: z.string(), at: Where, turn: z.number().default(0), scale: z.number().min(0.2).max(5).default(1) })).default([]),
  /** Rough ground, as "x,y". */
  difficult: z.array(z.string().regex(/^\d+,\d+$/)).default([]),
  creatures: z.array(SceneCreatureSchema).default([]),
  secrets: z.array(SceneSecretSchema).default([]),
  spots: z.array(SceneSpotSchema).default([]),
  /** Things designed for this scene, ready to be handed out. */
  items: z.array(ItemSpecSchema).default([]),
})
export type Scene = z.infer<typeof SceneSchema>

/** How the parts of the landscape look, by what the story knows. Parts without a rule that holds are left out. */
export function partsNow(scene: Scene, valueOf: (state: string) => unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(scene.parts ?? {}).flatMap(([part, rules]) => {
    const rule = rules.find(({ state, is }) => valueOf(state) === is)
    return rule ? [[part, rule.shows]] : []
  }))
}

/** The room an asset takes up: how it blocks, and its half width and depth in squares. Round shapes use `x` as radius. */
export interface Footprint { blocks: 'none' | 'movement' | 'sight'; x: number; y: number; round?: boolean }
export type FootprintOf = (asset: string) => Footprint

/** What a landscape means for a fight. The shapes can be anything; coordinates count squares. */
export interface Land { blocks(x: number, y: number): 'none' | 'movement' | 'sight'; rough(x: number, y: number): boolean }
export type LandOf = (id: string) => Land | undefined

const SAMPLES = 10
const known = new WeakMap<Land, BattleMap>()
/** The squares of a landscape, by the same rule: at least half of a square, and its middle, have to be free. */
function landMap(land: Land, width: number, height: number): BattleMap {
  const old = known.get(land)
  if (old && old.width === width && old.height === height) return old
  const map: BattleMap = { width, height, walls: [], obstacles: [], difficult: [] }
  for (let x = 0; x < width; x++) for (let y = 0; y < height; y++) {
    let [sight, closed, rough] = [0, 0, 0]
    for (let i = 0; i < SAMPLES; i++) for (let j = 0; j < SAMPLES; j++) {
      const at = [x + (i + 0.5) / SAMPLES, y + (j + 0.5) / SAMPLES] as const
      const what = land.blocks(...at)
      if (what === 'sight') sight++
      if (what !== 'none') closed++
      else if (land.rough(...at)) rough++
    }
    const [half, middle] = [(SAMPLES * SAMPLES) / 2, land.blocks(x + 0.5, y + 0.5)]
    if (sight > half || middle === 'sight') map.walls.push(`${x},${y}`)
    else if (closed > half || middle !== 'none') map.obstacles.push(`${x},${y}`)
    else if (rough > half / 2) map.difficult.push(`${x},${y}`)
  }
  known.set(land, map)
  return map
}
/** A square is open if at least half of it, and its middle, is free. */
export function battleMap(scene: Scene, footprintOf: FootprintOf, landOf: LandOf = () => undefined): BattleMap {
  const [width, height] = scene.size
  type Shape = { blocks: 'movement' | 'sight'; covers(x: number, y: number): boolean; x0: number; x1: number; y0: number; y1: number }
  const shapes: Shape[] = []
  const box = (cx: number, cy: number, hx: number, hy: number, angle: number, round: boolean, blocks: Shape['blocks']) => {
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    const far = Math.hypot(hx, hy) + 0.01
    shapes.push({
      blocks, x0: cx - far, x1: cx + far, y0: cy - far, y1: cy + far,
      covers(x, y) {
        const dx = x - cx
        const dy = y - cy
        if (round) return dx * dx + dy * dy < hx * hx
        return Math.abs(dx * cos + dy * sin) < hx && Math.abs(-dx * sin + dy * cos) < hy
      },
    })
  }
  for (const wall of scene.walls) {
    const { blocks } = footprintOf(wall.asset)
    if (blocks === 'none') continue
    const [dx, dy] = [wall.to[0] - wall.from[0], wall.to[1] - wall.from[1]]
    box((wall.from[0] + wall.to[0]) / 2, (wall.from[1] + wall.to[1]) / 2, (Math.hypot(dx, dy) + wall.thickness) / 2, wall.thickness / 2, Math.atan2(dy, dx), false, blocks)
  }
  for (const prop of scene.props) {
    const { blocks, x, y, round } = footprintOf(prop.asset)
    if (blocks !== 'none') box(prop.at[0], prop.at[1], x * prop.scale, y * prop.scale, (prop.turn * Math.PI) / 180, round ?? false, blocks)
  }
  const land = scene.land === undefined ? undefined : landOf(scene.land)
  const under = land ? landMap(land, width, height) : { walls: [], obstacles: [], difficult: [] }
  const taken = new Set([...under.walls, ...under.obstacles])
  const map: BattleMap = { width, height, walls: [...under.walls], obstacles: [...under.obstacles], difficult: [...new Set([...under.difficult, ...scene.difficult])] }
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      const near = shapes.filter((s) => s.x0 < x + 1 && s.x1 > x && s.y0 < y + 1 && s.y1 > y)
      if (near.length === 0 || taken.has(`${x},${y}`)) continue
      const closed = (among: Shape[]): boolean => {
        if (among.some((s) => s.covers(x + 0.5, y + 0.5))) return true
        let covered = 0
        for (let i = 0; i < SAMPLES; i++) {
          for (let j = 0; j < SAMPLES; j++) if (among.some((s) => s.covers(x + (i + 0.5) / SAMPLES, y + (j + 0.5) / SAMPLES))) covered++
        }
        return covered > (SAMPLES * SAMPLES) / 2
      }
      if (closed(near.filter((s) => s.blocks === 'sight'))) map.walls.push(`${x},${y}`)
      else if (closed(near)) map.obstacles.push(`${x},${y}`)
    }
  }
  return map
}

export interface Prepared {
  state: GameState
  /** Scene key → creature id. */
  ids: Record<string, string>
}
/** Puts all creatures of a scene into a new game. The fight has not begun yet. */
export function prepare(scene: Scene, content: Content, options: { seed?: number; karmic?: boolean } = {}): Prepared {
  const seed = options.seed ?? 1
  const start = newGame({ fingerprint: content.fingerprint, dice: options.karmic ? karmicDice(seed) : seededDice(seed) })
  const { state, result } = change(start, content, (w) => place(w, scene, content, {}))
  return { state, ids: result }
}
/** Adds everyone who isn't there yet. */
function place(w: World, scene: Scene, content: Content, ids: Record<string, string>): Record<string, string> {
  const nameOf = numberDuplicates(scene.creatures.map((entry) => entry.name ?? entry.hero?.name ?? (entry.monster ? content.creature(entry.monster).name : entry.key)))
  for (const [index, entry] of scene.creatures.entries()) {
    if (ids[entry.key]) continue
    const name = { name: nameOf[index]! }
    const side = entry.side ?? (entry.character ? 'bystanders' : undefined)
    const controller = entry.controller ?? (side === 'bystanders' ? 'ai' : undefined)
    if (entry.hero) {
      ids[entry.key] = addHero(w, { ...entry.hero, ...name, side: side ?? 'heroes', controller: controller ?? 'player' } as HeroSpec)
      if ((side ?? 'heroes') === 'heroes') joinParty(w, ids[entry.key]!)
    } else if (entry.monster) {
      ids[entry.key] = addMonster(w, entry.monster, { ...name, side: side ?? 'monsters', controller: controller ?? 'ai', ...(entry.equipment ? { equipment: entry.equipment } : {}) })
    }
  }
  for (const entry of scene.creatures) {
    const master = entry.belongsTo === undefined ? undefined : ids[entry.belongsTo]
    const id = ids[entry.key]
    if (master && id && master !== id) {
      w.creature(id).link = { to: master, as: 'pet' }
      w.creature(id).side = w.creature(master).side
    }
  }
  // What has been found stays found. For everything else there is a new chance.
  const before = w.state.secrets
  w.state.secrets = {}
  for (const { key, at, ...secret } of scene.secrets) {
    hide(w, { ...secret, id: key, at: { x: Math.floor(at[0]), y: Math.floor(at[1]), elevation: 0 }, side: 'heroes' })
    w.state.secrets[key]!.found = before[key]?.found ?? null
  }
  return ids
}
/**
 * The next fight in the same scene: the living heroes stay as they are, or rest first, and everyone else is new.
 * `ids` are those of the fight before.
 */
export function prepareNext(scene: Scene, before: GameState, ids: Record<string, string>, content: Content, options: { rest?: boolean } = {}): Prepared {
  const { state, result } = change(before, content, (w) => {
    w.state.encounter = null
    w.state.pending = null
    w.state.zones = {}
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'zone') delete w.state.instances[instance.id]
    const staying = Object.fromEntries(scene.creatures.flatMap((entry) => {
      const id = ids[entry.key]
      return entry.hero && id && w.state.creatures[id]?.side === 'heroes' && !w.creature(id).dead ? [[entry.key, id]] : []
    }))
    const party = new Set(Object.values(staying))
    // Whatever lies around is picked up by those who are left.
    const [finder] = party
    for (const item of Object.values(w.state.items)) if (item.where.at === 'ground' && finder) item.where = { at: 'carried', creature: finder }
    for (const id of Object.keys(w.state.creatures)) {
      if (party.has(id)) continue
      for (const item of Object.values(w.state.items)) if (item.where.at !== 'ground' && item.where.creature === id) removeItem(w, item.id)
      for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'creature' && instance.bearer.id === id) delete w.state.instances[instance.id]
      delete w.state.creatures[id]
      leaveParty(w, id)
    }
    w.touch()
    if (options.rest && party.size > 0) rest(w, [...party])
    return place(w, scene, content, staying)
  })
  return { state, ids: result }
}
/** Two goblins become "Goblin 1" and "Goblin 2". */
function numberDuplicates(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    if (names.filter((other) => other === name).length < 2) return name
    seen.set(name, (seen.get(name) ?? 0) + 1)
    return `${name} ${seen.get(name)}`
  })
}
/** Starts the fight of a scene: everyone walks to the nearest free square and rolls initiative. */
export function begin(scene: Scene, prepared: Prepared, content: Content, footprintOf: FootprintOf, landOf?: LandOf): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  const positions: Record<string, Point> = {}
  const unaware: string[] = []
  for (const entry of scene.creatures) {
    const id = prepared.ids[entry.key]
    // A fight only ends when one side is left, so whoever takes none has to stay out of it.
    if (!id || prepared.state.creatures[id]!.side === 'bystanders') continue
    positions[id] = { x: Math.floor(entry.at[0]), y: Math.floor(entry.at[1]), elevation: 0 }
    if (entry.unaware) unaware.push(id)
  }
  const result = execute(prepared.state, { type: 'start-combat', map: battleMap(scene, footprintOf, landOf), positions, unaware }, content)
  if (result.status === 'rejected') return { ok: false, reason: result.reason }
  return { ok: true, state: result.state, events: result.events }
}
