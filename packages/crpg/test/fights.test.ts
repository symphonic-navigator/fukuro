// Whole fights, with minds on both sides.
import { describe, expect, it } from 'vitest'
import { loadGame, saveGame, type AnyCommand, type GameState } from '@fukuro/rules'
import { hero, HEROES } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { begin, describe as inWords, describeAll, playOut, prepare, SceneSchema, Stage, type FootprintOf, type Scene } from '../src/index.ts'

const content = loadRules()
const footprint: FootprintOf = (asset) => (asset.startsWith('wall') ? { blocks: 'sight', x: 0.5, y: 0.5 } : asset === 'pillar' ? { blocks: 'sight', x: 0.6, y: 0.6, round: true } : { blocks: 'movement', x: 0.5, y: 0.5 })

/** A random but repeatable scene. */
function randomScene(seed: number): Scene {
  let s = seed * 7919 + 13
  const pick = (n: number) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n }
  const heroes = Object.keys(HEROES)
  const monsters = content.ofKind('creature').map((c) => c.id)
  const level = 1 + pick(5)
  return SceneSchema.parse({
    name: `random ${seed}`, size: [18, 14],
    walls: [{ asset: 'wall', from: [8.5, 0.5], to: [8.5, 1.5 + pick(4)] }, { asset: 'wall', from: [8.5, 13.5], to: [8.5, 12.5 - pick(4)] }],
    props: Array.from({ length: pick(4) }, () => ({ asset: pick(2) ? 'pillar' : 'table', at: [5 + pick(8), 2 + pick(10)] })),
    difficult: ['10,6', '10,7', '10,8'],
    creatures: [
      ...Array.from({ length: 1 + pick(4) }, (_, i) => ({ key: `h${i}`, hero: hero(heroes[pick(heroes.length)]!, level), at: [2 + pick(3), 2 + i * 2.5], controller: 'ai' })),
      ...Array.from({ length: 1 + pick(5) }, (_, i) => ({ key: `m${i}`, monster: monsters[pick(monsters.length)]!, at: [12 + pick(4), 1 + i * 2.4], unaware: pick(5) === 0 })),
    ],
  })
}
const start = (scene: Scene, seed: number): GameState => {
  const begun = begin(scene, prepare(scene, content, { seed }), content, footprint)
  if (!begun.ok) throw new Error(begun.reason)
  return begun.state
}

describe('fights', () => {
  it('sixty random fights end without an error, and every event has words', () => {
    for (let seed = 1; seed <= 60; seed++) {
      // The simple mind of the first days is quick. It shows that the rules hold, every fifth fight that the minds do.
      const { state, events } = playOut(start(randomScene(seed), seed), content, seed % 5 === 0 ? {} : { simple: () => true })
      expect(state.encounter!.winner).not.toBeNull()
      for (const event of events) inWords(event, state, content)
    }
  }, 60_000)

  it('the log tells of every step, in one line per move, and why a threat was no critical hit', () => {
    const begun = start(randomScene(3), 3)
    const { state, events } = playOut(begun, content)
    const at = { x: 1, y: 1, layer: 0 }
    const who = state.party[0]!.creature
    const step = (to: object, kind: string) => ({ seq: 0, type: 'moved', who, from: at, to: { ...at, ...to }, kind }) as never
    const texts = (list: never[]) => describeAll(list, state, content).map((l) => l.text.replace(state.creatures[who]!.name, 'X'))
    expect(texts([step({ x: 2, y: 2 }, 'move'), step({ x: 2, y: 2 }, 'move'), step({ x: 2 }, 'move')])).toEqual(['X moves 20 feet.'])
    expect(texts([step({ x: 2, y: 2 }, 'step')])).toEqual(['X takes a 5-foot step.'])
    const attack = events.find((e) => e.type === 'attack')!
    expect(describeAll([{ ...attack, outcome: 'hit', confirm: { natural: 2, total: 7 } } as never], state, content)[0]!.text).toMatch(/not confirmed with 7\)$/)
  })

  it('replay: the same commands and answers give the same story', () => {
    for (let seed = 200; seed < 206; seed++) {
      const begun = start(randomScene(seed), seed)
      const commands: AnyCommand[] = []
      const first = playOut(begun, content, { onStep: (_state, command) => commands.push(command) })
      const second = playOut(begun, content)
      expect(second.events).toEqual(first.events)
      expect(second.state).toEqual(first.state)
      expect(commands.length).toBe(first.commands)
    }
  }, 60_000)

  it('saving and loading after every step and at every question changes nothing', () => {
    for (let seed = 300; seed < 306; seed++) {
      const begun = start(randomScene(seed), seed)
      const plain = playOut(begun, content)
      const saved = playOut(begun, content, {
        between(state) {
          const loaded = loadGame(saveGame(state, 'now'), content)
          if (!loaded.ok) throw new Error(loaded.problems.join())
          expect(loaded.notes).toEqual([])
          return loaded.state
        },
      })
      expect(saved.events).toEqual(plain.events)
    }
  }, 60_000)

  it('a command never changes the state it is given', () => {
    const begun = start(randomScene(5), 5)
    playOut(begun, content, { between(state) { return deepFreeze(state) } })
  }, 60_000)
})

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

it('unfolds every wound into rows that add up to it', () => {
  const lines = Array.from({ length: 12 }, (_, seed) => {
    const { state, events } = playOut(start(randomScene(seed), seed), content, { simple: () => true })
    return describeAll(events, state, content)
  }).flat()
  const wounds = lines.flatMap((l) => l.details).filter((d) => /^Damage \d+$/.test(d.title))
  expect(wounds.length).toBeGreaterThan(50)
  for (const { title, parts } of wounds) expect(`Damage ${parts.filter((p) => p.counts).reduce((sum, p) => sum + p.value, 0)}`).toBe(title)
  // Weapons show their dice, and the reasons behind the bonus.
  expect(wounds.some(({ parts }) => parts.some((p) => /, \dd\d+: \d/.test(p.label)) && parts.some((p) => p.label === 'strength'))).toBe(true)
}, 20_000)

it('creatures of one kind can share their initiative, and act one after another', () => {
  const scene = SceneSchema.parse({ name: 'test', size: [30, 20], creatures: [{ key: 'ann', hero: hero('fighter', 3), at: [2, 10] }, ...[4, 7, 10, 13, 16].map((y, i) => ({ key: `g${i}`, monster: 'creature.goblin', at: [20, y] })), { key: 'boss', monster: 'creature.orc', at: [24, 10] }] })
  const order = (seed: number, together: boolean) => {
    const g = new Stage(scene, content, () => ({ blocks: 'none', x: 0, y: 0 }), { seed, settings: { together } })
    const goblins = [0, 1, 2, 3, 4].map((i) => g.ids[`g${i}`]!)
    const entries = g.state.encounter!.order
    const at = entries.flatMap((e, i) => (goblins.includes(e.creature) ? [i] : []))
    return { rolls: new Set(entries.filter((e) => goblins.includes(e.creature)).map((e) => e.initiative)).size, inARow: at.at(-1)! - at[0]! === 4 }
  }
  const seeds = [1, 2, 3, 4, 5, 6]
  expect(seeds.map((seed) => order(seed, true))).toEqual(seeds.map(() => ({ rolls: 1, inARow: true })))
  expect(seeds.some((seed) => order(seed, false).rolls > 1)).toBe(true)
})
