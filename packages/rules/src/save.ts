// Saved games. Every change of the format gets a migration, so old saves keep working.
import { z } from 'zod'
import type { Content } from './content.ts'
import { openQuestion } from './commands.ts'
import { FORMAT_VERSION, GameStateSchema, type GameState } from './state.ts'

/** Turns the state of one version into the next. The key is the version it starts from. */
export type Migration = (state: Record<string, any>) => Record<string, any>
export const MIGRATIONS: Record<number, Migration> = {
  // Hidden things came in.
  1: (state) => ({ ...state, secrets: {} }),
  // Places are told apart by layers now. Nothing had a height before.
  2: (state) => flatten(state) as Record<string, any>,
  // The party shares one bag. What its members carried lies there now.
  3: (state) => {
    const party = new Set((state['party'] as { creature: string }[]).map((m) => m.creature))
    const items = Object.entries(state['items'] as Record<string, any>).map(([id, item]) => [id, item.where.at === 'carried' && party.has(item.where.creature) ? { ...item, where: { at: 'in', container: 'bag' } } : item])
    return { ...state, items: Object.fromEntries(items), containers: { bag: { money: 0 } } }
  },
}

/** Wherever a point is written down, also in a command that waits for an answer. */
function flatten(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(flatten)
  if (value === null || typeof value !== 'object') return value
  const { elevation, ...rest } = value as Record<string, unknown>
  const entries = Object.entries(rest).map(([k, v]) => [k, flatten(v)])
  return Object.fromEntries(typeof elevation === 'number' && 'x' in rest && 'y' in rest ? [...entries, ['layer', 0]] : elevation === undefined ? entries : [...entries, ['elevation', elevation]])
}

const SaveSchema = z.object({ format: z.literal('fukuro-save'), version: z.number().int(), contentFingerprint: z.string(), savedAt: z.string(), state: z.record(z.string(), z.any()) })
export type SaveFile = z.infer<typeof SaveSchema>

export function saveGame(state: GameState, savedAt = new Date().toISOString()): string {
  return JSON.stringify({ format: 'fukuro-save', version: state.formatVersion, contentFingerprint: state.contentFingerprint, savedAt, state } satisfies SaveFile)
}

export type Loaded = { ok: true; state: GameState; notes: string[] } | { ok: false; problems: string[] }

export function loadGame(text: string, content: Content, options: { migrations?: Record<number, Migration>; version?: number } = {}): Loaded {
  const { migrations = MIGRATIONS, version: current = FORMAT_VERSION } = options
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, problems: ['This is not a saved game.'] }
  }
  const file = SaveSchema.safeParse(raw)
  if (!file.success) return { ok: false, problems: ['This is not a saved game.'] }
  let { state } = file.data
  const { version } = file.data
  if (version > current) return { ok: false, problems: [`This game was saved with a newer version (format ${version}, this is ${current}).`] }
  const notes: string[] = []
  for (let v = version; v < current; v++) {
    const migrate = migrations[v]
    if (!migrate) return { ok: false, problems: [`Saves of format ${v} can no longer be read.`] }
    state = { ...migrate(state), formatVersion: v + 1 }
    notes.push(`Converted from format ${v} to ${v + 1}.`)
  }
  const parsed = GameStateSchema.safeParse(current === FORMAT_VERSION ? state : { ...state, formatVersion: FORMAT_VERSION })
  if (!parsed.success) return { ok: false, problems: parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`) }
  const game = parsed.data
  const missing = missingContent(game, content)
  if (missing.length > 0) return { ok: false, problems: missing.map((id) => `The save uses ${id}, which does not exist here.`) }

  if (game.contentFingerprint !== content.fingerprint) {
    // With different rules the half-finished command could run differently, so it starts over.
    if (game.pending) notes.push('The rules have changed since this was saved. The interrupted action starts over.')
    game.pending = null
    game.contentFingerprint = content.fingerprint
  } else if (game.pending && !openQuestion(game, content)) {
    notes.push('The interrupted action could not be continued and starts over.')
    game.pending = null
  }
  return { ok: true, state: game, notes }
}

function missingContent(state: GameState, content: Content): string[] {
  const used = new Set<string>()
  for (const creature of Object.values(state.creatures)) {
    if (creature.definition) used.add(creature.definition)
    if (creature.ancestry) used.add(creature.ancestry)
    for (const p of creature.progressions) {
      used.add(p.id)
      p.archetypes.forEach((a) => used.add(a))
    }
    for (const book of Object.values(creature.spellbooks)) [...book.known, ...(book.copied ?? []), ...book.prepared.map((p) => p.spell)].forEach((s) => used.add(s))
  }
  for (const item of Object.values(state.items)) used.add(item.base)
  for (const instance of Object.values(state.instances)) used.add(instance.feature)
  return [...used].filter((id) => !content.has(id)).sort()
}
