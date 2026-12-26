import { expect, test } from 'vitest'
import { AURAS, ITEM_ART, readPiece, type Piece } from '../src/index.ts'

const flat = (pieces: readonly Piece[]): string[] => pieces.flatMap((p) => (typeof p === 'string' ? [p] : flat(p.pieces)))
test('every piece of every picture and every aura can be drawn', () => {
  for (const [name, { pieces }] of Object.entries({ ...ITEM_ART, ...AURAS } as Record<string, { pieces: readonly Piece[] }>)) for (const piece of flat(pieces)) {
    const read = readPiece(piece)
    expect(read, `${name}: ${piece}`).not.toBeNull()
    expect(read!.d, name).toMatch(/^M[\d.\sMLHVCSQTAZmlhvcsqtaz,-]+$/)
  }
})
