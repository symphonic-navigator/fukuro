// The screen between two places: it stays until everybody has got their figure and the pictures come smoothly. Knows neither the page nor the stage, so tests can play it.

/** What lies over the picture. `share`: how much of what is being fetched has come, or null while nobody can say. `over`: it is fading away. */
export interface Loading { place: string | null; name: string | null; share: number | null; over: boolean }
/** Bytes since the page began: what has come, and what has been asked for. */
export interface Fetched { come: number; size: number }
export interface Outlook {
  /** Waits for the next picture of the browser. In a page in the background there are none, so it must not wait forever. */
  next(): Promise<void>
  /** Milliseconds. */
  now(): number
  /** How many pictures the table has drawn. Null: there is no table yet. */
  frames(): number | null
  /** This browser cannot draw, or has just lost its picture. Then nobody waits. */
  blind(): boolean
  /** How many figures there are, and for how many the file is still on its way. */
  figures(): { all: number; coming: number }
  fetched(): Fetched
  /** Whether portraits are still being taken. Nobody waits long for them. */
  posing(): boolean
  changed(): void
}

/** Three pictures in a row, each faster than this, and the page can be used. */
const SMOOTH = 100
/** The camera swings to its place meanwhile, and lamps and walls find theirs. */
const CALMS = 400
/** A slow machine never gets there. It has everything after this time. */
const PATIENCE = 2500
/** Nothing at all has come for so long: the line is dead. */
const DEAD = 20_000
/** A longer gap is the page itself being busy, or in the background. */
const BUSY = 1000
/** How long the screen takes to go away: `.arrival` in gui/arrival.css. */
export const FADES = 450

export class Arrival {
  now: Loading | null = null
  #look: Outlook
  /** Whoever covers anew takes the screen over from the one before. */
  #turn = 0
  constructor(look: Outlook) { this.#look = look }
  /** Nobody can do anything, and nobody would see it. */
  get holds(): boolean { return this.now !== null && !this.now.over }
  /** Puts the screen up. It resolves when everybody sees it: what comes next may keep the page busy. */
  async cover(name: string | null = null, place: string | null = null): Promise<void> {
    this.#turn++
    this.#show({ place, name, share: null, over: false })
    await this.#look.next()
    await this.#look.next()
  }
  /** Takes the screen away as soon as the place behind it is ready. False: some figures did not come. `alone`: a page lies over the place, so nobody waits for its figures. */
  async done(alone = false): Promise<boolean> {
    const turn = this.#turn
    const all = await this.settle((share) => { if (turn === this.#turn && this.holds && this.now!.share !== share) this.#show({ ...this.now!, share }) }, alone)
    if (turn === this.#turn) await this.drop()
    return all
  }
  /** Takes the screen away at once. */
  async drop(): Promise<void> {
    if (!this.holds) return
    const turn = ++this.#turn
    this.#show({ ...this.now!, over: true })
    const from = this.#look.now()
    while (this.#look.now() - from < FADES) await this.#look.next()
    if (turn === this.#turn) this.#show(null)
  }
  #show(now: Loading | null): void {
    this.now = now
    this.#look.changed()
  }
  /** Waits until everything that belongs into the picture is there and it runs smoothly. `heard` is told how much of it has come: it never goes back. */
  async settle(heard: (share: number | null) => void = () => {}, alone = false): Promise<boolean> {
    const look = this.#look
    const before = look.fetched().come
    let [share, smooth, moved, last]: [number | null, number, number, number] = [null, 0, look.now(), look.now()]
    let news = ''
    /** Everything is there since then, and the table has drawn so many pictures at that moment. */
    let ready: { at: number; frames: number } | null = null
    // Whoever calls this has only just changed what is to be seen.
    for (let turn = 0; ; turn++) {
      await look.next()
      const now = look.now()
      const gap = now - last
      last = now
      if (look.blind()) return true
      if (turn < 1) continue
      const [frames, { all, coming }, { come, size }] = [look.frames(), look.figures(), look.fetched()]
      if (frames === null) { moved = now; continue }
      if (coming > 0 && !alone) {
        ready = null
        const told = `${coming} ${come}`
        if (told !== news || gap > BUSY) [news, moved] = [told, now]
        if (now - moved > DEAD) return false
        const part = size > before ? (come - before) / (size - before) : all > 0 ? (all - coming) / all : 0
        share = Math.max(share ?? 0, Math.min(1, part))
        heard(share)
        continue
      }
      if (!ready) { ready = { at: now, frames }; smooth = 0; heard(null) }
      // Two pictures: with the first one everything goes to the graphics chip, and that is what takes long.
      if (frames < ready.frames + 2) { ready.at = now; continue }
      smooth = gap < SMOOTH && (alone || !look.posing()) ? smooth + 1 : 0
      if ((smooth >= 3 && now - ready.at > CALMS) || now - ready.at > PATIENCE) return true
    }
  }
}
