import { Color, MeshStandardMaterial, Texture } from 'three/webgpu'
import { expect, test } from 'vitest'
import { realSkin } from '../src/index.ts'
import { REACH, RealMaterial, softened } from '../src/real.ts'

test('light that goes around a corner is not more light than before', () => {
  // All the light a ball sends back: the sum over every angle. Without skin it is one half of the light that falls on it.
  const sum = (bright: (cos: number) => number) => Array.from({ length: 20000 }, (_, i) => bright((i + 0.5) / 10000 - 1) / 10000).reduce((a, b) => a + b, 0)
  expect(sum((cos) => Math.max(0, cos))).toBeCloseTo(0.5)
  for (const reach of REACH) expect(sum((cos) => softened(cos, reach))).toBeCloseTo(0.5)
})
test('red goes farthest, so the edge of a shadow is warm, and behind it is dark', () => {
  const at = (cos: number) => REACH.map((reach) => softened(cos, reach))
  const [red, green, blue] = at(0) as [number, number, number]
  expect(red).toBeGreaterThan(green)
  expect(green).toBeGreaterThan(blue)
  expect(at(-0.4)).toEqual([0, 0, 0])
})
test('a real material keeps the pictures of the file', () => {
  const [map, bumps] = [new Texture(), new Texture()]
  const old = new MeshStandardMaterial({ map, normalMap: bumps, color: new Color('#fff') })
  const skin = realSkin(old)
  expect(skin).toBeInstanceOf(RealMaterial)
  expect([skin.map, skin.normalMap]).toEqual([map, bumps])
  expect(skin.emissiveNode).not.toBeNull()
})
