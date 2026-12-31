import type { Ability } from '@fukuro/crpg'
import type { GameState } from '@fukuro/rules'
import { loadRules } from '@fukuro/rules-data/node'
import { isGlyph } from '@fukuro/ui'
import { expect, test } from 'vitest'
import { faceFrom, symbolOf, symbolOfAction } from '../src/game/symbols.ts'

const content = loadRules()

test('every spell and ability has a symbol and a colour, also one nobody has thought of', () => {
  const actions = content.ofKind('action')
  for (const action of actions) {
    const { glyph, color } = symbolOfAction(action, content)
    expect(isGlyph(glyph), action.id).toBe(true)
    expect(color, action.id).toMatch(/^#[0-9a-f]{6}$/)
  }
  // Without a sign of its own the symbol comes from what it does.
  const fireball = content.action('action.fireball')
  expect(symbolOfAction({ ...fireball, glyph: undefined }, content).glyph).toBe('flame')
})
test('an animal with a figure of its own has no human face', () => {
  expect(faceFrom({ asset: 'figure.rat', kind: 'rat', fur: '#54483e' })).toMatchObject({ kind: 'beast', fur: '#54483e' })
  expect(faceFrom({ asset: 'figure.humanoid', skin: '#a5836a' }).kind).toBeUndefined()
})
test('natural attacks look like what they are, and those that come with a feature have its sign', () => {
  const glyph = (hand: string, name: string) => symbolOf({ shortcut: { kind: 'attack', hand, thrown: false }, weapon: null, on: null, name } as Ability, { items: {} } as GameState, content).glyph
  expect([glyph('natural:0', 'Bite'), glyph('natural:1', 'Claw'), glyph('natural:multiattack/0', 'Maul'), glyph('natural:2', 'Slam'), glyph('unarmed', 'Unarmed strike')]).toEqual(['bite', 'claw', 'claw', 'fist', 'fist'])
})
