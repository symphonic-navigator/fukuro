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

/**
 * Up and down in a list that stands beside others (`data-ui-lane`): they stay in it, and leave it only for what lies straight above or below. Otherwise
 * the end of a list would throw the light over to the one beside it. `mine`: which boxes are in the same list.
 */
export function along(from: Box, boxes: Box[], mine: boolean[], way: 'up' | 'down'): number | null {
  const pick = (fits: (box: Box, i: number) => boolean) => { const some = boxes.flatMap((box, i) => (box === from || fits(box, i) ? [i] : [])); const at = nearest(from, some.map((i) => boxes[i]!), way); return at === null ? null : some[at]! }
  return pick((_, i) => mine[i]!) ?? pick((box) => box.left < from.right && box.right > from.left)
}

const MARK = 'data-pad-on'
const FIELD = 'input:not([type]), input[type=text], input[type=search], input[type=number], textarea'
const WALKABLE = `button, select, summary, input[type=checkbox], input[type=range], [data-ui-turn], [data-ui-press], ${FIELD}`
/** Something to write in. */
export const isField = (it: Element | null): boolean => it?.matches(FIELD) ?? false
/** What is written on a button, without the signs of the buttons that press it. */
function wordsOn(it: HTMLElement): string {
  const copy = it.cloneNode(true) as HTMLElement
  for (const sign of copy.querySelectorAll('kbd')) sign.remove()
  return copy.textContent?.trim() ?? ''
}
/**
 * Buttons with a control of their own: `data-ui-key="y"` on a button lets Y press it from anywhere in the window that is open. Its words are `data-ui-words`,
 * or what is written on it. It may be hidden or stand in a part that is skipped. With `data-ui-hold="Suggest"` it hears `ui-hold` when the button is held.
 */
export function keyed(area: ParentNode | null): { control: Control; words: string; keys: string | null; press: () => void; hold: { words: string; press: () => void } | null }[] {
  return [...(area?.querySelectorAll<HTMLButtonElement>('[data-ui-key]:not(:disabled)') ?? [])].map((it) => ({ control: it.dataset['uiKey'] as Control, words: it.dataset['uiWords'] ?? wordsOn(it), keys: it.dataset['uiKeys'] ?? null, press: () => it.click(), hold: it.dataset['uiHold'] === undefined ? null : { words: it.dataset['uiHold'], press: () => { it.dispatchEvent(new CustomEvent('ui-hold')) } } }))
}
/** Where the buttons are that count now: an open dialog, then a question, then a window with what belongs to it, then everything. */
function areas(): ParentNode[] {
  const asked = PadFocus.asked
  if (asked) return [asked]
  const open = document.querySelector('[data-ui-window]')
  return open ? [open, ...document.querySelectorAll('[data-ui-beside]')] : [document]
}
const shows = (it: HTMLElement) => it.isConnected && it.closest('[data-ui-skip]') === null && it.checkVisibility({ visibilityProperty: true })
const groupOf = (it: HTMLElement): string | undefined => it.closest<HTMLElement>('[data-ui-group]')?.dataset['uiGroup']
const walkable = (roots: ParentNode[]): HTMLElement[] => roots.flatMap((root) => [...(root instanceof HTMLElement && root.matches(WALKABLE) ? [root] : []), ...root.querySelectorAll<HTMLElement>(WALKABLE)]).filter((it) => !it.closest('[data-ui-skip]') && it.checkVisibility({ visibilityProperty: true }))

/**
 * How far a list has to be scrolled so that its first and last button show what lies beyond them as well: a heading, a hint, a frame. Without this
 * the light stops at the first button, and what stands above it can never be read with a controller. Null: stay where it is.
 */
export function edge({ first, last }: { first: boolean; last: boolean }, it: { top: number; bottom: number }, list: { top: number; bottom: number; before: number; after: number }): number | null {
  if (first && list.before > 0 && it.bottom + list.before <= list.bottom) return -list.before
  if (last && list.after > 0 && it.top - list.after >= list.top) return list.after
  return null
}
function intoView(it: HTMLElement): void {
  it.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  let list = it.parentElement
  while (list && !(list.scrollHeight > list.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(list).overflowY))) list = list.parentElement
  if (!list) return
  const [box, at] = [it.getBoundingClientRect(), list.getBoundingClientRect()]
  const others = walkable([list]).map((o) => o.getBoundingClientRect())
  const by = edge(
    { first: others.every((o) => o.top >= box.top - 1), last: others.every((o) => o.bottom <= box.bottom + 1) }, box,
    { top: at.top, bottom: at.bottom, before: list.scrollTop, after: list.scrollHeight - list.clientHeight - list.scrollTop })
  if (by !== null) list.scrollTop += by
}

/** Where the light shall go next, because the page has moved on by itself. */
let wanted: HTMLElement | null = null
/** Brings something of a page into view, and the light onto it. Only for whoever plays with the light: `lit`. */
export function lightUp(it: HTMLElement | null | undefined, lit: boolean): void {
  if (it) intoView(it)
  if (lit) wanted = it ?? null
}

export class PadFocus {
  #on: HTMLElement | null = null
  #box: Box | null = null
  /** The list the light was in: `data-ui-group`. */
  #group: string | undefined
  /** Where the light was before a question came up. */
  #behind: { on: HTMLElement; box: Box | null; group: string | undefined } | null = null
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
    if (!element) this.#behind = null
    if (element === this.#on) return
    this.#on?.removeAttribute(MARK)
    this.#on = element
    element?.setAttribute(MARK, '')
    // For whatever tells more about the thing the light is on.
    element?.dispatchEvent(new CustomEvent('ui-light', { bubbles: true }))
    if (element) intoView(element)
    this.#box = element?.getBoundingClientRect() ?? this.#box
    if (element) this.#group = groupOf(element)
  }
  /** A question lies above everything: afterwards the light goes back to where it was. */
  #aside(): void {
    const { asked } = PadFocus
    if (!asked) this.#behind = null
    else if (!this.#behind && this.#on && !asked.contains(this.#on)) this.#behind = { on: this.#on, box: this.#box, group: this.#group }
  }
  /** Marks the first button that can be pressed inside the first of these places that has one. A button with `data-ui-calm` never gets the light by itself: one has to go there. */
  enter(...places: string[]): boolean {
    this.#aside()
    const roots = areas()
    for (const place of [...places, null]) {
      const inside = place === null ? roots : roots.flatMap((root) => [...(root instanceof Element && root.matches(place) ? [root] : []), ...root.querySelectorAll(place)])
      const all = walkable(inside)
      const open = all.filter((it) => !(it as HTMLButtonElement).disabled && !it.closest('[data-ui-calm]'))
      const first = open.find((it) => it instanceof HTMLButtonElement || it.matches('[data-ui-turn]')) ?? open[0] ?? all.find((it) => !it.closest('[data-ui-calm]'))
      if (!first) continue
      this.mark(first)
      return true
    }
    return false
  }
  /** React may have taken the marked button away, or a dialog lies above it: the closest one takes over. */
  keep(...places: string[]): void {
    const roots = areas()
    const next = wanted
    wanted = null
    if (next && shows(next) && roots.some((root) => root.contains(next))) this.mark(next)
    if (this.#behind && !PadFocus.asked) {
      const { on, box, group } = this.#behind
      this.#behind = null
      if (shows(on) && roots.some((root) => root.contains(on))) this.mark(on)
      else if (!this.#on || !shows(this.#on)) (this.#box = box, this.#group = group)
    }
    if (this.#on?.isConnected && roots.some((root) => root.contains(this.#on)) && shows(this.#on)) {
      this.#box = this.#on.getBoundingClientRect()
      return
    }
    // What went away was in a list: the light stays in it, as long as there is something.
    const everything = walkable(roots).filter((it) => !it.closest('[data-ui-calm]'))
    const same = this.#group === undefined ? [] : everything.filter((it) => groupOf(it) === this.#group)
    const all = same.length > 0 ? same : everything
    const old = this.#box
    const gone = this.#on
    this.#on = null
    gone?.removeAttribute(MARK)
    this.#aside()
    if (PadFocus.asked || !old || all.length === 0) return void this.enter(...places)
    const far = (it: HTMLElement) => { const b = it.getBoundingClientRect(); return Math.hypot(b.left - old.left, b.top - old.top) }
    this.mark(all.reduce((a, b) => (far(b) < far(a) ? b : a)))
  }
  /** `inside`: only among what lies in there. `stick`: pushed with the left stick, not with the cross. Where a page says `data-ui-walk`, the stick walks on to the sides, and only the cross changes values. */
  move(way: Direction, inside: string | null = null, stick = false): void {
    if (!this.#on) return
    if (this.#on.dataset['uiMove'] !== undefined) return void this.#on.dispatchEvent(new CustomEvent('ui-move', { detail: way }))
    // Most values lie from left to right. What stands upright, such as a float on its line, goes up and down, and to the sides one walks on.
    const upright = this.#on.dataset['uiTurn'] === 'upright'
    const walks = stick && !upright && this.#on.closest('[data-ui-walk]') !== null
    if (!walks && upright === (way === 'up' || way === 'down') && turn(this.#on, way === 'left' || way === 'down' ? -1 : 1)) return
    const all = walkable(areas()).filter((it) => inside === null || it.closest(inside))
    const boxes: Box[] = all.map((it) => it.getBoundingClientRect())
    const from = boxes[all.indexOf(this.#on)]
    const lane = this.#on.closest('[data-ui-lane]')
    const next = !from ? null : lane && (way === 'up' || way === 'down') ? along(from, boxes, all.map((it) => lane.contains(it)), way) : nearest(from, boxes, way)
    if (next === null) return
    // From the side one comes into a list where one is in it, not wherever the row happens to end.
    const other = all[next]!.closest('[data-ui-lane]')
    const here = other === lane || way === 'up' || way === 'down' ? undefined : all.find((it) => it.dataset['uiHere'] !== undefined && other?.contains(it))
    this.mark(here ?? all[next]!)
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
// ---- several things at once ----

/** Marks something, or takes the mark away. Without `on` it changes to the other. What can be marked has `data-ui-mark`. */
export function markPlace(it: Element | null | undefined, on?: boolean): void {
  if (it instanceof HTMLElement && it.dataset['uiMark'] !== undefined && it.dataset['uiMark'] !== String(on)) it.dispatchEvent(new CustomEvent('ui-mark', { detail: on }))
}
/** A `ref` for a component that hears what controller, mouse and finger say to it: `ui-mark`, `ui-many`, `ui-turn`, `ui-back`, `ui-hold`, `ui-light` when the light comes to it, and `ui-move` with a direction: with `data-ui-move` it goes where the player pushes, and the light stays on it. */
export const hears = (deeds: Partial<Record<'ui-mark' | 'ui-many' | 'ui-turn' | 'ui-back' | 'ui-hold' | 'ui-light' | 'ui-move', ((detail: never) => void) | undefined>>) => (it: HTMLElement | null): (() => void) | undefined => {
  if (!it) return undefined
  const list = Object.entries(deeds).flatMap(([name, run]) => (run ? [[name, (event: Event) => (run as (detail: unknown) => void)((event as CustomEvent).detail ?? undefined)] as const] : []))
  for (const [name, hear] of list) it.addEventListener(name, hear)
  return () => { for (const [name, hear] of list) it.removeEventListener(name, hear) }
}
const LONG = 420
/** The last thing somebody touched: Shift and a click mark everything between that and the next one. */
let last: HTMLElement | null = null
let finger = { timer: 0, long: false, x: 0, y: 0 }
interface Touch { currentTarget: HTMLElement; pointerType: string; shiftKey: boolean; button: number; clientX: number; clientY: number }
/** How mouse and finger mark things: the right button or Ctrl and a click, Shift and a click for a whole row, a long press with a finger. */
export const picking = {
  onContextMenu(event: { currentTarget: HTMLElement; preventDefault(): void }): void {
    event.preventDefault()
    // A long press has marked it already.
    if (finger.long) return
    last = event.currentTarget
    markPlace(event.currentTarget)
  },
  onPointerDown({ currentTarget: it, pointerType, shiftKey, clientX: x, clientY: y }: Touch): void {
    clearTimeout(finger.timer)
    finger = { timer: 0, long: false, x, y }
    if (pointerType !== 'touch') { if (!shiftKey) last = it; return }
    finger.timer = window.setTimeout(() => { finger.long = true; last = it; markPlace(it) }, LONG)
  },
  onPointerMove({ clientX, clientY }: Pick<Touch, 'clientX' | 'clientY'>): void { if (Math.hypot(clientX - finger.x, clientY - finger.y) > 8) clearTimeout(finger.timer) },
  onPointerUp(): void { clearTimeout(finger.timer) },
  onPointerCancel(): void { clearTimeout(finger.timer) },
}
/** Whether a click was meant for marking. Then it has done that, and nothing else shall happen. */
export function picks(event: { currentTarget: HTMLElement; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; detail: number }): boolean {
  const it = event.currentTarget
  if (finger.long) { finger.long = false; return true }
  if (event.detail === 0) return false
  if (event.ctrlKey || event.metaKey) { last = it; markPlace(it); return true }
  if (!event.shiftKey) return false
  const all = [...(it.closest('[data-ui-group]') ?? document).querySelectorAll<HTMLElement>('[data-ui-mark]:not([data-ui-skip])')]
  const [to, from] = [all.indexOf(it), last ? all.indexOf(last) : -1]
  for (const one of all.slice(Math.min(to, from < 0 ? to : from), Math.max(to, from) + 1)) markPlace(one, true)
  return true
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
