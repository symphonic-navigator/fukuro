// Somebody who plays the real game with two hands. A task says what they want, deed by deed; `player.do` does it and writes down what it cost.
import { Hands, TooFewFingers, type Control, type Done, type Frame, type Grip } from './model.ts'
import type { Page } from '../browser.ts'

/** `atOnce`: the next deed follows without a look at the screen. */
export interface Options { often?: boolean; calm?: boolean; atOnce?: boolean }
export interface Step extends Done { presses: number; holds: number; reaches: number; dropped: number; seconds: number }
export interface Task {
  /** What the player wants, in their words. */
  name: string
  /** The scene it happens in. */
  scene: string
  /** The name of a task that reaches the same with less strain. Then this way is a choice, not a need. */
  easier?: string
  run: (player: Player) => Promise<void>
}
interface Words { words: string; hold: string | null }

const LIGHT = `(() => { const it = document.querySelector('[data-pad-on], [data-lit]'); return (it?.getAttribute('aria-label') || [...(it?.querySelectorAll('kbd') ?? [])].reduce((text, sign) => text.replace(sign.textContent, ''), it?.textContent ?? '') || 'nothing').replace(/\\s+/g, ' ').trim().slice(0, 80) })()`

export class Player {
  readonly steps: Step[] = []
  readonly hands: Hands
  #page: Page
  #moments: Frame[] = []

  constructor(page: Page, grip: Partial<Grip>) {
    this.#page = page
    this.hands = new Hands((frame) => { this.#moments.push(frame) }, grip)
  }
  /** One thing the player wants. If it takes more than fingers can do, that is written down, and the task ends there. */
  async do(what: string, run: (hands: Hands) => void | Promise<void>, { atOnce = false, ...options }: Options = {}): Promise<void> {
    const { hands } = this
    const from = hands.now
    hands.effort = { presses: 0, holds: 0, uses: [], reaches: 0, dropped: 0 }
    let impossible: string | undefined
    try {
      await run(hands)
      await this.#play()
    } catch (error) {
      if (!(error instanceof TooFewFingers)) throw error
      impossible = error.message
    }
    const { uses, ...cost } = hands.effort
    this.steps.push({ what, uses, impossible, ...options, ...cost, seconds: hands.now - from })
    if (impossible !== undefined) throw new TooFewFingers(impossible)
    if (!atOnce) await this.look()
  }
  /** Time goes by. It counts for nobody. */
  async look(seconds = 0.25): Promise<void> {
    this.hands.wait(seconds)
    await this.#play()
  }
  /** Asks the game, such as `studio.tale.talk !== null`. */
  async ask<T>(script: string): Promise<T> {
    await this.#play()
    return this.#page.evaluate<T>(script)
  }
  /** Lets time go by until it is so. */
  async until(what: string, script: string, seconds = 8): Promise<void> {
    for (let t = 0; t < seconds; t += 0.1) {
      if (await this.ask<boolean>(`Boolean(${script})`)) return
      this.hands.wait(0.1)
      // What is being loaded does not know the clock of the hands.
      await this.#page.waitForTimeout(10)
    }
    throw new Error(`Waited ${seconds} s, but not yet: ${what}. ${await this.#where()}`)
  }
  /** The button has to say so now: what a test presses blindly, a player would not find. */
  async says(control: Control, words: RegExp, hold = false): Promise<void> {
    const it = (await this.deeds())[control]
    const said = hold ? it?.hold : it?.words
    if (typeof said !== 'string' || !words.test(said)) throw new Error(`${hold ? 'Held, ' : ''}${control} should say ${words}. ${await this.#where()}`)
  }
  deeds(): Promise<Partial<Record<Control, Words>>> {
    return this.ask(`Object.fromEntries(Object.entries(studio.deeds?.() ?? {}).map(([control, deed]) => [control, { words: deed.words, hold: deed.hold ? deed.hold.words : null }]))`)
  }
  /** What the light is on, in its own words. */
  light(): Promise<string> { return this.ask(LIGHT) }
  async #where(): Promise<string> {
    const [deeds, on] = [await this.deeds(), await this.light()]
    return `The buttons say: ${Object.entries(deeds).flatMap(([control, { words, hold }]) => [...(words ? [`${control} ${words}`] : []), ...(hold ? [`${control} held ${hold}`] : [])]).join(', ')}. The light is on: ${on}.`
  }
  where(): Promise<string> { return this.#where() }
  async #play(): Promise<void> {
    if (this.#moments.length === 0) return
    const moments = this.#moments
    this.#moments = []
    await this.#page.evaluate(`__hands.play(${JSON.stringify(moments)})`)
  }
}
