// Reads the sheets of a play log: node scripts/read-log.ts <files> [--since <time>] [--visit <name>] [--only die,log] [--games <folder>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { unpackedText } from '../packages/blackbox/src/packed.ts'
import { readSheets, tellLog } from '../packages/blackbox/src/read-log.ts'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { since: { type: 'string' }, visit: { type: 'string' }, only: { type: 'string' }, games: { type: 'string' } } })
if (positionals.length === 0) {
  console.error('Give me the files with the sheets, as the database gave them.\n  --since 2026-01-31T18:00   only what came after that (UTC)\n  --visit <name>             only this visit. Without it: all of them\n  --only die,log,error       only these kinds of lines\n  --games <folder>           writes the saved games there, to be loaded in the Studio')
  process.exit(1)
}
const { logs, games } = readSheets(positionals.map((file) => readFileSync(file, 'utf8')))
console.log(tellLog(logs, { since: values.since, visit: values.visit, only: values.only?.split(',') }))
if (values.games) {
  mkdirSync(values.games, { recursive: true })
  for (const { id, why, packed, whole } of games) {
    if (!whole) { console.log(`${id} is not whole: some of its pieces are missing.`); continue }
    const file = join(values.games, `${id.replace(/[^\w-]/g, '')}.json`)
    writeFileSync(file, await unpackedText(packed))
    console.log(`${file}: ${why}`)
  }
}
