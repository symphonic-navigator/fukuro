// Heroes speak: a cue of the film may bring a line, but nobody talks all the time.
import { takesOf, type Moment } from '@fukuro/assets-heroes'
import type { Cue } from '@fukuro/render'

/** How often a moment brings a line, and how many seconds of silence it wants before it. */
const HABITS: Record<Moment, { chance: number; quiet: number }> = {
  start: { chance: 1, quiet: 0 }, won: { chance: 1, quiet: 0 }, down: { chance: 1, quiet: 0 }, burnt: { chance: 1, quiet: 0 },
  strike: { chance: 0.6, quiet: 4 }, hurt: { chance: 0.6, quiet: 3 }, move: { chance: 0.35, quiet: 9 },
}
export function momentOf(cue: Cue): { who: string; moment: Moment } | null {
  if (cue.type === 'strike') return { who: cue.who, moment: 'strike' }
  if (cue.type === 'burnt') return { who: cue.who, moment: 'burnt' }
  if (cue.type === 'hurt') return { who: cue.who, moment: 'hurt' }
  if (cue.type === 'posture' && (cue.posture === 'lying' || cue.posture === 'dead')) return { who: cue.who, moment: 'down' }
  if (cue.type === 'move' && !cue.push) return { who: cue.who, moment: 'move' }
  return null
}
export interface SpeakerOptions {
  /** The voice of a creature, null when it has none. */
  voiceOf(id: string): string | null
  play(file: string, voice: string): void
  /** Seconds. */
  now(): number
  random(): number
}
export class Speaker {
  #options: SpeakerOptions
  #last = -Infinity
  /** A walk of many squares is one moment. */
  #walking: string | null = null
  #takes = new Map<string, number>()
  constructor(options: SpeakerOptions) { this.#options = options }
  heard(cue: Cue): void {
    const found = momentOf(cue)
    if (!found) return
    if (found.moment === 'move') {
      if (this.#walking === found.who) return
      this.#walking = found.who
    } else this.#walking = null
    this.say(found.who, found.moment)
  }
  say(who: string, moment: Moment): boolean {
    const { voiceOf, play, now, random } = this.#options
    const voice = voiceOf(who)
    const { chance, quiet } = HABITS[moment]
    if (voice === null || now() - this.#last < quiet || random() >= chance) return false
    // Nobody has to record how somebody burns: then it is how they go down.
    const own = takesOf(voice, moment)
    const takes = own.length === 0 && moment === 'burnt' ? takesOf(voice, 'down') : own
    if (takes.length === 0) return false
    const key = `${voice} ${moment}`
    const take = this.#takes.get(key) ?? 0
    this.#takes.set(key, take + 1)
    this.#last = now()
    play(takes[take % takes.length]!, voice)
    return true
  }
}
