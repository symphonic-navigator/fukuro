// pnpm sim --heroes fighter:3,wizard:3 --monsters orc*4,wolf --seed 7            one fight with its full log
// pnpm sim --heroes fighter:3,wizard:3 --monsters orc*4,wolf --seed 7 --runs 1000  win rates and lengths
// --simple heroes|monsters: this side thinks with the simple mind of the first days. --difficulty easy|normal|hard. --why shows what they thought.
// A mythic path is added with a plus: --heroes fighter:5+path.some-path:2
import { parseArgs } from 'node:util'
import { begin, describeAll, plainTable, playOut, prepare, SceneSchema, type Scene } from '../packages/crpg/src/index.ts'
import { DIFFICULTIES, type Difficulty } from '../packages/mind/src/index.ts'
import { hero } from '../packages/rules-data/src/index.ts'
import { loadAll } from './content.ts'

const { values } = parseArgs({ options: {
  heroes: { type: 'string', default: 'fighter:1,wizard:1' }, monsters: { type: 'string', default: 'goblin*3' },
  seed: { type: 'string', default: '1' }, runs: { type: 'string', default: '1' }, karmic: { type: 'boolean', default: false },
  simple: { type: 'string', default: '' }, difficulty: { type: 'string', default: 'normal' }, why: { type: 'boolean', default: false },
} })
const content = loadAll()
const expand = (list: string) => list.split(',').flatMap((entry) => {
  const [name, count] = entry.trim().split('*')
  return Array.from({ length: Number(count ?? 1) }, () => name!)
})
const scene: Scene = SceneSchema.parse({
  name: 'simulation', size: [24, 20],
  creatures: [
    ...expand(values.heroes).map((text, i) => {
      const [main, ...paths] = text.split('+')
      const [kind, level] = main!.split(':')
      const who = hero(kind!, Number(level ?? 1))
      who.classes.push(...paths.map((path) => ({ id: path.split(':')[0]!, level: Number(path.split(':')[1] ?? 1) })))
      return { key: `h${i}`, hero: who, at: [6 + Math.floor(i / 5) * -2, 7 + (i % 5) * 2], controller: 'ai' }
    }),
    ...expand(values.monsters).map((name, i) => ({ key: `m${i}`, monster: `creature.${name}`, at: [16 + Math.floor(i / 5) * 2, 7 + (i % 5) * 2] })),
  ],
})
const open = () => ({ blocks: 'none' as const, x: 0, y: 0 })
const difficulty: Difficulty | undefined = (DIFFICULTIES as Record<string, Difficulty>)[values.difficulty]
if (!difficulty) throw new Error(`--difficulty is one of ${Object.keys(DIFFICULTIES).join(', ')}`)
const fight = (seed: number) => {
  const started = begin(scene, prepare(scene, content, { seed, karmic: values.karmic }), content, open)
  if (!started.ok) throw new Error(started.reason)
  let rejected = 0
  const fought = playOut(started.state, content, {
    table: plainTable(content, { difficulty }), simple: (id) => started.state.creatures[id]?.side === values.simple,
    onStep(state, command, events, thought) {
      if (events.length === 0) rejected++
      if (!values.why || !thought || runs > 1) return
      console.log(`\n${state.creatures[thought.considered.length ? command.type && (command as { actor?: string }).actor! : '']?.name ?? ''} ${command.type}${events.length === 0 ? ' (refused)' : ''}`)
      for (const c of thought.considered.slice(0, 3)) console.log(`     ${c.points.toFixed(2)}  ${c.label} at ${c.from.x},${c.from.y}: ${c.because.map((r) => `${r.why} ${r.points.toFixed(2)}`).join(', ')}`)
    },
  })
  return { started, fought, rejected }
}
const seed = Number(values.seed)
const runs = Number(values.runs)
if (runs <= 1) {
  const { started, fought } = fight(seed)
  for (const line of describeAll([...started.events, ...fought.events], fought.state, content)) console.log(line.tone === 'turn' ? `\n== ${line.text}` : `   ${line.text}`)
} else {
  const wins: Record<string, number> = {}
  const lost: Record<string, number> = {}
  let rounds = 0
  let commands = 0
  let refused = 0
  const start = performance.now()
  for (let i = 0; i < runs; i++) {
    const { fought, rejected } = fight(seed + i)
    refused += rejected
    wins[fought.winner] = (wins[fought.winner] ?? 0) + 1
    rounds += fought.rounds
    commands += fought.commands
    for (const creature of Object.values(fought.state.creatures)) if (creature.side === 'heroes' && creature.dead) lost[creature.name] = (lost[creature.name] ?? 0) + 1
  }
  const percent = (n: number) => `${((n / runs) * 100).toFixed(1)}%`
  console.log(`${values.heroes} against ${values.monsters}, ${runs} fights`)
  for (const [side, count] of Object.entries(wins).sort((a, b) => b[1] - a[1])) console.log(`  ${side} win ${percent(count)}`)
  for (const [name, count] of Object.entries(lost)) console.log(`  ${name} dies in ${percent(count)}`)
  console.log(`  ${(rounds / runs).toFixed(1)} rounds on average, ${((performance.now() - start) / commands).toFixed(2)} ms per command${refused ? `, ${refused} orders refused` : ''}`)
}
