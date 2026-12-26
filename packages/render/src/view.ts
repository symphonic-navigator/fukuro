// What the stage draws. It knows no rules: whoever uses it translates their world into these views.
// One square is one unit. Scene (x, y) becomes (x, z) in 3D, and y points up.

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
  /** Rough ground, as "x,y". */
  difficult: string[]
}
export type Mood = 'cellar' | 'night' | 'day' | 'cave' | 'tavern'
export interface WallView { asset: string; from: [number, number]; to: [number, number]; thickness: number }
export interface PropView { asset: string; at: [number, number]; turn: number; scale: number }

/** The figure asset and everything it wants to know, such as colors and what is in its hands. */
export interface Look { asset: string; [option: string]: unknown }
export interface ActorView {
  id: string
  look: Look
  /** Corner square, and how many squares wide. */
  at: { x: number; y: number }
  space: number
  /** Color of the base. */
  color: string
  label: string
  /** 0 to 1; undefined hides the bar. */
  health?: number
  /** lying: on the ground but alive. */
  posture: 'standing' | 'prone' | 'lying' | 'dead'
  /** Half transparent. */
  faint?: boolean
  /** Small signs above the head, one or two letters or an emoji each. */
  signs?: string[]
  /** Which way to look, in degrees, 0 is toward greater y. */
  facing?: number
}
export type SquareKind = 'reach' | 'far' | 'area' | 'danger' | 'zone' | 'target' | 'hover' | 'blocked' | 'found'
export interface Overlays {
  /** Squares as "x,y" by kind. Later kinds cover earlier ones. */
  squares?: Partial<Record<SquareKind, Iterable<string>>>
  /** Centers of squares, in order. */
  path?: { x: number; y: number }[]
  /** Steps of the path where someone may strike, by index. */
  risky?: number[]
  /** The creature whose turn it is. */
  active?: string | null
  /** Highlighted creatures, such as possible targets. */
  marked?: string[]
  grid?: boolean
}

export interface Point2 { x: number; y: number }
export type Cue =
  /** `through` are the squares on the way. The figure rounds its corners. */
  | { type: 'move'; who: string; to: Point2; through?: Point2[]; push?: boolean }
  | { type: 'strike'; who: string; target: string; style: 'swing' | 'shoot' | 'bite' }
  | { type: 'cast'; who: string; color: string; at?: { x: number; y: number } }
  | { type: 'projectile'; from: string; to: string | { x: number; y: number }; look: 'arrow' | 'bolt' | 'orb' | 'ray'; color: string }
  | { type: 'burst'; squares: string[]; color: string }
  | { type: 'flash'; who: string; color: string }
  | { type: 'hurt'; who: string }
  | { type: 'dodge'; who: string }
  | { type: 'posture'; who: string; posture: ActorView['posture'] }
  | { type: 'health'; who: string; health: number }
  | { type: 'appear'; actor: ActorView }
  | { type: 'vanish'; who: string }
  | { type: 'text'; who: string; text: string; tone: 'harm' | 'heal' | 'miss' | 'good' | 'info' | 'critical' }
  | { type: 'focus'; who: string }
  /** Turns around to look at a place or at somebody. */
  | { type: 'turn'; who: string; to: string | Point2 }
  | { type: 'wait'; seconds: number }

/** What lies under the pointer. */
export interface Hit {
  square: { x: number; y: number } | null
  /** Exact place on the ground. */
  point: { x: number; y: number } | null
  actor: string | null
  /** Index into walls or props of the scene. */
  thing: { kind: 'wall' | 'prop'; index: number } | null
}
