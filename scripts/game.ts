// The tools of the engine for a game in a folder of its own: node ../fukuro/scripts/game.ts <folder> <command>
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { delimiter, join, resolve } from 'node:path'
import { openGame, sceneProblems, type Found } from '../apps/studio/game-check.ts'
import { ENGINE, gameFolder, placesIn, type GameFolder } from '../apps/studio/game-folder.ts'
import { readScenes } from '../apps/studio/scenes-folder.ts'

const FORWARDED = ['validate', 'new', 'explain', 'map', 'sim', 'story', 'movement', 'prop']
const HELP = `node scripts/game.ts <folder of the game> <command>

  dev                 the Studio in the browser, with this game. Changed files show at once
  studio              the Studio in a window of its own, with this game
  build               a static page of the Studio with this game, in <folder>/dist
  player              the finished game without the Studio, in <folder>/player. Put it online as it is
  play                the same, and opens it to be played on this computer
  title-picture       takes title.jpg, which shows while the game loads, from its own title
  map-picture         takes maps/<scene>.webp, which lies under the player's map. With names of scenes: only those
  check               everything: content, scenes, stories, movements. --json: what the scenes lack, for a program to read
  read-log <files>    what was played, from the sheets of a play log
  covers              who says what anew: the game over the engine, and mods over both
  ${FORWARDED.join(', ')}   the same as "pnpm ..." in the engine, for this game

With "--with <folder of a mod>", every command takes the game with that mod on top. Several of them: the last one lies above all others.
With "--play-log", "build" and "player" make a page that writes down what is played, where the place it lies in keeps it.`

const words = process.argv.slice(2)
const mods: string[] = []
for (let i = words.indexOf('--with'); i >= 0; i = words.indexOf('--with')) mods.push(resolve(words.splice(i, 2)[1] ?? ''))
// Only for this one build, so that nobody gives a game away with it by mistake.
const logged = words.indexOf('--play-log')
if (logged >= 0) words.splice(logged, 1)
const [folder, command, ...rest] = words
const quit = (message: string, code = 1): never => {
  console[code === 0 ? 'log' : 'error'](message)
  process.exit(code)
}
if (!folder || !command) quit(HELP, folder ? 1 : 0)
if (logged >= 0 && command !== 'build' && command !== 'player') quit('"--play-log" is for "build" and "player".')
process.env.FUKURO_PLAY_LOG = logged >= 0 ? '1' : ''
let game: GameFolder
try {
  game = gameFolder(resolve(folder!), mods)
} catch (error) {
  quit((error as Error).message)
}
/** Runs a program with this game open. Stays in the folder of the caller unless `cwd` says otherwise. */
function run(program: string, args: string[], cwd = process.cwd()): boolean {
  const { status, error } = spawnSync(program, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && program !== process.execPath, env: { ...process.env, FUKURO_GAME: game.dir, FUKURO_MODS: mods.join(delimiter) } })
  if (error) console.error(error.message)
  return status === 0
}
const script = (name: string, args: string[]) => run(process.execPath, [join(ENGINE, 'scripts', `${name}.ts`), ...args])

async function check(): Promise<boolean> {
  const json = rest.includes('--json')
  if (!json && !script('validate', [])) return false
  if (existsSync(join(game.dir, 'package.json')) && !existsSync(join(game.dir, 'node_modules'))) {
    console.error(`The packages of ${game.name} are not there yet. Run "node setup.ts" in its folder once.`)
    return false
  }
  const hints: string[] = []
  const findings: Found[] = []
  const problems = await sceneProblems(game, (text) => hints.push(text), (it) => findings.push(it))
  if (json) {
    const known = new Set(findings.map((it) => it.line))
    const others = problems.filter((line) => !known.has(line)).map((line) => ({ severity: 'fault', code: 'other', line }))
    console.log(JSON.stringify([...findings, ...others], null, 2))
    return problems.length === 0
  }
  if (hints.length > 0) console.log(`Perhaps you mean it that way:\n${hints.map((text) => `  ${text}`).join('\n')}\n`)
  if (problems.length > 0) console.error(`${problems.join('\n')}\n`)
  else console.log(`Scenes: ${Object.keys(readScenes(placesIn(game, 'scenes'))).join(', ') || 'none yet'}. All fine.\n`)
  // Both, so that one run tells everything.
  return script('story', ['check']) && problems.length === 0
}
async function player(play: boolean): Promise<boolean> {
  const { pack, write } = await import('../apps/player/build.ts')
  const to = join(game.dir, 'player')
  try {
    const built = await pack(game)
    write(built, to)
    const all = [...built.files.values()].reduce((sum, it) => sum + Buffer.byteLength(it), 0)
    console.log(`${game.name} ${game.version}: ${to}\n${built.files.size} files, ${(all / 1e6).toFixed(1)} MB, ${(built.first / 1e6).toFixed(1)} MB of them before the title shows (the network packs them smaller).`)
    if (!play) return true
    const { serve } = await import('../apps/player/serve.ts')
    const port = Number(rest[0] ?? 4180)
    await serve(to, port)
    console.log(`Play at http://localhost:${port}   (Ctrl + C ends it)`)
    return true
  } catch (error) {
    console.error((error as Error).message)
    return false
  }
}
let ok: boolean
if (command === 'dev') ok = run('pnpm', ['dev', ...rest], ENGINE)
else if (command === 'studio') ok = run('pnpm', ['studio'], ENGINE)
else if (command === 'build') ok = run('pnpm', ['exec', 'vite', 'build', '--outDir', join(game!.dir, 'dist'), '--emptyOutDir'], join(ENGINE, 'apps/studio'))
else if (command === 'player' || command === 'play') ok = await player(command === 'play')
else if (command === 'title-picture') {
  const { titlePicture } = await import('./title-picture.ts')
  ok = await titlePicture(game!).then((file) => { console.log(`${file}: look at it. "pnpm play" shows it while the game loads.`); return true }, (error: Error) => { console.error(error.message); return false })
} else if (command === 'map-picture') {
  const all = Object.keys(readScenes(game!.scenes))
  const unknown = rest.filter((name) => !all.includes(name))
  if (unknown.length > 0) quit(`There is no scene "${unknown.join('", "')}". There are: ${all.join(', ')}.`)
  const { mapPictures } = await import('./map-picture.ts')
  ok = await mapPictures(game!, rest.length > 0 ? rest : all, (file) => console.log(`${file}: look at it.`)).then(() => true, (error: Error) => { console.error(error.message); return false })
} else if (command === 'covers') {
  const { covers } = await openGame(game!)
  const HOW = { anew: 'says anew', changed: 'changes', out: 'goes without' }
  console.log(covers.map(({ id, by, over, how }) => `${by} ${HOW[how]} ${id} of ${over}.`).join('\n') || 'Nobody covers anybody.')
  ok = true
} else if (command === 'read-log') ok = script('read-log', rest)
else if (command === 'check') ok = await check()
else if (FORWARDED.includes(command!)) ok = script(command!, rest)
else ok = quit(`There is no "${command}".\n\n${HELP}`)
if (!ok) process.exitCode = 1
