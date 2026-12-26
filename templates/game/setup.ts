// Gets everything ready: the engine beside this folder, and the packages of both. Safe to run again.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const engine = fileURLToPath(new URL('__ENGINE__/', import.meta.url))
const run = (program: string, args: string[], cwd: string) => execFileSync(program, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })

if (existsSync(engine)) console.log(`The engine is in ${engine}. This script does not update it: "git pull" there does.`)
else run('git', ['clone', 'https://github.com/symphonic-navigator/fukuro.git', engine], here)
run('pnpm', ['install', '--frozen-lockfile'], engine)
run('pnpm', ['install'], here)
