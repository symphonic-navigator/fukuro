// Movements without the Studio: what there is, what has been said about one, and how it looks, moment by moment.
//   pnpm movement                       all of them, with open notes
//   pnpm movement walk                  its file, its notes, and what is wrong with it
//   pnpm movement walk walk.jpg         a picture: from the front and from the side
//     --on=man  --wings=feather|bat|gossamer  --tail=cat|fox|imp  --count=8  --turns=0,90  --high=1.5  --size=300
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { basis, momentsOf, PARTS, POSES, writeMovement } from '../packages/movement/src/index.ts'
import { ENGINE, gameFolder, placesIn } from '../apps/studio/game-folder.ts'
import { EVERY, movementFiles } from '../apps/studio/movements-plugin.ts'
import { readRepertoire } from '../apps/studio/src/movements.ts'
import { browser } from './browser.ts'

const args = process.argv.slice(2)
const [id, picture] = args.filter((arg) => !arg.startsWith('--'))
const option = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const stop = (text: string): never => { console.error(text); process.exit(1) }

const game = gameFolder(process.env['FUKURO_GAME'] ?? ENGINE)
const { all, scopes, uses, problems } = readRepertoire(movementFiles(placesIn(game, 'movements')))
const fileOf = (name: string) => { const file = relative(process.cwd(), join(scopes[name] === 'game' ? game.movements : EVERY, `${name}.yaml`)); return file.startsWith('..') ? resolve(file) : file }
const usersOf = (name: string) => Object.entries(uses).flatMap(([who, moves]) => POSES.filter((pose) => moves[pose] === name).map((pose) => `${who} (${pose})`))

if (id === undefined) {
  for (const [name, it] of Object.entries(all)) {
    const { seconds, loop } = basis(all, name)
    const open = it.notes.filter((note) => !note.done).length
    console.log([name.padEnd(24), it.name.padEnd(26), `${seconds.toFixed(2)} s${loop ? ', repeats' : ''}`, it.follows ? `follows ${it.follows}` : it.recording === undefined ? 'written' : 'recorded', ...(scopes[name] === 'game' ? ['only this game'] : []), ...(open > 0 ? [`${open} open ${open === 1 ? 'note' : 'notes'}`] : [])].join('  '))
  }
  if (problems.length > 0) stop(`\n${problems.map((line) => `movements/${line}`).join('\n')}`)
} else if (!all[id]) stop(`There is no movement "${id}". There are: ${Object.keys(all).join(', ')}.${problems.map((line) => `\nmovements/${line}`).join('')}`)
else if (picture === undefined) {
  const it = all[id]!
  console.log(`${fileOf(id)}\n\n${writeMovement(it)}`)
  if (it.follows) console.log(`Everything else is as in ${fileOf(it.follows)}.\n`)
  console.log(`Keys, in seconds:\n${PARTS.flatMap((part) => { const at = momentsOf(all, id, part.id); return at.length > 0 ? [`  ${part.id.padEnd(12)}${at.join(', ')}`] : [] }).join('\n')}\n`)
  console.log(`Used by: ${usersOf(id).join(', ') || 'nobody yet'}`)
  if (problems.length > 0) stop(`\n${problems.map((line) => `movements/${line}`).join('\n')}`)
} else {
  if (!existsSync(join(ENGINE, 'assets/heroes/files/person.body'))) stop('The body is not there: assets/heroes/files/person.body. Without it there is nobody who could move.')
  const studio = join(ENGINE, 'apps/studio')
  const { createServer } = await import(pathToFileURL(createRequire(join(studio, 'package.json')).resolve('vite')).href) as { createServer(options: object): Promise<{ listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null }> }
  const server = await createServer({ root: studio, configFile: join(studio, 'vite.config.ts'), logLevel: 'error', server: { port: 5290, open: false, hmr: false } })
  await server.listen()
  const chrome = await browser()
  try {
    const query = new URLSearchParams({ movement: id, figure: (option('on') ?? 'woman').split(',').map((it) => `figure.person-${it}`).join(), count: option('count') ?? '8', turns: option('turns') ?? '0,90', high: option('high') ?? '1.5', size: option('size') ?? '300' })
    for (const extra of ['wings', 'tail']) if (option(extra)) query.set(extra, option(extra)!)
    const [wide, rows] = [Math.round(Number(query.get('size')) * 0.62), query.get('turns')!.split(',').length * query.get('figure')!.split(',').length]
    const page = await chrome.newPage({ viewport: { width: wide * Number(query.get('count')) + 60, height: (Number(query.get('size')) + 30) * rows + 40 } })
    const wrong: string[] = []
    page.on('pageerror', (error) => wrong.push(error.message))
    await page.goto(`${server.resolvedUrls!.local[0]}sheet.html?gl&${query}`)
    for (let i = 0; await page.evaluate<string>('document.title') !== 'ready'; i++) {
      if (wrong.length > 0 || i > 200) throw new Error(`The picture could not be drawn. ${wrong.join(' ')}`)
      await page.waitForTimeout(300)
    }
    await page.screenshot({ path: picture, type: picture.endsWith('.png') ? 'png' : 'jpeg' })
    console.log(`${picture}: look at it. Time goes from left to right.`)
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  } finally {
    await chrome.close()
    await server.close()
  }
}
