import { expect, test } from 'vitest'
import { AURAS, ITEM_ART, pressOf, readPiece, type Piece } from '../src/index.ts'

const flat = (pieces: readonly Piece[]): string[] => pieces.flatMap((p) => (typeof p === 'string' ? [p] : flat(p.pieces)))
test('every piece of every picture and every aura can be drawn', () => {
  for (const [name, { pieces }] of Object.entries({ ...ITEM_ART, ...AURAS } as Record<string, { pieces: readonly Piece[] }>)) for (const piece of flat(pieces)) {
    const read = readPiece(piece)
    expect(read, `${name}: ${piece}`).not.toBeNull()
    expect(read!.d, name).toMatch(/^M[\d.\sMLHVCSQTAZmlhvcsqtaz,-]+$/)
  }
})

test('only the second click in a row is a double click', () => {
  expect([1, 2, 3, 4].map((detail) => pressOf({ detail, pointerType: 'mouse' }))).toEqual(['click', 'twice', 'click', 'click'])
  expect([pressOf({ detail: 2, pointerType: 'touch' }), pressOf({ detail: 0 })]).toEqual(['finger', 'button'])
})
