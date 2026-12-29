// What the buttons do right now, as data. The same table runs the buttons and writes the line of hints, so the two cannot disagree.
import type { Button, PadState } from './read.ts'

export type Control = Button | 'left-stick' | 'right-stick' | 'dpad'
export interface Deed {
  words: string
  /** On the press; if there is something for holding too, on a short press. */
  run?: () => void
  /** The keys that do it on a keyboard, if the button has none. */
  keys?: string
  hold?: { words: string; run: () => void; after?: number; /** The keys that do it on a keyboard, if they are others than those of the button. */ keys?: string }
  /** Works, but the line of hints has enough to say without it. */
  quiet?: boolean
}
export type Deeds = Partial<Record<Control, Deed>>
export interface Layer {
  name: string
  deeds: Deeds
  /** Nothing below counts, as in a window. */
  stops?: boolean
}
export interface Hint { controls: Control[]; words: string; hold: boolean; /** What does it on a keyboard, instead of the button. */ keys?: string }

/** The last layer lies on top. */
export function resolve(layers: Layer[]): Deeds {
  const result: Deeds = {}
  for (const layer of [...layers].reverse()) {
    for (const [control, deed] of Object.entries(layer.deeds) as [Control, Deed][]) result[control] ??= deed
    if (layer.stops) break
  }
  return result
}
const ORDER: Control[] = ['left-stick', 'dpad', 'a', 'b', 'x', 'y', 'lb', 'rb', 'lt', 'rt', 'rs', 'ls', 'start', 'back', 'right-stick', 'up', 'down', 'left', 'right']
/** Controls that do the same share their words. */
export function hintsOf(deeds: Deeds): Hint[] {
  const hints: Hint[] = []
  const add = (control: Control, words: string, hold: boolean, keys?: string) => {
    const same = hints.find((h) => h.words === words && h.hold === hold)
    if (same) same.controls.push(control)
    else hints.push({ controls: [control], words, hold, ...(keys ? { keys } : {}) })
  }
  for (const control of ORDER) {
    const deed = deeds[control]
    if (!deed || deed.quiet) continue
    if (deed.words) add(control, deed.words, false, deed.keys)
    if (deed.hold?.words) add(control, deed.hold.words, true, deed.hold.keys)
  }
  return hints
}

/** How long a button has to be held, in seconds. */
export const HOLD = 0.5
/** Runs the table: short presses, long presses, and how far a long one has come. */
export class DeedRunner {
  #held = new Map<Button, number>()
  /** The button that is on its way to a long press. */
  holding: Button | null = null

  step(deeds: Deeds, pad: Pick<PadState, 'pressed' | 'held' | 'released'>, dt: number): void {
    for (const button of pad.pressed) {
      const deed = deeds[button]
      if (deed?.hold) this.#held.set(button, 0)
      else deed?.run?.()
    }
    for (const [button, before] of [...this.#held]) {
      const deed = deeds[button]
      if (pad.released.has(button) || !pad.held.has(button) || !deed?.hold) {
        this.#held.delete(button)
        if (pad.released.has(button)) deed?.run?.()
        continue
      }
      const now = before + (pad.pressed.has(button) ? 0 : dt)
      if (now < (deed.hold.after ?? HOLD)) this.#held.set(button, now)
      else {
        this.#held.delete(button)
        deed.hold.run()
      }
    }
    this.holding = [...this.#held.keys()][0] ?? null
  }
  /** Something else has begun: what is still held means nothing any more. */
  forget(): void {
    this.#held.clear()
    this.holding = null
  }
}

/** Which piece of a wheel a stick points at. The first piece is at the top, the others follow clockwise. */
export function wheelIndex(stick: { x: number; y: number }, count: number): number | null {
  if (count === 0 || Math.hypot(stick.x, stick.y) < 0.4) return null
  const turn = Math.atan2(stick.x, -stick.y) / (2 * Math.PI)
  return Math.round((turn + 1) * count) % count
}
