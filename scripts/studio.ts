// The Studio as a program: builds the pages with the game that is open, and starts it. Without FUKURO_GAME that is the one that was chosen in the Studio last.
import { spawnSync } from 'node:child_process'
import { ENGINE } from '../apps/studio/game-folder.ts'
import { chosenGame } from '../apps/studio/projects-folder.ts'

const FUKURO_GAME = process.env['FUKURO_GAME'] ?? chosenGame() ?? ENGINE
for (const args of [['--filter', '@fukuro/studio', 'build'], ['--filter', '@fukuro/desktop', 'start']]) {
  const { status } = spawnSync('pnpm', args, { cwd: ENGINE, stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, FUKURO_GAME } })
  if (status !== 0) process.exit(status ?? 1)
}
