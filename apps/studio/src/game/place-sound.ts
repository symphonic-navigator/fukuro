// What the place where the leader stands sounds like. Only the arithmetic: `sound.ts` plays it.
import { chooseSound, DUCKING, LEVEL_KINDS, MixSchema, OPEN_AIR, Scatter, soundAreasAt, type Ducking, type Levels, type Mix, type Noise, type Room, type Rooms, type SoundingScene } from '@fukuro/crpg'
import { parse } from 'yaml'
import type { SoundOptions } from '../sound.ts'
import type { Heard } from './weather.ts'

/** While somebody talks, the place steps back to this share. */
const TALKING = { beds: 0.7, noises: 0.6 }

/** The text of `sounds/mix.yaml`. What makes no sense is left out and told. */
export function readMix(text: string): { mix: Mix; problems: string[] } {
  try {
    const read = MixSchema.safeParse(parse(text) ?? {})
    return read.success ? { mix: read.data, problems: [] } : { mix: MixSchema.parse({}), problems: read.error.issues.map((it) => `${it.path.join('.') || 'the file'}: ${it.message}`) }
  } catch (error) {
    return { mix: MixSchema.parse({}), problems: [(error as Error).message.split('\n')[0]!] }
  }
}
/** Several layers on top of each other. A room that a layer says anew is all new. */
export const mixOnTop = (layers: readonly Mix[]): { rooms: Rooms; ducking: Ducking } & Levels => ({
  rooms: Object.assign({}, ...layers.map((it) => it.rooms)), ducking: Object.assign({}, DUCKING, ...layers.map((it) => it.ducking)),
  ...Object.fromEntries(LEVEL_KINDS.map((kind) => [kind, Object.assign({}, ...layers.map((it) => it[kind]))])) as Levels,
})

export interface HeardAt { scene: SoundingScene; /** Where the leader is, null if nobody is on their feet. */ place: { x: number; y: number; height?: number } | null; clock: number; fighting: boolean; talking: boolean; /** While editing: the area somebody listens to. */ area?: string | undefined }
export class PlaceSound {
  rooms: Rooms
  room: Room = OPEN_AIR
  #scatter: Scatter
  #random: () => number
  #play: (sound: string, options: SoundOptions) => void
  #areas: string[] = []
  #scene: unknown = null
  #noises: readonly Noise[] = []
  #talking = false
  constructor(rooms: Rooms, play: (sound: string, options: SoundOptions) => void, random: () => number = Math.random) {
    this.rooms = rooms
    this.#play = play
    this.#random = random
    this.#scatter = new Scatter(random)
  }
  /** Where everybody is now. Gives back what sounds all the time. `scene`: another one, and nobody is in its areas yet. */
  follow(scene: unknown, now: HeardAt | null): Record<string, Heard> {
    if (scene !== this.#scene) this.#areas = []
    this.#scene = scene
    if (!now) return this.room = OPEN_AIR, this.#noises = [], {}
    // Between two heroes everything stays as it was.
    if (now.area !== undefined) this.#areas = [now.area]
    else if (now.place) this.#areas = soundAreasAt(now.scene['music-areas'], now.place, this.#areas)
    const { beds, noises, room } = chooseSound({ ...now, areas: this.#areas }, this.rooms)
    Object.assign(this, { room })
    this.#noises = noises
    this.#talking = now.talking
    return Object.fromEntries(Object.entries(beds).map(([name, bed]) => [name, { ...bed, loud: bed.loud * (now.talking ? TALKING.beds : 1) }]))
  }
  /** Time goes by, in seconds. Each noise comes from somewhere else, and not always equally loud. */
  step(dt: number): void {
    for (const { sound, loud, muffle } of this.#scatter.step(dt, this.#noises)) {
      this.#play(sound, { loud: loud * (0.6 + 0.4 * this.#random()) * (this.#talking ? TALKING.noises : 1), pan: this.#random() * 1.4 - 0.7, ...(muffle === undefined ? {} : { muffle }) })
    }
  }
}
/** What two of them want at once: of the same sound the louder one counts. */
export function together(...all: readonly Record<string, Heard>[]): Record<string, Heard> {
  const beds: Record<string, Heard> = {}
  for (const some of all) for (const [name, bed] of Object.entries(some)) if (!beds[name] || beds[name].loud < bed.loud) beds[name] = bed
  return beds
}

/** What a clap leaves in a room, one line for each ear: noise that dies away, and gets duller while it does. The same room always answers the same. */
export function echoOf({ seconds, bright }: Pick<Room, 'seconds' | 'bright'>, rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  let seed = 0x2f6e2b1
  const noise = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return seed / 0x80000000 }
  const length = Math.max(1, Math.round(seconds * rate))
  const top = Math.min(bright, rate * 0.45)
  const ear = () => {
    const line = new Float32Array(length)
    let low = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      // At the end only a quarter of the brightness is left.
      const open = 1 - Math.exp((-2 * Math.PI * top * (1 - 0.75 * t)) / rate)
      low += open * (noise() - low)
      // Sixty decibels down when its time is over, and a soft beginning.
      line[i] = low * 10 ** (-3 * t) * Math.min(1, i / (0.004 * rate))
    }
    return line
  }
  return [ear(), ear()]
}
/** How long a recording is in front, in seconds: until nothing of it is a quarter as strong as its strongest moment any more. */
export function frontOf(channel: Float32Array, rate: number): number {
  const step = Math.max(1, Math.round(rate * 0.05))
  const strong: number[] = []
  for (let from = 0; from < channel.length; from += step) {
    let sum = 0
    const to = Math.min(channel.length, from + step)
    for (let i = from; i < to; i++) sum += channel[i]! ** 2
    strong.push(Math.sqrt(sum / (to - from)))
  }
  const most = Math.max(...strong)
  return ((strong.findLastIndex((it) => it >= most / 4) + 1) * step) / rate
}
