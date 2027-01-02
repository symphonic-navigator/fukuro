// The catalog: every asset by id. Today most are built by code; one day an entry loads a model, and no scene notices.
import type { Mouth } from '@fukuro/body'
import type { Glow } from './carried.ts'
import type { SkyLight } from './lightning.ts'
import type { Mover, Stance } from '@fukuro/movement'
import type { Material, Object3D, PerspectiveCamera, PointLight, Texture } from 'three/webgpu'
import { JOINED, joinedLand } from './joined.ts'
import type { Quality } from './pace.ts'
import type { Tread } from './steps.ts'
import type { Look } from './view.ts'

/** The room an asset takes up: how it blocks, and its half width and depth in squares. Round shapes use `x` as radius. */
export interface Footprint { blocks: 'none' | 'movement' | 'sight'; x: number; y: number; round?: boolean; /** Feet of normal light around it. */ light?: number; /** Places to sit on it. */ seats?: readonly SeatSpec[] }
/** A place to sit: its middle in squares, seen from the middle of the thing, its height in feet, and where one looks: degrees, 0 toward greater y. */
export interface SeatSpec { at: readonly [number, number]; height: number; facing: number }
export interface LampInfo { color: string; intensity: number; distance: number; height: number; flicker: number }

export type PoseName = 'idle' | 'walk' | 'run' | 'swing' | 'shoot' | 'bite' | 'cast' | 'hurt' | 'dodge' | 'talk' | 'crouch' | 'sneak' | 'sit' | 'fall'
/** Poses that go on for as long as they are needed. */
export const LASTING: ReadonlySet<PoseName> = new Set(['idle', 'walk', 'run', 'talk', 'crouch', 'sneak', 'sit'])
/** Something to sit on: how high it is, in units, and how far somebody has sat down on it, 0 to 1. */
export interface Sitting { height: number; share: number }
/** A figure that can move. It stands on the origin and looks toward +z. */
export interface Figure {
  object: Object3D
  /** Height in units, for labels and effects. */
  height: number
  /** Sets the joints. `t` runs from 0 to 1 through a pose; for those in `LASTING` it is the time in seconds.
   *  A figure that does not know a pose takes the one for idle. `sitting` counts for idle and talk: legs bent, hips on the seat, hands free.
   *  `clip` names one of the further clips of a model that is to be played in place of the usual one. Whoever has none of that name takes the usual one. */
  pose(name: PoseName, t: number, sitting?: Sitting, clip?: string): void
  /** Poses that take another time than usual, in seconds. For walk, run and sneak it is the time for one square. Only a figure with a time for run is asked to run; the others walk faster.
   *  Only one with a time for sneak is asked to crouch and to sneak, and only one with a time for sit to sit on the ground; the others are drawn lower.
   *  Only one with a time for fall goes down by itself when it dies or faints, and stays as it is at the end of it; the others are laid down as `falls` says. */
  seconds?: Partial<Record<PoseName, number>>
  /** When its feet come down while it walks, runs or sneaks, counted as `pose` counts. Without it: two steps in 0.44 seconds. */
  tread?(name: PoseName): Tread | null
  /** Which way it falls when it goes down. Without it: on its back. `limp`: it is not turned at all, and lies down by itself, as `lie` tells it. */
  falls?: 'back' | 'side' | 'limp'
  /** How far it has gone down, 0 to 1, before each picture. For those that fall `limp`. */
  lie?(much: number): void
  /** Still on its way into the pose it was asked for, such as a snake that winds itself up. Its shadow is drawn anew until it is there. */
  stirs?(): boolean
  /** How far from where it stands parts of it may be, in units, if that is more than its height says: the tail of a snake. */
  room?: number
  /** Called before each picture with how many pixels high the figure is in it, so that it can have fewer triangles from afar. */
  seen?(pixels: number): void
  /** The mouth speaks: `mouth` is what it does right now, `much` from 0 (the face as it is) to 1. Whoever has no such face only moves. */
  speak?(mouth: Mouth, much: number): void
  /** Bones and clips of a body that takes movements from the workshop. Whoever has none of it cannot. */
  mover?: Mover & { /** Units of the picture for one meter. */ scale: number }
  /** Takes any pose at once, `seconds` after the beginning. Together with `mover`. */
  take?(stance: Stance, seconds: number): void
  /** One movement of the game, by its name, for a single time. Null if there is no such movement. Only a figure that takes movements has this. */
  gesture?(movement: string): Gesture | null
}
/** A movement for a single time. `pose` sets the joints; `t` runs from 0 to 1. */
/** With `part` the joints glide from one part of it to another. `stays`: the seconds between which somebody stays in it; without them it is its last moment. `free`: what the hands hold is out of sight. */
export interface Gesture { seconds: number; stays?: readonly [number, number]; pose(t: number, part?: string, free?: boolean): void }
interface Common { id: string; name: string; /** Words to find it by, such as "furniture" or "wood". The Studio makes filters from them. */ tags?: readonly string[] }
/** `surface`: what steps on it sound like, such as `stone`, `boards` or `grass`. docs/cookbook/make-steps-and-blows-heard.md */
interface Trodden { surface?: string }
export interface WallAsset extends Common { group: 'wall' | 'door'; footprint: Footprint; build(length: number, thickness: number): Object3D }
export interface PropAsset extends Common { group: 'prop' | 'light' | 'tree' | 'thing'; footprint: Footprint; height: number; lamp?: LampInfo; /** Whoever sits on it: one entry for each place. A chair has one, a bench has several. */ seats?: readonly SeatSpec[]; build(): Object3D
  /** Brings what `build` needs, such as a model file. Until it is there nobody sees the thing; if it cannot be had, `build` gives a stand-in. Null when nothing is missing. */
  loading?(): Promise<void> | null
  /** What it is made of, such as the name of a file. Pictures of it that were kept are taken anew when this changes. */
  from?(): string
  /** Its file is not there, so everybody sees the stand-in. */
  missing?(): boolean
  /** It takes the `tint` of a scene. */
  tints?: boolean }
/** A storey or a bridge, with its top at 0. `below`: how far down the ground is. Everything in units. */
export interface DeckAsset extends Common, Trodden { group: 'deck'; build(size: [number, number], thickness: number, below: number): Object3D }
/** Goes up along x, from the ground at -length / 2 to the full rise at length / 2. Ladders too. */
export interface StairsAsset extends Common, Trodden { group: 'stairs'; build(length: number, width: number, rise: number): Object3D }
/** `cliffs`: what the ground of hills looks like where nobody can walk up. The first such floor of the catalog counts. */
export interface FloorAsset extends Common, Trodden { group: 'floor'; cliffs?: boolean; build(): Material }
export interface FigureAsset extends Common {
  group: 'figure'
  build(look: Look): Figure
  /** Brings what `build` needs, such as a model file. Until it is there, `build` gives a stand-in. Null when nothing is missing. */
  loading?(look: Look): Promise<void> | null
  /** It has a face worth a portrait, and a bone called "Head". Without it a portrait shows all of the figure. */
  face?: boolean
}
/** A whole landscape in place of the floor: a cave, a hillside. It has one size, and ground that rises and falls. */
export interface LandAsset extends Common {
  group: 'land'
  size: [number, number]
  /** What is in the way at a point. */
  blocks(x: number, y: number): 'none' | 'movement' | 'sight'
  rough(x: number, y: number): boolean
  /** Height of the ground. */
  height(x: number, y: number): number
  /** The same for the rules, in feet: a square is five of them and one unit wide. Say it where one stands on a height that counts,
   *  such as a ledge with a room below. Without it the landscape is flat for the rules, whatever `height` draws. */
  rise?(x: number, y: number): number
  /** What steps sound like there. Undefined: as on the floor of the scene. */
  surface?(x: number, y: number): string | undefined
  /** Where it is an ordinary floor, which may have hills: walls follow that. */
  plain?(x: number, y: number): boolean
  /** How high it reaches, for the shadow of the sun. */
  top?: number
  /** Steady light at a place that no lamp gives, for the creatures there: how much, and from where. */
  glow?(x: number, y: number): { light: [number, number, number]; from: [number, number, number] }
  /** The name of the light that belongs to it. Without it the scene decides. */
  mood?: string
  /** Where one is under a roof: the rain sounds dull there, and lightning does not fall on anybody. */
  shelter?(x: number, y: number): boolean
  /** Lamps for whoever stands on it. The land itself may bring its light along in its materials. */
  lamps?: { at: [number, number]; info: LampInfo }[]
  /** Things on it that can look different, and how: a door is closed, open or broken. The first one is how it begins. */
  parts?: Record<string, string[]>
  /** Things of the landscape to sit on, by name, with places counted from its corner. */
  seats?: Record<string, readonly SeatSpec[]>
  /** It can lie anywhere in a scene of several regions, because its shaders ask for the place it is told. Without it: only at [0, 0]. */
  anywhere?: boolean
  /** `at`: where its corner lies in the world, in squares. The object is put there, and what `update` hears is counted from there.
   *  Only shaders see the whole world: `positionWorld` and `cameraPosition` minus `at` is what they had before. */
  build(quality: Quality, at?: readonly [number, number]): LandScape
}
export interface LandScape {
  object: Object3D
  /** A picture of the sky and everything around, all the way round and from straight up to straight down (equirectangular). It lights and is mirrored by everything in the scene,
   *  in the place of the plain colors of the mood. `level`: how strong, 1 is as in the picture. `seen`: it also stands behind everything, in the place of the haze. */
  around?: { picture: Texture; level?: number; seen?: boolean }
  /** Called before each picture, with the lamps that stand in the scene, and with everybody on it. `leads`: whom the player is looking after
   *  just now. A wall in front of that one makes way, a wall behind stays. `ours`: one of the party, who may bring light into a dark place, and for whom `openHouses` opens a house. `light`: they carry one that the rules know, such as by a spell. The stage lights figures and ordinary
   *  materials with it by itself; a land that paints itself uses `CarriedGlow`. */
  update(now: number, camera: PerspectiveCamera, lamps: PointLight[], people?: { x: number; y: number; /** How high their feet are. */ up?: number; height: number; leads?: boolean; ours?: boolean; light?: Glow }[]): void
  /** How large the picture of the scene is drawn: its share of the canvas on each side. Pictures of your own, such as a reflection,
   *  need not be finer. Called once before the first picture, and whenever it changes. */
  resize?(share: number): void
  /** How its parts look from now on. */
  setParts?(parts: Record<string, string>): void
  /** Lightning: called for every picture while there is some, and once with level 0 when it is over. For materials that paint themselves. */
  setSky?(light: SkyLight): void
  /** Files of its own, such as the models of houses: how many, and how many are still on their way. The loading screen waits for them.
   *  One that cannot be had counts as come. */
  files?(): { all: number; coming: number }
  dispose(): void
}
export type Asset = LandAsset | DeckAsset | StairsAsset | WallAsset | PropAsset | FloorAsset | FigureAsset

type AssetOf<G extends Asset['group']> = G extends 'wall' | 'door' ? WallAsset : G extends 'floor' ? FloorAsset : G extends 'figure' ? FigureAsset : G extends 'land' ? LandAsset : G extends 'deck' ? DeckAsset : G extends 'stairs' ? StairsAsset : PropAsset

/** Lists of assets with those of a game on top: at the same ID the one of the game counts. */
export const withOwn = (lists: readonly Asset[][], own: Asset[]): Asset[][] => { const ids = new Set(own.map((it) => it.id)); return [...lists.map((list) => list.filter((it) => !ids.has(it.id))), own.filter((it, i) => own.findIndex((o) => o.id === it.id) === i)] }
export class Catalog {
  readonly assets: ReadonlyMap<string, Asset>
  constructor(...lists: Asset[][]) {
    const all = lists.flat()
    this.assets = new Map(all.map((asset) => [asset.id, asset]))
    if (this.assets.size !== all.length) throw new Error('two assets share an id')
  }
  list(...groups: Asset['group'][]): Asset[] {
    return [...this.assets.values()].filter((asset) => groups.includes(asset.group))
  }
  get<G extends Asset['group']>(id: string, ...groups: G[]): AssetOf<G> | undefined {
    const asset = this.assets.get(id)
    return asset && (groups as string[]).includes(asset.group) ? (asset as AssetOf<G>) : undefined
  }
  /** Also the ground of several regions, which has a description in place of a name. */
  land = (id: string): LandAsset | undefined => {
    if (!id.startsWith(JOINED)) return this.get(id, 'land')
    if (!this.#joined.has(id)) this.#joined.set(id, joinedLand(id, this))
    return this.#joined.get(id)
  }
  #joined = new Map<string, LandAsset | undefined>()
  footprint = (id: string): Footprint => {
    const asset = this.assets.get(id)
    if (!asset || !('footprint' in asset)) return { blocks: 'none', x: 0, y: 0 }
    // What shines in the picture shines for the rules. A lamp fades out long before its reach ends.
    const lit = 'lamp' in asset && asset.lamp ? { light: Math.round(asset.lamp.distance * 0.36) * 5 } : {}
    return { ...asset.footprint, ...lit, ...('seats' in asset && asset.seats ? { seats: asset.seats } : {}) }
  }
}
