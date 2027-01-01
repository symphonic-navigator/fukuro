// One sequence while it runs: it holds the camera, counts the time, and always gives the camera back. It never touches the game.
import type { SequenceShot, SequenceSound, SequenceStage, SequenceVoice, SequenceWalk, Sequence } from '@fukuro/crpg'
import type { Shot } from '@fukuro/render'

/** The part of the camera a sequence needs. */
export interface SequenceCamera { push(hold: boolean): () => void; put(shot: Shot): void; shown(): Required<Shot> }
export interface ShowingTools {
  camera: SequenceCamera | null
  with: SequenceStage['with']
  /** The next effect happens. */
  next(): void
  placeOf(name: string): readonly [number, number] | null
  /** Somebody does a movement. Null if they cannot. */
  move(who: string, movement: string): Moving | null
  /** Somebody goes somewhere, for the eyes. Null if they cannot. */
  walk?(who: string, how: SequenceWalk): Walking | null
  /** Somebody says something. Null if there is nothing to say. */
  say?(bark: string, how: SequenceVoice): Saying | null
  hide?(who: string, hidden: boolean): void
  sound?(name: string, how: SequenceSound): void
}
/** Somebody has begun to speak. Nobody knows beforehand how long it takes. */
export interface Saying { over: Promise<void>; stop(): void }
/** A walk that has begun: where they are after so many seconds. */
export interface Walking { seconds: number; step(gone: number): void }
/** A movement that has begun. */
export interface Moving { seconds: number; stop(): void }
/** 'broken': the show itself went wrong. */
export type End = { how: 'over' | 'skipped' | 'closed' } | { how: 'broken'; error: unknown }

const turn = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180
/** On the way from one picture to the next: soft at both ends, and the shorter way round. */
export function between(a: Required<Shot>, b: Shot, share: number): Required<Shot> {
  const s = share * share * (3 - 2 * share)
  const mix = (x: number, y = x) => x + (y - x) * s
  return { at: [mix(a.at[0], b.at?.[0]), mix(a.at[1], b.at?.[1])], rotation: b.rotation === undefined ? a.rotation : a.rotation + turn(a.rotation, b.rotation) * s, tilt: mix(a.tilt, b.tilt), zoom: mix(a.zoom, b.zoom) }
}

export class Showing {
  readonly ended: Promise<End>
  #resolve!: (end: End) => void
  #back: () => void
  #over = false
  #signal = new AbortController()
  #moving = new Set<Pick<Moving, 'stop'>>()
  #going = new Set<{ left: number; step: (left: number) => void; done: () => void }>()

  constructor(sequence: Sequence, tools: ShowingTools) {
    this.ended = new Promise((resolve) => { this.#resolve = resolve })
    this.#back = tools.camera?.push(true) ?? (() => {})
    const never = new Promise<void>(() => {})
    const last = (seconds: number, step: (left: number) => void): Promise<void> => new Promise((done) => {
      if (Number.isFinite(seconds) && seconds > 0) this.#going.add({ left: seconds, step, done })
      else { step(0); done() }
    })
    const look = ({ on, ...rest }: SequenceShot, seconds = 0): Promise<void> => {
      if (this.#over) return never
      const at = typeof on === 'string' ? tools.placeOf(on) : on
      if (at === null) throw new Error(`Nobody and nothing here is called "${String(on)}".`)
      const { camera } = tools
      const [from, to] = [camera?.shown(), { ...rest, ...(at ? { at: [at[0], at[1]] as [number, number] } : {}) }]
      return last(seconds, (left) => { if (from) camera!.put(between(from, to, seconds > 0 ? 1 - left / seconds : 1)) })
    }
    const move = async (who: string, movement: string): Promise<void> => {
      if (this.#over) return never
      const it = tools.move(who, movement)
      if (!it) return
      this.#moving.add(it)
      await last(it.seconds, () => {})
      this.#moving.delete(it)
    }
    const walk = async (who: string, how: SequenceWalk): Promise<void> => {
      if (this.#over) return never
      const it = tools.walk?.(who, how)
      if (!it) return
      it.step(0)
      await last(it.seconds, (left) => it.step(it.seconds - left))
    }
    const say = async (bark: string, how: SequenceVoice): Promise<void> => {
      if (this.#over) return never
      const it = tools.say?.(bark, how)
      if (!it) return
      this.#moving.add(it)
      await it.over
      this.#moving.delete(it)
      if (this.#over) return never
    }
    const stage: SequenceStage = {
      with: tools.with, signal: this.#signal.signal, look: async (shot, seconds) => look(shot, seconds),
      wait: (seconds) => (this.#over ? never : last(seconds, () => {})),
      move, walk,
      say: (bark, how = {}) => say(bark, how),
      hide: (who, hidden = true) => { if (!this.#over) tools.hide?.(who, hidden) },
      sound: (name, how = {}) => { if (!this.#over) tools.sound?.(name, how) },
      next: () => { if (!this.#over) tools.next() },
    }
    // Whatever goes wrong in there, also before the first pause, ends here.
    void (async () => sequence.show(stage))().then(() => this.#end({ how: 'over' }), (error: unknown) => this.#end({ how: 'broken', error }))
  }
  /** Time goes by, in seconds. */
  tick(seconds: number): void {
    for (const it of [...this.#going]) {
      if (this.#over) return
      it.left = Math.max(0, it.left - seconds)
      it.step(it.left)
      if (it.left > 0) continue
      this.#going.delete(it)
      it.done()
    }
  }
  skip(): void { this.#end({ how: 'skipped' }) }
  close(): void { this.#end({ how: 'closed' }) }
  /** The camera goes home here and nowhere else, at once, and before anybody hears of the end. */
  #end(end: End): void {
    if (this.#over) return
    this.#over = true
    this.#going.clear()
    for (const it of this.#moving) it.stop()
    this.#back()
    this.#signal.abort()
    this.#resolve(end)
  }
}
