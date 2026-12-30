// The folders "sounds": recordings of steps, blows and weather, and sounds.yaml that says how loud they are. Those of the engine are for every game.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ENGINE } from './game-folder.ts'
import { layFiles, placesOf, type Place, type Where } from './layers.ts'
import { trackName } from './music-folder.ts'
import type { Mix, SpokenNotes, Voices } from '@fukuro/crpg'
import { readMix } from './src/game/place-sound.ts'
import { readSpoken, readVoices, voicesOnTop } from './src/game/voices.ts'
import { nameOfTake, readSounds, type SoundNotes } from './src/game/sounds.ts'

const SOUND = /\.(mp3|ogg|opus|m4a|flac|wav)$/i
export const COMMON = join(ENGINE, 'sounds')
/** The engine lies below every game. */
export const withCommon = (where: Where): Place[] => [{ layer: 'the engine', dir: COMMON }, ...placesOf(where).filter(({ dir }) => resolve(dir) !== resolve(COMMON))]

const takesIn = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).filter((file) => SOUND.test(file)).sort() : [])
/** Whoever brings a sound anew brings all takes of it. */
function soundsIn(dir: string): Record<string, Record<string, string>> {
  const all: Record<string, Record<string, string>> = {}
  for (const file of takesIn(dir)) { const take = trackName(file); if (take !== '') (all[nameOfTake(take)] ??= {})[take] = join(dir, file) }
  return all
}
/** The recordings by take, as paths. */
export const takesOfAll = (where: Where): Record<string, string> => Object.assign({}, ...Object.values(layFiles(withCommon(where), 'sounds', soundsIn).things))
const notesIn = (dir: string) => { const file = join(dir, 'sounds.yaml'); return readSounds(existsSync(file) ? readFileSync(file, 'utf8') : '') }
/** What sounds.yaml says in all layers. */
export const notesOfAll = (where: Where): Record<string, SoundNotes> => Object.assign({}, ...withCommon(where).map(({ dir }) => notesIn(dir).notes))

const mixIn = (dir: string) => { const file = join(dir, 'mix.yaml'); return readMix(existsSync(file) ? readFileSync(file, 'utf8') : '') }
/** What mix.yaml says in each layer, from below to above. */
export const mixesOf = (where: Where): Mix[] => withCommon(where).map(({ dir }) => mixIn(dir).mix)

const textIn = (dir: string, name: string): string => { const file = join(dir, name); return existsSync(file) ? readFileSync(file, 'utf8') : '' }
/** What voices.yaml says in all layers. */
export const voicesOfAll = (where: Where): Voices => voicesOnTop(placesOf(where).map(({ dir }) => readVoices(textIn(dir, 'voices.yaml')).voices))
/** What spoken.yaml says in all layers. */
export const spokenOfAll = (where: Where): SpokenNotes => Object.assign({}, ...placesOf(where).map(({ dir }) => readSpoken(textIn(dir, 'spoken.yaml')).spoken))

/** What is wrong with the sounds of one folder. */
export function soundFolderProblems(dir: string): string[] {
  const files = takesIn(dir)
  const names = files.map(trackName)
  return [
    ...notesIn(dir).problems.map((problem) => `sounds/sounds.yaml: ${problem}`),
    ...mixIn(dir).problems.map((problem) => `sounds/mix.yaml: ${problem}`),
    ...readVoices(textIn(dir, 'voices.yaml')).problems.map((problem) => `sounds/voices.yaml: ${problem}`),
    ...readSpoken(textIn(dir, 'spoken.yaml')).problems.map((problem) => `sounds/spoken.yaml: ${problem}`),
    ...files.filter((_, i) => names[i] === '').map((file) => `sounds/${file}: the name needs letters or digits`),
    ...names.flatMap((name, i) => (name !== '' && names.indexOf(name) !== i ? [`sounds/${files[i]}: another recording is called "${name}" too`] : [])),
  ]
}
