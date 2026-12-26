import { expect, test } from 'vitest'
import { GLYPHS } from '../src/index.ts'

test('every symbol is made of lines that can be drawn', () => {
  for (const [name, lines] of Object.entries(GLYPHS)) for (const line of lines) expect(line, name).toMatch(/^[ofh] M[\d.\sMLHVCSQTAZmlhvcsqtaz,-]+$/)
})
