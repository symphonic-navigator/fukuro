import { Color, Vector3 } from 'three/webgpu'
import { expect, test } from 'vitest'
import { Bearers } from '../src/carried.ts'
import { CarriedGlow } from '../src/land/index.ts'

const bearer = (id: string, x: number, feet = 20) => ({ id, x, y: 0, light: { feet, color: '#cfeaff' } })
const who = (b: Bearers) => b.places.map((it) => it?.who ?? null)

test('a light comes up, goes out, and leaves its place behind', () => {
  const b = new Bearers()
  b.step([], { x: 0, y: 0 }, 2, 0.1)
  expect(b.places).toEqual([])
  b.step([bearer('ada', 3)], { x: 0, y: 0 }, 2, 0.1)
  expect(b.levelOf('ada')).toMatchObject({ feet: 20, color: '#cfeaff', level: 0.25 })
  for (let i = 0; i < 10; i++) b.step([bearer('ada', 3)], { x: 0, y: 0 }, 2, 0.1)
  expect(b.levelOf('ada')!.level).toBe(1)
  b.step([], { x: 0, y: 0 }, 2, 0.1)
  expect(b.levelOf('ada')!.level).toBeCloseTo(0.75)
  for (let i = 0; i < 10; i++) b.step([], { x: 0, y: 0 }, 2, 0.1)
  expect(b.places).toEqual([null])
})
test('the nearest shine, and whoever shines keeps their place', () => {
  const b = new Bearers()
  const all = [bearer('ada', 9), bearer('ben', 1), bearer('cleo', 2)]
  for (let i = 0; i < 10; i++) b.step(all, { x: 0, y: 0 }, 2, 0.1)
  expect(who(b).sort()).toEqual(['ben', 'cleo'])
  const before = who(b)
  for (let i = 0; i < 20; i++) b.step([all[2]!, all[1]!], { x: 0, y: 0 }, 2, 0.1)
  expect(who(b)).toEqual(before)
  for (let i = 0; i < 20; i++) b.step(all, { x: 20, y: 0 }, 2, 0.1)
  expect(who(b)).toContain('ada')
})
test('a landscape hears of it in numbers for its materials', () => {
  const glow = new CarriedGlow()
  const { r, g, b } = new Color('#ff8800')
  glow.follow([{ x: 1, y: 2 }, { x: 3, y: 4, light: { feet: 20, color: [r, g, b], level: 0.5 } }], (x, y) => x + y)
  expect(glow.at[0]!.toArray()).toEqual([3, 7 + CarriedGlow.ABOVE, 4, 4])
  expect(new Vector3().copy(glow.color[0]!).toArray()).toEqual([r * 0.5, g * 0.5, b * 0.5])
  expect(glow.color[1]!.toArray()).toEqual([0, 0, 0])
  glow.follow([])
  expect(glow.color[0]!.toArray()).toEqual([0, 0, 0])
})
