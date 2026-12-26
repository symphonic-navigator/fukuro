// An empty field where heroes and monsters fight it out, for sim.ts and balance.ts.
import { begin, plainTable, playOut, prepare, SceneSchema, type Scene, type SimulateOptions } from '../packages/crpg/src/index.ts'
import type { Difficulty } from '../packages/mind/src/index.ts'
import type { Content } from '../packages/rules/src/index.ts'
import { hero } from '../packages/rules-data/src/index.ts'

/** heroes: "fighter:3" or "fighter:5+path.some-path:2"; monsters: "orc". */
export function arena(heroes: string[], monsters: string[]): Scene {
  return SceneSchema.parse({
    name: 'simulation', size: [24, 20],
    creatures: [
      ...heroes.map((text, i) => {
        const [main, ...paths] = text.split('+')
        const [kind, level] = main!.split(':')
        const who = hero(kind!, Number(level ?? 1))
        who.classes.push(...paths.map((path) => ({ id: path.split(':')[0]!, level: Number(path.split(':')[1] ?? 1) })))
        return { key: `h${i}`, hero: who, at: [6 + Math.floor(i / 5) * -2, 7 + (i % 5) * 2], controller: 'ai' }
      }),
      ...monsters.map((name, i) => ({ key: `m${i}`, monster: `creature.${name}`, at: [16 + Math.floor(i / 5) * 2, 7 + (i % 5) * 2] })),
    ],
  })
}
const open = () => ({ blocks: 'none' as const, x: 0, y: 0 })
export function fightOut(scene: Scene, content: Content, seed: number, karmic = false, more: { difficulty?: Difficulty; /** This side thinks with the simple mind of the first days. */ simple?: string; onStep?: SimulateOptions['onStep'] } = {}) {
  const started = begin(scene, prepare(scene, content, { seed, karmic }), content, open)
  if (!started.ok) throw new Error(started.reason)
  const { difficulty, simple, onStep } = more
  return { started, fought: playOut(started.state, content, {
    table: plainTable(content, difficulty ? { difficulty } : {}),
    ...(simple ? { simple: (id) => started.state.creatures[id]?.side === simple } : {}), ...(onStep ? { onStep } : {}),
  }) }
}
