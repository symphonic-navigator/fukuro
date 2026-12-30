// Which music sounds, and how loud. Only the arithmetic: `sound.ts` plays it.
import { chooseMusic, Jukebox, musicAreaAt, type JukeboxOptions, type MusicList, type MusicScript, type MusicSituation } from '@fukuro/crpg'

/** During a conversation music steps back to this share, if the player says nothing else. */
export const DUCKED = 0.3
/** Sounds of the place, such as a fire, lie under the music and hardly step back. */
const AROUND = { alone: 0.9, talking: 0.7 }

/** The tracks and lists that should sound now, each with its loudness from 0 to 1. Everything else fades out. */
export function mixOf({ main, around, loud = 1 }: { main: string | null; around: string | null; loud?: number }, { talking, volume, talk = DUCKED }: { talking: boolean; volume: number; /** What is left of the music during a conversation. */ talk?: number | undefined }): Record<string, number> {
  if (volume <= 0) return {}
  return {
    ...(around ? { [around]: volume * loud * (talking ? AROUND.talking : AROUND.alone) } : {}),
    ...(main ? { [main]: volume * loud * (talking ? talk : 1) } : {}),
  }
}

/** `place`: where the leader stands, null if nobody is on their feet. */
export type Playing = Omit<MusicSituation, 'area'> & { place: { x: number; y: number; height?: number } | null }
/** The music of the Studio: follows the party through the areas of a scene, or plays what somebody wants to hear while editing. */
export class Music {
  readonly box: Jukebox
  /** Those of the game. */
  readonly scripts: readonly MusicScript[]
  /** What is played while editing. */
  heard: string | null = null
  /** The area that counts, undefined as long as nobody has looked. */
  #area: string | null | undefined
  #said = new Set<string>()
  #warn: (text: string) => void
  constructor(scripts: readonly MusicScript[], options: JukeboxOptions & { warn?: (text: string) => void } = {}) {
    this.box = new Jukebox({}, options)
    this.scripts = scripts
    this.#warn = options.warn ?? (() => {})
  }
  get lists(): Readonly<Record<string, MusicList>> { return this.box.lists }
  get area(): string | null { return this.#area ?? null }
  /** Another scene, or the same one anew. */
  begin(): void {
    this.#area = undefined
    this.heard = null
  }
  /** `playing`: null while editing. */
  mix(playing: Playing | null, volume: number, talk?: number): Record<string, number> {
    if (!playing) return mixOf({ main: this.heard, around: null }, { talking: false, volume })
    const { place, ...situation } = playing
    // A fight keeps the music it began with, wherever people run.
    if (this.#area === undefined || (!playing.fighting && place)) this.#area = place ? musicAreaAt(playing.scene['music-areas'], place, this.area) : null
    const chosen = chooseMusic({ ...situation, area: this.area }, this.scripts, (problem) => {
      if (this.#said.has(problem)) return
      this.#said.add(problem)
      this.#warn(problem)
    })
    return mixOf(chosen, { talking: playing.talking, volume, talk })
  }
}
