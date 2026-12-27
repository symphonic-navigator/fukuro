import { expect, test } from 'vitest'
import { BufferAttribute, BufferGeometry } from 'three/webgpu'
import { bakeTiles, cells, cloudy, noise, pebbles, rainfall, random, ridges, smooth, tile, tiled } from '../src/land/index.ts'

const places = Array.from({ length: 200 }, (_, i) => [i * 0.37 - 20, i * 0.91, i * 0.13 - 7] as const)

test('noise is the same every time, smooth, and between -1 and 1', () => {
  for (const [x, y, z] of places) {
    expect(noise(x, y, z)).toBe(noise(x, y, z))
    expect(Math.abs(noise(x, y, z))).toBeLessThanOrEqual(1)
    expect(Math.abs(noise(x + 0.001, y, z) - noise(x, y, z))).toBeLessThan(0.01)
    expect(cells(x, y, z)).toBeGreaterThanOrEqual(0)
  }
  const [one, two] = [random(4), random(4)]
  for (let i = 0; i < 20; i++) expect(one()).toBe(two())
  expect([smooth(2, 4, 1), smooth(2, 4, 3), smooth(2, 4, 9)]).toEqual([0, 0.5, 1])
})
test('patterns for tiles go on without a seam', () => {
  for (const [, y] of places) {
    const v = y % 1
    expect(cloudy(1, v, 4)).toBeCloseTo(cloudy(0, v, 4), 6)
    expect(ridges(v, 1, 3)).toBeCloseTo(ridges(v, 0, 3), 6)
    expect(pebbles(1, v, 5)[0]).toBeCloseTo(pebbles(0, v, 5)[0], 6)
  }
})
test('a tile that is flat has no slope, and several share one texture', () => {
  expect([...tile(() => [0.5, 1], 4, 8).slice(0, 4)]).toEqual([128, 128, 128, 255])
  const map = bakeTiles([[() => [0, 0], 1], [() => [1, 0], 1]], 8)
  expect(map.image).toMatchObject({ width: 8, height: 8, depth: 2 })
  expect([map.image.data![2], map.image.data![8 * 8 * 4 + 2]]).toEqual([0, 255])
})
test('rain is one thing to draw, however many drops there are', () => {
  const rain = rainfall({ drops: 300 })
  expect(rain.object.count).toBe(300)
  rain.dispose()
})
test('a mesh in pieces has every triangle once, in the piece where it lies', () => {
  const [p, index]: [number[], number[]] = [[], []]
  for (const [x, z] of [[1, 1], [2, 3], [14, 1], [-5, 27]] as const) {
    index.push(p.length / 3, p.length / 3 + 1, p.length / 3 + 2)
    p.push(x, 0, z, x + 0.5, 2, z, x, 0, z + 0.5)
  }
  const whole = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)).setIndex(index)
  const pieces = tiled(whole, 12, 0.5)
  expect(pieces).toHaveLength(3)
  expect(pieces.flatMap((it) => [...it.getIndex()!.array]).sort((a, b) => a - b)).toEqual(index)
  for (const piece of pieces) {
    expect(piece.getAttribute('position')).toBe(whole.getAttribute('position'))
    const { center, radius } = piece.boundingSphere!
    for (const i of piece.getIndex()!.array) expect(center.distanceTo({ x: p[i * 3]!, y: p[i * 3 + 1]!, z: p[i * 3 + 2]! })).toBeLessThanOrEqual(radius - 0.49)
  }
})
