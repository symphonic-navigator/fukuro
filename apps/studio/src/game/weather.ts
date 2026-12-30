// The weather of the scene on the screen: which sounds lie over it, and what happens when lightning strikes.
import { lightning, Storm, StormSchema, THUNDER, underRoof, weatherNow, WeatherSchema, type Bolt, type Lightning, type Roof, type Weather } from '@fukuro/crpg'
import type { Bed } from '@fukuro/game'
import type { LandAsset, Strike } from '@fukuro/render'

/** How lightning looks. "soft": one weak glow without flicker. "off": it is only heard. */
export type LightningLook = 'full' | 'soft' | 'off'
/** Under a roof the rain outside is dull, and so is the thunder. */
const ROOF = { muffle: 700, bed: 0.55, thunder: 0.6 }
/** While somebody talks, the weather steps back to this share. */
const TALKING = { bed: 0.6, thunder: 0.55 }

/** One sound, as loud as it is before the player's own setting. `muffle`: above this many hertz nothing is left of it. */
export interface Heard { loud: number; muffle?: number }
export interface Around { weather: readonly Weather[]; roofs: readonly Roof[]; /** Where the leader is, null if nobody is on their feet. */ place: { x: number; y: number } | null; land?: Pick<LandAsset, 'shelter'> | undefined; talking: boolean; state(id: string): unknown }

export const sheltered = ({ roofs, place, land }: Pick<Around, 'roofs' | 'place' | 'land'>): boolean => place !== null && ((land?.shelter?.(place.x, place.y) ?? false) || underRoof(roofs, place.x, place.y))
/** What never stops. Everything that is not named fades out. */
export function bedsOf(weather: Weather | null, inside: boolean, talking: boolean): Record<string, Heard> {
  if (!weather) return {}
  const loud = weather.loud * (talking ? TALKING.bed : 1)
  if (inside && weather.indoors) return { [weather.indoors]: { loud } }
  return weather.around ? { [weather.around]: inside ? { loud: loud * ROOF.bed, muffle: ROOF.muffle } : { loud } } : {}
}
export const thunderOf = (bolt: Lightning, inside: boolean, talking: boolean): Required<Heard> => ({
  loud: bolt.loud * (inside ? ROOF.thunder : 1) * (talking ? TALKING.thunder : 1), muffle: inside ? Math.min(bolt.muffle, ROOF.muffle) : bolt.muffle,
})

/** For lightnings of scripts, in scenes whose own weather says nothing about thunder. */
const SCRIPTED = StormSchema.parse({ thunder: THUNDER })

export interface WeatherHands { strike(strike: Strike): void; /** This one will be heard soon. */ ready(sound: string): void; thunder(sound: string, heard: Required<Heard>): void; look(): LightningLook }
export class Sky {
  #storm: Storm
  #hands: WeatherHands
  #now: Around | null = null
  #inside = false
  #scene: unknown = null
  #random: () => number
  constructor(hands: WeatherHands, random: () => number = Math.random) { this.#hands = hands; this.#random = random; this.#storm = new Storm(random) }
  /** The leader is under a roof. */
  get inside(): boolean { return this.#inside }
  /** Where everybody is now. Gives back what sounds all the time. `scene`: another one, and its thunder stays behind. */
  follow(scene: unknown, now: Around | null): Record<string, Heard> {
    if (scene !== this.#scene) this.#storm.clear()
    this.#scene = scene
    this.#now = now
    // Between two heroes nobody has gone outside.
    this.#inside = now === null ? false : now.place ? sheltered(now) : this.#inside
    return now ? bedsOf(weatherNow(now.weather, now.state), this.#inside, now.talking) : {}
  }
  /** A script lets it strike. It is seen and heard like any other: as the player wants it, dull under a roof, never too soon after the last one. False: that would have been too soon, or there is no scene. */
  strike(wanted: Bolt = {}): boolean {
    if (!this.#now) return false
    const storm = weatherNow(this.#now.weather, this.#now.state)?.storm
    const bolt = lightning(storm && Object.keys(storm.thunder).length > 0 ? storm : SCRIPTED, this.#random, wanted)
    if (!this.#storm.strike(bolt)) return false
    this.#flash(bolt)
    return true
  }
  /** What scripts want to be heard all the time. Loudness 0 stays in there: it silences the bed of that name. */
  bedsOf(wanted: Readonly<Record<string, Bed>>): Record<string, Heard> {
    const beds: Record<string, Heard> = {}
    for (const [name, { loud, muffle, outside }] of Object.entries(wanted)) {
      const heard = outside ? bedsOf(WeatherSchema.parse({ around: name, ...(typeof outside === 'string' ? { indoors: outside } : {}), loud }), this.#inside, this.#now?.talking ?? false) : { [name]: { loud: loud * (this.#now?.talking ? TALKING.bed : 1) } }
      // Under the roof the other one takes its place, also if the scene has this one too.
      if (!heard[name]) beds[name] = { loud: 0 }
      for (const [sound, it] of Object.entries(heard)) beds[sound] = muffle === undefined ? it : { ...it, muffle: Math.min(muffle, it.muffle ?? muffle) }
    }
    return beds
  }
  #flash({ sound, light, direction }: Lightning): void {
    if (sound) this.#hands.ready(sound)
    const look = this.#hands.look()
    if (look !== 'off') this.#hands.strike({ light, direction, soft: look === 'soft', inside: this.#inside })
  }
  /** Time goes by, in seconds. */
  step(dt: number): void {
    if (!this.#now) return
    const { weather, state, talking } = this.#now
    const { strikes, thunders } = this.#storm.step(dt, weatherNow(weather, state)?.storm ?? null)
    for (const bolt of strikes) this.#flash(bolt)
    for (const bolt of thunders) if (bolt.sound) this.#hands.thunder(bolt.sound, thunderOf(bolt, this.#inside, talking))
  }
}
