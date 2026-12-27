// What people say, and when. Recordings lie in `files/`: <voice>-<moment>-<take>.mp3 for calls in a fight,
// line-<ID of the text>.mp3 for dialogues, and music-<name>.mp3.
import { fileNames, hasFile } from './files.ts'

export type Moment = 'start' | 'move' | 'strike' | 'hurt' | 'won' | 'down'
const MOMENTS: Moment[] = ['start', 'move', 'strike', 'hurt', 'won', 'down']
const TAKES = [1, 2, 3, 4]

/** Recordings of a voice for a moment, empty when there are none. */
export const takesOf = (voice: string, moment: Moment): string[] => TAKES.map((take) => `${voice}-${moment}-${take}.mp3`).filter(hasFile)
/** The recording of a line of dialogue, by the permanent ID of its text. */
export const lineFile = (id: string): string | null => (hasFile(`line-${id}.mp3`) ? `line-${id}.mp3` : null)
export const musicFile = (name: string): string | null => (hasFile(`music-${name}.mp3`) ? `music-${name}.mp3` : null)
/** All tracks among the recordings here. */
export const musicNames = (): string[] => fileNames().flatMap((file) => /^music-(.+)\.mp3$/.exec(file)?.[1] ?? [])
export const hasVoice = (voice: string): boolean => MOMENTS.some((moment) => takesOf(voice, moment).length > 0)
/** Voices a player can choose for a hero of their own: recordings that begin with "hero-", such as hero-calm-strike-1.mp3. */
export const heroVoices = (): string[] => [...new Set(fileNames().flatMap((file) => /^(hero-[a-z]+)-(?:start|move|strike|hurt|won|down)-\d\.mp3$/.exec(file)?.[1] ?? []))].sort()
