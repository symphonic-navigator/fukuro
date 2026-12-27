import { expect, describe, it } from 'vitest'
import { SphereGeometry, Vector3 } from 'three/webgpu'
import { BEARDS, growHair, HAIR, scalpOf } from '../src/hair.ts'

/** A head like a ball with a radius of 0.12, 1.6 above the ground. */
const ball = new SphereGeometry(0.12, 32, 24).translate(0, 1.6, 0)
const corners = Array.from(ball.getIndex()!.array, (i) => new Vector3().fromBufferAttribute(ball.getAttribute('position'), i))
const scalp = scalpOf(corners)

describe('hair', () => {
  it('measures the head it grows on', () => {
    expect(scalp.middle.y).toBeCloseTo(1.6, 3)
    expect(scalp.half).toBeCloseTo(0.12, 3)
    for (const way of [[0, 1, 0], [1, 0, 0], [0.6, -0.8, 0], [0, 0.6, -0.8]] as const) expect(scalp.reach(new Vector3(...way))).toBeCloseTo(0.12, 2)
  })
  it.each([...HAIR, ...BEARDS].map((style) => [style.id, style] as const))('%s lies outside of the head and leaves the face free', (_, style) => {
    const geometry = growHair(style, scalp)
    const place = geometry.getAttribute('position')
    const at = new Vector3()
    let [inside, face] = [0, 0]
    for (let i = 0; i < place.count; i++) {
      at.fromBufferAttribute(place, i).sub(scalp.middle).divideScalar(scalp.half)
      expect(Number.isFinite(at.length())).toBe(true)
      if (at.length() < 0.97) inside++
      // Between the eyes and the mouth.
      if (Math.abs(at.x) < 0.35 && Math.abs(at.y) < 0.25 && at.z > 0) face++
    }
    expect(inside / place.count).toBeLessThan(0.02)
    expect(face).toBe(0)
    // A corner without a direction would shine as a bright dot.
    const normal = geometry.getAttribute('normal')
    expect(Array.from({ length: normal.count }, (_, i) => at.fromBufferAttribute(normal, i).length()).filter((long) => !(long > 0.9)).length).toBe(0)
    // One hero may not cost more than a landscape.
    expect(geometry.getIndex()!.count / 3).toBeLessThan(15000)
  })
  it('is the same every time', () => {
    const [a, b] = [growHair(HAIR[0]!, scalp), growHair(HAIR[0]!, scalp)]
    expect([...a.getAttribute('position').array.slice(-30)]).toEqual([...b.getAttribute('position').array.slice(-30)])
  })
})
