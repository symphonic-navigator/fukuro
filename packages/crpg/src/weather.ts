// What the weather of a scene sounds like, and when lightning strikes. Only the arithmetic: the program plays the sounds and lights the
// picture. Nothing in here belongs to the state of the game, so nobody's dice change because it thundered.
import { coverOf } from '@fukuro/world'
import { z } from 'zod'
import { plain, ShapeSchema } from './music.ts'

const Sound = z.string().regex(/^[a-z0-9-]+$/, 'only small letters, digits and hyphens')
/** From the shortest to the longest, in seconds. */
const span = (least: number) => z.tuple([z.number().min(least), z.number()]).refine(([from, to]) => from <= to, 'the first number is the smaller one')

/** How far away a stroke is, in thirds. Each has a sound of its own. */
export const THUNDERS = ['near', 'middle', 'far'] as const
/** Seconds between two lightnings at least, whoever causes them: some people cannot bear flashes. */
export const BETWEEN_LIGHTNINGS = 3
export const StormSchema = z.strictObject({
  /** Seconds from one lightning to the next, anywhere between the two. Not below 3. */
  every: span(BETWEEN_LIGHTNINGS).default([20, 60]),
  /** Seconds from the lightning to its thunder: the first number for the nearest one, the second for the farthest. */
  delay: span(0).default([2, 4.5]),
  /** How much that varies, as a share of the time between the two. */
  jitter: z.number().min(0).max(1).default(0.15),
  /** 0 to 1. How strong the strongest ones are, for the eye and for the ear. */
  strength: z.number().min(0).max(1).default(1),
  /** Names of sounds, by how far away it is. Where one is not said, the closest one steps in. */
  thunder: z.strictObject({ near: Sound.optional(), middle: Sound.optional(), far: Sound.optional() }).default({}),
})
export type StormOptions = z.infer<typeof StormSchema>
export const WeatherSchema = z.strictObject({
  /** Only while a state of the story has this value. */
  when: z.strictObject({ state: z.string(), is: z.union([z.boolean(), z.number(), z.string()]).default(true) }).optional(),
  /** What never stops, such as rain or wind. */
  around: Sound.optional(),
  /** The same, heard from under a roof. Without it, `around` is dull and quiet there. */
  indoors: Sound.optional(),
  /** How loud the two are. */
  loud: z.number().min(0).max(1).default(1),
  storm: StormSchema.optional(),
})
export type Weather = z.infer<typeof WeatherSchema>
/** Roofs of a scene. A landscape can know its own. */
export const RoofSchema = ShapeSchema
export type Roof = z.infer<typeof RoofSchema>

/** The weather that counts now: the first one whose condition holds. */
export const weatherNow = (all: readonly Weather[], valueOf: (state: string) => unknown): Weather | null => all.find(({ when }) => when === undefined || valueOf(when.state) === when.is) ?? null
export const underRoof = (roofs: readonly Roof[], x: number, y: number): boolean => roofs.some((roof) => coverOf(plain(roof)).at(x, y) !== null)
/** Is there a roof overhead? The one answer for rain, thunder, houses and scripts: a landscape can know its own roofs, a scene can name some. */
export const sheltered = (roofs: readonly Roof[], land: { shelter?(x: number, y: number): boolean } | undefined, x: number, y: number): boolean => (land?.shelter?.(x, y) ?? false) || underRoof(roofs, x, y)

export interface Lightning {
  /** 0 is right here, 1 as far away as it gets. */
  distance: number
  /** How strong it is by itself, 0 to 1. */
  strength: number
  /** What arrives of it, 0 to 1: strong and near is bright and loud. */
  light: number
  loud: number
  /** Seconds until one hears it. */
  delay: number
  /** Where it stands in the sky, in degrees. */
  direction: number
  /** What it sounds like. Null: like nothing. */
  sound: string | null
  /** Above this many hertz the air has swallowed it. */
  muffle: number
}
/** Light lasts farther than sound. */
const LOST = { light: 0.5, sound: 0.65 }
/** What somebody wants of one lightning. The rest is left to chance. */
export type Bolt = Partial<Pick<Lightning, 'distance' | 'strength' | 'delay' | 'direction' | 'sound'>>
/** What thunder is called if nobody says otherwise. */
export const THUNDER = { near: 'thunder-near', middle: 'thunder-middle', far: 'thunder-far' } as const
const share = (it: number) => Math.max(0, Math.min(1, it))
export function lightning({ delay: [soon, late], jitter, strength: most, thunder }: StormOptions, random: () => number, wanted: Bolt = {}): Lightning {
  const [far, power, off, side] = [random(), random(), random() * 2 - 1, random() * 360]
  const [distance, strength] = [share(wanted.distance ?? far), share(wanted.strength ?? power)]
  const wide = late - soon
  // Whoever asks for a strength gets it. Left to chance, none is too weak to be seen.
  const own = wanted.strength === undefined ? most * (0.35 + 0.65 * strength) : strength
  const from = Math.min(2, Math.floor(distance * 3))
  // The one that fits best, or else the closest to it.
  const sound = [from, from + 1, from - 1, from + 2, from - 2].map((i) => thunder[THUNDERS[i]!]).find((it) => it !== undefined) ?? null
  return {
    distance, strength,
    light: own * (1 - LOST.light * distance), loud: own * (1 - LOST.sound * distance),
    delay: wanted.delay === undefined ? Math.min(late, Math.max(soon, soon + wide * (distance + off * jitter))) : Math.max(0, wanted.delay),
    direction: wanted.direction ?? side, sound: wanted.sound === undefined ? sound : wanted.sound,
    muffle: Math.round(14000 * 0.07 ** distance),
  }
}

/** Counts the time to the next lightning and to every thunder that is still on its way. */
export class Storm {
  #random: () => number
  #left: number | null = null
  #coming: { left: number; bolt: Lightning }[] = []
  /** Seconds since the last lightning. */
  #since = Infinity
  constructor(random: () => number = Math.random) { this.#random = random }
  /** One more, right now. False: the last one was only just there. */
  strike(bolt: Lightning): boolean {
    if (this.#since < BETWEEN_LIGHTNINGS) return false
    this.#since = 0
    this.#coming.push({ left: bolt.delay, bolt })
    return true
  }
  /** `options`: null while there is no storm. What has struck is heard all the same. */
  step(dt: number, options: StormOptions | null): { strikes: Lightning[]; thunders: Lightning[] } {
    const strikes: Lightning[] = []
    this.#since += dt
    for (const it of this.#coming) it.left -= dt
    const thunders = this.#coming.filter((it) => it.left <= 0).map((it) => it.bolt)
    this.#coming = this.#coming.filter((it) => it.left > 0)
    if (!options) return this.#left = null, { strikes, thunders }
    const [least, most] = options.every
    // The first one does not let anybody wait as long as the others.
    this.#left ??= least * (0.5 + 0.5 * this.#random())
    this.#left -= dt
    if (this.#left <= 0) {
      const bolt = lightning(options, this.#random)
      // Too close to one that a script has caused: it waits.
      if (!this.strike(bolt)) return { strikes, thunders }
      strikes.push(bolt)
      this.#left = least + (most - least) * this.#random()
    }
    return { strikes, thunders }
  }
  /** Another place: what was on its way stays behind. */
  clear(): void { this.#left = null; this.#coming = [] }
}
