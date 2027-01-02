// What turns when something is opened: lids, doors, levers. See `swinging` in shared.ts.
import type { Object3D } from 'three/webgpu'

/** The turning parts of one object. They may come later than the object itself: a model file takes its time. */
export class Swing {
  #parts: Object3D[] = []
  /** 0 shut, 1 open. */
  #share: number
  constructor(share: number) { this.#share = share }
  /** Takes the parts of an object over, and puts them where the others are. */
  take(object: Object3D): void {
    object.traverse((child) => { if (child.userData['swing']) this.#parts.push(child) })
    this.#set()
  }
  /** Softly toward shut or open, in `dt` seconds. */
  toward(goal: number, dt: number): void {
    if (Math.abs(goal - this.#share) < 0.001) return
    this.#share += (goal - this.#share) * (1 - Math.exp(-dt * 7))
    this.#set()
  }
  #set(): void {
    for (const part of this.#parts) {
      const { axis, shut, open } = part.userData['swing'] as { axis: 'x' | 'y' | 'z'; shut: number; open: number }
      part.rotation[axis] = shut + (open - shut) * this.#share
    }
  }
}
