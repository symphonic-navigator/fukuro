// Somebody who ends in lava ends as in a cartoon: the film, what is left of them, and what they shout.
import { hero, loadRules } from '@fukuro/rules-data/node'
import { Table } from '@fukuro/rules/testing'
import { expect, test } from 'vitest'
import { cuesFor } from '../src/game/cues.ts'
import { actorsOf } from '../src/game/looks.ts'

const content = loadRules()
function pushed(where: string, hp = -40) {
  const t = new Table(content)
  const [a, goblin] = [t.hero(hero('fighter', 3)), t.monster('creature.goblin')]
  t.fight({ [a]: [2, 2], [goblin]: [5, 5] })
  // Lava hurts them as soon as it lies there, and water never does.
  t.edit((w) => { w.ground.lay(where, ['5,5']); if (w.creature(goblin).dead) return; w.creature(goblin).damage = -hp; w.checkDown(goblin, goblin, null) })
  return { t, goblin, cues: cuesFor(t.events, t.state, content).flat() }
}
test('in lava they burn and leave ashes', () => {
  const { t, goblin, cues } = pushed('ground.lava')
  expect(cues.filter((c) => 'who' in c && c.who === goblin && (c.type === 'burnt' || c.type === 'posture'))).toMatchObject([{ type: 'burnt' }])
  expect(actorsOf(t.state, content).find((a) => a.id === goblin)).toMatchObject({ posture: 'dead', remains: 'ashes' })
})
test('anywhere else they fall as always', () => {
  const { t, goblin, cues } = pushed('ground.water')
  expect(cues.map((c) => c.type)).toContain('posture')
  expect(cues.map((c) => c.type)).not.toContain('burnt')
  expect(actorsOf(t.state, content).find((a) => a.id === goblin)).not.toHaveProperty('remains')
})
