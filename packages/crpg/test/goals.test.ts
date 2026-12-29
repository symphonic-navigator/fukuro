// Where the journal leads: on the map, and for the arrow.
import type { JournalEntry } from '@fukuro/story'
import { expect, test } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { bearing, followed, nextOf, withParts, groundOf, guideTo, namedWorld, NO_QUEST, prepare, questGoals, SceneSchema, sceneWorld, travel, type Scene } from '../src/index.ts'

const content = loadRules()
const inn = SceneSchema.parse({
  name: 'The inn', size: [20, 12],
  creatures: [
    { key: 'mira', hero: hero('fighter', 3), at: [2, 5] }, { key: 'host', hero: hero('cleric', 1), character: 'character.host', at: [10, 3] },
    { key: 'thief', hero: hero('rogue', 1), character: 'character.thief', at: [12, 3], hides: true }, { key: 'late', hero: hero('rogue', 1), character: 'character.late', at: [13, 3], away: true },
  ],
  objects: [{ kind: 'chest', key: 'chest', name: 'A chest', at: [8, 9] }],
  spots: [{ key: 'well', name: 'The well', at: [16, 9], opens: 'place.well' }],
  passages: [{ key: 'down', name: 'Down', at: [19, 6], to: 'cave' }],
})
const cave = SceneSchema.parse({
  name: 'The cave', size: [16, 10], creatures: [{ key: 'hermit', hero: hero('wizard', 2), character: 'character.hermit', at: [4, 8] }], landmarks: [{ key: 'altar', name: 'The altar', at: [8, 2] }],
  secrets: [{ key: 'crack', name: 'A crack', at: [5, 5] }], passages: [{ key: 'up', name: 'Up', at: [1, 5], to: 'inn' }, { key: 'on', name: 'On', at: [14, 5], to: 'sea' }, { key: 'gap', name: 'A gap', at: [14, 2], to: 'vault', secret: 'crack' }],
})
const files: Record<string, Scene> = { inn, cave, sea: SceneSchema.parse({ name: 'The sea', size: [10, 10], landmarks: [{ key: 'ship', name: 'The ship', at: [5, 5] }] }), vault: SceneSchema.parse({ name: 'The vault', size: [10, 10], landmarks: [{ key: 'gold', name: 'Gold', at: [5, 5] }] }) }
const others = { names: Object.keys(files), find: (file: string) => files[file] ?? null }
const deps = (scene: Scene) => ({ scene, content, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) })
const [atInn, inCave] = [deps(inn), deps(cave)]
const prepared = prepare(inn, content, { seed: 4 })
const world = namedWorld(sceneWorld(atInn, prepared), 'inn')
const quest = (name: string, where?: string[], more: Partial<JournalEntry> = {}): JournalEntry => ({ quest: `quest.${name}`, name, main: false, status: 'active', text: '', because: null, objectives: [{ id: `${name}-it`, text: `Do ${name}`, status: 'open', optional: false, ...(where ? { where } : {}) }], ...more })
const goal = (...where: string[]) => questGoals(world, atInn, [quest('q', where)], others).map(({ name, passage }) => (passage ? `${name}!` : name))

test('a goal is somebody, a spot, or a thing of the scene', () => {
  expect(goal('character.host')).toEqual(['Host'].map(() => world.game.creatures[prepared.ids['host']!]!.name))
  expect(goal('place.well', 'chest')).toEqual(['The well', 'A chest'])
  expect(goal('inn/well')).toEqual(['The well'])
  expect(questGoals(world, atInn, [quest('q', ['place.well'])])[0]).toMatchObject({ quest: 'quest.q', objective: 'q-it', text: 'Do q', at: { x: 16.5, y: 9.5 }, who: null })
})
test('nobody hears of those who lie in wait or have not come yet, and what is done needs no mark', () => {
  expect(goal('character.thief', 'character.late', 'character.nobody', 'nothing')).toEqual([])
  const done = quest('q', ['chest'])
  done.objectives[0]!.status = 'done'
  expect(questGoals(world, atInn, [done, quest('r', ['chest'], { status: 'completed' }), quest('s')])).toEqual([])
})
test('what is in another scene lies where the way there begins, as far as the party knows of one', () => {
  expect(goal('altar')).toEqual(['Down!'])
  expect(goal('character.hermit')).toEqual(['Down!'])
  expect(goal('sea/ship')).toEqual(['Down!'])
  expect(goal('gold')).toEqual([])
  const below = travel(world, atInn, inCave, { to: 'cave', arrive: null })
  expect(questGoals(below, inCave, [quest('q', ['character.host'])], others)).toMatchObject([{ name: 'Up', passage: 'up' }])
  expect(questGoals(below, inCave, [quest('q', ['ship'])], others)).toMatchObject([{ name: 'On' }])
})
test('the player follows the quest they have picked, or the first main quest, or none', () => {
  const journal = [quest('old', [], { status: 'completed' }), quest('side'), quest('main', [], { main: true })]
  const name = (following: string | null) => followed({ following }, journal)?.name ?? null
  expect([null, 'quest.side', 'quest.old', NO_QUEST].map(name)).toEqual(['main', 'side', 'main', null])
  expect(world.following).toBeNull()
})
test('the arrow shows the way to the nearest goal, around whatever stands in between', () => {
  const guide = guideTo(world, atInn, questGoals(world, atInn, [quest('q', ['down', 'chest'])], others))!
  expect(guide.goal.name).toBe('A chest')
  expect(guide.way.points.length).toBeGreaterThan(1)
  expect(guideTo(world, atInn, [])).toBeNull()
})

test('whoever walks along the way hears where it goes on, how far it is, and when they have strayed', () => {
  const at = (x: number, y: number) => ({ x, y, layer: 0, cost: 0 })
  const way = { cost: 20, points: [at(0, 0), at(10, 0), at(10, 10)] }
  expect(bearing(way, { x: 2, y: 0 })).toEqual({ toward: [1, 0], left: 18, off: 0 })
  // Around the corner.
  expect(bearing(way, { x: 10, y: 0 })).toEqual({ toward: [0, 1], left: 10, off: 0 })
  expect(bearing(way, { x: 4, y: 3 }).off).toBe(3)
  expect(bearing(way, { x: 10, y: 9 })).toMatchObject({ toward: [0, 1], left: 1 })
  expect(bearing(way, { x: 10, y: 10 })).toMatchObject({ toward: [0, 0], left: 0 })
})
test('whoever follows a quest is led to what its parts ask for, and reads the closest step', () => {
  const main = quest('main', [], { main: true })
  const journal = [quest('part', ['chest'], { partOf: 'quest.main' }), main, quest('deep', ['place.well'], { partOf: 'quest.part' }), quest('over', ['down'], { partOf: 'quest.main', status: 'completed' }), quest('side', ['down'])]
  expect(withParts(main, journal).map((q) => q.name)).toEqual(['main', 'part', 'over', 'deep'])
  expect(questGoals(world, atInn, withParts(main, journal)).map((g) => g.name)).toEqual(['A chest', 'The well'])
  expect(nextOf(main, journal)).toBe('Do part')
  expect(nextOf(quest('alone'), journal)).toBe('Do alone')
  expect(followed({ following: null }, journal.map((q) => ({ ...q, main: false })))?.name).toBe('main')
})
