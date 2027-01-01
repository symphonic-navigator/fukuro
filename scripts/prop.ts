// pnpm prop <file.glb> [--high 1.3] [--tags castle,stone]: measures a model and writes the line that puts it into the list of things.
import { readFileSync } from 'node:fs'
import { entryOf, measureGlb } from '../assets/base/src/measure.ts'

const args = process.argv.slice(2)
const option = (name: string) => { const at = args.indexOf(`--${name}`); return at < 0 ? undefined : args.splice(at, 2)[1] }
const [high, tags] = [option('high'), option('tags')]
if (args.length === 0 || (high !== undefined && !(Number(high) > 0))) {
  console.error('pnpm prop <file.glb> [more files] [--high 1.3] [--tags castle,stone]\nhigh: how high it shall be, in squares of 5 feet. Without it: as in the file.')
  process.exit(1)
}
for (const file of args) {
  const measured = measureGlb(readFileSync(file))
  const size = measured.max.map((it, i) => (it - measured.min[i]!).toFixed(2)).join(' x ')
  console.error(`${file}: ${size} (wide, high, deep), ${measured.triangles} triangles`)
  console.log(entryOf(file, measured, { ...(high === undefined ? {} : { high: Number(high) }), ...(tags === undefined ? {} : { tags: tags.split(',') }) }))
}
