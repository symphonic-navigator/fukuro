import { describe, expect, it } from 'vitest'
import { stone, STONE_KINDS, stoneDetail, type StoneLook, type StoneMesh } from '../src/land/stone.ts'

const kinds = Object.keys(STONE_KINDS) as (keyof typeof STONE_KINDS)[]
const corners = (it: StoneMesh) => Array.from({ length: it.position.length / 3 }, (_, i) => ({
  p: [...it.position.slice(i * 3, i * 3 + 3)] as [number, number, number], n: [...it.normal.slice(i * 3, i * 3 + 3)] as [number, number, number],
  light: it.color[i * 3]! + it.color[i * 3 + 1]! + it.color[i * 3 + 2]!, shine: it.shine[i]!, moss: it.moss[i]!,
}))
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length
const wideOf = (it: StoneMesh) => Math.max(...corners(it).map(({ p }) => Math.hypot(p[0], p[2])))
const topOf = (it: StoneMesh) => Math.max(...corners(it).map(({ p }) => p[1]))
/** How sharp its sharpest corners are: how far the sides turn from one corner to the next. */
const sharp = (look: StoneLook) => {
  const it = stone(look)
  const all = corners(it)
  const turns: number[] = []
  for (let i = 0; i < it.index.length; i += 3) { const [a, b] = [all[it.index[i]!]!.n, all[it.index[i + 1]!]!.n]; turns.push(1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) }
  return mean(turns.sort((a, b) => b - a).slice(0, 60))
}

describe.each(kinds)('a stone of %s', (kind) => {
  it.each([1, 2, 3, 40, 55.5])('has the size it was asked for, seed %d', (seed) => {
    const it = stone({ kind, seed, size: 0.7, tall: 0.9 })
    expect(wideOf(it)).toBeCloseTo(0.7, 4)
    expect(topOf(it)).toBeCloseTo(0.63, 4)
    for (const list of [it.position, it.normal, it.uv, it.color, it.shine, it.moss]) expect(list.every(Number.isFinite)).toBe(true)
  })
  it('stands in the ground, so that no gap shows on a slope', () => {
    const it = stone({ kind, seed: 4, size: 1, tall: 1 })
    expect(Math.min(...corners(it).map(({ p }) => p[1]))).toBeLessThan(-0.1)
  })
  it('looks outward with every side', () => {
    for (const { p, n } of corners(stone({ kind, seed: 9, size: 1, tall: 1, whole: true, wear: 0.6 }))) expect(p[0] * n[0] + p[1] * n[1] + p[2] * n[2]).toBeGreaterThan(-0.15)
    const { index, position, normal } = stone({ kind, seed: 9, size: 1 })
    const at = (list: Float32Array, i: number) => [list[i * 3]!, list[i * 3 + 1]!, list[i * 3 + 2]!] as const
    let wrong = 0
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [at(position, index[i]!), at(position, index[i + 1]!), at(position, index[i + 2]!)]
      const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as const
      const n = at(normal, index[i]!)
      if ((u[1]! * v[2]! - u[2]! * v[1]!) * n[0] + (u[2]! * v[0]! - u[0]! * v[2]!) * n[1] + (u[0]! * v[1]! - u[1]! * v[0]!) * n[2] < 0) wrong++
    }
    expect(wrong / (index.length / 3)).toBeLessThan(0.02)
  })
  it('has no color that light could not have', () => {
    const { color, shine } = stone({ kind, seed: 3, size: 1, wear: 0, moss: 0.4, wet: 0.4 })
    expect(color.every((it) => it >= 0 && it < 1)).toBe(true)
    expect(shine.every((it) => it >= 0 && it <= 1)).toBe(true)
  })
})

it('is the same each time, and another one with another number', () => {
  const look = { seed: 12, size: 0.6 }
  expect(stone(look)).toEqual(stone(look))
  expect(stone(look).position).not.toEqual(stone({ ...look, seed: 13 }).position)
})
it('loses its edges with the years', () => {
  for (const kind of ['granite', 'slate', 'hewn'] as const) expect(sharp({ kind, seed: 5, size: 1, wear: 0 })).toBeGreaterThan(sharp({ kind, seed: 5, size: 1, wear: 1 }) * 1.5)
})
it('grows moss from the top down', () => {
  const mossy = (moss: number) => corners(stone({ seed: 6, size: 1, moss }))
  expect(mossy(0).every((it) => it.moss === 0)).toBe(true)
  const some = mossy(0.5)
  const [up, down] = [some.filter((it) => it.n[1] > 0.8), some.filter((it) => it.n[1] < 0.1)]
  expect(mean(up.map((it) => it.moss))).toBeGreaterThan(mean(down.map((it) => it.moss)) + 0.4)
  expect(mean(mossy(1).map((it) => it.moss))).toBeGreaterThan(mean(some.map((it) => it.moss)))
})
it('is darker and shines where it is wet, and that begins at its foot', () => {
  const [dry, wet] = [corners(stone({ seed: 6, size: 1 })), corners(stone({ seed: 6, size: 1, wet: 0.3 }))]
  const low = (it: { p: readonly number[] }) => it.p[1]! < 0.1
  const high = (it: { p: readonly number[] }) => it.p[1]! > 0.6
  expect(mean(wet.filter(low).map((it) => it.light))).toBeLessThan(mean(dry.filter(low).map((it) => it.light)) * 0.7)
  expect(mean(wet.filter(low).map((it) => it.shine))).toBeGreaterThan(0.8)
  expect(wet.filter(high).map((it) => it.light)).toEqual(dry.filter(high).map((it) => it.light))
})
it('costs what its size is worth', () => {
  const cost = (size: number) => stone({ seed: 1, size }).index.length / 3
  expect(cost(0.08)).toBe(40)
  expect(cost(1)).toBeLessThan(3000)
  expect(stoneDetail(0.08)).toBeLessThan(stoneDetail(0.5))
  expect(stone({ seed: 1, size: 1, detail: 6 }).index.length / 3).toBe(360)
})
it('takes a kind that the engine does not know', () => {
  const red = stone({ seed: 1, size: 1, kind: { ...STONE_KINDS.granite, tones: [[0.5, 0, 0], [0.6, 0, 0]] } })
  expect(red.color.filter((_, i) => i % 3 === 1).every((it) => it === 0)).toBe(true)
})
it('is not smeared by its texture: a step on the stone is about a step on the picture', () => {
  for (const seed of [1, 2, 3]) {
    const { index, position, uv } = stone({ seed, size: 1, tall: 1, wear: 0.5 })
    let smeared = 0
    for (let i = 0; i < index.length; i += 3) {
      const [a, b] = [index[i]!, index[i + 1]!]
      const real = Math.hypot(position[a * 3]! - position[b * 3]!, position[a * 3 + 1]! - position[b * 3 + 1]!, position[a * 3 + 2]! - position[b * 3 + 2]!)
      if (Math.hypot(uv[a * 2]! - uv[b * 2]!, uv[a * 2 + 1]! - uv[b * 2 + 1]!) < real * 0.35) smeared++
    }
    expect(smeared / (index.length / 3)).toBeLessThan(0.1)
  }
})
