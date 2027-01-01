// A charge on the screen: fast, slow where somebody strikes at the runner, and no pause before the blow.
import { begin, prepare, SceneSchema, type SceneCreature, type Throw } from '@fukuro/crpg'
import type { Cue } from '@fukuro/render'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { change, currentActor, scriptedDice, type AnyCommand } from '@fukuro/rules'
import { expect, test } from 'vitest'
import { Session } from '../src/game/session.ts'

const content = loadRules()
/** What is seen, in order: dice as "die", dice beside a run as "die along", and cues. */
async function film(creatures: Omit<SceneCreature, 'key'>[], command: AnyCommand, { opportunity = 'never', dice = [] as number[], answer = '' } = {}) {
  const seen: (string | Cue)[] = []
  const screen = {
    setActors() {}, skip() {},
    async play(steps: Cue[][]) { seen.push(...steps.flat().filter((c) => ['move', 'strike', 'rush', 'shove', 'hurt', 'dodge'].includes(c.type))) },
    async roll(...lanes: Throw[][]) { seen.push(`die ${lanes[0]![0]!.who}`) },
    along(...lanes: Throw[][]) { seen.push(`along ${lanes[0]![0]!.who}`); return { seconds: 0.55, done: Promise.resolve() } },
  }
  const scene = SceneSchema.parse({ name: 'T', size: [20, 12], creatures: creatures.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const first = String((command as { actor: string }).actor)
  const { state } = change(begun.state, content, (w) => {
    const { encounter } = w.state
    encounter!.acted = Object.keys(w.state.creatures)
    for (const id of Object.keys(w.state.creatures)) w.creature(id).reactions = { 'reaction.opportunity': { mode: opportunity as 'never' } }
  })
  const session = new Session(content, screen, { scene, ids: prepared.ids, state: { ...state, dice: scriptedDice(dice) } })
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== first) await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  seen.length = 0
  await session.order(command)
  const before = [...seen]
  if (answer) await session.reply(answer)
  const words = (all: (string | Cue)[]) => all.map((it) => (typeof it === 'string' ? it : it.type === 'rush' ? (it.slow ? 'slow' : 'fast') : `${it.type} ${'who' in it ? it.who : ''}`))
  return { seen, words: words(seen), before: words(before), session }
}
const runner = { hero: hero('fighter', 3), at: [2, 3] as [number, number] }
const target = { monster: 'creature.orc', at: [10, 3] as [number, number] }
/** Stands beside the way. */
const beside = { monster: 'creature.orc', at: [6, 2] as [number, number], name: 'Second' }
const charge = { type: 'charge', actor: 'brana', target: 'orc' } as const

test('the die for the blow falls while they run, and the run waits for it', async () => {
  const { seen, words } = await film([runner, target], charge)
  expect(words.slice(0, 3)).toEqual(['along brana', 'move brana', 'strike brana'])
  expect(seen[1]).toMatchObject({ type: 'move', rush: true, arrives: 0.55 })
  expect(seen[2]).toMatchObject({ type: 'strike', rush: true })
})
test('a blow on the way is seen in slow motion, with its die, and then they run on', async () => {
  const { words } = await film([runner, target, beside], charge, { opportunity: 'always', dice: [2, 15, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3] })
  const slow = words.indexOf('slow')
  expect(words[slow - 1]).toBe('move brana')
  expect(words.slice(slow + 1, slow + 6)).toEqual([expect.stringMatching(/^die second/), expect.stringMatching(/^strike second/), 'along brana', 'dodge brana', 'move brana'])
  expect(words[slow + 6]).toBe('strike brana')
  expect(words.filter((it) => it === 'slow')).toHaveLength(1)
})
test('time waits while the player is asked, and goes on after a no', async () => {
  const { before, words } = await film([runner, target, beside], charge, { opportunity: 'ask', answer: 'no' })
  expect(before.at(-1)).toBe('slow')
  expect(words.slice(before.length)).toEqual(expect.arrayContaining(['along brana', 'move brana', 'strike brana']))
  expect(words.slice(before.length)).not.toContain('slow')
})
test('whoever falls on the way is let go of', async () => {
  const { words, session } = await film([{ ...runner, hero: { ...hero('fighter', 1) } }, target, { ...beside, monster: 'creature.ogre', at: [6, 1] }], charge, { opportunity: 'always', dice: [20, 20, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8] })
  expect(words).toContain('slow')
  expect(words.at(-1)).toBe('fast')
  expect(words).not.toContain('strike brana')
  expect(session.snapshot.busy).toBe(false)
})
test('a charge that pushes ends with a shove', async () => {
  const { words } = await film([runner, target], { ...charge, push: true }, { dice: [15] })
  expect(words.slice(0, 4)).toEqual(['along brana', 'move brana', 'shove brana', 'move orc'])
})
test('a walk is no rush', async () => {
  const { seen } = await film([runner, target], { type: 'move', actor: 'brana', path: [3, 4, 5].map((x) => ({ x, y: 3, layer: 0 })) })
  expect(seen.some((it) => typeof it !== 'string' && it.type === 'move' && it.rush)).toBe(false)
})
