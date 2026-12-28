import { expect, it } from 'vitest'
import { tuckIn } from '../tools/tuck-in.ts'

/** A flat piece of cloth of 10 by 10 squares of 1 cm, at this height, seen from above. */
function sheet(height: number, first: number) {
  const place: number[] = [], triangles: number[] = []
  for (let z = 0; z <= 10; z++) for (let x = 0; x <= 10; x++) place.push(x / 100, height, z / 100)
  for (let z = 0; z < 10; z++) for (let x = 0; x < 10; x++) { const a = first + z * 11 + x; triangles.push(a, a + 11, a + 1, a + 1, a + 11, a + 12) }
  return { place, triangles }
}
const [vest, shirt] = [sheet(1, 0), sheet(0.997, 121)]
const [place, triangles] = [[...vest.place, ...shirt.place], [...vest.triangles, ...shirt.triangles]]
const point = Uint16Array.from({ length: 242 }, (_, i) => i)
it('what lies below goes deeper, what one sees stays', () => {
  const shown = Uint8Array.from({ length: triangles.length / 3 }, (_, t) => (t < 200 ? 1 : 0))
  const { place: now, tucked } = tuckIn(place, point, triangles, shown)
  expect([...now.slice(0, 363)]).toEqual([...Float32Array.from(place).slice(0, 363)])
  const middle = 121 + 60
  expect(now[middle * 3 + 1]!).toBeLessThan(0.99)
  expect(tucked).toBeGreaterThan(0.4)
})
it('cloth that one sees everywhere is left alone', () => {
  expect(tuckIn(place, point, triangles, new Uint8Array(triangles.length / 3).fill(1)).tucked).toBe(0)
})
