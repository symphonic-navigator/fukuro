// The player's own waypoints: one sets them, follows them, and comes back to the quest.
import { expect, test } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { dropPin, followed, followPin, groundOf, leavePin, namedWorld, NO_QUEST, pinAt, pinGoal, prepare, SceneSchema, sceneWorld, setPin, travel, type Scene } from '../src/index.ts'

const content = loadRules()
const scene = (name: string, to: string) => SceneSchema.parse({ name, size: [12, 8], creatures: name === 'Inn' ? [{ key: 'mira', hero: hero('fighter', 1), at: [2, 5] }] : [], passages: [{ key: 'way', name: 'Way', at: [10, 4], to }] })
const deps = (it: Scene) => ({ scene: it, content, ground: groundOf(it, () => ({ blocks: 'none', x: 0, y: 0 })) })
const [inn, cave] = [deps(scene('Inn', 'cave')), deps(scene('Cave', 'inn'))]
const world = namedWorld(sceneWorld(inn, prepare(inn.scene, content, { seed: 4 })), 'inn')
const at = (x: number, y: number, layer = 0) => ({ x, y, layer })

test('the way to a new waypoint shows at once, and afterwards that to what was followed before', () => {
  const quest = { ...world, following: 'quest.q' }
  const one = setPin(quest, at(3, 3))
  expect([one.following, pinGoal(one)]).toMatchObject(['pin:1', { name: 'Waypoint 1', at: at(3, 3) }])
  const two = setPin(one, at(6, 3))
  expect(two.following).toBe('pin:2')
  expect(leavePin(two).following).toBe('quest.q')
  expect(leavePin(two).pins).toHaveLength(2)
  expect(leavePin(setPin({ ...world, following: NO_QUEST }, at(1, 1))).following).toBe(NO_QUEST)
  expect(leavePin(quest)).toBe(quest)
})
test('taking a waypoint away frees its number and leaves other ways alone', () => {
  const two = setPin(setPin(world, at(3, 3)), at(6, 3))
  const left = dropPin(two, 'pin:1')
  expect([left.following, left.pins.map((p) => p.id)]).toEqual(['pin:2', ['pin:2']])
  expect(setPin(left, at(1, 1)).pins.map((p) => p.id)).toEqual(['pin:2', 'pin:1'])
  expect(dropPin(two, 'pin:2').following).toBeNull()
  expect(followPin(two, 'pin:9')).toBe(two)
})
test('no quest is followed while the way leads to a waypoint', () => {
  const journal = [{ quest: 'quest.q', name: 'q', main: true, status: 'active' as const, text: '', because: null, objectives: [] }]
  expect(followed(setPin(world, at(3, 3)), journal as never)).toBeNull()
  expect(followed(leavePin(setPin(world, at(3, 3))), journal as never)?.quest).toBe('quest.q')
})
test('the closest waypoint of the same floor is found', () => {
  const two = setPin(setPin(world, at(3, 3)), at(4, 3))
  expect(pinAt(two, at(3.8, 3), 1)?.id).toBe('pin:2')
  expect([pinAt(two, at(8, 3), 1), pinAt(two, at(3, 3, 1), 1)]).toEqual([null, null])
})
test('waypoints stay in their scene, and are there again when the party comes back', () => {
  const below = travel(setPin({ ...world, following: 'quest.q' }, at(3, 3)), inn, cave, { to: 'cave', arrive: null })
  expect([below.pins, below.following]).toEqual([[], 'quest.q'])
  const back = travel(below, cave, inn, { to: 'inn', arrive: null })
  expect(back.pins.map((p) => p.at)).toEqual([at(3, 3)])
})
