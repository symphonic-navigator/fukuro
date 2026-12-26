// Music in the hands of a show. The clock of the sound says what time it is, and a silent one where there is no sound.
import type { Take, TakeOptions, Tempo } from './contract.ts'

export const beatAt = (time: number, { bpm, first }: Tempo): number => ((time - first) * bpm) / 60
/** Where a recording is after so many seconds. */
export const placeIn = (gone: number, from: number, loop?: readonly [number, number]): number => {
  const at = from + gone
  return loop && at >= loop[1] && loop[1] > loop[0] ? loop[0] + ((at - loop[0]) % (loop[1] - loop[0])) : at
}
/** What a take plays with. */
export interface Sounding { context: AudioContext; out: AudioNode; buffer: AudioBuffer }

export class OwnTake implements Take {
  #o: TakeOptions
  #sound: Sounding | null
  #tempo: Tempo | undefined
  /** Seconds of the silent clock. */
  #silent: () => number
  #part: { from: number; loop: readonly [number, number] | undefined; since: number; source: AudioBufferSourceNode | null; gain: GainNode | null }
  #over: () => void
  #done = false

  constructor({ options, sound, silent, tempo, over }: { options: TakeOptions; sound: Sounding | null; silent: () => number; tempo: Tempo | undefined; over: () => void }) {
    this.#o = options
    this.#sound = sound
    this.#silent = silent
    this.#tempo = tempo
    this.#over = over
    this.#part = this.#begin(options.from ?? 0, options.loop, options.fade ?? 0.06)
  }
  get heard(): boolean { return this.#sound !== null }
  get #gone(): number {
    const { context } = this.#sound ?? {}
    // What is computed now is heard a little later.
    return Math.max(0, (context ? context.currentTime - (context.outputLatency || 0) : this.#silent()) - this.#part.since)
  }
  get time(): number { return placeIn(this.#gone, this.#part.from, this.#part.loop) }
  get beat(): number | null { return this.#tempo ? beatAt(this.#part.from + this.#gone, this.#tempo) : null }
  #begin(from: number, loop: readonly [number, number] | undefined, fade: number) {
    const sound = this.#sound
    if (!sound) return { from, loop, since: this.#silent(), source: null, gain: null }
    const { context, out, buffer } = sound
    const [source, gain, now] = [context.createBufferSource(), context.createGain(), context.currentTime]
    source.buffer = buffer
    if (loop) Object.assign(source, { loop: true, loopStart: loop[0], loopEnd: loop[1] })
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(this.#o.volume ?? 1, now + Math.max(0.005, fade))
    source.connect(gain).connect(out)
    source.start(now, from)
    return { from, loop, since: now, source, gain }
  }
  #fade(seconds: number): void {
    const { source, gain } = this.#part
    if (!source || !gain || !this.#sound) return
    const now = this.#sound.context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + seconds)
    source.stop(now + seconds + 0.02)
    source.onended = () => gain.disconnect()
  }
  to(from: number, loop?: readonly [number, number]): void {
    if (this.#done) return
    this.#fade(0.06)
    this.#part = this.#begin(from, loop, 0.06)
  }
  stop(): void {
    if (this.#done) return
    this.#done = true
    this.#fade(this.#o.fade ?? 0.8)
    this.#over()
  }
}
