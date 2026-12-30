// Where the recordings come from: the folders "music" and "sounds" of the game, and those that came with the figures.
import { bytesOf, fileBytes, musicFile, musicNames } from '@fukuro/assets-heroes'
import music from 'virtual:music'
import sounds from 'virtual:sounds'
import { nameOfTake, SoundBook } from './game/sounds.ts'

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

/** All sounds of the engine, the game and its mods. */
export const soundBook = new SoundBook(Object.keys(sounds.files), sounds.notes)
/** The sounds one can choose from, by name. */
export const allSounds = (): string[] => [...new Set([...Object.keys(sounds.files).map(nameOfTake), ...Object.keys(sounds.notes)])].filter((name) => soundBook.has(name)).sort()
/** What mix.yaml says in all layers, from below to above. */
export const mixes = sounds.mixes
export const takeBytes = async (take: string): Promise<ArrayBuffer> => bytesOf(await sounds.files[take]!())
/** Who speaks for whom, and what is recorded, as the game says it. */
export const { voices, spoken } = sounds
