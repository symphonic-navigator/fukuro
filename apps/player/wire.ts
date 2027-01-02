// What the game in the sandbox may ask of the shell around it. There is nothing else it can reach: no store, no network, no key.
import { z } from 'zod'
import type { LastWords } from './shell/watchdog.ts'

const MB = 1_000_000
export const LARGEST = { value: MB, save: 50 * MB, picture: 12 * MB, download: 60 * MB, words: 6000 } as const
const slot = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/)
const line = z.string().max(200)
const table = z.enum(['pictures', 'entries'])

/** What the list of saves shows without opening them. */
export const AboutSaveSchema = z.strictObject({ name: line, place: line, kind: z.enum(['named', 'quick', 'auto']), version: line })
export type AboutSave = z.infer<typeof AboutSaveSchema>
export interface SaveInfo extends AboutSave { slot: string; at: string; /** The version that wrote the copy from before an update, if there is one. */ older: string | null }

export const AskSchema = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('shelf'), key: z.string().max(200), text: z.string().max(LARGEST.value) }),
  z.strictObject({ do: z.literal('saves.list') }),
  z.strictObject({ do: z.literal('saves.read'), slot, older: z.boolean().optional() }),
  z.strictObject({ do: z.literal('saves.write'), slot, about: AboutSaveSchema, text: z.string().max(LARGEST.save) }),
  z.strictObject({ do: z.literal('saves.drop'), slot }),
  z.strictObject({ do: z.literal('store.all'), table }),
  z.strictObject({ do: z.literal('store.put'), table, key: z.string().max(200), value: z.unknown() }),
  z.strictObject({ do: z.literal('store.drop'), table, key: z.string().max(200) }),
  z.strictObject({ do: z.literal('file'), name: z.string().max(200) }),
  z.strictObject({ do: z.literal('painter'), painter: line, what: z.enum(['state', 'check', 'connect', 'disconnect']) }),
  z.strictObject({ do: z.literal('paint'), painter: line, order: z.strictObject({ model: line, words: z.string().min(1).max(LARGEST.words), after: z.string().max(LARGEST.picture).optional() }) }),
  z.strictObject({ do: z.literal('download'), name: z.string().regex(/^[\w .()-]{1,120}$/), content: z.union([z.string().max(LARGEST.download), z.instanceof(ArrayBuffer).refine((it) => it.byteLength <= LARGEST.download)]) }),
  z.strictObject({ do: z.literal('install') }),
  z.strictObject({ do: z.literal('update') }),
  /** Loads the page anew. A frame cannot do that by itself. */
  z.strictObject({ do: z.literal('restart') }),
  /** Everything is saved: another window may take over. */
  z.strictObject({ do: z.literal('saved') }),
  /** Whether a game is being played. Then "back" on a phone leads into the menu, and not out of the page. */
  z.strictObject({ do: z.literal('playing'), on: z.boolean() }),
  z.strictObject({ do: z.literal('facts') }),
  /** A sheet of the play log. The shell has nobody who keeps it, unless the game was packed for that. */
  z.strictObject({ do: z.literal('log'), table: z.enum(['playlogs', 'playgames']), id: z.string().regex(/^[a-z0-9-]{1,80}$/i), sheet: z.record(z.string(), z.unknown()) }),
  /** What the title needs is on its way: how much of it has come, or null when nobody can say. */
  z.strictObject({ do: z.literal('loading'), share: z.number().min(0).max(1).nullable() }),
  /** The game is on the screen: the picture before it can go. */
  z.strictObject({ do: z.literal('drawn') }),
])
export type Ask = z.infer<typeof AskSchema>
export const CallSchema = z.strictObject({ id: z.number().int(), ask: z.unknown() })

export type InstallState = 'button' | 'guide' | 'none'
/** What only the shell knows, for the menu and for reports. */
export interface Facts { install: InstallState; update: boolean; lasting: 'yes' | 'maybe' | 'no'; offline: boolean; installed: boolean; /** Whether threads could share their memory. */ isolated: boolean }
export interface GameInfo { id: string; name: string; version: string; engine: string; built: string; /** The file with all licenses. */ licenses: string }
export interface Insets { top: number; right: number; bottom: number; left: number }
/** What the frame gets when it begins. */
export interface Start { game: GameInfo; shelf: Record<string, string>; insets: Insets; facts: Facts; /** Draw with WebGL, even where WebGPU is there. */ webgl: boolean; /** The last visit ended without a goodbye. */ last: LastWords | null; /** The picture of the title, where it shows instead of the scene behind it. */ still: Blob | null }
export type News = { news: 'facts'; facts: Facts } | { news: 'back' } | /** Another window wants to go on with the game. */ { news: 'leave' } | { news: 'insets'; insets: Insets }
  /** A file is on its way: how many bytes of it have come, and how many there are. */
  | { news: 'file'; name: string; come: number; size: number }
export type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; problem: string }
