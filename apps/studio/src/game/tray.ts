// The dice tray: shows throws that have fallen long ago. The rules rolled first; this is only the show.
import type { Throw } from '@fukuro/crpg'

/** Whose dice are shown: of everybody, of the creatures the player leads, or none. */
export type DiceShown = 'all' | 'mine' | 'off'
export interface Falling extends Throw {
  id: number
  seconds: number
  /** It lies: number and outcome may be read. */
  lies: boolean
  /** Since when, on the clock of the page. */
  since?: number
}
export interface TrayOptions {
  shown: () => DiceShown
  speed: () => number
  isMine: (id: string) => boolean
  changed: () => void
  /** Little room, and something else has to be read there: everything goes away sooner. */
  hurried?: () => boolean
  /** The die begins to fall. */
  heard?: (die: Falling) => void
  /** Something new comes onto the empty table. Whatever stood in its place has to go. */
  begins?: () => void
}
const FALL = 1
/** How long everything still lies there while the fight goes on: time enough to read it. */
const LINGER = 5000
/** So long an older throw stays for sure when a new one falls. After that it only takes up room. */
const READ = 2500
/** How many throws of a lane can be read at once. */
const KEPT = 3

/** Dice one sees falling: a d20, or two for a number up to 100. */
export const falls = (one: Throw): boolean => one.faces !== '' || one.percent === true

/** A die that falls while somebody runs: how long it takes, how long it lies before the one that confirms falls, and how long that one takes, in seconds. */
const [BRISK, BETWEEN, AFTER] = [0.55, 0.12, 0.35]

/** How long the dice take that say how much. Nobody waits for them. */
const TOLD = 0.6

/** What falls together is one beat. */
function beatsOf(throws: readonly Throw[]): Throw[][] {
  const beats: Throw[][] = []
  for (const one of throws) if (one.together && beats.length > 0) beats.at(-1)!.push(one); else beats.push([one])
  return beats
}

export class Tray {
  /** One die for each lane: several deeds at once have several dice. */
  #lanes: Falling[][] = []
  /** Lanes of the roll that goes on, to tell it from an older one. */
  #turn = 0
  #options: TrayOptions
  #count = 0
  #last = -Infinity
  #hurry = new Set<() => void>()
  #clear: ReturnType<typeof setTimeout> | undefined
  /** Something else wants the place, so nothing lies there longer than it takes to read it. */
  #wanted = false
  /** Skipped: the rest of this film comes without dice. */
  #skipped = false

  constructor(options: TrayOptions) { this.#options = options }

  /** What lies or falls on the table now, with what was thrown just before it. The newest is the last one. */
  get lanes(): readonly (readonly Falling[])[] { return this.#lanes.filter((lane) => lane.length > 0) }
  /** The newest of each lane. */
  get dice(): Falling[] { return this.lanes.map((lane) => lane.at(-1)!) }
  /** The first of them. */
  get current(): Falling | null { return this.dice[0] ?? null }

  /** Comes back when the last die lies and its number has been seen. The dice of a lane fall one after the other, the lanes together. */
  roll(...lanes: Throw[][]): Promise<void> { return this.#roll(lanes, false) }
  /** The same while something else is seen: they fall faster, and nobody waits until they have been read. Says how many seconds it takes. */
  along(...lanes: Throw[][]): { seconds: number; done: Promise<void> } {
    const beats = Math.max(0, ...this.#shown(lanes).map((throws) => beatsOf(throws).length))
    return { seconds: beats === 0 ? 0 : (BRISK + (beats - 1) * (BETWEEN + AFTER)) / Math.max(0.1, this.#options.speed()), done: this.#roll(lanes, true) }
  }
  async #roll(lanes: Throw[][], brisk: boolean): Promise<void> {
    const wanted = this.#shown(lanes)
    this.#skipped = false
    if (wanted.length === 0) return
    this.#begin()
    // What has just been thrown can still be read, unless several throw at once now.
    if (wanted.length > 1 || this.#lanes.length > 1) this.#lanes = []
    const old = performance.now() - READ / Math.max(0.5, this.#options.speed())
    this.#lanes = this.#lanes.map((lane) => lane.filter((die) => (die.since ?? Infinity) > old))
    const turn = ++this.#turn
    await Promise.all(wanted.map((throws, lane) => this.#lane(throws, lane, brisk)))
    this.#linger(turn)
  }
  /** Lays more beside the throws without holding anything up: how much a blow does, once it has landed. */
  tell(...lanes: Throw[][]): void {
    if (this.#skipped) return
    const several = lanes.length > 1
    const wanted = lanes.map((throws) => this.#shown([throws])[0] ?? [])
    if (wanted.every((throws) => throws.length === 0)) return
    this.#begin()
    if (several !== this.#lanes.length > 1) this.#lanes = []
    wanted.forEach((throws, lane) => {
      for (const one of throws) {
        const told: Falling = { ...one, id: ++this.#count, seconds: one.dice ? TOLD / Math.max(0.1, this.#options.speed()) : 0, lies: true, since: performance.now() }
        this.#lay(lane, told)
        // Many at once would only be a rattle.
        if (one.dice && lane === 0) this.#options.heard?.(told)
      }
    })
    this.#options.changed()
    this.#linger(++this.#turn)
  }
  /** Something else wants the place, such as large words across the picture. It gets it as soon as the last throw has been read. */
  makeRoom(): void {
    const all = this.#lanes.flat()
    if (all.length === 0) return
    this.#wanted = true
    // What still falls may come to lie first.
    if (all.some((die) => !die.lies)) return
    const left = READ / Math.max(0.5, this.#options.speed()) - (performance.now() - Math.max(...all.map((die) => die.since ?? 0)))
    if (left <= 0) return this.clear()
    clearTimeout(this.#clear)
    this.#clear = setTimeout(() => this.clear(), left)
  }
  #begin(): void {
    clearTimeout(this.#clear)
    this.#wanted = false
    if (this.lanes.length === 0) this.#options.begins?.()
  }
  #shown(lanes: Throw[][]): Throw[][] {
    const { shown, isMine } = this.#options
    return lanes.map((throws) => throws.filter((t) => shown() === 'all' || (shown() === 'mine' && (isMine(t.who) || (t.target !== null && t.kind === 'damage' && isMine(t.target)))))).filter((throws) => throws.length > 0)
  }
  #linger(turn: number): void {
    if (this.#lanes.length > 0) this.#clear = setTimeout(() => { if (this.#turn === turn) this.clear() }, (this.#wanted ? READ : this.#options.hurried?.() ? LINGER * 0.4 : LINGER) / Math.max(0.5, this.#options.speed()))
  }
  /** Puts a throw at the end of its lane, or in the place of the same one. */
  #lay(lane: number, die: Falling): void {
    const before = (this.#lanes[lane] ?? []).filter((d) => d.id !== die.id)
    this.#lanes[lane] = [...before, die].slice(-KEPT)
  }
  async #lane(throws: Throw[], lane: number, brisk: boolean): Promise<void> {
    const { speed, isMine, changed, heard } = this.#options
    const beats = beatsOf(throws)
    for (const [i, beat] of beats.entries()) {
      if (this.#skipped && i > 0) break
      const pace = Math.max(0.1, speed())
      // The second die in a row falls faster, and so do those of others. Several at once don't land on the same beat.
      const fall = brisk ? (i > 0 ? AFTER : BRISK) / pace : (FALL * (i > 0 || performance.now() - this.#last < 4000 ? 0.7 : 1) * (isMine(beat[0]!.who) ? 1 : 0.75) + lane * 0.13) / pace
      // Other dice than those are there at once.
      const dice = beat.map((one): Falling => ({ ...one, id: ++this.#count, seconds: falls(one) ? fall : 0, lies: false }))
      for (const die of dice) {
        this.#lay(lane, die)
        if (falls(die)) heard?.(die)
      }
      changed()
      await this.#wait(Math.max(...dice.map((die) => die.seconds)))
      // In the place where each of them fell.
      this.#lanes[lane] = (this.#lanes[lane] ?? []).map((die) => (dice.some((d) => d.id === die.id) ? { ...die, lies: true, since: performance.now() } : die))
      this.#last = performance.now()
      changed()
      const special = beat.some((one) => (one.faces !== '' && (one.natural === 20 || one.natural === 1)) || one.kind === 'confirm')
      if (brisk && i === beats.length - 1) return
      if (brisk) await this.#wait(BETWEEN / pace)
      else await this.#wait((i < beats.length - 1 ? 0.6 : special ? 0.75 : 0.45) / pace)
    }
  }
  /** The die lies at once, and no other one follows. */
  skip(): void {
    this.#skipped = true
    for (const hurry of [...this.#hurry]) hurry()
  }
  clear(): void {
    clearTimeout(this.#clear)
    this.#wanted = false
    if (this.#lanes.length === 0) return
    this.#lanes = []
    this.#options.changed()
  }
  #wait(seconds: number): Promise<void> {
    if (this.#skipped) return Promise.resolve()
    return new Promise((resolve) => {
      const hurry = () => {
        clearTimeout(timer)
        this.#hurry.delete(hurry)
        resolve()
      }
      const timer = setTimeout(hurry, seconds * 1000)
      this.#hurry.add(hurry)
    })
  }
}
