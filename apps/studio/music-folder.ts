// The folder "music" of a game: recordings, lists of tracks as YAML, and scripts.ts with scripts that choose.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { MUSIC_SCRIPTS, type MusicScript } from '@fukuro/crpg'
import { readScenes } from './scenes-folder.ts'
import { readLists, trackName as simple } from './src/game/lists.ts'

const SOUND = /\.(mp3|ogg|opus|m4a|flac|wav)$/i
export const trackName = (file: string): string => simple(file.replace(SOUND, ''))
/** The recordings by track, as paths. */
export const recordingsIn = (dir: string): Record<string, string> =>
  !existsSync(dir) ? {} : Object.fromEntries(readdirSync(dir).filter((file) => SOUND.test(file) && trackName(file) !== '').sort().map((file) => [trackName(file), join(dir, file)]))
export const scriptsFile = (dir: string): string | null => (existsSync(join(dir, 'scripts.ts')) ? join(dir, 'scripts.ts') : null)
export async function scriptsIn(dir: string): Promise<MusicScript[]> {
  const file = scriptsFile(dir)
  return file ? ((await import(/* @vite-ignore */ pathToFileURL(file).href) as { scripts?: MusicScript[] }).scripts ?? []) : []
}
/** What is wrong with the lists and scripts themselves. */
export function musicFolderProblems(dir: string, scripts: readonly MusicScript[]): string[] {
  const { lists, problems } = readLists(readScenes(dir))
  const tracks = existsSync(dir) ? readdirSync(dir).filter((file) => SOUND.test(file)) : []
  const names = tracks.map(trackName)
  const all = [...scripts, ...MUSIC_SCRIPTS].map((script) => script.name)
  return [
    ...problems.map((problem) => `music/${problem}`),
    ...tracks.filter((_, i) => names[i] === '').map((file) => `music/${file}: the name needs letters or digits`),
    ...names.flatMap((name, i) => (name !== '' && names.indexOf(name) !== i ? [`music/${tracks[i]}: another recording is called "${name}" too`] : [])),
    ...Object.keys(lists).filter((name) => names.includes(name)).map((name) => `music/${name}.yaml: a recording is called "${name}" too. The list would hide it`),
    ...all.flatMap((name, i) => (all.indexOf(name) !== i ? [`music/scripts.ts: there are two scripts "${name}"`] : [])),
  ]
}
