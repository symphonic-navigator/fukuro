// Whole fights, played by the simple AI on both sides.
import { describe, expect, it } from 'vitest'
import { loadGame, saveGame, type AnyCommand, type GameState } from '@fukuro/rules'
import { hero, HEROES } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { begin, describe as inWords, playOut, prepare, SceneSchema, type FootprintOf, type Scene } from '../src/index.ts'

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
      const { state, events } = playOut(start(randomScene(seed), seed), content)
      expect(state.encounter!.winner).not.toBeNull()
      for (const event of events) inWords(event, state, content)
    }
  }, 60_000)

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
