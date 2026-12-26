// The folder of a game: game.yaml, and beside it "scenes", "stories", "music", "code" and "content". The repository of the engine is one too.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'yaml'
import { ExperienceSchema } from '@fukuro/rules'
import { z } from 'zod'

export const ENGINE = fileURLToPath(new URL('../../', import.meta.url))
const GameSchema = z.strictObject({
  /** Keeps the saves of several games apart. Never change it once somebody plays. */
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'only small letters, digits and hyphens'),
  name: z.string().min(1),
  /** The scene that opens first: a file in "scenes", without ".yaml". */
  start: z.string().optional(),
  /** Shown to players and written into saves and reports. Raise it with every release. */
  version: z.string().regex(/^\d+\.\d+\.\d+$/, 'three numbers with dots, such as 0.1.0').default('0.1.0'),
  /** The curve of the levels, and what is worth how much. docs/cookbook/set-the-pace-of-levels.md */
  experience: ExperienceSchema.optional(),
})
export type GameInfo = z.infer<typeof GameSchema>
export interface GameFolder extends GameInfo {
  dir: string
  /** The file with the steps that bring old saves up to date. */
  saves: string | null
  scenes: string
  stories: string
  /** Recordings, lists of tracks, and scripts that choose. */
  music: string
  /** Shaders, shows, panels, looks and screens. */
  code: string
  /** Folders with definitions of the game, on top of those of the engine. */
  content: string[]
}

/** Without a folder: the game that FUKURO_GAME names, otherwise the repository of the engine. */
export function gameFolder(folder: string = process.env['FUKURO_GAME'] ?? ENGINE): GameFolder {
  const dir = resolve(folder)
  const file = join(dir, 'game.yaml')
  if (!existsSync(file)) throw new Error(`${dir} is no game: it has no game.yaml. docs/cookbook/start-a-game.md says what belongs into it.`)
  let raw: unknown
  try {
    raw = parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${file}: ${(error as Error).message}`)
  }
  const read = GameSchema.safeParse(raw)
  if (!read.success) throw new Error(read.error.issues.map((issue) => `${file}: ${issue.path.join('.') || 'the file'}: ${issue.message}`).join('\n'))
  const scenes = join(dir, 'scenes')
  if (read.data.start !== undefined && !existsSync(join(scenes, `${read.data.start}.yaml`))) throw new Error(`${file}: start: there is no scenes/${read.data.start}.yaml`)
  const content = join(dir, 'content')
  const saves = join(dir, 'saves.ts')
  return { ...read.data, dir, saves: existsSync(saves) ? saves : null, scenes, stories: join(dir, 'stories'), music: join(dir, 'music'), code: join(dir, 'code'), content: existsSync(content) ? [content] : [] }
}
