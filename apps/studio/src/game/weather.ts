// The weather of the scene on the screen: which sounds lie over it, and what happens when lightning strikes.
import { Storm, underRoof, weatherNow, type Lightning, type Roof, type Weather } from '@fukuro/crpg'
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

export interface WeatherHands { strike(strike: Strike): void; /** This one will be heard soon. */ ready(sound: string): void; thunder(sound: string, heard: Required<Heard>): void; look(): LightningLook }
export class Sky {
  #storm: Storm
  #hands: WeatherHands
  #now: Around | null = null
  #inside = false
  #scene: unknown = null
  constructor(hands: WeatherHands, random: () => number = Math.random) { this.#hands = hands; this.#storm = new Storm(random) }
  /** Where everybody is now. Gives back what sounds all the time. `scene`: another one, and its thunder stays behind. */
  follow(scene: unknown, now: Around | null): Record<string, Heard> {
    if (scene !== this.#scene) this.#storm.clear()
    this.#scene = scene
    this.#now = now
    // Between two heroes nobody has gone outside.
    this.#inside = now === null ? false : now.place ? sheltered(now) : this.#inside
    return now ? bedsOf(weatherNow(now.weather, now.state), this.#inside, now.talking) : {}
  }
  /** Time goes by, in seconds. */
  step(dt: number): void {
    if (!this.#now) return
    const { weather, state, talking } = this.#now
    if (weather.length === 0) return
    const { strikes, thunders } = this.#storm.step(dt, weatherNow(weather, state)?.storm ?? null)
    for (const { sound } of strikes) if (sound) this.#hands.ready(sound)
    const look = this.#hands.look()
    if (look !== 'off') for (const { light, direction } of strikes) this.#hands.strike({ light, direction, soft: look === 'soft', inside: this.#inside })
    for (const bolt of thunders) if (bolt.sound) this.#hands.thunder(bolt.sound, thunderOf(bolt, this.#inside, talking))
  }
}
