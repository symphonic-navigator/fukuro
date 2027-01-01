// A critical hit in slow motion: the camera comes close and goes around, and time nearly stands still just before the blow lands.
// Plain numbers, nothing is drawn here. stage.ts plays it.
import type { CameraReport } from './camera.ts'
import type { Place } from './framing.ts'

/** How a blow is staged. All times are on the clock on the wall. */
export interface Staging {
  /** From the beginning of the blow, or of the flight of an arrow, until it lands. */
  seconds: number
  /** How long the picture stays there after that, still in slow motion. */
  after: number
  /** How far the camera goes around, in degrees. At least so far, and then on to where both can be seen from the side. 0: it only comes closer. */
  turn: number
  /** How close it comes, in squares, for people of the usual size. */
  close: number
  /** How far it looks down in the end, in degrees. */
  tilt: number
}
/** In a fight: it hardly costs any time. */
export const SHORT: Staging = { seconds: 0.6, after: 0.25, turn: 45, close: 6.5, tilt: 24 }
/** In the middle of something else, such as a charge: closer and slower, and no way round. */
export const NEAR: Staging = { ...SHORT, turn: 0, close: 8, tilt: 32 }
/** For whoever wants to enjoy it, and for looking at a fight again. Any length will do: `{ ...GREAT, seconds: 5 }`. */
export const GREAT: Staging = { seconds: 2.4, after: 0.8, turn: 170, close: 5.5, tilt: 12 }
/** What the player has chosen for critical hits in a fight. */
export type Criticals = 'short' | 'great' | 'none'

type Seen = Pick<CameraReport, 'at' | 'rotation' | 'tilt' | 'zoom'>
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const soft = (n: number) => { const t = clamp(n); return t * t * (3 - 2 * t) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Of the whole time the camera needs so much to come close. */
const COMES = 0.6
/** So far from the side is best: one sees the blow, and a little of a face. */
const ASLANT = 25
/** How tall people are, in squares. For giants it stays farther away. */
const USUAL = 1.35

type Spot = Pick<Place, 'x' | 'y'>
/** Who stands between the camera and the blow costs so many degrees more to go around. */
const HIDES = 90
/** How far the camera can go back from a place, in squares, before it stands in a wall. `rotation` in degrees. */
export type Free = (from: Spot, rotation: number) => number
/** A wall where the camera should stand costs so much, if it leaves no room at all. */
const SHUT = 240
/** How far to turn, in degrees, so that it ends beside the line from one to the other. The nearest such place that is at least `least` away, rather one where none of the `others` stands before them. */
export function turnTo(rotation: number, from: Spot, to: Spot, least: number, others: readonly Spot[] = [], zoom = SHORT.close, freeAt: Free = () => Infinity): number {
  if (least <= 0) return 0
  // The camera stands toward (sin, cos) of its rotation.
  const along = (Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI
  const ways = [90 - ASLANT, 90 + ASLANT, -90 - ASLANT, -90 + ASLANT].flatMap((side) => {
    const right = (((along + side - rotation) % 360) + 360) % 360
    return [right, right - 360]
  }).filter((it) => Math.abs(it) >= least)
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  const cost = (way: number) => {
    const angle = ((rotation + way) * Math.PI) / 180
    const [x, y] = [Math.sin(angle), Math.cos(angle)]
    const before = others.filter((it) => {
      const [dx, dy] = [it.x - middle.x, it.y - middle.y]
      const ahead = dx * x + dy * y
      return ahead > 0.3 && ahead < zoom + 0.5 && Math.abs(dx * y - dy * x) < 0.9
    })
    return Math.abs(way) + before.length * HIDES + SHUT * (1 - Math.min(1, freeAt(middle, rotation + way) / zoom))
  }
  return ways.reduce((best, it) => (cost(it) < cost(best) ? it : best))
}

/** The way of the camera. `share`: how much of the time until the blow lands has gone, above 1 after it. `at`: what it looks at by then. */
export function flightOf(start: Seen, from: Place, to: Place, { turn, close, tilt }: Staging, others: readonly Spot[] = [], freeAt?: Free): (share: number, at: { x: number; y: number }) => Seen {
  const zoom = close * Math.max(1, (from.tall ?? USUAL) / USUAL, (to.tall ?? USUAL) / USUAL)
  // An arrow is seen where it lands.
  const far = Math.hypot(to.x - from.x, to.y - from.y)
  const near = far > 3 ? { x: to.x - ((to.x - from.x) / far) * 1.5, y: to.y - ((to.y - from.y) / far) * 1.5 } : from
  const around = turnTo(start.rotation, near, to, turn, others, zoom, freeAt)
  return (share, at) => {
    const close = soft(share / COMES)
    return {
      at: [mix(start.at[0], at.x, close), mix(start.at[1], at.y, close)],
      // Whoever is closer already stays there.
      zoom: mix(start.zoom, Math.min(start.zoom, zoom), close), tilt: mix(start.tilt, Math.min(start.tilt, tilt), close),
      // It never stands quite still, or the picture would look broken.
      rotation: start.rotation + around * soft(share) + Math.sign(around) * 6 * Math.max(0, share - 1),
    }
  }
}

/** How fast time has to go so that what still takes `table` seconds is done in `wall` seconds: at first quickly, then slower and slower, until it nearly stands. */
export const rateFor = (table: number, wall: number): number => (table <= 0 ? 1 : Math.max(0.004, Math.min(1, (SHARPLY * table) / Math.max(0.001, wall))))
const SHARPLY = 2.2
/** Long enough for a blow that takes `table` seconds by itself. */
export const atLeast = (seconds: number, table: number): number => Math.max(seconds, table * 1.3)
/** No closer than this, even between walls: then they make way. */
const CLOSEST = 2.6
/** Keeps the camera in the room. It comes closer quickly, and goes back gently, so that it does not jump where a wall ends. */
export function keepInside(zoom: number, free: number, before: number, dt: number): number {
  const wanted = Math.min(zoom, Math.max(CLOSEST, free - 0.4))
  if (wanted >= zoom && before >= zoom) return zoom
  return Math.min(zoom, before + (wanted - before) * (1 - Math.exp(-dt * (wanted < before ? 16 : 5))))
}
