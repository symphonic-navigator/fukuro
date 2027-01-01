// Reads the lines of a conversation aloud, one after the other. A line without a recording takes as long as reading it.
import { lineFile } from '@fukuro/assets-heroes'

export interface Line { /** Permanent ID of the text. */ id: string; /** The creature that says it, null for the narrator. */ who: string | null; text: string; /** Silence before it when it follows another line, in seconds. */ pause?: number; /** Creature → the movement it does as soon as this is said. */ gestures?: Record<string, string> }
export interface TellerOptions {
  /** Plays a recording and calls `done` at its end, with true if another voice has cut it off. Gives back how to stop it, or null when nothing can be heard. */
  play(file: string, done: (cut?: boolean) => void, who: string | null, text: string): (() => void) | null
  /** Calls `done` after some seconds. Gives back how to forget it. */
  wait(seconds: number, done: () => void): () => void
  /** The voice of the hero in which somebody speaks, null for whoever has only one. */
  voice?(who: string | null): string | null
  /** Who speaks right now, so that they can move. */
  speaking(who: string | null): void
  /** Somebody does a movement once. */
  gesture(who: string, movement: string): void
  /** What is being said, for whoever shows it as text. Null: it is over. */
  line?(line: Line | null): void
  /** Something larger stands on the screen. Lines wait until it is gone. */
  covered?(): boolean
  /** How long a line without a recording takes at least, in seconds. */
  least?: number
}
const LETTERS_A_SECOND = 15
/** Between two lines, in seconds. */
const BREATH = 0.35
/** How often a waiting line looks whether it is its turn, in seconds. */
const LOOK = 0.2

export class Teller {
  #o: TellerOptions
  #stop: (() => void) | null = null
  #left: Line[] = []
  /** What is being said, after the lines it belongs to: a line with a pause before it makes no sense without the one before. */
  #begun: Line[] = []
  #over: (() => void) | null = null
  constructor(options: TellerOptions) { this.#o = options }
  /** Begins with these, and says when the last of them is said, or cut off. */
  telling(lines: Line[]): Promise<void> {
    this.tell(lines)
    return this.#stop ? new Promise((resolve) => { this.#over = resolve }) : Promise.resolve()
  }
  #rest(): void {
    const over = this.#over
    this.#over = null
    over?.()
  }
  /** Begins with new lines, whatever is still being said. */
  tell(lines: Line[]): void {
    this.hush()
    this.#left = [...lines]
    this.#next()
  }
  /** Begins with this one if it can be heard. Whoever says it has decided so already, and what follows can wait for it. */
  begin(line: Line): boolean {
    if (lineFile(line.id, this.#o.voice?.(line.who)) === null) return false
    this.tell([line])
    return true
  }
  /** Says these too, after everything that waits already. */
  add(lines: Line[]): void {
    this.#left.push(...lines)
    if (!this.#stop) this.#next()
  }
  /** Forgets what waits from everybody else. Who is speaking may finish. */
  only(here: (who: string | null) => boolean): void { this.#left = this.#left.filter(({ who }) => here(who)) }
  /** Falls silent. Gives back what nobody has heard to its end, so that it can be said later. */
  hush(): Line[] {
    const unheard = [...this.#begun, ...this.#left]
    this.#begun = []
    this.#left = []
    this.#stop?.()
    this.#stop = null
    this.#o.speaking(null)
    this.#o.line?.(null)
    this.#rest()
    return unheard
  }
  #next(): void {
    if (this.#left.length > 0 && this.#o.covered?.()) return void (this.#stop = this.#o.wait(LOOK, () => this.#next()))
    const line = this.#left.shift()
    this.#stop = null
    this.#o.speaking(line?.who ?? null)
    if (!line) return
    this.#begun = line.pause ? [...this.#begun, line] : [line]
    this.#o.line?.(line)
    for (const [who, movement] of Object.entries(line.gestures ?? {})) this.#o.gesture(who, movement)
    let over = false
    const done = () => {
      if (over) return
      over = true
      if (!this.#left[0]?.pause) this.#begun = []
      this.#o.speaking(null)
      this.#o.line?.(null)
      this.#stop = this.#left.length > 0 ? this.#o.wait(this.#left[0]!.pause ?? BREATH, () => this.#next()) : null
      if (!this.#stop) this.#rest()
    }
    const read = () => this.#o.wait(Math.max(this.#o.least ?? 0, line.text.length / LETTERS_A_SECOND), done)
    // Who is cut off by a shout falls silent, and what they wanted to say can still be read.
    const ends = (cut = false) => {
      if (!cut || over) return done()
      this.#o.speaking(null)
      this.#stop = read()
    }
    const file = lineFile(line.id, this.#o.voice?.(line.who))
    const stop = (file === null ? null : this.#o.play(file, ends, line.who, line.text)) ?? read()
    if (!over) this.#stop = () => { over = true; stop() }
  }
}
