// pnpm sim --heroes fighter:3,wizard:3 --monsters orc*4,wolf --seed 7            one fight with its full log
// pnpm sim --heroes fighter:3,wizard:3 --monsters orc*4,wolf --seed 7 --runs 1000  win rates and lengths
// --simple heroes|monsters: this side thinks with the simple mind of the first days. --difficulty easy|normal|hard. --why shows what they thought.
// --scene broken-fort                fights through a scene with everything that is planned there: places, events, waves, goals
// --compare easy,normal,hard        the same fights at each difficulty, one line for each. --simple can be compared as well: --compare simple,normal
// --budget 1000                     milliseconds that all enemies together may think in one round. Longer rounds are reported
// A mythic path is added with a plus: --heroes fighter:5+path.some-path:2
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { describeAll, nameOfObject, Stage, type LogLine } from '../packages/crpg/src/index.ts'
import { DIFFICULTIES, type Difficulty } from '../packages/mind/src/index.ts'
import { openGame } from '../apps/studio/game-check.ts'
import { gameFolder } from '../apps/studio/game-folder.ts'
import { arena, fightOut } from './arena.ts'
import { loadAll } from './content.ts'
import type { GameState } from '../packages/rules/src/index.ts'

// Mistakes in what one has typed are told in a sentence, mistakes of the engine with the place.
process.on('uncaughtException', (error) => { console.error(error instanceof TypeError && !('code' in error) ? error.stack : error.message); process.exit(1) })
if (process.argv.includes('--help')) {
  console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((line, i, all) => all.slice(0, i + 1).every((l) => l.startsWith('//'))).map((line) => line.slice(3)).join('\n'))
  process.exit(0)
}
const { values } = parseArgs({ options: {
  heroes: { type: 'string', default: 'fighter:1,wizard:1' }, monsters: { type: 'string', default: 'goblin*3' },
  seed: { type: 'string', default: '1' }, runs: { type: 'string', default: '1' }, karmic: { type: 'boolean', default: false },
  simple: { type: 'string', default: '' }, difficulty: { type: 'string', default: 'normal' }, why: { type: 'boolean', default: false },
  scene: { type: 'string' }, compare: { type: 'string', default: '' }, budget: { type: 'string', default: '1000' }, rounds: { type: 'string', default: '30' },
} })
const content = loadAll()
const expand = (list: string) => list.split(',').flatMap((entry) => {
  const [name, count] = entry.trim().split('*')
  return Array.from({ length: Number(count ?? 1) }, () => name!)
})
const seed = Number(values.seed)
const runs = Number(values.runs)
const limit = Number(values.rounds)
const budget = Number(values.budget)
const difficultyCalled = (name: string): Difficulty => {
  const found = (DIFFICULTIES as Record<string, Difficulty>)[name]
  if (!found) throw new Error(`A difficulty is one of ${Object.keys(DIFFICULTIES).join(', ')}, not "${name}".`)
  return found
}
/** What one fight has come to, however it was played. */
interface Played { winner: string; rounds: number; commands: number; refused: number; /** Heroes on the ground when it was over. */ fallen: string[]; /** Milliseconds all enemies have thought, round by round. */ thinking: number[]; log: () => LogLine[]; troubles: string[]; /** Events, phases and goals of the scene that came true. */ happened: string[] }
type Mind = { difficulty: Difficulty; simple: string }
const show = (name: string, type: string, refused: boolean, considered: { label: string; points: number; from: { x: number; y: number }; because: { why: string; points: number }[] }[]) => {
  console.log(`\n${name} ${type}${refused ? ' (refused)' : ''}`)
  for (const c of considered.slice(0, 3)) console.log(`     ${c.points.toFixed(2)}  ${c.label} at ${c.from.x},${c.from.y}: ${c.because.map((r) => `${r.why} ${r.points.toFixed(2)}`).join(', ')}`)
}
const why = values.why && runs <= 1
function inTheField({ difficulty, simple }: Mind, at: number): Played {
  let refused = 0
  const thinking: number[] = []
  let before = performance.now()
  const { started, fought } = fightOut(field!, content, at, values.karmic, {
    difficulty, simple,
    onStep(state, command, events, thought) {
      if (events.length === 0) refused++
      const actor = (command as { actor?: string }).actor ?? ''
      const now = performance.now()
      if (state.creatures[actor]?.side !== 'heroes' && state.encounter) thinking[state.encounter.round] = (thinking[state.encounter.round] ?? 0) + now - before
      before = now
      if (why && thought) show(state.creatures[actor]?.name ?? '', command.type, events.length === 0, thought.considered)
    },
  })
  return { ...fought, refused, fallen: fallenIn(fought.state), thinking, log: () => describeAll([...started.events, ...fought.events], fought.state, content), troubles: [], happened: [] }
}
/** Heroes who do not stand any more: dead, or waiting for the end of the fight. */
const fallenIn = (state: GameState): string[] => Object.values(state.creatures).filter((c) => c.side === 'heroes' && (c.dead || Object.values(state.instances).some((i) => i.feature === 'feature.dying' && i.bearer.id === c.id))).map((c) => c.name)
const game = values.scene === undefined ? null : await openGame(gameFolder())
const stage = game?.scene(values.scene!)
const field = stage ? null : arena(expand(values.heroes), expand(values.monsters), content)
function onTheStage({ difficulty }: Mind, at: number): Played {
  const it = new Stage(stage!, game!.content, game!.catalog.footprint, { seed: at, difficulty, scripts: game!.code.fights, landOf: game!.catalog.land })
  const thinking: number[] = []
  const troubles: string[] = []
  const happened = new Set<string>()
  let [commands, refused] = [0, 0]
  while (!it.over && it.state.encounter!.round <= limit && commands < 4000) {
    const [actor, round, before] = [it.actor!, it.state.encounter!.round, performance.now()]
    const step = it.next()
    commands++
    if (it.state.creatures[actor]!.side !== 'heroes') thinking[round] = (thinking[round] ?? 0) + performance.now() - before
    if (step.thought && step.commands[0]?.type !== step.thought.command.type) refused++
    if (why && step.thought) show(it.state.creatures[actor]!.name, step.commands[0]?.type ?? '', false, step.thought.considered)
    troubles.push(...it.table.troubles())
    for (const key of Object.keys(it.world.brawl?.happened ?? {})) happened.add(key)
  }
  const { encounter } = it.state
  const named = (key: string) => { const object = stage!.objects.find((o) => o.key === key); return object ? nameOfObject(object) : key }
  return {
    winner: encounter?.winner ?? 'timeout', rounds: encounter?.round ?? 0, commands, refused, fallen: fallenIn(it.state), thinking, troubles, happened: [...happened],
    log: () => it.steps.flatMap((step) => [...describeAll(step.events, it.state, game!.content), ...step.said.map((s): LogLine => ({ seq: 0, tone: 'plain', text: `“${s.text}”`, details: [] })), ...step.things.flatMap((e): LogLine[] => (e.type === 'object' ? [{ seq: 0, tone: 'plain', text: `${named(e.object)} is ${e.state} now.`, details: [] }] : []))]),
  }
}
const play = stage ? onTheStage : inTheField
const what = stage ? stage.name : `${values.heroes} against ${values.monsters}`
const minds: [string, Mind][] = (values.compare ? values.compare.split(',') : [values.difficulty]).map((name) => [name, name === 'simple' ? { difficulty: DIFFICULTIES.normal, simple: 'monsters' } : { difficulty: difficultyCalled(name), simple: values.simple }])
if (runs <= 1 && !values.compare) {
  for (const line of play(minds[0]![1], seed).log()) console.log(line.tone === 'turn' ? `\n== ${line.text}` : `   ${line.text}`)
} else {
  console.log(`${what}, ${runs} fights`)
  for (const [name, mind] of minds) {
    const wins: Record<string, number> = {}
    const lost: Record<string, number> = {}
    let [rounds, commands, refused, over, all, slowest] = [0, 0, 0, 0, 0, 0]
    const endless: number[] = []
    const troubles = new Set<string>()
    const happened = new Map<string, number>((stage?.fights ?? []).flatMap((f) => [...f.events, ...f.phases, ...f.goals].flatMap((it) => (it.key === undefined ? [] : [[`${f.key}:${it.key}`, 0] as const]))))
    const start = performance.now()
    for (let i = 0; i < runs; i++) {
      const it = play(mind, seed + i)
      wins[it.winner] = (wins[it.winner] ?? 0) + 1
      ;[rounds, commands, refused] = [rounds + it.rounds, commands + it.commands, refused + it.refused]
      for (const who of it.fallen) lost[who] = (lost[who] ?? 0) + 1
      for (const ms of it.thinking.filter((n) => n !== undefined)) { all++; if (ms > budget) over++; slowest = Math.max(slowest, ms) }
      if (it.winner === 'timeout') endless.push(seed + i)
      for (const text of it.troubles) troubles.add(text)
      for (const key of it.happened) if (happened.has(key)) happened.set(key, happened.get(key)! + 1)
    }
    const percent = (n: number) => `${((n / runs) * 100).toFixed(1)}%`
    const tell = (text: string) => console.log(`  ${text}`)
    if (minds.length > 1) console.log(`\n${name}`)
    for (const [side, count] of Object.entries(wins).filter(([side]) => side !== 'timeout').sort((a, b) => b[1] - a[1])) tell(`${side} win ${percent(count)}`)
    for (const [who, count] of Object.entries(lost)) tell(`${who} lies on the ground at the end in ${percent(count)}`)
    tell(`${(rounds / runs).toFixed(1)} rounds on average, ${((performance.now() - start) / commands).toFixed(2)} ms per command${refused ? `, ${refused} orders refused` : ''}`)
    tell(over > 0 ? `Too slow: in ${over} of ${all} rounds the enemies thought longer than ${budget} ms, ${slowest.toFixed(0)} ms at worst.` : `The enemies never thought longer than ${slowest.toFixed(0)} ms in a round.`)
    for (const [key, times] of happened) tell(times === 0 ? `${key} never happened.` : `${key} happened in ${percent(times)}`)
    if (endless.length > 0) tell(`Never ends: ${endless.length} fight${endless.length === 1 ? '' : 's'} went on after ${limit} rounds. See one with --seed ${endless[0]}`)
    for (const text of troubles) tell(text)
  }
}
