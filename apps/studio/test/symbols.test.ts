import { loadRules } from '@fukuro/rules-data/node'
import { isGlyph } from '@fukuro/ui'
import { expect, test } from 'vitest'
import { symbolOfAction } from '../src/game/symbols.ts'

const content = loadRules()

test('every spell and ability has a symbol and a colour, also one nobody has thought of', () => {
  const actions = content.ofKind('action')
  for (const action of actions) {
    const { glyph, color } = symbolOfAction(action)
    expect(isGlyph(glyph), action.id).toBe(true)
    expect(color, action.id).toMatch(/^#[0-9a-f]{6}$/)
  }
  // Without a line of its own the symbol comes from what it does.
  const fireball = content.action('action.fireball')
  expect(symbolOfAction({ ...fireball, id: 'action.unheard-of' }).glyph).toBe('flame')
})
