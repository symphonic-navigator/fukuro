// The keyboard as a controller. While a window is open the keys do what its buttons do, so there is one table of deeds and one light for both.
import { Steps, type Button, type PadState } from './read.ts'

const KEYS: Record<string, Button> = { enter: 'a', ' ': 'a', f: 'a', escape: 'b', x: 'x', y: 'y', q: 'lb', e: 'rb', c: 'rs', pageup: 'up', pagedown: 'down', ',': 'left', '.': 'right' }
const WAYS: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] }
/** What somebody who writes in a field can do without. */
const FROM_FIELD = new Set(['enter', 'escape', 'tab', 'arrowup', 'arrowdown'])
export interface KeyPress { key: string; shiftKey?: boolean; repeat?: boolean }

export class KeyPad {
  #buttons = new Map<string, Button>()
  #ways = new Map<string, [number, number]>()
  #pressed = new Set<Button>()
  #released = new Set<Button>()
  /** A direction that was let go before anybody looked. */
  #tapped: [number, number] | null = null
  #steps = new Steps()
  /** Shift is held: the arrows mark what they pass. */
  shift = false

  /** Says whether the key means something here. `writing`: the key would go into a field. */
  press({ key: raw, shiftKey = false, repeat = false }: KeyPress, writing = false): boolean {
    const key = raw.toLowerCase()
    this.shift = shiftKey || key === 'shift'
    if (writing && !FROM_FIELD.has(key)) return false
    const way = WAYS[key]
    if (way) {
      if (!repeat) this.#tapped = way
      this.#ways.set(key, way)
      return true
    }
    const button = key === 'tab' ? (shiftKey ? 'lt' : 'rt') : KEYS[key]
    if (!button) return false
    if (!repeat) this.hold(key, button)
    return true
  }
  /** A key that is a button only for now, such as the one that holds a wheel open. Not `fresh`: it was pressed for something else already, and only letting go counts. */
  hold(key: string, button: Button, fresh = true): void {
    this.#buttons.set(key.toLowerCase(), button)
    if (fresh) this.#pressed.add(button)
  }
  release(raw: string): boolean {
    const key = raw.toLowerCase()
    if (key === 'shift') this.shift = false
    this.#ways.delete(key)
    const button = this.#buttons.get(key)
    if (!button) return false
    this.#buttons.delete(key)
    this.#released.add(button)
    return true
  }
  /** The window lost the keys, and nobody tells what is let go. */
  clear(): void {
    this.shift = false
    this.#buttons.clear()
    this.#ways.clear()
    this.#pressed.clear()
    this.#released.clear()
    this.#tapped = null
  }
  read(dt: number): PadState {
    let [x, y] = [0, 0]
    for (const [dx, dy] of this.#ways.size > 0 ? this.#ways.values() : this.#tapped ? [this.#tapped] : []) (x += dx, y += dy)
    this.#tapped = null
    const length = Math.hypot(x, y) || 1
    const left = { x: x / length, y: y / length }
    const [pressed, released] = [this.#pressed, this.#released]
    this.#pressed = new Set()
    this.#released = new Set()
    const held = new Set([...this.#buttons.values(), ...pressed])
    return { used: held.size > 0 || x !== 0 || y !== 0, type: 'xbox', left, right: { x: 0, y: 0 }, held, pressed, released, nav: this.#steps.read(new Set(), left, dt) }
  }
}
/** Two hands on the same game. Whoever pushes harder steers. */
export function together(a: PadState, b: PadState): PadState {
  const both = <T>(p: Set<T>, q: Set<T>) => new Set([...p, ...q])
  const stronger = (p: PadState['left'], q: PadState['left']) => (Math.hypot(q.x, q.y) > Math.hypot(p.x, p.y) ? q : p)
  return { used: a.used || b.used, type: a.type, left: stronger(a.left, b.left), right: stronger(a.right, b.right), held: both(a.held, b.held), pressed: both(a.pressed, b.pressed), released: both(a.released, b.released), nav: a.nav ?? b.nav }
}
