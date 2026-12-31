// The dependency rules of the repository. Everything not listed here is forbidden.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname
const allowed: Record<string, string[]> = {
  'packages/rules': [],
  // Only for what is measured the same way on both sides, such as hills. It knows no rules either.
  'packages/render': ['@fukuro/world', '@fukuro/body', '@fukuro/movement'],
  // One body for everybody. It neither draws nor knows rules.
  'packages/body': [],
  // How people move, as numbers. It needs only the turns of bones.
  'packages/movement': ['@fukuro/body'],
  'packages/ui': [],
  'packages/rules-data': ['@fukuro/rules'],
  'packages/portraits': [],
  'packages/story': [],
  'packages/world': [],
  'packages/mind': ['@fukuro/rules'],
  'packages/crpg': ['@fukuro/rules', '@fukuro/mind', '@fukuro/portraits', '@fukuro/story', '@fukuro/world'],
  'packages/blackbox': [],
  // The rules only for scripts: they are the handlers of a game.
  // The base assets only for models of a game: a figure of ours stands in for them, and they hold our weapons.
  'packages/game': ['@fukuro/assets-base', '@fukuro/crpg', '@fukuro/render', '@fukuro/rules', '@fukuro/story', '@fukuro/ui'],
  'assets/base': ['@fukuro/render'],
  'assets/heroes': ['@fukuro/render', '@fukuro/assets-base', '@fukuro/body', '@fukuro/movement'],
}
/** Tests and examples may use the real content, and the rules that read a landscape. */
const allowedInTests: Record<string, string[]> = { 'packages/mind': ['@fukuro/rules-data'], 'packages/crpg': ['@fukuro/rules-data'], 'assets/base': ['@fukuro/crpg'] }

const problems: string[] = []
for (const [dir, names] of Object.entries(allowed)) {
  if (!existsSync(join(root, dir))) continue
  for (const entry of readdirSync(join(root, dir), { recursive: true, encoding: 'utf8' })) {
    if (entry.includes('node_modules') || !/\.tsx?$/.test(entry)) continue
    const file = join(root, dir, entry)
    const extra = /^(test|examples)\b/.test(entry) ? (allowedInTests[dir] ?? []) : []
    const self = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8')).name as string
    for (const match of readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const spec = match[1]!
      const pkg = spec.split('/').slice(0, 2).join('/')
      if (spec.startsWith('@fukuro/') && pkg !== self && ![...names, ...extra].includes(pkg)) {
        problems.push(`${relative(root, file)} imports ${spec}. ${dir} may import: ${names.join(', ') || 'nothing from this repository'}`)
      }
      if (spec.startsWith('.') && !join(file, '..', spec).startsWith(join(root, dir))) {
        problems.push(`${relative(root, file)} reaches out of its package with ${spec}`)
      }
    }
  }
}
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log('Imports follow the dependency rules.')
