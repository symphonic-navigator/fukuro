// What has to be done to a game before its changes are sent: permanent IDs for new texts, and the vectors of the search. If one of them cannot be done, sending goes on and says so.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { ENGINE } from './game-folder.ts'
import { Plain, run, type Program } from './projects-git.ts'

const MINUTE = 60_000
const STORY = /^stories\/.+\.ya?ml$/
/** Without Shiori only these say whether the search would have needed it. */
const SEARCHED = /^(stories|ideas)\//

/** `files`: everything that will be sent. Gives back what was skipped, one sentence each. */
export async function tidy(dir: string, engine: boolean, files: readonly string[]): Promise<string[]> {
  const skipped: string[] = []
  const attempt = async (what: string, program: Program, args: string[], cwd: string, limit: number, more: Record<string, string>) => {
    try {
      const { code, out, err } = await run(program, args, cwd, limit, more)
      if (code !== 0) skipped.push(`${what}: ${(err.trim() || out.trim()).split('\n').at(-1) || 'it did not work.'}`)
    } catch (error) {
      if (!(error instanceof Plain)) throw error
      skipped.push(`${what}: ${error.message}`)
    }
  }
  if (files.some((file) => STORY.test(file))) await attempt('New texts did not get their permanent IDs', 'node', [join(ENGINE, 'scripts/story.ts'), 'stamp'], ENGINE, 5 * MINUTE, { FUKURO_GAME: engine ? '' : dir })
  if (!existsSync(join(dir, '.shiori/config.toml'))) return skipped
  const path = { PATH: [process.env['PATH'] ?? '', join(homedir(), '.local/bin')].join(delimiter) }
  const fresh = await run('shiori', ['check'], dir, 5 * MINUTE, path).then(({ code }) => code === 0, () => false)
  if (fresh) return skipped
  const before = skipped.length
  await attempt('The search was not brought up to date', 'shiori', ['sync'], dir, 10 * MINUTE, path)
  if (!files.some((file) => SEARCHED.test(file))) skipped.length = before
  return skipped
}
