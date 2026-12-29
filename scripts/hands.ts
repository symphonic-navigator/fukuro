// Plays the game with two simulated hands on a controller, and says what is hard on them.
//   pnpm hands                     every task, in a Studio that was built before: pnpm --filter @fukuro/studio build
//   pnpm hands map                 only the tasks with this word in their name
//     --list                       their names
//     --steps                      every deed: what it cost, and what the buttons said afterwards
//     --shape=xbox                 the left stick above the cross (usual: ps)
//     --paddles=back,start         buttons that lie on paddles as well
//     --calm=2                     somebody who needs twice as long for every way
//     --tasks=<file>  --dist=<folder>  tasks and Studio of another game
//     --json                       everything, for a program to read
// Dark red fails, and so does a task that cannot be played to its end. The other levels are only told.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { browser } from './browser.ts'
import { CLOCK } from './hands/clock.ts'
import { LEVELS, MEANING, strainOf, TooFewFingers, type Grip, type Strain } from './hands/model.ts'
import { Player, type Step, type Task } from './hands/player.ts'

const args = process.argv.slice(2)
const option = (name: string): string | undefined => args.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3)
const stop = (text: string): never => { console.error(text); process.exit(1) }
const only = args.find((arg) => !arg.startsWith('--'))?.toLowerCase() ?? ''
const file = resolve(option('tasks') ?? join(import.meta.dirname, 'hands/tasks.ts'))
const all = ((await import(pathToFileURL(file).href)) as { TASKS: Task[] }).TASKS
for (const { name, easier } of all) if (easier !== undefined && !all.some((it) => it.name === easier)) stop(`"${name}" names an easier way that is not there: "${easier}".`)
const tasks = all.filter((task) => task.name.toLowerCase().includes(only))
if (args.includes('--list')) { console.log(all.map((task) => `${task.name}  (${task.scene})`).join('\n')); process.exit(0) }
if (tasks.length === 0) stop(`No task has "${only}" in its name. There are:\n${all.map((task) => `  ${task.name}`).join('\n')}`)
const dist = resolve(option('dist') ?? join(import.meta.dirname, '../apps/studio/dist'))
if (!existsSync(join(dist, 'index.html'))) stop(`There is no build in ${dist}. First: pnpm --filter @fukuro/studio build`)
const grip: Partial<Grip> = { shape: option('shape') === 'xbox' ? 'xbox' : 'ps', paddles: (option('paddles')?.split(',') ?? []) as Grip['paddles'], calm: Number(option('calm') ?? 1) }

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((request, response) => {
  const path = join(dist, decodeURIComponent(request.url!.split('?')[0]!).replace(/\/$/, '/index.html'))
  if (!path.startsWith(dist) || !existsSync(path)) return void response.writeHead(404).end()
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(path))
}).listen(0, '127.0.0.1')
await new Promise((done) => server.once('listening', done))
const chrome = await browser()

interface Played { task: Task; steps: Step[]; strain: Strain[]; broke: string | null }
async function play(task: Task): Promise<Played> {
  const page = await chrome.newPage({ viewport: { width: 1280, height: 720 } })
  const wrong: string[] = []
  page.on('pageerror', (error) => wrong.push(error.message))
  await page.addInitScript(CLOCK)
  await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/?gl`)
  await page.waitForFunction('globalThis.studio?.stage', null, { timeout: 120_000 })
  await page.evaluate(`(async () => {
    studio.set({ volume: 0, quality: 'low' })
    if (!(${JSON.stringify(task.scene)} in studio.scenes)) throw new Error('There is no scene "${task.scene}".')
    await studio.openScene(${JSON.stringify(task.scene)})
    studio.play(7)
    __hands.stop()
  })()`)
  const player = new Player(page, grip)
  let broke: string | null = null
  try {
    // Somebody takes the controller. The game notices at the first press.
    await player.look(0.5)
    player.hands.tap('b')
    await player.look(0.5)
    await task.run(player)
  } catch (error) {
    if (!(error instanceof TooFewFingers)) broke = (error as Error).message
  }
  if (wrong.length > 0) broke = `${broke ? `${broke} ` : ''}Error in the page: ${wrong[0]}`
  await page.close()
  return { task, steps: player.steps, strain: strainOf(player.steps), broke }
}
/** A few at the same time, in their order. */
const played: Played[] = new Array(tasks.length)
let next = 0
await Promise.all(Array.from({ length: Math.min(4, tasks.length) }, async () => { for (let i = next++; i < tasks.length; i = next++) played[i] = await play(tasks[i]!) }))
await chrome.close()
server.close()

const failed = played.some((it) => it.broke !== null || it.strain.some(({ level }) => level === 'dark red'))
if (args.includes('--json')) console.log(JSON.stringify(played.map(({ task, ...it }) => ({ task: task.name, scene: task.scene, ...it })), null, 2))
else {
  const sum = (steps: Step[], key: 'presses' | 'holds' | 'reaches' | 'dropped' | 'seconds') => steps.reduce((all, step) => all + step[key], 0)
  const cost = (steps: Step[]) => `${sum(steps, 'presses')} presses, ${sum(steps, 'holds')} long, ${sum(steps, 'dropped')} times a stick let go, ${sum(steps, 'seconds').toFixed(1)} s`
  for (const { task, steps, strain, broke } of played) {
    console.log(`${task.name}: ${cost(steps)}`)
    if (args.includes('--steps')) for (const step of steps) console.log(`    ${step.what}: ${cost([step])}`)
    if (strain.length > 0 && task.easier !== undefined) console.log(`  (There is an easier way: ${task.easier})`)
    for (const { level, what, why } of strain) console.log(`  ${level.toUpperCase().padEnd(9)} ${what} (${why})`)
    if (broke !== null) console.log(`  BROKE     ${broke}`)
  }
  const count = (level: string, easier: boolean) => played.filter((it) => (it.task.easier !== undefined) === easier).flatMap((it) => it.strain).filter((it) => it.level === level).length
  console.log(`\n${LEVELS.map((level) => `${String(count(level, false)).padStart(3)} ${level}${count(level, true) > 0 ? `, and ${count(level, true)} with an easier way` : ''}: ${MEANING[level]}`).join('\n')}`)
  const broken = played.filter((it) => it.broke !== null).length
  if (broken > 0) console.log(`${String(broken).padStart(3)} could not be played to the end`)
}
process.exit(failed ? 1 : 0)
