// Looking back at a fight that is over: a film of its best moments, and then a page with who has done what.
// The film plays on the stage of the game itself, with the figures of the fight. Nothing of the game changes meanwhile.
// How to switch it on and change it: docs/cookbook/look-back-at-a-fight.md
import { GREAT, type ActorView, type Cue, type Stage, type Staging } from '@fukuro/render'
import { hadBoss, momentsOf, pick, wholeOf, type Moment } from './moments.ts'
import { deedsOf, recordsOf, type Deeds, type FightRecord } from './records.ts'
import { shownAgain, type Beat, type Fight } from './reel.ts'

/** When a won fight is shown again by itself. "bosses": a boss has fallen in it. "asked": never. After the others a small sign leads there. */
export type ReplayWhen = 'off' | 'bosses' | 'always' | 'asked'
/** What the player says to it. "game": as the game has it. */
export type ReplayWish = 'game' | 'always' | 'asked' | 'never'
/** The game decides whether there is such a thing at all, and the player how often. */
export const whenOf = (game: ReplayWhen, wish: ReplayWish): ReplayWhen => (game === 'off' || wish === 'never' ? 'off' : wish === 'game' ? game : wish)

/** What the replay needs of the stage. */
export type ReplayStage = Pick<Stage, 'setActors' | 'play' | 'halt' | 'where' | 'sideFor' | 'focus'> & { speed: number; follow: Stage['follow']; criticals: Stage['criticals']; camera: Pick<Stage['camera'], 'push' | 'put' | 'report' | 'setLimits' | 'loose'> }
export interface ReplayHost {
  stage(): ReplayStage | null
  /** The player wants no slow motion, and no camera that flies around. */
  calm(): boolean
  changed(): void
  /** It is over: everybody stands again where they are. `take`: and everything that was left behind goes into the bag. */
  closed(take: boolean): void
}
/** A film, and which of its moments runs. `back`: the player came from the page to see it. */
export interface Showing { list: readonly Moment[]; index: number; whole: boolean; back: boolean }
export type Tab = 'records' | 'everybody'

/** How a blow lands that is no critical hit. */
export const BLOW: Staging = { seconds: 1.3, after: 0.7, turn: 30, close: 6, tilt: 14 }
export const GREAT_BLOW: Staging = { ...GREAT, seconds: 3 }
/** In seconds: dark between two pictures, before something happens in the new one, and how long it stays. */
const [DARK, BEFORE, AFTER] = [0.16, 0.35, 0.35]
/** So long the small sign stands on the road. */
const STANDS = 12
/** How the camera stands before a moment, and before somebody on the page. */
const SHOT = { tilt: 20, zoom: 9 }
const HERO = { tilt: 9, zoom: 5.4 }
const DEG = 180 / Math.PI
/** While the film has the camera it may go closer and lower than in the game. */
const ANYWHERE = { near: 1.5, far: 60, pitch: [0.05, 1.5] as [number, number] }

/** The steps of a deed, with the blow that counts staged. */
export function stagedFor(beat: Beat, moment: Moment, calm: boolean): Cue[][] {
  const steps = beat.steps.map((step) => step.map((cue): Cue => {
    if (cue.type !== 'strike' && cue.type !== 'projectile') return cue
    const { staged, ...rest } = cue
    return staged === undefined || calm ? rest as Cue : { ...cue, staged: GREAT_BLOW }
  }))
  if (calm || moment.weight === 0 || steps.some((step) => step.some((cue) => 'staged' in cue))) return steps
  // The last one that hits whom it is about. An arrow is staged in its flight, not at the bow.
  const hurt = steps.findLastIndex((step) => step.some((c) => c.type === 'hurt' && c.who === moment.whom))
  const at = steps.findLastIndex((step, i) => i < hurt && step.some((c) => (c.type === 'strike' && c.style !== 'shoot' && c.who === moment.who && c.target === moment.whom) || (c.type === 'projectile' && c.from === moment.who && c.to === moment.whom)))
  if (at < 0) return steps
  return steps.map((step, i) => (i !== at ? step : step.map((c) => (c.type === 'strike' || (c.type === 'projectile' && c.to === moment.whom) ? { ...c, staged: moment.great ? GREAT_BLOW : BLOW } : c))))
}
/** Nobody carries signs, bars and rings through a film. */
const bare = (actors: readonly ActorView[]): ActorView[] => actors.map(({ health: _h, signs: _s, states: _t, color: _c, dying: _d, ...it }) => it)

export class Replay {
  fight: Fight | null = null
  moments: readonly Moment[] = []
  deeds: Readonly<Record<string, Deeds>> = {}
  records: readonly FightRecord[] = []
  /** What is on the screen. Null: nothing. */
  now: { at: 'film'; film: Showing } | { at: 'page' } | null = null
  /** Something changes in the picture that nobody should see. */
  dark = false
  tab: Tab = 'records'
  /** Who stands beside the page. */
  hero: string | null = null
  /** It begins as soon as the words about the victory are gone. */
  #waits = false
  #host: ReplayHost
  /** Whatever belongs to an older run is over. */
  #run = 0
  #waiting = new Set<{ left: number; done: () => void }>()
  /** Gives everything back to the game. */
  #back: (() => void) | null = null
  #side = 0
  #time = 0

  constructor(host: ReplayHost) { this.#host = host }
  get open(): boolean { return this.now !== null }
  /** The game waits for it, or for its beginning. */
  get holds(): boolean { return this.open || this.#waits || this.dark }
  /** So long the small sign still stands there, in seconds. */
  #left = 0
  #rests = false
  /** A small sign on the road leads back to the fight. */
  get offered(): boolean { return this.fight !== null && this.#left > 0 && !this.#seen && !this.holds }
  /** Nobody takes it away from under the mouse. */
  rest(on: boolean): void { this.#rests = on }
  /** The player does not want to look back, or the time for it is over. */
  decline(): void { this.forget(); this.#host.changed() }
  /** The party walks on after the fight. */
  walksOn(seconds: number): void {
    if (!this.fight || this.holds) return
    if (this.#seen) return this.forget()
    if (this.#left <= 0) {
      this.#left = STANDS
      return this.#host.changed()
    }
    if (!this.#rests && (this.#left -= seconds) <= 0) this.decline()
  }
  /** A fight is over. `atOnce`: it is shown after the words about the victory. Says whether it will be. */
  keep(fight: Fight | null, atOnce: 'bosses' | 'always' | 'asked'): boolean {
    this.forget()
    if (!fight) return false
    const moments = momentsOf(fight)
    if (moments.length === 0) return false
    this.fight = fight
    this.moments = moments
    this.deeds = deedsOf(fight)
    this.records = recordsOf(fight, this.deeds)
    this.hero = this.records[0]?.who ?? fight.party[0] ?? null
    return (this.#waits = atOnce === 'always' || (atOnce === 'bosses' && hadBoss(fight)))
  }
  /** Nobody can look back at it any more, such as when the next fight begins. */
  forget(): void {
    this.#stop()
    this.#give()
    ;[this.#left, this.#rests, this.#seen] = [0, false, null]
    ;[this.fight, this.moments, this.deeds, this.records, this.now, this.dark, this.tab, this.#waits] = [null, [], {}, [], null, false, 'records', false]
  }
  /** `words`: how the fight has ended still stands there. */
  tick(seconds: number, words = false): void {
    if (this.#waits && !words) {
      this.#waits = false
      this.film()
    }
    for (const it of [...this.#waiting]) if ((it.left -= seconds) <= 0) (this.#waiting.delete(it), it.done())
    if (this.now?.at === 'page') this.#around(seconds)
  }

  // ---- what the player does ----

  /** The best moments, one after the other, and then the page. */
  film(): void { if (this.fight) void this.#play({ list: pick(this.moments, this.fight.party), index: 0, whole: false, back: this.now?.at === 'page' }) }
  whole(): void { if (this.fight) void this.#play({ list: wholeOf(this.fight, this.moments), index: 0, whole: true, back: true }) }
  /** The deed behind a record. */
  watch(id: string): void {
    const beat = this.records.find((it) => it.id === id)?.beat ?? null
    const moment = this.#deed(beat)
    if (moment) void this.#play({ list: [moment], index: 0, whole: false, back: true })
  }
  /** The next moment, or the one before. After the last one comes the page. */
  step(by: 1 | -1): void {
    if (this.now?.at !== 'film') return
    const { film } = this.now
    const index = film.index + by
    if (index >= film.list.length) this.page()
    else void this.#play({ ...film, index: Math.max(0, index) })
  }
  jump(index: number): void { if (this.now?.at === 'film' && this.now.film.list[index]) void this.#play({ ...this.now.film, index }) }
  /** The page, whatever runs. */
  page(): void {
    const { fight } = this
    if (!fight) return
    const run = this.#stop()
    void (async () => {
      if (this.open && !await this.#darken(run)) return
      this.#take()
      this.now = { at: 'page' }
      this.#present(this.hero)
      this.dark = false
      this.#host.changed()
    })()
  }
  look(id: string): void {
    if (id === this.hero || this.now?.at !== 'page') return
    this.hero = id
    this.#present(id)
    this.#host.changed()
  }
  turn(tab: Tab): void { this.tab = tab; this.#host.changed() }
  /** The game goes on. */
  close(take = false): void {
    if (!this.open) return
    this.#stop()
    this.now = null
    this.dark = false
    this.#give()
    this.#host.closed(take)
    this.#host.changed()
  }

  // ---- the film ----

  #stop(): number {
    this.#run++
    for (const it of [...this.#waiting]) it.done()
    this.#waiting.clear()
    if (this.open) this.#host.stage()?.halt()
    return this.#run
  }
  /** On the clock of the game: while it is paused, nobody waits. */
  #wait(seconds: number): Promise<void> { return new Promise((done) => this.#waiting.add({ left: seconds, done })) }
  async #darken(run: number): Promise<boolean> {
    this.dark = true
    this.#host.changed()
    await this.#wait(DARK)
    return run === this.#run
  }
  #deed(beat: number | null): Moment | null {
    if (beat === null || !this.fight) return null
    return this.moments.find((m) => m.beat === beat) ?? wholeOf(this.fight, this.moments).find((m) => m.beat === beat) ?? null
  }
  async #play(film: Showing): Promise<void> {
    const run = this.#stop()
    const on = () => run === this.#run
    for (let { index } = film; index < film.list.length; index++) {
      if (!await this.#darken(run)) return
      const stage = this.#take()
      const [moment, beat] = [film.list[index]!, this.fight!.beats[film.list[index]!.beat]!]
      this.now = { at: 'film', film: { ...film, index } }
      if (stage) {
        stage.setActors(bare(beat.actors))
        this.#shoot(stage, beat, moment)
      }
      await this.#wait(0.05)
      if (!on()) return
      this.dark = false
      this.#host.changed()
      if (!film.whole) await this.#wait(BEFORE)
      if (!on()) return
      await stage?.play(shownAgain(stagedFor(beat, moment, this.#host.calm())), on)
      if (!on()) return
      await this.#wait(film.whole && moment.weight === 0 ? 0.1 : AFTER)
      if (!on()) return
    }
    // Whoever wanted to see one deed comes back to whom it was about.
    const [only] = film.list
    if (film.list.length === 1 && only!.who !== null && this.fight!.party.includes(only!.who)) this.hero = only!.who
    this.page()
  }
  /** Somewhere low beside them, where nothing stands in the way. In quiet pictures it stays as the player had it. */
  #shoot(stage: ReplayStage, beat: Beat, { who, whom, weight }: Moment): void {
    const first = who ?? whom ?? beat.actors[0]?.id
    const a = first === undefined ? null : stage.where(first)
    if (!a) return
    stage.camera.loose = false
    stage.focus(first!)
    const b = whom === null ? null : stage.where(whom)
    const seen = this.#seen!
    // Whoever has far to go is accompanied.
    const near = b && Math.hypot(a.x - b.x, a.y - b.y) < 5
    const at: [number, number] = near ? [(a.x + b.x) / 2, (a.y + b.y) / 2] : [a.x, a.y]
    if (this.#host.calm() || weight === 0) return stage.camera.put({ at, rotation: seen.rotation, tilt: seen.tilt, zoom: seen.zoom })
    const line = b ? Math.atan2(b.x - a.x, b.y - a.y) : seen.rotation / DEG
    const wish = near ? [line + 1.1, line - 1.1, line + 2, line - 2] : [line + Math.PI - 0.6, line + Math.PI + 0.6, line + 1.6, line - 1.6]
    const side = stage.sideFor({ ...a, x: at[0], y: at[1] }, { tall: 1.3, reach: SHOT.zoom, eye: 2.5 }, [...wish, ...Array.from({ length: 8 }, (_, i) => line + (i * Math.PI) / 4)])
    stage.camera.put({ at, rotation: side * DEG, ...SHOT })
  }
  /** How the player had the camera. Null: they have not looked back yet. */
  #seen: ReturnType<ReplayStage['camera']['report']> | null = null
  /** From now on the stage belongs to the film. */
  #take(): ReplayStage | null {
    const stage = this.#host.stage()
    if (!stage || this.#back) return stage
    const { follow, criticals } = stage
    this.#seen = stage.camera.report()
    const back = stage.camera.push()
    stage.camera.setLimits(ANYWHERE)
    if (follow !== 'never') stage.follow = 'actor'
    this.#back = () => {
      back()
      // A new picture after a lost one has nothing to get back.
      if (this.#host.stage() === stage) Object.assign(stage, { follow, criticals })
    }
    return stage
  }
  #give(): void {
    this.#back?.()
    this.#back = null
  }

  // ---- the page ----

  /** They stand there as the fight has ended, and look at the player. */
  #present(id: string | null): void {
    const [stage, fight] = [this.#host.stage(), this.fight!]
    if (!stage) return
    const at = id === null ? null : fight.last.find((it) => it.id === id) ?? null
    this.#time = 0
    const middle = at && { x: at.at.x + at.space / 2, y: at.at.y + at.space / 2, height: at.at.height ?? 0 }
    // At the same place the camera has found before, unless a wall is there.
    if (middle) this.#side = stage.sideFor(middle, { tall: 1.3, reach: HERO.zoom + 0.6, eye: 1.6 }, Array.from({ length: 8 }, (_, i) => this.#side + (i * Math.PI) / 4))
    stage.setActors(bare(fight.last).map((it) => (it.id !== id ? it : { ...it, facing: this.#side * DEG, ...(it.posture === 'dead' ? {} : { posture: 'standing' as const }) })))
    this.#around(0)
  }
  /** Slowly to and fro before them. */
  #around(seconds: number): void {
    this.#time += seconds
    const [stage, id] = [this.#host.stage(), this.hero]
    const at = stage && id !== null ? stage.where(id) : null
    if (at) stage!.camera.put({ at: [at.x, at.y], rotation: this.#side * DEG + (this.#host.calm() ? 0 : Math.sin(this.#time * 0.16) * 26), ...HERO })
  }
}
