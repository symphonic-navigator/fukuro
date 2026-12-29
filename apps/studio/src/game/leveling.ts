// The page of the levels while it is open: which one is looked at, the player's own beside it, and what is taken in the end.
import { levelName, levelProblem, levelsIn, nextOption, sameLevel, type Choosing, type LevelChoice } from '@fukuro/crpg'

/** The player's own among the names of the levels. */
export const OWN = 'own'
export interface LevelingOptions {
  /** Asked each time: it depends on the game that is being played. */
  choosing: () => Choosing
  /** What the light is on at first. */
  start: LevelChoice
  changed: () => void
  /** Something cannot be done, and why. */
  say: (text: string) => void
  /** Null: the player has gone back. */
  done: (choice: LevelChoice | null) => void
}
export class Leveling {
  /** What is looked at. */
  choice: LevelChoice
  /** The player's own level is kept while they look at others. */
  own: LevelChoice | null
  #o: LevelingOptions
  constructor(options: LevelingOptions) {
    this.#o = options
    this.choice = options.start
    this.own = options.start.own ? options.start : null
  }
  get choosing(): Choosing { return this.#o.choosing() }
  get problem(): string | null { return levelProblem(this.choosing, this.choice) }
  /** The running game is played with exactly this. */
  get current(): boolean { const { taken } = this.choosing; return taken !== null && sameLevel(taken, this.choice) }
  /** Which level is looked at: its id, or OWN. */
  get at(): string { return this.choice.own ? OWN : this.choice.level }
  choiceOf(id: string): LevelChoice | null { return id === OWN ? this.own : levelsIn(this.choosing.content).some((it) => it.id === id) ? { level: id } : null }
  look(id: string): void {
    const next = this.choiceOf(id)
    if (!next) return this.#o.say('Change anything in a level, and it is your own.')
    if (sameLevel(next, this.choice)) return
    this.choice = next
    this.#o.changed()
  }
  /** The light of the keys or a controller is on a level: it is looked at. On anything else nothing happens. */
  lightOn(about: string): void { if (this.choiceOf(about)) this.look(about) }
  turn(setting: string, by: 1 | -1): void {
    const next = nextOption(this.choosing, this.choice, setting, by)
    if (next && 'problem' in next) this.#o.say(next.problem)
    else if (next) this.#put(next.choice)
  }
  undo(setting: string): void {
    if (this.choice.own?.[setting] === undefined) return
    const { [setting]: _, ...own } = this.choice.own
    this.#put({ level: this.choice.level, ...(Object.keys(own).length > 0 ? { own } : {}) })
  }
  undoAll(): void { if (this.choice.own) this.#put({ level: this.choice.level }) }
  #put(choice: LevelChoice): void {
    this.choice = choice
    // With everything back as it was there is no level of one's own any more.
    this.own = choice.own ? choice : null
    this.#o.changed()
  }
  get name(): string { return levelName(this.choosing.content, this.choice) }
  take(): void {
    if (this.current) return this.leave()
    if (this.problem !== null) return this.#o.say(this.problem)
    this.#o.done(this.choice)
  }
  leave(): void { this.#o.done(null) }
}
