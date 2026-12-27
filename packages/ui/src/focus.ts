// Walks through the buttons on the screen with a controller. The mark is an attribute of its own and no focus of the browser,
// so that it can also stand on a disabled button and tell why it is disabled.
import type { Control } from './deeds.ts'
import type { Direction } from './read.ts'

export interface Box { left: number; top: number; right: number; bottom: number }
/** Index of the closest box in a direction. To the sides the same row comes first; up and down the next row does. */
export function nearest(from: Box, boxes: Box[], way: Direction): number | null {
  const upright = way === 'up' || way === 'down'
  const sign = way === 'right' || way === 'down' ? 1 : -1
  const along = (b: Box): [number, number] => (upright ? [b.top, b.bottom] : [b.left, b.right])
  const across = (b: Box): [number, number] => (upright ? [b.left, b.right] : [b.top, b.bottom])
  const middle = ([a, b]: [number, number]) => (a + b) / 2
  let best: { index: number; score: number } | null = null
  boxes.forEach((box, index) => {
    if (box === from || (middle(along(box)) - middle(along(from))) * sign < 3) return
    const [near, far] = [along(from), along(box)]
    const gap = Math.max(0, sign > 0 ? far[0] - near[1] : near[0] - far[1])
    const [a, b] = [across(from), across(box)]
    const beside = Math.max(0, b[0] - a[1], a[0] - b[1])
    const score = gap + beside * 4 + Math.abs(middle(a) - middle(b)) * 0.1 + (!upright && beside > 0 ? 1e5 : 0)
    if (!best || score < best.score) best = { index, score }
  })
  return (best as { index: number } | null)?.index ?? null
}

const MARK = 'data-pad-on'
const FIELD = 'input:not([type]), input[type=text], input[type=search], input[type=number], textarea'
const WALKABLE = `button, select, summary, input[type=checkbox], input[type=range], [data-ui-turn], ${FIELD}`
/** Something to write in. */
export const isField = (it: Element | null): boolean => it?.matches(FIELD) ?? false
/**
 * Buttons with a control of their own: `data-ui-key="y"` on a button lets Y press it from anywhere in the window that is open. Its words are `data-ui-words`,
 * or what is written on it. It may be hidden or stand in a part that is skipped.
 */
export function keyed(area: ParentNode | null): { control: Control; words: string; press: () => void }[] {
  return [...(area?.querySelectorAll<HTMLButtonElement>('[data-ui-key]:not(:disabled)') ?? [])].map((it) => ({ control: it.dataset['uiKey'] as Control, words: it.dataset['uiWords'] ?? it.textContent?.trim() ?? '', press: () => it.click() }))
}
/** Where the buttons are that count now: an open dialog, then a question, then a window with what belongs to it, then everything. */
function areas(): ParentNode[] {
  const asked = PadFocus.asked
  if (asked) return [asked]
  const open = document.querySelector('[data-ui-window]')
  return open ? [open, ...document.querySelectorAll('[data-ui-beside]')] : [document]
}
const walkable = (roots: ParentNode[]): HTMLElement[] => roots.flatMap((root) => [...(root instanceof HTMLElement && root.matches(WALKABLE) ? [root] : []), ...root.querySelectorAll<HTMLElement>(WALKABLE)]).filter((it) => !it.closest('[data-ui-skip]') && it.checkVisibility({ visibilityProperty: true }))

export class PadFocus {
  #on: HTMLElement | null = null
  #box: Box | null = null
  get element(): HTMLElement | null { return this.#on }
  /** What the marked button does, or why it can't. */
  get words(): { text: string; bad: boolean } | null {
    if (!this.#on) return null
    const text = this.#on.title || this.#on.closest('label')?.innerText.split('\n').at(-1) || this.#on.getAttribute('aria-label') || ''
    return { text, bad: (this.#on as HTMLButtonElement).disabled === true || this.#on.ariaDisabled === 'true' }
  }
  /** Something to be answered now. A screen of the game with buttons counts as well. */
  static get asked(): HTMLElement | null { return [...document.querySelectorAll<HTMLElement>('dialog[open]')].at(-1) ?? document.querySelector<HTMLElement>('[role=alertdialog], [data-game-screen]:has(button)') }

  mark(element: HTMLElement | null): void {
    if (element === this.#on) return
    this.#on?.removeAttribute(MARK)
    this.#on = element
    element?.setAttribute(MARK, '')
    element?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.#box = element?.getBoundingClientRect() ?? this.#box
  }
  /** Marks the first button that can be pressed inside the first of these places that has one. */
  enter(...places: string[]): boolean {
    const roots = areas()
    for (const place of [...places, null]) {
      const inside = place === null ? roots : roots.flatMap((root) => [...(root instanceof Element && root.matches(place) ? [root] : []), ...root.querySelectorAll(place)])
      const all = walkable(inside)
      const open = all.filter((it) => !(it as HTMLButtonElement).disabled)
      const first = open.find((it) => it instanceof HTMLButtonElement || it.matches('[data-ui-turn]')) ?? open[0] ?? all[0]
      if (!first) continue
      this.mark(first)
      return true
    }
    return false
  }
  /** React may have taken the marked button away, or a dialog lies above it: the closest one takes over. */
  keep(...places: string[]): void {
    const roots = areas()
    if (this.#on?.isConnected && roots.some((root) => root.contains(this.#on)) && this.#on.checkVisibility({ visibilityProperty: true })) {
      this.#box = this.#on.getBoundingClientRect()
      return
    }
    const all = walkable(roots)
    const old = this.#box
    const gone = this.#on
    this.#on = null
    gone?.removeAttribute(MARK)
    if (PadFocus.asked || !old || all.length === 0) return void this.enter(...places)
    const far = (it: HTMLElement) => { const b = it.getBoundingClientRect(); return Math.hypot(b.left - old.left, b.top - old.top) }
    this.mark(all.reduce((a, b) => (far(b) < far(a) ? b : a)))
  }
  move(way: Direction): void {
    if (!this.#on) return
    if ((way === 'left' || way === 'right') && turn(this.#on, way === 'left' ? -1 : 1)) return
    const all = walkable(areas())
    const boxes: Box[] = all.map((it) => it.getBoundingClientRect())
    const from = boxes[all.indexOf(this.#on)]
    const next = from ? nearest(from, boxes, way) : null
    if (next !== null) this.mark(all[next]!)
  }
  /** Presses what is marked. Lists and sliders go on to their next value, and a field wants to be written in. */
  press(): void {
    const it = this.#on
    // Whoever is done writing presses once more: that sends what the field belongs to.
    if (isField(it)) { if (document.activeElement === it) (it as HTMLInputElement).form?.requestSubmit(); else it!.focus() }
    else if (it instanceof HTMLSelectElement || (it instanceof HTMLInputElement && it.type === 'range')) turn(it, 1, true)
    else it?.click()
  }
}
/** Whether left and right change this instead of leaving it: a slider, a list, and whatever has `data-ui-turn` and listens to `ui-turn`. */
function turn(it: HTMLElement, by: 1 | -1, around = false): boolean {
  if (it.matches('[data-ui-turn]')) it.dispatchEvent(new CustomEvent('ui-turn', { detail: by }))
  else if (it instanceof HTMLSelectElement) {
    const choices = [...it.options].filter((o) => !o.disabled)
    const now = choices.findIndex((o) => o.value === it.value) + by
    const next = choices[around ? (now + choices.length) % choices.length : now]
    if (next) change(it, HTMLSelectElement.prototype, next.value, 'change')
  } else if (it instanceof HTMLInputElement && it.type === 'range') {
    const [min, max, step] = [Number(it.min), Number(it.max), Number(it.step) || 1]
    const next = Number(it.value) + by * step
    change(it, HTMLInputElement.prototype, String(next > max + step / 2 ? (around ? min : max) : Math.max(min, next)), 'input')
  } else return false
  return true
}
/** Sets a value the way a person does; React listens only then. */
function change(element: HTMLElement, type: object, value: string, event: string): void {
  Object.getOwnPropertyDescriptor(type, 'value')!.set!.call(element, value)
  element.dispatchEvent(new Event(event, { bubbles: true }))
}
