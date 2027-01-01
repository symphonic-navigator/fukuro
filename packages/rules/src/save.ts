// Saved games. Every change of the format gets a migration, so old saves keep working.
import { z } from 'zod'
import { sortOut } from './aside.ts'
import type { Content } from './content.ts'
import { syncFeatures, takeBackDoubles } from './build.ts'
import { change, openQuestion } from './commands.ts'
import { favorClass } from './experience.ts'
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
  // Attacks of opportunity and readied attacks are reactions now. Yes and no became always and never.
  4: (state) => {
    const over = (creatures: Record<string, any>) => Object.fromEntries(Object.entries(creatures).map(([id, creature]) => {
      const { opportunity, ready, ...policies } = creature.policies as Record<string, string>
      const set = (name: string, was: string | undefined) => (was === undefined ? {} : { [name]: { mode: was === 'yes' ? 'always' : 'never' } })
      return [id, { ...creature, policies, reactions: { ...set('reaction.opportunity', opportunity), ...set('reaction.readied-attack', ready) } }]
    }))
    const { creatures, aside } = state as { creatures: Record<string, any>; aside?: { creatures?: Record<string, any> } }
    return { ...state, reactions: {}, creatures: over(creatures), ...(aside ? { aside: { ...aside, creatures: over(aside.creatures ?? {}) } } : {}) }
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
  let game = parsed.data
  const { contentFingerprint } = game
  const { lost, gone, back } = sortOut(game, content)
  if (lost.length > 0) return { ok: false, problems: lost.map((id) => `The save uses ${id}, which does not exist here.`) }
  // Whoever has lost or got something back is put together anew, and so is everybody whose class may say something else now.
  if (gone.length + back.length > 0 || contentFingerprint !== content.fingerprint) {
    game = change(game, content, (w) => { for (const id of Object.keys(w.state.creatures)) {
      const doubles = takeBackDoubles(w, id)
      if (doubles.length > 0) notes.push(`${w.creature(id).name} had this by another way already, and may choose anew: ${doubles.map((it) => content.feature(it).name).join(', ')}.`)
      syncFeatures(w, id)
    } }).state
  }
  if (gone.length > 0) notes.push(`Not known here, and put aside: ${gone.join(', ')}. It comes back when it is known again.`)
  if (back.length > 0) notes.push(`Known again, and back: ${back.join(', ')}.`)

  if (contentFingerprint !== content.fingerprint) {
    // With different rules the half-finished command could run differently, so it starts over.
    if (game.pending) notes.push('The rules have changed since this was saved. The interrupted action starts over.')
    game.pending = null
    game.contentFingerprint = content.fingerprint
  } else if (game.pending && !openQuestion(game, content)) {
    notes.push('The interrupted action could not be continued and starts over.')
    game.pending = null
  }
  // Somebody may have joined before the game gave everybody a favored class.
  if (content.experience['favored-class'] !== 'own' && game.party.length > 0) game = change(game, content, (w) => { for (const { creature } of w.state.party) if (w.state.creatures[creature]) favorClass(w, creature) }).state
  return { ok: true, state: game, notes }
}
