// What heroes say, and when. Lines are recordings in `files/`, named voice-line-number.mp3.
import { hasFile } from './files.ts'

export type Moment = 'start' | 'move' | 'strike' | 'hurt' | 'won' | 'down'
const MOMENTS: Moment[] = ['start', 'move', 'strike', 'hurt', 'won', 'down']
const TAKES = [1, 2, 3, 4]

/** Recordings of a voice for a moment, empty when there are none. */
export const takesOf = (voice: string, moment: Moment): string[] => TAKES.map((take) => `${voice}-${moment}-${take}.mp3`).filter(hasFile)
export const hasVoice = (voice: string): boolean => MOMENTS.some((moment) => takesOf(voice, moment).length > 0)
