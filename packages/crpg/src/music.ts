// Which music sounds where and when: areas of a scene, lists of tracks, and scripts that choose. Names only; whoever plays
// the sound looks after the recordings. Nothing in here belongs to the state of the game.
import type { Content } from '@fukuro/rules'
import { coverOf, type Area } from '@fukuro/world'
import { z } from 'zod'
import { SoundscapeSchema } from './soundscape.ts'
import { paramFaults, ParamValuesSchema, withDefaults, type Param, type ParamValues } from './params.ts'

const Name = z.string().regex(/^[a-z0-9-]+$/, 'only small letters, digits and hyphens')
/** Says that nothing shall sound. */
export const SILENCE = 'silence'
/** A track, a list, "silence", or a script that names one of them. */
export const MusicChoiceSchema = z.union([Name, z.strictObject({ script: z.string(), params: ParamValuesSchema })])
export type MusicChoice = z.infer<typeof MusicChoiceSchema>
/** While nobody fights, in a fight, and what the place itself sounds like. */
export const SceneMusicSchema = z.strictObject({ calm: MusicChoiceSchema.optional(), fight: MusicChoiceSchema.optional(), around: MusicChoiceSchema.optional(),
  /** How loud all of it is here. 1 is as it is, an area counts more than its scene. */
  loud: z.number().min(0).max(4).optional() })
export type SceneMusic = z.infer<typeof SceneMusicSchema>
export const MOMENTS_OF_MUSIC = ['calm', 'fight', 'around'] as const
export type MusicSlot = (typeof MOMENTS_OF_MUSIC)[number]

const Pair = z.tuple([z.number(), z.number()])
/** `at` is the middle. With `round` it is a disc, as wide as the first size. */
export const ShapeSchema = z.strictObject({ at: Pair, size: Pair, turn: z.number().optional(), round: z.boolean().optional() })
/** Where a scene has other music. Inside of several areas the smallest one counts. */
export const MusicAreaSchema = z.strictObject({
  key: z.string(),
  name: z.string().optional(),
  shapes: z.array(ShapeSchema).min(1),
  /** Only on floors between these heights, in feet. */
  heights: Pair.optional(),
  /** What is not said here is as in the rest of the scene. */
  music: SceneMusicSchema.default({}),
  /** What it sounds like there, and in what kind of room: soundscape.ts. */
  sound: z.lazy(() => SoundscapeSchema).optional(),
})
export type MusicArea = z.infer<typeof MusicAreaSchema>

export const MUSIC_ORDERS = ['in-turn', 'shuffle'] as const
export const MusicListSchema = z.strictObject({ name: z.string().optional(), order: z.enum(MUSIC_ORDERS).default('in-turn'), tracks: z.array(Name).default([]) })
export type MusicList = z.infer<typeof MusicListSchema>

export const plain = ({ at, size, turn, round }: z.infer<typeof ShapeSchema>, more = 0): Area => ({ at, size: [size[0] + more, size[1] + more], ...(turn === undefined ? {} : { turn }), ...(round === undefined ? {} : { round }) })
export const inMusicArea = (area: MusicArea, x: number, y: number, more = 0): boolean => area.shapes.some((shape) => coverOf(plain(shape, more)).at(x, y) !== null)
const surface = (area: MusicArea) => area.shapes.reduce((sum, { size: [w, h], round }) => sum + (round ? (Math.PI * w * w) / 4 : w * h), 0)
/** How far one has to be outside before an area is left, in squares. Without it the music would flicker along the edge. */
const EDGE = 0.75
/** The keys of the areas around a place, the smallest first. `before`: those that counted until now. */
export const areasAround = (areas: readonly MusicArea[], { x, y, height = 0 }: { x: number; y: number; height?: number }, before: readonly string[]): string[] =>
  areas.filter((area) => (!area.heights || (height >= area.heights[0] && height <= area.heights[1])) && inMusicArea(area, x, y, before.includes(area.key) ? 2 * EDGE : 0)).sort((a, b) => surface(a) - surface(b)).map((area) => area.key)
/** The key of the area whose music counts at a place. `before`: the one that counted until now. One that only says how it sounds does not count. */
export const musicAreaAt = (areas: readonly MusicArea[], place: { x: number; y: number; height?: number }, before: string | null): string | null =>
  areasAround(areas.filter((area) => area.sound === undefined || Object.keys(area.music).length > 0), place, before === null ? [] : [before])[0] ?? null

const DAY = 86400
/** What time it is when a scene begins: what it says itself, or else its light, or else noon. */
export const beginsAt = (scene: { hour?: number | undefined; mood: string }, content: Pick<Content, 'mood'>): number => scene.hour ?? content.mood(scene.mood)?.hour ?? 12
/** What time it is. `clock` counts seconds since the game began, and `from` is the hour it was then: see beginsAt(). The first day is 1. */
export function hourOf(from: number, clock: number): { hour: number; day: number } {
  const time = from * 3600 + clock
  return { hour: (time % DAY) / 3600, day: Math.floor(time / DAY) + 1 }
}

export interface MusicSituation {
  scene: { name: string; /** When the game began in it. See beginsAt(). */ hour?: number | undefined; music?: SceneMusic | undefined; 'music-areas': readonly MusicArea[] }
  /** The area the party is in. */
  area: string | null
  /** Seconds since the game began. */
  clock: number
  fighting: boolean
  talking: boolean
  /** The value of a state of the story, undefined if there is none. */
  state(id: string): unknown
}
/** What a script knows. It only looks, so the same moment always gets the same answer. */
export interface MusicMoment extends Omit<MusicSituation, 'scene'> {
  /** The name of the scene. */
  scene: string
  /** 0 to 24, with fractions. */
  hour: number
  day: number
  /** What is being chosen. */
  moment: MusicSlot
  params: ParamValues
}
export type MusicParam = Param<'music' | 'number' | 'share' | 'span' | 'text' | 'yes-no' | 'choice'>
export interface MusicScript {
  name: string
  doc: string
  params: Record<string, MusicParam>
  /** Names a track or a list, or "silence". Null: no opinion, so the next one decides: the scene after the area. */
  run(moment: MusicMoment): string | null
}
export const defineMusicScript = (script: MusicScript): MusicScript => script
/** Scripts that are always there. */
export const MUSIC_SCRIPTS: MusicScript[] = [
  defineMusicScript({
    name: 'by-hour', doc: 'Another music by night than by day.',
    params: {
      day: { kind: 'music', doc: 'By day' }, night: { kind: 'music', doc: 'By night' },
      'day-begins': { kind: 'number', doc: 'The hour of the morning', from: 0, to: 24, step: 0.5, unit: 'h', default: 6 }, 'night-begins': { kind: 'number', doc: 'The hour of the evening', from: 0, to: 24, step: 0.5, unit: 'h', default: 20 },
    },
    run({ hour, params }) {
      const [day, night] = [Number(params['day-begins']), Number(params['night-begins'])]
      const isDay = day <= night ? hour >= day && hour < night : hour >= day || hour < night
      return String(params[isDay ? 'day' : 'night'])
    },
  }),
]
/** The scripts of a game before those that are always there. */
const findScript = (name: string, own: readonly MusicScript[]) => [...own, ...MUSIC_SCRIPTS].find((script) => script.name === name)

/** The music of this moment by name: the piece itself, and the sound of the place under it. Null is silence. */
export function chooseMusic(situation: MusicSituation, scripts: readonly MusicScript[] = [], problem: (text: string) => void = () => {}): { main: string | null; around: string | null; loud: number } {
  const { scene, area: key, clock, fighting } = situation
  const area = scene['music-areas'].find((it) => it.key === key)?.music
  const named = (from: SceneMusic | undefined, moment: MusicSlot): string | null => {
    const choice = from?.[moment]
    if (choice === undefined || typeof choice === 'string') return choice ?? null
    const script = findScript(choice.script, scripts)
    if (!script) return problem(`There is no music script "${choice.script}".`), null
    try {
      return script.run({ ...situation, scene: scene.name, ...hourOf(scene.hour ?? 12, clock), moment, params: withDefaults(script.params, choice.params) })
    } catch (error) {
      return problem(`The music script "${script.name}" failed: ${(error as Error).message}`), null
    }
  }
  const calm = () => named(area, 'calm') ?? named(scene.music, 'calm')
  const main = fighting ? named(area, 'fight') ?? named(scene.music, 'fight') ?? calm() : calm()
  const around = named(area, 'around') ?? named(scene.music, 'around')
  return { main: main === SILENCE ? null : main, around: around === SILENCE ? null : around, loud: area?.loud ?? scene.music?.loud ?? 1 }
}

/** Mistakes in the music of a scene, as sentences. A recording that is missing is none: then it stays silent. */
export function musicFaults(scene: Pick<MusicSituation['scene'], 'music' | 'music-areas'>, scripts: readonly MusicScript[] = []): string[] {
  const areas = scene['music-areas']
  const keys = areas.map((area) => area.key)
  const twice = [...new Set(keys.filter((key, i) => keys.indexOf(key) !== i))].map((key) => `Two music areas have the key "${key}".`)
  const known = [...new Set([...scripts, ...MUSIC_SCRIPTS].map((script) => script.name))]
  const faults = (music: SceneMusic | undefined, where: string) => MOMENTS_OF_MUSIC.flatMap((slot): string[] => {
    const choice = music?.[slot]
    if (choice === undefined || typeof choice === 'string') return []
    const script = findScript(choice.script, scripts)
    if (!script) return [`${where}: there is no music script "${choice.script}". There are: ${known.join(', ')}.`]
    return paramFaults(`${where}: the music script "${script.name}"`, script.params, choice.params)
  })
  return [...twice, ...faults(scene.music, 'music'), ...areas.flatMap((area) => faults(area.music, `music area ${area.key}`))]
}

export interface JukeboxOptions { /** Is there a recording? */ has?: (track: string) => boolean; /** For shuffling. */ random?: () => number }
/** Knows where each list is. Lists go on where they were, also after another music has played. */
export class Jukebox {
  lists: Readonly<Record<string, MusicList>>
  #o: Required<JukeboxOptions>
  /** For each list: what plays, and what comes after it in this round. */
  #at = new Map<string, { now: string; rest: string[] }>()

  constructor(lists: Readonly<Record<string, MusicList>> = {}, { has = () => true, random = Math.random }: JukeboxOptions = {}) {
    this.lists = lists
    this.#o = { has, random }
  }
  #tracks(name: string): string[] { return (Object.hasOwn(this.lists, name) ? this.lists[name]!.tracks : [name]).filter(this.#o.has) }
  /** A round of a list. Shuffled, it does not begin with what has just played. */
  #round(name: string, tracks: string[], last: string | null): string[] {
    const round = [...tracks]
    if (!Object.hasOwn(this.lists, name) || this.lists[name]!.order !== 'shuffle') return round
    for (let i = round.length - 1; i > 0; i--) {
      const j = Math.floor(this.#o.random() * (i + 1))
      ;[round[i], round[j]] = [round[j]!, round[i]!]
    }
    if (round.length > 1 && round[0] === last) round.push(round.shift()!)
    return round
  }
  /** What of a list plays, its first track if nothing has played yet. Null if there is no recording. */
  now(name: string): string | null {
    const tracks = this.#tracks(name)
    const at = this.#at.get(name)
    if (at && tracks.includes(at.now)) return at.now
    const [now, ...rest] = this.#round(name, tracks, null)
    if (now === undefined) return this.#at.delete(name), null
    this.#at.set(name, { now, rest })
    return now
  }
  /** What comes next, without going there. */
  peek(name: string): string | null {
    const now = this.now(name)
    if (now === null) return null
    const at = this.#at.get(name)!
    const tracks = this.#tracks(name)
    at.rest = at.rest.filter((track) => tracks.includes(track))
    if (at.rest.length === 0) at.rest = this.#round(name, tracks, now)
    return at.rest[0]!
  }
  /** Goes on to the next track. */
  next(name: string): string | null {
    const next = this.peek(name)
    if (next === null) return null
    this.#at.set(name, { now: next, rest: this.#at.get(name)!.rest.slice(1) })
    return next
  }
}
