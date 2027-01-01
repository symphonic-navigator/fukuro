import { expect, test } from 'vitest'
import { wheelIndex } from '../src/index.ts'
import { LINE, wheelPieces } from '../src/skin/wheel.ts'

const round = (angle: number) => ((angle % 360) + 360) % 360
const apart = (a: number, b: number) => Math.min(round(a - b), round(b - a))
/** Where the lines of the picture end up, those that a piece really shows. */
const lines = (count: number) => wheelPieces(count)!.flatMap((piece) => Array.from({ length: 8 }, (_, i) => LINE + i * 45).filter((line) => apart(line, piece.middle) < piece.width / 2).map((line) => round(line + piece.turn)))

test('eight places are the picture as it was drawn', () => expect(wheelPieces(8)).toBeNull())
test('any other number has a line on both sides of every place, and nowhere else', () => {
  for (const count of [2, 3, 4, 5, 6, 7, 9, 10, 12, 16]) {
    const [drawn, share] = [lines(count), 360 / count]
    expect(drawn).toHaveLength(count)
    for (let i = 0; i < count; i++) expect(drawn.some((at) => apart(at, (i + 0.5) * share) < 0.001)).toBe(true)
  }
})
test('the pieces go once around', () => {
  for (const count of [1, 2, 3, 4, 5, 6, 7, 9, 12]) expect(wheelPieces(count)!.reduce((sum, it) => sum + it.width, 0)).toBeCloseTo(360)
})
test('the stick picks a place as far as its lines', () => {
  for (const count of [2, 4, 5, 8, 9, 12]) for (let i = 0; i < count; i++) for (const by of [-0.49, 0, 0.49]) {
    const angle = ((i + by) * 2 * Math.PI) / count
    expect(wheelIndex({ x: Math.sin(angle), y: -Math.cos(angle) }, count)).toBe(i)
  }
})
