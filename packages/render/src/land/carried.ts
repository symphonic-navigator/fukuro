// The light that figures carry, for landscapes that paint themselves. Ordinary materials get it from the stage without asking.
import { Vector3, Vector4, type Node } from 'three/webgpu'
import { dot, float, max, smoothstep, uniformArray, vec3 } from 'three/tsl'
import type { Glow } from '../carried.ts'

type V3 = Node<'vec3'>
/** So many may shine at the same time. */
const PLACES = 2
/** In squares, where feet are bright: a light of 20 feet reaches 4. */
const reachOf = (feet: number): number => feet * 0.2

export class CarriedGlow {
  /** How high over their feet the light is, in squares. */
  static readonly ABOVE = 1.35
  /** Where it is, and how far it is bright. */
  readonly at = Array.from({ length: PLACES }, () => new Vector4(0, -100, 0, 1))
  readonly color = Array.from({ length: PLACES }, () => new Vector3())
  #at = uniformArray(this.at, 'vec4')
  #color = uniformArray(this.color, 'vec3')
  /** Before each picture, with everybody `update` hears of. `ground`: how high the ground is where they stand. */
  follow(people: readonly { x: number; y: number; light?: Glow }[], ground: (x: number, y: number) => number = () => 0): void {
    const bearers = people.filter((it) => it.light)
    this.color.forEach((color, i) => {
      const one = bearers[i]
      if (!one?.light) { color.set(0, 0, 0); return }
      const { feet, level, color: [r, g, b] } = one.light
      this.at[i]!.set(one.x, ground(one.x, one.y) + CarriedGlow.ABOVE, one.y, reachOf(feet))
      color.set(r * level, g * level, b * level)
    })
  }
  /** What of it falls on a place that looks along `n`. `here` is counted like the people: from the corner of the land. Without `n` it is for things that light shines through, such as mist. Multiply it with the color of the surface. */
  on(here: V3, n: V3 | null = null): V3 {
    let sum = vec3(0) as unknown as V3
    for (let i = 0; i < PLACES; i++) {
      const one = this.#at.element(i) as unknown as Node<'vec4'>
      const to = one.xyz.sub(here) as V3
      const far = to.length()
      const reach = one.w
      // Bright as far as it reaches, and gone at twice that.
      const near = float(1).div(far.div(reach).pow(2).mul(3).add(1)).mul(smoothstep(reach.mul(2), reach.mul(0.7), far))
      const facing = n ? max(dot(n, to.div(far.add(0.01))), 0).mul(0.75).add(0.25) : float(0.6)
      sum = sum.add((this.#color.element(i) as unknown as V3).mul(near).mul(facing)) as V3
    }
    return sum
  }
}
