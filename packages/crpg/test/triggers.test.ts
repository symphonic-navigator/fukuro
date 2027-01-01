// Areas that call something when the party comes in.
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { act, groundOf, inTrigger, joined, prepare, SceneSchema, sceneFaults, sceneWorld, TriggerSchema, type RunEvent, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const make = (more: object) => TriggerSchema.parse({ key: 'here', ...more })
const nothing = { blocks: 'none', x: 0, y: 0 } as const
const play = (triggers: object[]) => {
  const scene = SceneSchema.parse({ name: 'test', size: [20, 6], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [1, 3] }, { key: 'pell', hero: hero('rogue', 3), at: [1, 4] }], triggers })
  const ground = groundOf(scene, () => nothing)
  const deps = { scene, ground, content }
  const { ids, ...prepared } = prepare(scene, content, { seed: 4 })
  let world: StoryWorld = sceneWorld(deps, { ids, ...prepared })
  const go = (x: number): RunEvent[] => {
    const events: RunEvent[] = []
    const run = (order: Parameters<typeof act>[1]) => { const done = act(world, order, deps); if (!done.ok) throw new Error(done.because); world = done.world; events.push(...done.events) }
    run({ do: 'go', who: ids['mira']!, to: ground.locate(x, 3, 0)! })
    // Until those who follow have come up as well.
    for (let i = 0; i < 400; i++) run({ do: 'pass', beats: 1 })
    return events.filter((e) => e.type === 'passed')
  }
  const sneak = (...who: string[]) => { const done = act(world, { do: 'sneak', on: true, who: who.map((key) => ids[key]!)[0]! }, deps); if (!done.ok) throw new Error(done.because); world = done.world }
  const split = () => { world = { ...world, march: { ...world.march, alone: [ids['mira']!] } } }
  return { go, ids, sneak, split, get world() { return world } }
}

it('an area is made of shapes, squares and an outline', () => {
  expect(inTrigger(make({ shapes: [{ at: [5, 5], size: [2, 2] }] }), { x: 5.9, y: 5 })).toBe(true)
  const squares = make({ squares: ['3,4', '4,4'] })
  expect([[3.1, 4.9], [4.5, 4.5], [5.1, 4.5], [3.5, 3.9]].map(([x, y]) => inTrigger(squares, { x: x!, y: y! }))).toEqual([true, true, false, false])
  // An L: its inner corner is outside.
  const outline = make({ outline: [[0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]] })
  expect([[1, 5], [5, 1], [4, 4]].map(([x, y]) => inTrigger(outline, { x: x!, y: y! }))).toEqual([true, true, false])
  expect(inTrigger(make({ squares: ['1,1'], heights: [8, 12] }), { x: 1.5, y: 1.5, height: 0 })).toBe(false)
})
it('whoever stands at the edge does not come in again and again', () => {
  const area = make({ squares: ['3,3'] })
  expect([inTrigger(area, { x: 4.2, y: 3.5 }), inTrigger(area, { x: 4.2, y: 3.5 }, true), inTrigger(area, { x: 5, y: 3.5 }, true)]).toEqual([false, true, false])
})
it('calls once for the whole party, and again when all have been outside', () => {
  const t = play([{ key: 'ford', squares: ['9,2', '9,3', '9,4', '10,2', '10,3', '10,4'] }])
  expect(t.go(18.5)).toEqual([{ type: 'passed', trigger: 'ford', who: t.ids['mira'], sneaking: false }])
  expect(t.world.inside).toEqual([])
  expect(t.go(2.5)).toHaveLength(1)
})
it('tells whether they come on tiptoe: all who go together have to', () => {
  const area = { key: 'ford', outline: [[9, 0], [11, 0], [11, 6], [9, 6]] }
  const t = play([area])
  t.sneak('mira')
  expect(t.go(18.5)).toMatchObject([{ sneaking: false }])
  t.sneak('pell')
  expect(t.go(2.5)).toMatchObject([{ sneaking: true }])
  // The other one stays behind and walks upright.
  const alone = play([area])
  alone.split()
  alone.sneak('mira')
  expect(alone.go(18.5)).toMatchObject([{ sneaking: true }])
})
it('or only the first time', () => {
  const t = play([{ key: 'ford', times: 'first', outline: [[9, 0], [11, 0], [11, 6], [9, 6]] }])
  expect(t.go(18.5)).toHaveLength(1)
  expect(t.world.passed).toEqual(['ford'])
  expect(t.go(2.5)).toEqual([])
})
it('goes along with its region', () => {
  const part = SceneSchema.parse({ name: 'Part', size: [10, 10], triggers: [{ key: 'ford', squares: ['1,2'], outline: [[0, 0], [1, 0], [0, 1]], shapes: [{ at: [3, 3], size: [1, 1] }] }] })
  const all = joined(SceneSchema.parse({ name: 'All', size: [20, 20], regions: [{ scene: 'part', at: [10, 5] }] }), () => part)
  expect(all.triggers).toMatchObject([{ squares: ['11,7'], outline: [[10, 5], [11, 5], [10, 6]], shapes: [{ at: [13, 8] }] }])
})
it('says what is wrong with it', () => {
  const scene = SceneSchema.parse({ name: 'x', size: [8, 8], triggers: [{ key: 'a' }, { key: 'a', outline: [[0, 0], [1, 1]] }] })
  expect(sceneFaults(scene, groundOf(scene, () => nothing))).toEqual(['Trigger "a" covers nothing. Give it "shapes", "squares" or an "outline".', 'Two triggers have the key "a". Nobody would know which one is meant.', 'Trigger "a": an outline needs at least three corners.'])
})
