// Saves. The world comes from the host, everything else is ours.
import type { StoryContent } from './content.ts'
import type { Host } from './host.ts'
import { keyOf, type Json } from './names.ts'
import type { Problem } from './problems.ts'
import { TOWARD } from './steps.ts'
import { FORMAT_VERSION, StoryStateSchema, type Game, type StoryState } from './state.ts'

const FORMAT = 'fukuro-story-save'
/** migrations[n] lifts a save of version n to n + 1. */
const migrations: Record<number, (save: any) => any> = {}

export const saveGame = <W>(game: Game<W>, host: Host<W>): string =>
  JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, contentFingerprint: game.story.contentFingerprint, story: game.story, world: host.save(game.world) })

export interface Restored<W> { game: Game<W>; notes: Problem[]; /** The content is not the one it was saved with. */ changed: boolean }
export function loadGame<W>(text: string, content: StoryContent, host: Host<W>): Restored<W> {
  let save: any
  try {
    save = JSON.parse(text)
  } catch {
    throw new Error('This is not a save of the story: it is no JSON.')
  }
  if (save?.format !== FORMAT) throw new Error('This is not a save of the story.')
  if (!(save.version <= FORMAT_VERSION)) throw new Error('This save comes from a newer version of the game.')
  while (save.version < FORMAT_VERSION) {
    const lift = migrations[save.version]
    if (!lift) throw new Error(`Saves of version ${save.version} can no longer be read.`)
    save = { ...lift(save), version: save.version + 1 }
  }
  const { story: rawStory, world } = rename({ story: save.story, world: save.world }, content.renamed) as { story: Json; world: Json }
  const parsed = StoryStateSchema.safeParse(rawStory)
  if (!parsed.success) throw new Error(`This save is damaged: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`)
  const story = parsed.data as StoryState
  const notes: Problem[] = []
  const drop = (id: string, what: string) => notes.push({ code: 'no-longer-there', severity: 'note', id, message: `${what} no longer exists. The save goes on without it.` })
  for (const all of [story.values, story.steps]) for (const [owner, values] of Object.entries(all)) {
    for (const id of Object.keys(values)) if (!content.has(id)) { delete values[id]; if (all === story.values) drop(id, 'The state') }
    if (Object.keys(values).length === 0) delete all[owner]
  }
  for (const id of Object.keys(story.quests)) if (!content.has(id)) { delete story.quests[id]; drop(id, 'The quest') }
  for (const id of Object.keys(story.fates)) if (!content.has(id)) { delete story.fates[id]; drop(id, 'The character') }
  for (const [id, quest] of Object.entries(story.quests)) {
    const def = content.get('quest', id)
    if (quest.stage !== null && !def.stages.some((s) => keyOf(s.id) === keyOf(quest.stage!))) quest.stage = null
  }
  const known = (id: string) => content.has(id)
  story.hostile = story.hostile.filter(known)
  story.held = story.held.filter(known)
  story.staged = story.staged.filter((s) => !s.start.startsWith('dialogue.') || known(s.start))
  const changed = story.contentFingerprint !== content.fingerprint
  story.contentFingerprint = content.fingerprint
  return { game: { story, world: host.load(world) }, notes, changed }
}
function rename(value: Json, names: ReadonlyMap<string, string>): Json {
  if (names.size === 0) return value
  if (typeof value === 'string') return value.split(TOWARD).map((part) => names.get(part) ?? part).join(TOWARD)
  if (Array.isArray(value)) return value.map((v) => rename(v, names))
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k.split(TOWARD).map((part) => names.get(part) ?? part).join(TOWARD), rename(v, names)]))
  return value
}
