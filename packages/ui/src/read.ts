// Reads the controllers. Dongles of keyboards and mice also report as one, often in the first slot, so all slots are read and merged.
export type Button = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'lt' | 'rt' | 'back' | 'start' | 'ls' | 'rs' | 'up' | 'down' | 'left' | 'right'
export type Direction = 'up' | 'down' | 'left' | 'right'
export interface Stick { x: number; y: number }
/** The part of the browser's Gamepad that counts here. */
export interface RawPad { id: string; index: number; connected: boolean; mapping: string; axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }
export interface PadState {
  /** Somebody touches a controller right now. */
  used: boolean
  type: 'xbox' | 'ps'
  left: Stick
  right: Stick
  held: Set<Button>
  pressed: Set<Button>
  released: Set<Button>
  /** A step through buttons on the screen, repeated while the direction is held. */
  nav: Direction | null
}
const BUTTONS: Record<Button, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, back: 8, start: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 }
const DEAD = { left: 0.22, right: 0.3 }
const REPEAT = { first: 0.38, next: 0.11 }

/** Sony pads by name or by the number of the maker. The others show the Xbox letters. */
export const isPlayStationPad = (id: string): boolean => /054c|dualsense|dualshock|playstation|ps[345] controller/i.test(id)

/** Nothing inside the dead zone, then from 0 up to 1, in the direction of the stick. */
function stick(x = 0, y = 0, dead: number): Stick {
  const length = Math.hypot(x, y)
  if (!(length > dead)) return { x: 0, y: 0 }
  const share = Math.min(1, (length - dead) / (1 - dead)) / length
  return { x: x * share, y: y * share }
}

export class PadReader {
  #held = new Set<Button>()
  /** What has been seen at rest. A button or stick that never rests belongs to no hand. */
  #rested = new Set<string>()
  #steps = new Steps()
  #type: PadState['type'] = 'xbox'

  read(slots: readonly (RawPad | null)[], dt: number): PadState {
    const pads = slots.filter((pad): pad is RawPad => pad !== null && pad.connected)
    const known = pads.filter((pad) => pad.mapping === 'standard')
    const held = new Set<Button>()
    let [left, right]: [Stick, Stick] = [{ x: 0, y: 0 }, { x: 0, y: 0 }]
    const stronger = (a: Stick, b: Stick) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a)
    for (const pad of pads) {
      const live = (part: string, resting: boolean): boolean => {
        const key = `${pad.index} ${pad.id} ${part}`
        if (resting) this.#rested.add(key)
        return !resting && this.#rested.has(key)
      }
      let touched = false
      for (const [name, index] of Object.entries(BUTTONS) as [Button, number][]) {
        const button = pad.buttons[index]
        if (!button || !live(name, !(button.pressed || button.value > 0.5))) continue
        held.add(name)
        touched = true
      }
      // Sticks only from controllers whose axes are known, if there are any.
      if (known.length === 0 || known.includes(pad)) {
        const [l, r] = [stick(pad.axes[0], pad.axes[1], DEAD.left), stick(pad.axes[2], pad.axes[3], DEAD.right)]
        if (live('left stick', l.x === 0 && l.y === 0)) (left = stronger(left, l), touched = true)
        if (live('right stick', r.x === 0 && r.y === 0)) (right = stronger(right, r), touched = true)
      }
      if (touched) this.#type = isPlayStationPad(pad.id) ? 'ps' : 'xbox'
    }
    // Turning and zooming share the right stick: nobody pushes it perfectly straight.
    if (Math.abs(right.x) > 2 * Math.abs(right.y)) right = { x: Math.sign(right.x) * Math.hypot(right.x, right.y), y: 0 }
    else if (Math.abs(right.y) > 2 * Math.abs(right.x)) right = { x: 0, y: Math.sign(right.y) * Math.hypot(right.x, right.y) }
    const before = this.#held
    this.#held = held
    return {
      used: held.size > 0 || left.x !== 0 || left.y !== 0 || right.x !== 0 || right.y !== 0, type: this.#type, left, right, held,
      pressed: new Set([...held].filter((b) => !before.has(b))), released: new Set([...before].filter((b) => !held.has(b))), nav: this.#steps.read(held, left, dt),
    }
  }
}
/** One step through buttons on the screen, then more of them while the direction is held. */
export class Steps {
  #nav: { way: Direction; wait: number } | null = null
  read(held: ReadonlySet<Button>, { x, y }: Stick, dt: number): Direction | null {
    const pushed = Math.hypot(x, y) > 0.6 ? (Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up')) : null
    const way = (['up', 'down', 'left', 'right'] as const).find((d) => held.has(d)) ?? pushed
    if (!way) return (this.#nav = null)
    if (this.#nav?.way !== way) {
      this.#nav = { way, wait: REPEAT.first }
      return way
    }
    this.#nav.wait -= dt
    if (this.#nav.wait > 0) return null
    this.#nav.wait = REPEAT.next
    return way
  }
}
