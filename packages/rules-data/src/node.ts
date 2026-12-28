// Reads YAML definitions from disk.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { bareId, BASICS, closest, heroAt, HeroSchema, lay, type Cover, type HeroSpec, type ReadyHero } from '@fukuro/rules'
import { parseDocument } from 'yaml'
import { rulesContent, type RawDefinition } from './index.ts'

const REPOSITORY = fileURLToPath(new URL('../../..', import.meta.url))
/** What the rulebook has. Every game begins with it, unless it says `base: nothing`. */
export const CONTENT_DIR = fileURLToPath(new URL('../content', import.meta.url))
/** Creatures and things of the engine's own game. They show what is possible, and no other game gets them. */
export const EXAMPLES_DIR = join(REPOSITORY, 'content')

/** Every .yaml file below a folder, one definition each. Syntax errors name the file and the line. Without a folder: everything in this repository, the engine's own game laid over the rulebook. */
export function loadDefinitions(dir?: string): RawDefinition[] {
  if (dir === undefined) return lay([...loadDefinitions(CONTENT_DIR), ...loadDefinitions(EXAMPLES_DIR).map((it) => ({ ...it, layer: 'examples' }))]).definitions.map(({ layer: _, ...it }) => it)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.yaml')).sort().map((file) => {
    const source = relative(REPOSITORY, join(dir, file))
    const document = parseDocument(readFileSync(join(dir, file), 'utf8'))
    if (document.errors.length > 0) throw new Error(document.errors.map((error) => `${source}: ${error.message}`).join('\n'))
    return { data: document.toJS() as unknown, source }
  })
}
/** A game or a mod, as far as definitions go. */
export interface ContentLayer { /** What it is called in messages. Mods begin with "mod:". */ layer: string; /** Folders with definitions. */ content: readonly string[]; /** What it goes without of the layers below. */ without?: readonly string[] | undefined }
export interface GameContent { /** What lies at the bottom: the rulebook, or nothing at all. */ base?: 'rules' | 'nothing' | undefined; /** From below to above. */ layers: readonly ContentLayer[] }
/** All definitions of the engine, a game and its mods, each with its layer. checkContent() lays them on top of each other. */
export const writtenIn = ({ base = 'rules', layers }: GameContent): RawDefinition[] => [
  ...(base === 'rules' ? loadDefinitions(CONTENT_DIR) : []),
  ...layers.flatMap(({ layer, content, without }) => [...(without?.length ? [{ data: { without }, source: `${layer}: without`, layer }] : []), ...content.flatMap((dir) => loadDefinitions(dir).map((it) => ({ ...it, layer })))]),
]
const idOf = ({ data }: RawDefinition): string => String((data as { id?: unknown }).id)
/** The definitions that count in the end, and which of them take the place of others. Throws what does not fit. */
export function laidDefinitions(game: GameContent): { definitions: RawDefinition[]; covers: Cover[] } {
  const { definitions, covers, faults } = lay<RawDefinition>([...BASICS, ...writtenIn(game)], { bottom: 'the rules', near: closest })
  if (faults.length > 0) throw new Error(faults.map(({ source, id, path, message }) => `${source}: ${id} → ${path}: ${message}`).join('\n'))
  // They are one layer now, and lie on the lists of the rules: only what differs from those is said.
  const [basic, left] = [new Set(BASICS.map((it) => it.data)), new Set(definitions.map((it) => idOf(it)))]
  const without = BASICS.map(idOf).filter((id) => !left.has(id))
  return { definitions: [...(without.length > 0 ? [{ data: { without }, source: 'left out' }] : []), ...definitions.filter((it) => !basic.has(it.data)).map(({ layer: _, ...it }) => it)], covers }
}
export const definitionsOf = (game: GameContent): RawDefinition[] => laidDefinitions(game).definitions
let loaded: ReturnType<typeof rulesContent> | null = null
/** Everything in this repository, checked and ready. */
export const loadRules = () => (loaded ??= rulesContent(loadDefinitions()))
let ready: Map<string, ReadyHero> | null = null
const theReady = () => (ready ??= new Map(loadDefinitions(join(CONTENT_DIR, 'heroes')).map(({ data }) => { const it = HeroSchema.parse(data); return [bareId(it.id), it] })))
/** The ready-made heroes of the rulebook, for tests and tools. A game asks its own content: readyHero(). */
export const heroNames = (): string[] => [...theReady().keys()]
export function hero(who: string, level: number, name?: string): HeroSpec {
  const found = theReady().get(who)
  if (!found) throw new Error(`there is no ready-made hero "${who}"; there are: ${heroNames().join(', ')}`)
  return heroAt(found, level, name)
}
