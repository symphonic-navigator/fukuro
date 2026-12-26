// Where the recordings of music come from: the folder "music" of the game, and those that came with the figures.
import { bytesOf, fileBytes, musicFile, musicNames } from '@fukuro/assets-heroes'
import music from 'virtual:music'

/** Those that turned out to be unreadable. */
const broken = new Set<string>()
export const hasTrack = (track: string): boolean => !broken.has(track) && (Object.hasOwn(music.files, track) || musicFile(track) !== null)
export const allTracks = (): string[] => [...new Set([...Object.keys(music.files), ...musicNames()])].sort()
export async function trackBytes(track: string): Promise<ArrayBuffer> {
  const own = Object.hasOwn(music.files, track) ? music.files[track] : undefined
  return own ? bytesOf(await own()) : fileBytes(musicFile(track)!)
}
export function giveUpOn(track: string, reason: unknown): void {
  console.warn(`The recording "${track}" cannot be played:`, reason)
  broken.add(track)
}
