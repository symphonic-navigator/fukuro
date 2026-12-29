// Two hands on a controller, for tests: what fingers cannot do, a test cannot do either. Nothing in a game uses this.
//   left thumb: left stick or cross           right thumb: right stick or the four buttons
//   left index finger: L1 or L2               right index finger: R1 or R2
//   Create (View) is a long way for the left thumb, Options (Menu) for the right one, unless there are paddles.
// All lengths and times below are estimates, not measurements of a hand. They are there to compare ways of doing the same thing with each other.
import type { Control } from './deeds.ts'
import type { Button, Stick } from './read.ts'

export type Finger = 'left thumb' | 'left index finger' | 'right thumb' | 'right index finger'
export type Side = 'left' | 'right'
export type Shape = 'ps' | 'xbox'
export interface Grip {
  /** Where the sticks are: side by side below, or the left one above the cross. */
  shape: Shape
  /** Buttons that lie on paddles as well: other fingers press them, and the thumbs stay where they are. */
  paddles: readonly Button[]
  /** By how many degrees a thumb misses the direction it wants, now to one side, now to the other. */
  slip: number
  /** 1 is somebody who knows the buttons. 2 needs twice as long for every way. */
  calm: number
}
/** What the controller says at one moment: four axes and sixteen buttons from 0 to 1, in the order of browsers. */
export interface Frame { axes: readonly number[]; buttons: readonly number[] }
export interface Effort {
  presses: number
  /** Presses that had to be long. */
  holds: number
  /** What was used, one after the other. Whoever goes on with the same thing uses it once. */
  uses: Use[]
  /** Ways to Create and Options. */
  reaches: number
  /** How often a stick had to be let go because its thumb was needed elsewhere. */
  dropped: number
}

export interface Use { finger: Finger; group: Group }

export const FRAME = 1 / 60
/** Seconds: a way at all, every millimetre of it, from L1 to L2, how long a tap lasts, how long a stick and a trigger travel, and shifting the grip. */
const TIME = { way: 0.08, mm: 0.0035, index: 0.12, tap: 0.08, stick: 0.07, trigger: 0.035, grip: 0.15 }
/** From here on a press counts as a long one. */
const LONG = 0.2
const BUTTONS: readonly Button[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'back', 'start', 'ls', 'rs', 'up', 'down', 'left', 'right']
const FAR: readonly Control[] = ['back', 'start']

const FINGER: Record<Control, Finger> = {
  'left-stick': 'left thumb', ls: 'left thumb', dpad: 'left thumb', up: 'left thumb', down: 'left thumb', left: 'left thumb', right: 'left thumb', back: 'left thumb',
  'right-stick': 'right thumb', rs: 'right thumb', a: 'right thumb', b: 'right thumb', x: 'right thumb', y: 'right thumb', start: 'right thumb',
  lb: 'left index finger', lt: 'left index finger', rb: 'right index finger', rt: 'right index finger',
}
export const fingerOf = (control: Control): Finger => FINGER[control]
/** What a finger reaches without changing over. */
export type Group = 'left stick' | 'cross' | 'Create' | 'right stick' | 'buttons' | 'Options' | 'L1' | 'L2' | 'R1' | 'R2'
const GROUP: Record<Control, Group> = {
  'left-stick': 'left stick', ls: 'left stick', dpad: 'cross', up: 'cross', down: 'cross', left: 'cross', right: 'cross', back: 'Create',
  'right-stick': 'right stick', rs: 'right stick', a: 'buttons', b: 'buttons', x: 'buttons', y: 'buttons', start: 'Options', lb: 'L1', lt: 'L2', rb: 'R1', rt: 'R2',
}
export const groupOf = (control: Control): Group => GROUP[control]
/** A stick and pressing it down are the same place. */
const placeOf = (control: Control): Control => (control === 'ls' ? 'left-stick' : control === 'rs' ? 'right-stick' : control)

/** Millimetres, to the right and down, from the middle of the cross or of the four buttons. */
const PLACES: Record<Shape, Partial<Record<Control, readonly [number, number]>>> = {
  ps: { 'left-stick': [23, 23], back: [16, -17], 'right-stick': [-23, 23], start: [-16, -17] },
  xbox: { 'left-stick': [-19, -23], back: [16, -25], 'right-stick': [-19, 23], start: [-28, -2] },
}
const AROUND: Partial<Record<Control, readonly [number, number]>> = { up: [0, -10], down: [0, 10], left: [-10, 0], right: [10, 0], y: [0, -12], a: [0, 12], x: [-12, 0], b: [12, 0], dpad: [0, 0] }

/** Somebody wants more than fingers can do. */
export class TooFewFingers extends Error {}

/** Can all of this be held at the same moment? If not: the finger that would have to be in two places. */
export function clash(controls: readonly Control[], paddles: readonly Button[] = []): { finger: Finger; controls: Control[] } | null {
  const busy = new Map<Finger, Control[]>()
  for (const control of controls) {
    if (paddles.includes(control as Button)) continue
    const finger = fingerOf(control)
    const on = busy.get(finger) ?? []
    busy.set(finger, on)
    on.push(control)
    if (new Set(on.map(placeOf)).size > 1) return { finger, controls: on }
  }
  return null
}

export class Hands {
  readonly grip: Grip
  effort: Effort = { presses: 0, holds: 0, uses: [], reaches: 0, dropped: 0 }
  /** Seconds since the hands took the controller. */
  get now(): number { return this.#frames * FRAME }
  #frames = 0
  #show: (frame: Frame) => void
  #at: Record<Finger, Control> = { 'left thumb': 'left-stick', 'right thumb': 'a', 'left index finger': 'lt', 'right index finger': 'rt' }
  #held = new Map<Button, number>()
  #values = new Map<Button, number>()
  #sticks: Record<Side, Stick> = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }
  #missed = 1

  /** `show` gets every moment, sixty in a second. */
  constructor(show: (frame: Frame) => void, grip: Partial<Grip> = {}) {
    this.#show = show
    this.grip = { shape: 'ps', paddles: [], slip: 8, calm: 1, ...grip }
  }

  /** Nothing moves, whatever is held stays held. */
  wait(seconds: number): void {
    for (let i = Math.max(1, Math.round(seconds / FRAME)); i > 0; i--) {
      this.#frames++
      const { left, right } = this.#sticks
      this.#show({ axes: [left.x, left.y, right.x, right.y], buttons: BUTTONS.map((button) => this.#values.get(button) ?? 0) })
    }
  }
  /** Goes there, presses, lets go. */
  tap(button: Button, seconds = TIME.tap): void {
    this.hold(button)
    this.wait(seconds)
    this.release(button)
  }
  hold(button: Button): void {
    if (this.#held.has(button)) throw new TooFewFingers(`${button} is held already.`)
    if (!this.grip.paddles.includes(button)) this.#go(button)
    if (button === 'lt' || button === 'rt') this.#travel(TIME.trigger, (t) => this.#values.set(button, t))
    this.#values.set(button, 1)
    this.#held.set(button, this.now)
    this.effort.presses++
  }
  release(button: Button): void {
    const since = this.#held.get(button)
    if (since === undefined) throw new TooFewFingers(`${button} is not held.`)
    if (this.now - since >= LONG) this.effort.holds++
    this.#held.delete(button)
    this.#values.delete(button)
    this.wait(FRAME * 2)
  }
  /** Pushes a stick that way and keeps it there. */
  push(side: Side, to: Stick): void {
    this.#go(side === 'left' ? 'left-stick' : 'right-stick')
    const miss = ((this.#missed = -this.#missed) * this.grip.slip * Math.PI) / 180
    const [x, y] = [to.x * Math.cos(miss) - to.y * Math.sin(miss), to.x * Math.sin(miss) + to.y * Math.cos(miss)]
    this.#swing(side, { x, y })
  }
  /** Lets a stick go. The thumb stays on it. */
  let(side: Side): void {
    const { x, y } = this.#sticks[side]
    if (!x && !y) return
    this.#swing(side, { x: -x * 0.12, y: -y * 0.12 })
    this.#sticks[side] = { x: 0, y: 0 }
    this.wait(FRAME)
  }
  /** Lets go of everything. */
  rest(): void {
    for (const button of [...this.#held.keys()]) this.release(button)
    this.let('left')
    this.let('right')
  }

  #swing(side: Side, to: Stick): void {
    const from = this.#sticks[side]
    this.#travel(TIME.stick, (t) => { this.#sticks[side] = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t } })
  }
  #travel(seconds: number, set: (t: number) => void): void {
    const steps = Math.max(2, Math.round(seconds / FRAME))
    for (let i = 1; i <= steps; i++) {
      set(i / steps)
      this.wait(FRAME)
    }
  }
  #go(to: Control): void {
    const finger = fingerOf(to)
    const from = this.#at[finger]
    const busy = [...this.#held.keys()].find((button) => !this.grip.paddles.includes(button) && fingerOf(button) === finger)
    // The thumb that holds a stick down may still move it.
    if (busy && placeOf(busy) !== placeOf(to)) throw new TooFewFingers(`The ${finger} is needed for ${to}, but it holds ${busy}.`)
    const last = this.effort.uses.findLast((use) => use.finger === finger)
    if (last?.group !== groupOf(to)) this.effort.uses.push({ finger, group: groupOf(to) })
    if (placeOf(from) === placeOf(to)) return
    const side: Side | null = finger === 'left thumb' ? 'left' : finger === 'right thumb' ? 'right' : null
    if (side && (this.#sticks[side].x || this.#sticks[side].y)) {
      this.effort.dropped++
      this.let(side)
    }
    const far = FAR.includes(to)
    if (far) this.effort.reaches++
    this.wait((side ? TIME.way + TIME.mm * this.#way(from, to) + (far || FAR.includes(from) ? TIME.grip : 0) : TIME.index) * this.grip.calm)
    this.#at[finger] = to
  }
  #way(from: Control, to: Control): number {
    const spot = (control: Control) => PLACES[this.grip.shape][placeOf(control)] ?? AROUND[control]!
    const [[ax, ay], [bx, by]] = [spot(from), spot(to)]
    return Math.hypot(ax - bx, ay - by)
  }
}
