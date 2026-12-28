// pnpm balance bailiff imp             how many of these a party of four can take, at levels 1 to 4
// pnpm balance --write                 all creatures, into docs/authoring/balance.md; takes a while
// The AI plays both sides, so the numbers change when it learns something. Run it again then.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { parseArgs } from 'node:util'
import { isMainThread, parentPort, Worker } from 'node:worker_threads'
import type { CreatureDef } from '../packages/rules/src/index.ts'
import { arena, fightOut } from './arena.ts'
import { loadAll } from './content.ts'

const PARTY = ['fighter', 'rogue', 'cleric', 'wizard']
const COUNTS = [1, 2, 3, 4, 5, 6]
interface Job { creature: string; levels: number[]; runs: number }
/** safe: the most the party beats 9 times out of 10. even: the most it beats at least every other time. */
interface Found { creature: string; level: number; safe: number; even: number }

const content = loadAll()
function measure({ creature, levels, runs }: Job): Found[] {
  let safe = 0
  return levels.map((level) => {
    // Who has beaten so many at a lower level still can.
    let even = safe
    for (const count of COUNTS.filter((n) => n > safe)) {
      const scene = arena(PARTY.map((kind) => `${kind}:${level}`), Array.from({ length: count }, () => creature), content)
      const wanted = Math.ceil(runs * 0.9)
      let won = 0
      let lost = 0
      // Stops as soon as it is clear which of the three it is.
      while (won < wanted && lost <= runs / 2 && !(lost > runs - wanted && won >= runs / 2)) {
        if (fightOut(scene, content, won + lost + 1).fought.winner === 'heroes') won++
        else lost++
      }
      if (won < runs / 2) break
      if (won >= wanted && safe === even) safe = count
      even = count
    }
    return { creature, level, safe, even }
  })
}

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => parentPort!.postMessage(measure(job)))
} else {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    levels: { type: 'string', default: '1,2,3,4' }, runs: { type: 'string', default: '20' }, write: { type: 'boolean', default: false },
  } })
  const levels = values.levels.split(',').map(Number).sort((a, b) => a - b)
  const all = content.all().filter((c): c is CreatureDef => c.id.startsWith('creature.')).map((c) => ({ id: c.id.slice('creature.'.length), name: c.name, cr: c.cr })).sort((a, b) => a.cr - b.cr || (a.id < b.id ? -1 : 1))
  const unknown = positionals.filter((id) => !all.some((c) => c.id === id))
  if (unknown.length > 0) throw new Error(`no such creature: ${unknown.join(', ')}. There are: ${all.map((c) => c.id).join(', ')}`)
  const chosen = positionals.length > 0 ? all.filter((c) => positionals.includes(c.id)) : all
  const jobs: Job[] = chosen.map(({ id }) => ({ creature: id, levels, runs: Number(values.runs) }))
  const found: Found[] = []
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise<void>((done, fail) => {
    const worker = new Worker(new URL(import.meta.url), { argv: [] })
    const next = () => {
      const job = jobs.shift()
      if (job) worker.postMessage(job)
      else void worker.terminate().then(() => done())
    }
    worker.on('message', (result: Found[]) => { found.push(...result); next() })
    worker.on('error', fail)
    next()
  })))
  const most = COUNTS.at(-1)!
  const many = (n: number) => (n === most ? `${n}+` : String(n))
  const cell = (id: string, level: number) => {
    const { safe, even } = found.find((f) => f.creature === id && f.level === level)!
    return even === 0 ? 'too hard' : safe === even ? many(even) : `${many(safe)} to ${many(even)}`
  }
  const table = [
    `| Creature | Challenge | ${levels.map((l) => `Level ${l}`).join(' | ')} |`, `|---|---|${levels.map(() => '---').join('|')}|`,
    ...chosen.map(({ id, name, cr }) => `| ${name} | ${cr} | ${levels.map((l) => cell(id, l)).join(' | ')} |`),
  ].join('\n')
  console.log(table)
  if (values.write) {
    writeFileSync(new URL('../docs/authoring/balance.md', import.meta.url), `# How many are too many

Measured by \`pnpm balance --write\`, not looked up. Do not edit it by hand.

The ready-made fighter, rogue, cleric and wizard meet so many of one creature on an open field, up to ${values.runs} times, and the AI plays both sides. "2 to 4" means: the party beats 2 of them at least 9 times out of 10, and up to 4 at least every other time. "0 to 1" means one alone is already a coin toss. Nobody was rested, warned or clever, and there was no door to hide behind.

The rulebook calls groups of the same challenge equally hard. They are not. Mixed groups: \`pnpm sim --heroes … --monsters "orc*2,imp" --runs 100\`.

${table}
`)
  }
}
