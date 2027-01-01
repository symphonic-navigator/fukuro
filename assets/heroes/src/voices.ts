// What people say, and when. Recordings lie in `files/`: <voice>-<moment>-<take>.mp3 for calls in a fight,
// line-<ID of the text>.mp3 for dialogues, line-<ID>.<voice>.mp3 for what the hero says in one of several voices, and music-<name>.mp3.
import { fileNames, hasFile } from './files.ts'

export type Moment = 'start' | 'move' | 'strike' | 'hurt' | 'won' | 'down' | 'burnt'
const MOMENTS: Moment[] = ['start', 'move', 'strike', 'hurt', 'won', 'down', 'burnt']
const TAKES = [1, 2, 3, 4]

/** Recordings of a voice for a moment, empty when there are none. */
export const takesOf = (voice: string, moment: Moment): string[] => TAKES.map((take) => `${voice}-${moment}-${take}.mp3`).filter(hasFile)
/** The recording of a line of dialogue, by the permanent ID of its text. What the hero says can be there in several voices: the one asked for goes first. */
export const lineFile = (id: string, heroVoice?: string | null): string | null => [...(heroVoice ? [`line-${id}.${heroVoice}.mp3`] : []), `line-${id}.mp3`].find(hasFile) ?? null
/** Whether a recording is here, by its name without the ending. */
export const hasRecording = (name: string): boolean => hasFile(`${name}.mp3`)
export const musicFile = (name: string): string | null => (hasFile(`music-${name}.mp3`) ? `music-${name}.mp3` : null)
/** All tracks among the recordings here. */
export const musicNames = (): string[] => fileNames().flatMap((file) => /^music-(.+)\.mp3$/.exec(file)?.[1] ?? [])
export const hasVoice = (voice: string): boolean => MOMENTS.some((moment) => takesOf(voice, moment).length > 0)
/** Voices a player can choose for a hero of their own: recordings that begin with "hero-", such as hero-calm-strike-1.mp3. */
export const heroVoices = (): string[] => [...new Set(fileNames().flatMap((file) => /^(hero-[a-z]+)-(?:start|move|strike|hurt|won|down|burnt)-\d\.mp3$/.exec(file)?.[1] ?? []))].sort()
