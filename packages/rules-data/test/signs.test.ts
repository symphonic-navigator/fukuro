// Whatever is at work on somebody stands beside their portrait. Without a sign and a text of its own nobody could tell what it is.
import { expect, it } from 'vitest'
import { loadRules } from '../src/node.ts'

const content = loadRules()
const shown = content.ofKind('feature').filter((f) => ['condition', 'spell-effect', 'stance'].includes(f.kind))
it('everything that lasts on somebody has a sign of its own', () => {
  expect(shown.filter((f) => !f.glyph).map((f) => f.id)).toEqual([])
})
it('and says what it does', () => {
  expect(shown.filter((f) => !f.text).map((f) => f.id)).toEqual([])
})
