// The tools of the engine for a game in a folder of its own: node ../fukuro/scripts/game.ts <folder> <command>
import { spawnSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { sceneProblems } from '../apps/studio/game-check.ts'
import { ENGINE, gameFolder, type GameFolder } from '../apps/studio/game-folder.ts'
import { readScenes } from '../apps/studio/scenes-folder.ts'

const FORWARDED = ['validate', 'new', 'explain', 'sim', 'story']
const HELP = `node scripts/game.ts <folder of the game> <command>

  dev                 the Studio in the browser, with this game. Changed files show at once
  studio              the Studio in a window of its own, with this game
  build               a static page of the Studio with this game, in <folder>/dist
  check               everything: content, scenes, stories
  ${FORWARDED.join(', ')}   the same as "pnpm ..." in the engine, for this game`

const [folder, command, ...rest] = process.argv.slice(2)
const quit = (message: string, code = 1): never => {
  console[code === 0 ? 'log' : 'error'](message)
  process.exit(code)
}
if (!folder || !command) quit(HELP, folder ? 1 : 0)
let game: GameFolder
try {
  game = gameFolder(resolve(folder!))
} catch (error) {
  quit((error as Error).message)
}
/** Runs a program with this game open. Stays in the folder of the caller unless `cwd` says otherwise. */
function run(program: string, args: string[], cwd = process.cwd()): boolean {
  const { status, error } = spawnSync(program, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && program !== process.execPath, env: { ...process.env, FUKURO_GAME: game.dir } })
  if (error) console.error(error.message)
  return status === 0
}
const script = (name: string, args: string[]) => run(process.execPath, [join(ENGINE, 'scripts', `${name}.ts`), ...args])

async function check(): Promise<boolean> {
  if (!script('validate', [])) return false
  const problems = await sceneProblems(game)
  if (problems.length > 0) console.error(`${problems.join('\n')}\n`)
  else console.log(`Scenes: ${Object.keys(readScenes(game.scenes)).join(', ') || 'none yet'}. All fine.\n`)
  // Both, so that one run tells everything.
  return script('story', ['check']) && problems.length === 0
}
let ok: boolean
if (command === 'dev') ok = run('pnpm', ['dev', ...rest], ENGINE)
else if (command === 'studio') ok = run('pnpm', ['studio'], ENGINE)
else if (command === 'build') ok = run('pnpm', ['exec', 'vite', 'build', '--outDir', join(game!.dir, 'dist'), '--emptyOutDir'], join(ENGINE, 'apps/studio'))
else if (command === 'check') ok = await check()
else if (FORWARDED.includes(command!)) ok = script(command!, rest)
else ok = quit(`There is no "${command}".\n\n${HELP}`)
if (!ok) process.exitCode = 1
