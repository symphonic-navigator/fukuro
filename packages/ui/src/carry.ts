// Taking something up and putting it down: with the mouse by dragging, with a finger or a controller in two steps.
export interface Load<T, P = number> { thing: T; /** The place it comes from, if any. */ from: P | null }

/** `P` names a place where something can lie: a slot of the skill bar by its number, or whatever `placeAt` reads from the page. */
export class Carrier<T, P = number> {
  load: Load<T, P> | null = null
  /** Being dragged by a pointer right now. */
  dragging = false
  #changed: () => void
  #placeAt: (element: Element | null) => P | null
  constructor(changed: () => void, placeAt: (element: Element | null) => P | null = (element) => { const slot = element?.closest<HTMLElement>('[data-slot]')?.dataset['slot']; return slot === undefined ? null : (Number(slot) as P) }) {
    this.#changed = changed
    this.#placeAt = placeAt
  }

  take(thing: T, from: P | null = null): void {
    this.load = { thing, from }
    this.#changed()
  }
  drop(): Load<T, P> | null {
    const { load } = this
    this.load = null
    this.dragging = false
    if (load) this.#changed()
    return load
  }
  /**
   * Begins with a pointer that goes down on something that can be taken. A click stays a click: only after a few pixels it is a drag.
   * `land` gets the place below the pointer at the end, or null outside of all places.
   */
  press(event: { clientX: number; clientY: number; button: number; pointerType: string }, thing: T, from: P | null, land: (place: P | null, load: Load<T, P>) => void): void {
    if (event.button !== 0 || event.pointerType === 'touch') return
    const start = { x: event.clientX, y: event.clientY }
    const move = (e: PointerEvent) => {
      if (this.dragging || Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return
      this.dragging = true
      this.take(thing, from)
    }
    const stop = () => {
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancel)
    }
    const cancel = () => { stop(); this.drop() }
    const up = (e: PointerEvent) => {
      stop()
      if (!this.dragging) return
      const place = this.#placeAt(document.elementFromPoint(e.clientX, e.clientY))
      const load = this.drop()
      // The click that follows a drag belongs to nobody.
      const eat = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault() }
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, true))
      if (load) land(place, load)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
  }
}
