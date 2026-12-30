// Hidden things on the road: whoever comes near, or everybody once at each level.
import { hero, loadRules } from '@fukuro/rules-data/node'
import { change, scriptedDice, type GameEvent } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { act, caughtUp, describeAll, findsOf, groundOf, isUnder, prepare, SceneSchema, sceneWorld, underSettings, type RunDeps, type RunSettings, type StoryWorld } from '../src/index.ts'

const content = loadRules()
/** Mira walks ahead, Pell is right behind her, and Dagna has stayed far behind. The thing lies 35 feet from Mira. */
const begin = (settings: Partial<RunSettings>, dice: number[], dc = 5) => {
  const scene = SceneSchema.parse({
    name: 'A meadow', size: [40, 10], creatures: [{ key: 'mira', hero: hero('fighter', 1), at: [12, 4] }, { key: 'pell', hero: hero('rogue', 1), at: [11, 5] }, { key: 'dagna', hero: hero('cleric', 1), at: [2, 4] }],
    secrets: [{ key: 'box', name: 'A box', at: [19, 4], dc, range: 30 }],
  })
  const deps: RunDeps = { scene, content, settings, ground: groundOf(scene, () => ({ blocks: 'none', x: 0, y: 0 })) }
  const prepared = prepare(scene, content, { seed: 1, settings })
  const t = {
    deps, ids: prepared.ids, world: sceneWorld(deps, { ...prepared, state: { ...prepared.state, dice: scriptedDice(dice) } }) as StoryWorld, events: [] as GameEvent[],
    /** Only this one walks, one square to the right. */
    step(key: string, squares = 1) {
      const id = t.ids[key]!
      const before = t.world.places[id]!
      for (const order of [{ do: 'stay', who: id, on: true }, { do: 'go', who: id, to: { x: before.x + squares, y: before.y, layer: 0 } }, { do: 'pass', beats: 20 * squares }] as const) {
        const done = act(t.world, order, deps)
        if (!done.ok) throw new Error(done.because)
        t.world = done.world
        t.events.push(...done.events.flatMap((e) => (e.type === 'rules' ? [e.event] : [])))
      }
    },
    get box() { return t.world.game.secrets['box']! },
  }
  return t
}
const ONCE = { noticing: 'once-a-level' } as const

test('everybody close by rolls once, and whoever is far away has their try later', () => {
  const t = begin(ONCE, [1, 1, 20], 15)
  t.step('mira')
  expect(Object.keys(t.box.rolled!).sort()).toEqual([t.ids['mira'], t.ids['pell']].sort())
  expect(t.events.filter((e) => e.type === 'noticed-nothing')).toHaveLength(2)
  t.step('mira', 3)
  expect(t.events.filter((e) => e.type === 'noticed-nothing')).toHaveLength(2)
  t.step('dagna', 12)
  expect(t.box.found).toBe(t.ids['dagna'])
})
test('the log and the slips have the rolls of all of them, the finder last', () => {
  const t = begin(ONCE, [1, 15], 10)
  t.step('mira')
  const found = t.events.find((e) => e.type === 'found')!
  const slips = findsOf(found, content)
  expect(slips.map((s) => [s.who, s.natural, s.word, s.goal])).toEqual([[t.ids['mira'], 1, 'Failure', 10], [t.ids['pell'], 15, 'Found', 10]])
  for (const s of slips) expect([s.natural + s.parts.reduce((sum, p) => sum + p.value, 0), s.faces[s.natural - 1] !== 'm']).toEqual([s.total, s.good])
  expect(slips[1]).toMatchObject({ title: 'Perception', note: 'A box' })
  expect(describeAll([found], t.world.game, content)[0]!.details).toHaveLength(2)
})
test('without the setting only whoever comes near rolls, and again with every 10 feet', () => {
  const t = begin({}, [1, 1], 15)
  t.step('mira')
  expect([t.box.tried, t.box.rolled]).toEqual([{ [t.ids['mira']!]: 3 }, undefined])
  t.step('mira', 1)
  expect(t.box.tried).toEqual({ [t.ids['mira']!]: 2 })
})
test('the settings of the game hold for a running one too', () => {
  const { world: { game } } = begin({}, [])
  expect([isUnder(game, {}), isUnder(game, ONCE), isUnder(underSettings(game, ONCE, content), ONCE), underSettings(underSettings(game, ONCE, content), {}, content).noticing]).toEqual([true, false, true, undefined])
})
test('a save takes over what the scene says today, but keeps what was found and tried', () => {
  const t = begin(ONCE, [])
  const old = (found: string | null): StoryWorld => ({ ...t.world, game: change(t.world.game, content, (w) => { Object.assign(w.state.secrets['box']!, { dc: 40, range: 0, found, rolled: { x: 1 } }) }).state })
  expect(caughtUp(old(null), t.deps).game.secrets['box']).toMatchObject({ dc: 5, range: 30, found: null, rolled: { x: 1 } })
  expect(caughtUp(old('story'), t.deps).game.secrets['box']).toMatchObject({ dc: 40, found: 'story' })
})
