// What the stage draws. It knows no rules: whoever uses it translates their world into these views.
// One square is one unit. Scene (x, y) becomes (x, z) in 3D, and y points up.

import type { Staging } from './flight.ts'
import type { CarriedLight } from './carried.ts'

export interface SceneView {
  size: [number, number]
  floor: string
  /** A landscape in place of the floor. */
  land?: string | undefined
  /** How the parts of the land look, by name. */
  parts?: Record<string, string>
  /** From where the camera looks at first, in degrees. 45 is from the lower right. */
  rotation?: number
  mood: Mood
  walls: WallView[]
  props: PropView[]
  /** Storeys and bridges above the ground. */
  floors?: FloorView[]
  stairs?: StairsView[]
  /** Doors, hatches and levers. What moves in them follows their state. */
  objects?: ObjectView[]
  /** Rough ground, as "x,y". */
  difficult: string[]
  /** A line around it, where the picture goes on beyond its edge. */
  edge?: boolean
}
/** The light of a scene, in colors and strengths. `sunFrom`: right, up, towards us. The same object is the same light. */
export interface Mood { sky: string; ground: string; ambient: number; sun: string; sunLevel: number; sunFrom: readonly [number, number, number]; fog: string; lamps: number; exposure: number }
/** Heights are feet above the ground: five of them are as high as a square is wide. */
export interface WallView { asset: string; from: [number, number]; to: [number, number]; thickness: number; height?: number | undefined }
export interface PropView { asset: string; at: [number, number]; turn: number; scale: number; height?: number | undefined; /** A color over its own, for things that take one. */ tint?: string | undefined }
export interface FloorView { asset: string; at: [number, number]; size: [number, number]; turn: number; height: number; thickness: number }
/** From the lower end to the upper one. Ladders too. */
export interface StairsView { asset: string; from: [number, number]; to: [number, number]; width: number; bottom: number; top: number }
export interface ObjectView { key: string; asset: string; at: [number, number]; /** Along itself and across. */ size: [number, number]; turn: number; height: number; state: string }

/** The figure asset and everything it wants to know, such as colors and what is in its hands. */
export interface Look { asset: string; [option: string]: unknown }
export interface ActorView {
  id: string
  look: Look
  /** Corner square, and how many squares wide. */
  at: { x: number; y: number; /** Feet above the ground. */ height?: number; /** Feet below it, in a hole: as deep as it is drawn, see `shownDepth`. */ down?: number; /** On the wall of the hole, not on a floor. */ hangs?: boolean }
  space: number
  /** Color of the base. Undefined: they stand without one, as in a picture. */
  color?: string
  label: string
  /** 0 to 1; undefined hides the bar. */
  health?: number
  /** lying: on the ground but alive. sitting: has had enough, and sits where it stood. */
  posture: 'standing' | 'prone' | 'lying' | 'dead' | 'sitting'
  /** The movement they stay in until this is gone, such as sitting on the ground. Whoever walks or fights leaves it. */
  stays?: string
  /** Nothing else is left of them. Only the dead. */
  remains?: 'ashes'
  /** Half transparent. */
  faint?: boolean
  /** One of the party. A dark landscape can give them light. */
  ours?: boolean
  /** Fights against the party. Their bar has points instead of round ends. */
  against?: boolean
  /** Small signs above the head, one or two letters or an emoji each. */
  signs?: string[]
  /** What is so bad that it stands above the head as long as it lasts, in a word each. It blinks, except on enemies. */
  states?: string[]
  /** Lies there below 0 hit points: instead of the bar of health it shows how far it is to the end. */
  dying?: {
    /** 0 to 1. */
    share: number
    /** Such as "−5 / −14". */
    text: string
    /** What the next roll can do, or that there is none to come. */
    hope: string
    stable: boolean
    /** Death waits at the end. */
    deadly: boolean
  }
  /** Which way to look, in degrees, 0 is toward greater y. */
  facing?: number
  seat?: Seat | null
  /** The light it carries, such as a torch or a spell. */
  light?: CarriedLight | null
}
/** A place to sit: its middle, its height above the ground in feet, and which way one looks, in degrees. */
export interface Seat { at: readonly [number, number]; height: number; facing: number }
/** `reach`: one can walk there and still act. `far`: there, and no action is left. `works`: under somebody on whom the skill in hand does all that it is made for. `range`: as far as it goes. */
export type SquareKind = 'range' | 'place' | 'reach' | 'far' | 'through' | 'area' | 'danger' | 'zone' | 'target' | 'hover' | 'blocked' | 'found' | 'watched' | 'glimpsed' | 'hidden'
/** What lies on the ground, such as water or fire. `look` is the name of a paint, `sign` another one over it. */
export interface GroundView { look: string; /** What steps in it sound like, if not like what lies under it. */ steps?: string | undefined; /** Without it: that of the paint. */ color?: string | undefined; sign?: { look: string; color?: string | undefined } | undefined; /** As "x,y" or "x,y,layer". */ squares: readonly string[]; /** Of a hole: how deep it is, in feet. */ feet?: number | undefined }
export interface Overlays {
  /** What lies there. Those that lie higher come later. */
  ground?: readonly GroundView[]
  /** Squares as "x,y" or "x,y,layer" by kind. Later kinds cover earlier ones. */
  squares?: Partial<Record<SquareKind, Iterable<string>>>
  /** Squares that do not lie on the ground, in feet. */
  raised?: Record<string, number>
  /** Centers of squares, in order. */
  path?: Point2[]
  /** Steps of the path where someone may strike, by index. */
  risky?: number[]
  /** The creature whose turn it is. */
  active?: string | null
  /** Highlighted creatures, such as possible targets. */
  marked?: string[]
  /** Small signs on places that are good for something because of where friends stand: `flanking` from two sides, `team` for everything else. */
  helps?: { at: Point2; kind: 'flanking' | 'team' }[]
  /** Who works together with whom right now, or would. With `head` it points at an enemy. `free`: so much is left out before `to`, in squares. */
  pairs?: { from: Point2; to: Point2; free?: number; head?: boolean; faint?: boolean }[]
  /** Straight runs, such as those of a charge. `faint`: not the one that is meant right now. `risky`: somebody may strike on the way. `shut`: it is not possible. */
  runs?: { from: Point2; to: Point2; risky?: boolean; faint?: boolean; shut?: boolean }[]
  /** Who would strike on the way, and where: an arrow from them, with a few letters on it, such as the chance to hit. */
  strikes?: { from: Point2; to: Point2; text: string }[]
  /** A few letters over the heads of creatures, such as a chance to hit, or why not. */
  notes?: Readonly<Record<string, Mark>>
  grid?: boolean
}

/** What a skill, a song or an area does to somebody. The shape of the ring around their feet says it, the color says whether the player wants it. `sure`: a full ring. `maybe`: a broken one, a roll decides. `cold`: a thin gray one with a stroke through it. */
export type Fate = 'sure' | 'maybe' | 'cold'
/** `bad`: the player would rather not, such as a friend in the fire. Without `fate` there are only the words. */
export interface Mark { text: string; fate?: Fate; bad?: boolean }

export interface Point2 { x: number; y: number; /** Feet above the ground. */ height?: number }
/** Something to hear while a cue goes on. `at`: after this share of it, 0 is at once. `names`: the first of these that somebody has recorded. The stage only says when and where. */
export interface CueSound { at: number; names: readonly string[]; /** 1 is as usual. */ loud?: number }
/** What is bad for the party: `grave` nobody may miss, `wound` is a critical blow. `dealt`: damage that others take. */
export type Bad = 'grave' | 'bad' | 'wound' | 'dealt'
/** A critical hit in slow motion. "usual": as the player has chosen it. "near": only closer and slower. Or said exactly, whatever the player has chosen. */
export type Staged = 'usual' | 'near' | Staging
export type Cue = { sounds?: readonly CueSound[] } & (
  /** `through` are the squares on the way. The figure rounds its corners. */
  | { type: 'move'; who: string; to: Point2 & { /** Into a hole, as in `ActorView`. */ down?: number; hangs?: boolean }; through?: Point2[]; push?: boolean
      /** They rush at somebody: a jerk, and they are there, with streaks of wind behind them. It ends slow motion that a `rush` has begun. */
      rush?: boolean
      /** A rush gets there no sooner than after so many seconds. They gather themselves that much longer first. */
      arrives?: number }
  | { type: 'strike'; who: string; target: string; style: 'swing' | 'shoot' | 'bite'; /** A clip of the model in the place of the usual one. */ clip?: string; /** Right out of a rush: the arm is up already. */ rush?: boolean; staged?: Staged }
  /** Slow motion in the middle of a rush, for a blow at whoever rushes past. `again`: it is not the first one in this rush, and goes by faster. It lasts until `slow` is false or they rush on. */
  | { type: 'rush'; who: string; slow: boolean; again?: boolean }
  /** Throws itself against somebody, to push them back. */
  | { type: 'shove'; who: string; target: string }
  | { type: 'cast'; who: string; color: string; at?: Point2 }
  | { type: 'projectile'; from: string; to: string | Point2; look: 'arrow' | 'bolt' | 'orb' | 'ray'; color: string; staged?: Staged }
  | { type: 'burst'; squares: string[]; color: string; /** Feet above the ground. */ height?: number }
  | { type: 'flash'; who: string; color: string }
  /** A ring of light runs over the squares, from somebody up to `reach`, in squares: a song begins. `rim`: they have an edge, and it lights up. Whom it reaches flashes as it passes. */
  | { type: 'wave'; who: string; squares: string[]; reach: number; rim: boolean; color: string; reached: string[] }
  | { type: 'hurt'; who: string }
  | { type: 'dodge'; who: string }
  | { type: 'posture'; who: string; posture: ActorView['posture'] }
  /** Ends in lava as in an early cartoon: a leap, circles with a burning seat, soot, two eyes, a heap of ashes. `stays`: no heap, they fall over as `posture` says and the soot is gone again.
   *  `cries`: what they shout while they run, and what the heap has to say. */
  | { type: 'burnt'; who: string; stays?: 'lying' | 'dead'; cries?: readonly [string, string?] }
  | { type: 'health'; who: string; health: number }
  | { type: 'appear'; actor: ActorView }
  | { type: 'vanish'; who: string }
  | { type: 'text'; who: string; text: string; tone: 'harm' | 'heal' | 'miss' | 'good' | 'info' | 'critical' | Bad }
  | { type: 'focus'; who: string }
  /** Turns around to look at a place or at somebody. */
  | { type: 'turn'; who: string; to: string | Point2 }
  /** Something hidden has come to light there: it glows, and the camera shows it, together with whoever has found it if they are near. */
  | { type: 'gleam'; who: string; at: Point2; color: string }
  /** Something great: the camera goes there, everything waits for so many seconds, and `slow` is how fast it goes on meanwhile, 1 as usual. Whoever plays the film writes the words. */
  | { type: 'moment'; who: string; kind: 'fell' | 'boss'; title: string; sub: string; seconds: number; slow: number }
  /** What has become of somebody, in words. Nothing moves and nobody waits: whoever plays the film writes them. "slain": good for the party, "lost": sad. */
  | { type: 'fate'; who: string; kind: 'slain' | 'lost'; title: string; text: string }
  | { type: 'wait'; seconds: number })
/** Whom the camera goes along with by itself. `target`: whoever acts, and what they aim at. `actor`: whoever acts. `mine`: only the party. */
export type Follow = 'target' | 'actor' | 'mine' | 'never'

/** Where a figure is that somebody moves by themselves, picture by picture. `pace`: squares per second, 0 to stand. */
export interface Pose { id: string; x: number; y: number; height: number; /** Degrees. */ facing: number; pace: number; /** Sits here. The figure goes there and back by itself. */ seat?: Seat | null; /** On tiptoe: it crouches, standing and walking. */ sneaks?: boolean; /** The light it carries just now. Missing: as before. */ light?: CarriedLight | null }
export type ThingKind = 'wall' | 'prop' | 'floor' | 'stairs' | 'object'

/** What lies under the pointer. */
export interface Hit {
  square: { x: number; y: number } | null
  /** Exact place on the ground, or on a floor above it. */
  point: Point2 | null
  actor: string | null
  /** Index into the lists of the scene. */
  thing: { kind: ThingKind; index: number } | null
}
