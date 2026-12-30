// Runs the shows: begins those that are wanted, tells them what happens, and clears away behind them.
import { withDefaults, type ParamValues, type Scene } from '@fukuro/crpg'
import type { Cue, Guest, Quality, Shot } from '@fukuro/render'
import { Calls } from './calls.ts'
import type { Bed, Bolt, GameView, NoiseOptions, Show, ShowEvents, ShowStage, Take, TakeOptions, Tempo } from './contract.ts'
import { between, type Happened } from './events.ts'
import { beatAt, OwnTake } from './take.ts'

/** The part of the camera a show needs. */
export interface ShowCamera { push(hold: boolean): () => void; put(shot: Shot): void; shown(): Required<Shot> }
/** What a program has to offer, so that shows run in it. */
export interface ShowHost {
  /** A place on the stage. Null: there is no stage yet, and nothing begins. */
  guest(): Guest | null
  quality(): Quality
  /** How bright the lightning of the weather is right now, 0 to 1. */
  lightning(): number
  /** The leader is under a roof. */
  inside(): boolean
  /** False: too soon after the last one. */
  strike(bolt: Bolt): boolean
  /** A sound by its name. */
  sound(name: string, options: NoiseOptions): void
  /** What is on the stage. */
  scene(): Scene
  camera(): ShowCamera | null
  /** People, spots and objects of the scene. Heights in squares. */
  place(name: string): { x: number; y: number; height: number } | null
  /** Null: no sound, or nobody has clicked yet. `out` is for sounds, `music` for music. */
  audio(): Promise<{ context: AudioContext; out: AudioNode; music: AudioNode } | null>
  /** A recording of music by its track, null if there is none. */
  track(name: string): Promise<ArrayBuffer> | null
  /** A file of the code, null if there is none. */
  file(name: string): Promise<ArrayBuffer> | null
  /** What the program itself plays right now, and where in it. */
  playing(): { track: string; time: number } | null
  tempos: Readonly<Record<string, Tempo>>
  /** The player wants less motion. */
  calm(): boolean
  /** Large words across the picture. */
  banner(title: string, options: { sub?: string; seconds?: number }): void
  /** Shows have taken the music, or have given it back, or want another look. */
  changed(): void
}
/** "none" as color: no edge at all. */
export interface Edge { color: string; strength: number }
export interface Wanted { key: string; show: string; with: ParamValues }

const LONGEST_WAIT = 4000
const never = new Promise<never>(() => {})
const turn = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180
/** On the way from one picture to the next: soft at both ends, and the shorter way round. */
export function shotBetween(a: Required<Shot>, b: Shot, share: number): Required<Shot> {
  const s = share * share * (3 - 2 * share)
  const mix = (x: number, y = x) => x + (y - x) * s
  return { at: [mix(a.at[0], b.at?.[0]), mix(a.at[1], b.at?.[1])], rotation: b.rotation === undefined ? a.rotation : a.rotation + turn(a.rotation, b.rotation) * s, tilt: mix(a.tilt, b.tilt), zoom: mix(a.zoom, b.zoom) }
}

/** One show while it runs. */
class Running {
  look: string | null = null
  edge: Edge | null = null
  beds: Record<string, Bed> = {}
  takes = new Set<Take>()
  over = false
  get name(): string { return this.#show.name }
  get title(): string { return `the show "${this.#show.name}"` }
  get seconds(): number { return this.#seconds }
  paused = false
  #show: Show
  #host: ShowHost
  #guest: Guest
  #calls: Calls
  #abort = new AbortController()
  #steps = new Set<(dt: number, now: number) => void>()
  #listeners = new Map<string, Set<(event: never) => void>>()
  #waiting = new Set<{ left: number; step(left: number): void; done(): void }>()
  #camera: (() => void) | null = null
  #sound: { context: AudioContext; out: AudioNode } | null = null
  /** Over as soon as it is known whether there is sound. */
  #hearing: Promise<void>
  /** Sounds end with the show. */
  #own: GainNode | null = null
  #seconds = 0
  #beat = -1
  #game: GameView
  with: ParamValues

  constructor(show: Show, given: ParamValues, game: GameView, { preview, ran }: { preview: boolean; ran: number }, host: ShowHost, guest: Guest, calls: Calls) {
    this.#calls = calls
    this.#show = show
    this.with = withDefaults(show.params ?? {}, given)
    this.#host = host
    this.#guest = guest
    this.#game = game
    guest.every((dt, now) => this.#try(() => this.#tick(dt, now)))
    const running = this
    const calm = host.calm()
    const last = (seconds: number, step: (left: number) => void): Promise<void> => (running.over ? never : new Promise((done) => {
      if (seconds > 0) running.#waiting.add({ left: seconds, step, done })
      else { step(0); done() }
    }))
    const stage: ShowStage = {
      get with() { return running.with }, preview, ran, scene: host.scene(), quality: host.quality(), calm, signal: running.#abort.signal, group: guest.group,
      get game() { return running.#game },
      get lightning() { return host.lightning() },
      get inside() { return host.inside() },
      get audio() { return running.#sound },
      every: (step) => { running.#steps.add(step); return () => running.#steps.delete(step) },
      wait: (seconds, most = seconds) => last(seconds + (most - seconds) * Math.random(), () => {}),
      on: (event, tell) => {
        const all = running.#listeners.get(event) ?? new Set()
        running.#listeners.set(event, all.add(tell as (event: never) => void))
        return () => all.delete(tell as (event: never) => void)
      },
      place: (name) => host.place(name),
      light: (color, reach = 12) => guest.light(color, reach),
      dim: (level, seconds) => { if (!running.over) guest.dim(Math.max(0, level), seconds) },
      flash: (color = '#ffffff', strength = 0.8, seconds = 0.5) => { if (!running.over) guest.flash(color, calm ? strength * 0.2 : strength, seconds) },
      shake: (strength = 0.5, seconds = 0.4) => { if (!running.over && !calm) guest.shake(strength, seconds) },
      look: (name) => { if (!running.over && running.look !== name) { running.look = name; host.changed() } },
      edge: (color, strength = 0.55) => {
        if (color !== null && color !== 'none' && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`"${color}" is no color such as "#8c1414"`)
        const now = color === null ? null : { color, strength: Math.max(0, Math.min(1, strength)) }
        if (running.over || (running.edge?.color === now?.color && running.edge?.strength === now?.strength)) return
        running.edge = now
        host.changed()
      },
      banner: (title, options = {}) => { if (!running.over) host.banner(title, options) },
      strike: (bolt = {}) => !running.over && host.strike(bolt),
      play: (name, options = {}) => { if (!running.over) host.sound(name, options) },
      bed: (name, how) => {
        if (running.over) return
        const { [name]: _, ...others } = running.beds
        running.beds = how === null ? others : { ...others, [name]: typeof how === 'number' ? { loud: how } : how }
      },
      camera: {
        look: ({ on, ...shot }, seconds = 0) => {
          if (running.over) return never
          const camera = host.camera()
          const there = on === undefined ? null : host.place(on)
          if (on !== undefined && !there) throw new Error(`nobody and nothing here is called "${on}"`)
          if (!camera) return last(seconds, () => {})
          running.#camera ??= camera.push(true)
          const [from, to]: [Required<Shot>, Shot] = [camera.shown(), there ? { ...shot, at: [there.x, there.y] } : shot]
          return last(seconds, (left) => camera.put(shotBetween(from, to, seconds > 0 ? 1 - left / seconds : 1)))
        },
        release: () => running.#release(),
        now: () => host.camera()?.shown() ?? { at: [host.scene().size[0] / 2, host.scene().size[1] / 2], rotation: 45, tilt: 48, zoom: 20 },
      },
      sound: (file, options) => void running.#play(file, options),
      music: { take: (track, options) => running.#take(track, options), get beat() { return running.#beatNow } },
      end: () => running.close(),
    }
    this.#hearing = host.audio().then((audio) => {
      if (!audio || running.over) return
      running.#own = audio.context.createGain()
      running.#own.connect(audio.out)
      running.#sound = { context: audio.context, out: running.#own }
    }, () => {})
    // Whatever goes wrong in there, also before the first pause, ends here.
    this.#try(() => { void Promise.resolve(show.run(stage)).catch((error: unknown) => running.#broken(error)) })
  }
  #try(what: () => void): void {
    if (!this.over && !this.#calls.run(this.title, what)) this.close()
  }
  #broken(error: unknown): void {
    if (this.over) return
    this.#calls.failed(this.title, error)
    this.close()
  }
  tell(happened: Happened): void {
    const [event, about] = happened
    for (const tell of [...(this.#listeners.get(event) ?? [])]) this.#try(() => tell(about as never))
  }
  follow(game: GameView, happened: Happened[]): void {
    this.#game = game
    for (const it of happened) this.tell(it)
  }
  get #beatNow(): number | null {
    const [take] = [...this.takes].slice(-1)
    if (take) return take.beat
    const playing = this.#host.playing()
    const tempo = playing && this.#host.tempos[playing.track]
    return playing && tempo ? beatAt(playing.time, tempo) : null
  }
  #tick(dt: number, now: number): void {
    if (this.paused) return
    this.#seconds += dt
    for (const it of [...this.#waiting]) {
      it.left = Math.max(0, it.left - dt)
      it.step(it.left)
      if (it.left > 0) continue
      this.#waiting.delete(it)
      it.done()
    }
    const beat = Math.floor(this.#beatNow ?? -1)
    if (beat !== this.#beat) {
      this.#beat = beat
      if (beat >= 0) this.tell(['beat', { beat, bar: Math.floor(beat / 4), of: beat % 4 }])
    }
    for (const step of [...this.#steps]) if (!this.over) step(dt, now)
  }
  async #play(file: string, { volume = 1, rate = 1 }: { volume?: number; rate?: number } = {}): Promise<void> {
    const [bytes, asked] = [this.#host.file(file), performance.now()]
    if (!bytes) return
    await this.#hearing
    const sound = this.#sound
    // Whatever could not be heard in time would come out of nowhere now.
    if (!sound || performance.now() - asked > 1000) return
    try {
      const buffer = await decoded(sound.context, file, bytes)
      if (this.over) return
      const [source, gain] = [sound.context.createBufferSource(), sound.context.createGain()]
      source.buffer = buffer
      source.playbackRate.value = rate
      gain.gain.value = volume
      source.connect(gain).connect(sound.out)
      source.start()
    } catch (reason) {
      console.warn(`The sound "${file}" cannot be played:`, reason)
    }
  }
  async #take(track: string, options: TakeOptions = {}): Promise<Take> {
    const bytes = this.#host.track(track)
    // A browser that waits for a click must not hold up the show.
    const sound = bytes && await soon((async () => {
      const audio = await this.#host.audio()
      return audio && { context: audio.context, out: audio.music, buffer: await audio.context.decodeAudioData(await bytes) }
    })().catch((reason: unknown) => { console.warn(`The recording "${track}" cannot be played:`, reason); return null }))
    if (this.over) return never
    const take: Take = new OwnTake({
      options, sound: sound || null, silent: () => this.#seconds, tempo: options.tempo ?? this.#host.tempos[track],
      over: () => { this.takes.delete(take); this.#host.changed() },
    })
    this.takes.add(take)
    this.#beat = -1
    this.#host.changed()
    return take
  }
  #release(): void {
    this.#camera?.()
    this.#camera = null
  }
  close(): void {
    if (this.over) return
    this.over = true
    this.#abort.abort()
    this.#waiting.clear()
    this.#steps.clear()
    this.#listeners.clear()
    this.look = null
    this.edge = null
    this.beds = {}
    for (const take of [...this.takes]) take.stop()
    this.#release()
    const [own, sound] = [this.#own, this.#sound]
    if (own && sound) {
      own.gain.setTargetAtTime(0, sound.context.currentTime, 0.15)
      setTimeout(() => own.disconnect(), 1000)
    }
    this.#guest.leave()
    this.#host.changed()
  }
}
const soon = <T>(promise: Promise<T>): Promise<T | null> => {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([promise, new Promise<null>((done) => { timer = setTimeout(done, LONGEST_WAIT, null) })]).finally(() => clearTimeout(timer))
}
const buffers = new WeakMap<AudioContext, Map<string, Promise<AudioBuffer>>>()
function decoded(context: AudioContext, name: string, bytes: Promise<ArrayBuffer>): Promise<AudioBuffer> {
  const known = buffers.get(context) ?? new Map<string, Promise<AudioBuffer>>()
  buffers.set(context, known)
  let buffer = known.get(name)
  if (!buffer) known.set(name, buffer = bytes.then((data) => context.decodeAudioData(data)))
  return buffer
}

export class Shows {
  #shows: readonly Show[]
  #host: ShowHost
  #running = new Map<string, Running>()
  #game: GameView | null = null
  #calls: Calls
  #paused = false
  /** Seconds that shows had run before the stage was lost. */
  #ran = new Map<string, number>()
  /** Names that were asked for and are not there. */
  #missing = new Set<string>()
  constructor(shows: readonly Show[], host: ShowHost, calls: Calls) {
    this.#calls = calls
    this.#shows = shows
    this.#host = host
  }
  /** Exactly these run from now on. One that has ended by itself stays ended as long as it is wanted. */
  follow(wanted: readonly Wanted[], game: GameView, preview = false): void {
    const called = (name: string) => this.#shows.find((it) => it.name === name)
    const keyOf = ({ key, show, with: given }: Wanted) => JSON.stringify([key, show, called(show)?.live ? null : given, preview])
    const keys = new Set(wanted.map(keyOf))
    for (const [key, running] of [...this.#running]) {
      if (keys.has(key)) continue
      this.#running.delete(key)
      running.close()
    }
    const happened = this.#game && between(this.#game, game)
    this.#game = game
    if (happened) for (const running of [...this.#running.values()]) running.follow(game, happened)
    for (const it of wanted) {
      const key = keyOf(it)
      const [show, running] = [called(it.show), this.#running.get(key)]
      if (running) { if (show?.live) running.with = withDefaults(show.params ?? {}, it.with); continue }
      if (!show) {
        if (!this.#missing.has(it.show)) this.#calls.failed(`the show "${it.show}"`, new Error('there is none with this name'))
        this.#missing.add(it.show)
        continue
      }
      const guest = this.#host.guest()
      if (!guest) return
      const begun = new Running(show, it.with, game, { preview, ran: this.#ran.get(key) ?? 0 }, this.#host, guest, this.#calls)
      this.#ran.delete(key)
      begun.paused = this.#paused
      this.#running.set(key, begun)
      // It hears of the fight it was born into.
      if (game.mode === 'fight') begun.tell(['fight', { game }])
    }
  }
  cue(cue: Cue): void { for (const running of [...this.#running.values()]) running.tell(['cue', cue]) }
  /** The program waits. The host stops the clock of the sound itself. */
  pause(on: boolean): void {
    if (on === this.#paused) return
    this.#paused = on
    for (const running of [...this.#running.values()]) {
      running.tell([on ? 'pause' : 'resume', {}])
      running.paused = on
    }
  }
  /** The stage is another one. Everything begins anew on it, and knows how long it had run. */
  rebuild(): void {
    const ran = new Map([...this.#running].filter(([, it]) => !it.over).map(([key, it]) => [key, it.seconds]))
    this.close()
    this.#ran = ran
  }
  /** A show has the music. */
  get music(): boolean { return [...this.#running.values()].some((it) => it.takes.size > 0) }
  /** The look that a show wants. */
  get look(): string | null { return [...this.#running.values()].map((it) => it.look).filter((it) => it !== null).at(-1) ?? null }
  /** What a show wants around the edge of the picture. */
  get edge(): Edge | null { return [...this.#running.values()].map((it) => it.edge).filter((it) => it !== null).at(-1) ?? null }
  /** What shows want to be heard all the time. The one that began last counts. */
  get beds(): Readonly<Record<string, Bed>> { return Object.assign({}, ...[...this.#running.values()].map((it) => it.beds)) }
  get names(): string[] { return [...this.#running.values()].filter((it) => !it.over).map((it) => it.name) }
  close(): void {
    const all = [...this.#running.values()]
    this.#running.clear()
    this.#game = null
    this.#ran.clear()
    for (const running of all) running.close()
  }
}
