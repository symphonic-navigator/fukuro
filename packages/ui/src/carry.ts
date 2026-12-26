// Taking something up and putting it down: with the mouse by dragging, with a finger or a controller in two steps.
export interface Load<T> { thing: T; /** The slot it comes from, if any. */ from: number | null }

export class Carrier<T> {
  load: Load<T> | null = null
  /** Being dragged by a pointer right now. */
  dragging = false
  #changed: () => void
  constructor(changed: () => void) { this.#changed = changed }

  take(thing: T, from: number | null = null): void {
    this.load = { thing, from }
    this.#changed()
  }
  drop(): Load<T> | null {
    const { load } = this
    this.load = null
    this.dragging = false
    if (load) this.#changed()
    return load
  }
  /**
   * Begins with a pointer that goes down on something that can be taken. A click stays a click: only after a few pixels it is a drag.
   * `land` gets the slot below the pointer at the end, or null outside of all slots.
   */
  press(event: { clientX: number; clientY: number; button: number; pointerType: string }, thing: T, from: number | null, land: (slot: number | null, load: Load<T>) => void): void {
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
      const place = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]')
      const load = this.drop()
      // The click that follows a drag belongs to nobody.
      const eat = (click: MouseEvent) => { click.stopPropagation(); click.preventDefault() }
      addEventListener('click', eat, { capture: true, once: true })
      setTimeout(() => removeEventListener('click', eat, true))
      if (load) land(place ? Number(place.dataset['slot']) : null, load)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
  }
}
