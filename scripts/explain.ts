// pnpm explain <id>: what a definition is, what it uses and who uses it.
// pnpm explain <hero>:<level> <stat>: where a number comes from, for example: pnpm explain fighter:3 attack
import { look } from '../packages/rules/src/index.ts'
import { Table } from '../packages/rules/src/testing.ts'
import { hero, HEROES } from '../packages/rules-data/src/index.ts'
import { describeParams, HANDLERS, loadAll, momentsOf } from './content.ts'

const [what, stat] = process.argv.slice(2)
const content = loadAll()
if (!what) {
  console.log('pnpm explain feature.power-attack\npnpm explain extra-damage\npnpm explain fighter:3 attack')
} else if (what in HEROES || (what.split(':')[0]! in HEROES && what.includes(':'))) {
  const [kind, level] = what.split(':')
  const t = new Table(content)
  const id = t.hero(hero(kind!, Number(level ?? 1)))
  const names = stat ? [stat] : ['hp', 'ac', 'attack', 'save.fort', 'save.ref', 'save.will', 'initiative', 'speed', 'cmb', 'cmd']
  for (const name of names) {
    const { total, parts } = look(t.state, content, (w) => w.stat(id, name))
    console.log(`${name} ${total}`)
    for (const p of parts) if (p.value !== 0) console.log(`   ${p.counts ? ' ' : 'x'} ${p.value > 0 ? '+' : ''}${p.value} ${p.label}${p.type === 'untyped' ? '' : ` (${p.type})`}${p.counts ? '' : ', does not stack'}`)
  }
} else if (content.has(what)) {
  const all = content.all()
  const definition = all.find((d) => d.id === what)!
  const filled = Object.fromEntries(Object.entries(definition).filter(([, v]) => !(v === undefined || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length === 0))))
  console.log(JSON.stringify(filled, null, 2))
  const users = all.filter((d) => d.id !== what && new RegExp(`"${what.replaceAll('.', '\\.')}[":]`).test(JSON.stringify(d))).map((d) => d.id)
  console.log(users.length > 0 ? `\nUsed by: ${users.join(', ')}` : '\nNobody names it. Choices find it by its tags.')
} else {
  const handler = HANDLERS.find((h) => h.name === what)
  if (handler) {
    console.log(`${handler.name}: ${handler.doc}\nWorks at: ${handler.type === 'action' ? 'actions' : momentsOf(handler).join(', ')}\nParams: ${describeParams(handler) || 'none'}`)
    console.log(`Used by: ${content.all().filter((d) => JSON.stringify(d).includes(`"handler":"${what}"`)).map((d) => d.id).join(', ') || 'nobody yet'}`)
  } else {
    const close = content.all().map((d) => d.id).filter((id) => id.includes(what.split('.').at(-1)!))
    console.error(`There is nothing called "${what}".${close.length > 0 ? ` Did you mean: ${close.slice(0, 8).join(', ')}?` : ''}`)
    process.exit(1)
  }
}
