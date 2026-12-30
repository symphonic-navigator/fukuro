// What a place sounds like: what never stops, what is heard now and then, and the room that all of it sounds in. Only the arithmetic:
// the program plays the recordings. Nothing in here belongs to the state of the game.
import { z } from 'zod'
import { areasAround, hourOf, type MusicArea } from './music.ts'

const Name = z.string().regex(/^[a-z0-9-]+$/, 'only small letters, digits and hyphens')
const Share = z.number().min(0).max(1)
const Hertz = z.number().min(100).max(20000)
/** From when to when, 0 to 24. From 20 to 6 is the night. */
const Hours = z.tuple([z.number().min(0).max(24), z.number().min(0).max(24)])

export const BedSchema = z.strictObject({
  loud: Share.default(0.5),
  /** What is higher does not get through, in Hz: it comes from behind a wall, or from far away. */
  muffle: Hertz.optional(),
  hours: Hours.optional(),
})
export const NoiseSchema = z.strictObject({
  sound: Name,
  /** Seconds from one time to the next, anywhere between the two. */
  every: z.tuple([z.number().min(0.5), z.number()]).refine(([from, to]) => from <= to, 'the first number is the smaller one').default([15, 45]),
  loud: Share.default(0.5),
  muffle: Hertz.optional(),
  hours: Hours.optional(),
  /** Also in a fight. An owl keeps quiet then. */
  fights: z.boolean().default(false),
})
export type Noise = z.infer<typeof NoiseSchema>

/** The equalizer in decibels, 0 is as recorded, and the echo. */
export const RoomSchema = z.strictObject({
  low: z.number().min(-24).max(12), mid: z.number().min(-24).max(12), high: z.number().min(-24).max(12),
  /** How loud the echo is, 0 is none. */
  reverb: Share,
  /** Seconds until the echo is gone. */
  seconds: z.number().min(0.1).max(8),
  /** Seconds until it begins: a large room answers later. */
  after: z.number().min(0).max(0.25),
  /** How bright the echo is, in Hz. Earth and cloth swallow what is high, stone gives it back. */
  bright: Hertz,
})
export type Room = z.infer<typeof RoomSchema>
/** Nothing changes the sound. */
export const OPEN_AIR: Room = { low: 0, mid: 0, high: 0, reverb: 0, seconds: 1, after: 0, bright: 8000 }
const SaidRoomSchema = RoomSchema.partial()
/** A room by its name, or with something of its own on top. */
export const RoomChoiceSchema = z.union([Name, SaidRoomSchema.extend({ like: Name.optional() })])
export type RoomChoice = z.infer<typeof RoomChoiceSchema>

export const SoundscapeSchema = z.strictObject({
  /** What never stops, each with its loudness: wind, water, a crowd. */
  beds: z.record(Name, z.union([Share, BedSchema])).optional(),
  /** What is heard now and then: an owl, a drop, a beam that creaks. */
  noises: z.array(NoiseSchema).optional(),
  room: RoomChoiceSchema.optional(),
})
export type Soundscape = z.infer<typeof SoundscapeSchema>

/** The control circuit: while one of these is heard, music and what never stops step back. Steps and blows never belong here by themselves, or the music would pump. */
export const DuckingSchema = z.strictObject({
  /** Whoever speaks to somebody: conversations and remarks. */
  voices: z.boolean(),
  /** Calls in a fight too. They come with every other blow, so the music pumps. */
  calls: z.boolean(),
  /** Sounds by name that do the same. */
  by: z.array(Name),
  /** What is left of music, and of what never stops around. */
  music: Share, around: Share,
  /** Attack and release: seconds to step back, and to come again. */
  down: z.number().min(0.02).max(3), up: z.number().min(0.05).max(6),
})
export type Ducking = z.infer<typeof DuckingSchema>
export const DUCKING: Ducking = { voices: true, calls: false, by: [], music: 0.5, around: 0.65, down: 0.15, up: 0.9 }
/** What can be made louder or quieter as a whole. `places` is everything that is none of the others: weather, beds and noises. */
export const SOUND_GROUPS = ['voices', 'music', 'places', 'steps', 'fights', 'magic', 'dice'] as const
export type SoundGroup = (typeof SOUND_GROUPS)[number]
/** 1 is as it is, 2 twice as loud. */
const LevelSchema = z.number().min(0).max(4)
/** Loudness by group, and by the name of a sound, a track or a voice. All of them count together. */
export const LEVEL_KINDS = ['groups', 'sounds', 'tracks', 'voices'] as const
export type LevelKind = (typeof LEVEL_KINDS)[number]
export type Levels = Record<LevelKind, Readonly<Record<string, number>>>
export const NO_LEVELS: Levels = { groups: {}, sounds: {}, tracks: {}, voices: {} }
/** The file `sounds/mix.yaml`. */
export const MixSchema = z.strictObject({
  rooms: z.record(Name, SaidRoomSchema.extend({ name: z.string().optional() })).default({}),
  ducking: DuckingSchema.partial().default({}),
  groups: z.partialRecord(z.enum(SOUND_GROUPS), LevelSchema).default({}),
  sounds: z.record(z.string(), LevelSchema).default({}),
  tracks: z.record(z.string(), LevelSchema).default({}),
  voices: z.record(z.string(), LevelSchema).default({}),
})
export type Mix = z.infer<typeof MixSchema>
export type Rooms = Mix['rooms']

const known = (rooms: Rooms, name: string | undefined) => { if (name === undefined || !Object.hasOwn(rooms, name)) return {}; const { name: _, ...room } = rooms[name]!; return room }
/** All of its numbers. A name that nobody knows is open air. */
export function roomOf(choice: RoomChoice | undefined, rooms: Rooms): Room {
  if (choice === undefined || typeof choice === 'string') return { ...OPEN_AIR, ...known(rooms, choice) }
  const { like, ...own } = choice
  return { ...OPEN_AIR, ...known(rooms, like), ...own }
}
const within = (hours: readonly [number, number] | undefined, hour: number): boolean => hours === undefined || (hours[0] <= hours[1] ? hour >= hours[0] && hour < hours[1] : hour >= hours[0] || hour < hours[1])

export interface SoundingScene { hour?: number | undefined; sound?: Soundscape | undefined; 'music-areas': readonly MusicArea[] }
/** `areas`: the keys of those that one is in, the smallest first. */
export interface SoundMoment { scene: SoundingScene; areas: readonly string[]; clock: number; fighting: boolean }
export interface Sounding { beds: Record<string, { loud: number; muffle?: number }>; noises: readonly Noise[]; room: Room }
/** What sounds now. Of beds, noises and room each is as the smallest area says it, or else the scene. */
export function chooseSound({ scene, areas, clock, fighting }: SoundMoment, rooms: Rooms): Sounding {
  const said = [...areas.map((key) => scene['music-areas'].find((it) => it.key === key)?.sound), scene.sound]
  const first = <K extends keyof Soundscape>(what: K): Soundscape[K] | undefined => said.find((it) => it?.[what] !== undefined)?.[what]
  const { hour } = hourOf(scene.hour ?? 12, clock)
  const beds: Sounding['beds'] = {}
  for (const [name, bed] of Object.entries(first('beds') ?? {})) {
    const { loud, muffle, hours } = typeof bed === 'number' ? { loud: bed } as z.infer<typeof BedSchema> : bed
    if (loud > 0 && within(hours, hour)) beds[name] = { loud, ...(muffle === undefined ? {} : { muffle }) }
  }
  return { beds, noises: (first('noises') ?? []).filter((it) => it.loud > 0 && within(it.hours, hour) && (it.fights || !fighting)), room: roomOf(first('room'), rooms) }
}
/** The areas that say something about sound, where somebody is. `before`: those that counted until now. */
export const soundAreasAt = (areas: readonly MusicArea[], place: { x: number; y: number; height?: number }, before: readonly string[]): string[] => areasAround(areas.filter((it) => it.sound !== undefined), place, before)

/** Counts the time to the next noise of each kind. */
export class Scatter {
  #random: () => number
  #left = new Map<string, number>()
  constructor(random: () => number = Math.random) { this.#random = random }
  /** Those that sound now. Whoever comes back to a place does not hear all of it at once. */
  step(dt: number, noises: readonly Noise[]): Noise[] {
    const keys = noises.map((it, i) => `${i} ${it.sound}`)
    for (const key of this.#left.keys()) if (!keys.includes(key)) this.#left.delete(key)
    return noises.filter(({ every: [least, most] }, i) => {
      const key = keys[i]!
      const now = Math.min(most, this.#left.get(key) ?? most * this.#random()) - dt
      const due = now <= 0
      this.#left.set(key, due ? least + (most - least) * this.#random() : now)
      return due
    })
  }
}

/** Mistakes in the sound of a scene, as sentences. A recording that is missing is none: then it stays silent. */
export function soundFaults(scene: SoundingScene, rooms: Rooms): string[] {
  const names = Object.keys(rooms)
  const faults = (sound: Soundscape | undefined, where: string): string[] => {
    const name = typeof sound?.room === 'string' ? sound.room : sound?.room?.like
    return name === undefined || names.includes(name) ? [] : [`${where}: there is no room "${name}". There are: ${names.join(', ')}.`]
  }
  return [...faults(scene.sound, 'sound'), ...scene['music-areas'].flatMap((area) => faults(area.sound, `music area ${area.key}`))]
}
