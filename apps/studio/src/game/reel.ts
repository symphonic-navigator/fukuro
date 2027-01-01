// Writes a fight down while it goes on, so that it can be looked at again: how everybody stood before each deed, what was seen of it, and what the rules said.
// It is not saved. After a saved game is loaded in the middle of a fight it holds what has happened since.
import type { Content, GameEvent, GameState } from '@fukuro/rules'
import type { ActorView, Cue } from '@fukuro/render'
import { cuesFor } from './cues.ts'
import { actorsOf } from './looks.ts'

/** One deed of a fight. */
export interface Beat {
  round: number
  /** Whose deed it was. Null: nobody's, such as a fire that burns. */
  who: string | null
  actors: ActorView[]
  steps: Cue[][]
  events: GameEvent[]
}
export interface Deed { before: GameState; after: GameState; events: GameEvent[]; who: string | null }
/** All that is known about a fight that is over. */
export interface Fight {
  beats: readonly Beat[]
  /** How everybody stands or lies there in the end. */
  last: readonly ActorView[]
  names: Readonly<Record<string, string>>
  /** Who has fought for the party, animals and summoned ones too. */
  party: readonly string[]
  /** Enemies who count more than others. */
  bosses: ReadonlySet<string>
  rounds: number
  /** It was written down from its first round on. */
  whole: boolean
}
/** What only the fight itself needs: who has the turn, large words, and what stops time. */
const ONLY_THEN: ReadonlySet<Cue['type']> = new Set<Cue['type']>(['focus', 'moment', 'fate'])
/** The steps of a deed as they are shown again. */
export const shownAgain = (steps: readonly Cue[][]): Cue[][] => steps.map((step) => step.filter((cue) => !ONLY_THEN.has(cue.type) && !(cue.type === 'text' && cue.tone === 'info'))).filter((step) => step.length > 0)
/** Nobody sees these, so nobody misses them. */
const SILENT: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>(['turn', 'round', 'initiative', 'spent', 'combat-ended', 'experience', 'level'])

export class Reel {
  #content: Content
  #beats: Beat[] = []
  #last: GameState | null = null
  #names: Record<string, string> = {}
  #party = new Set<string>()
  #bosses = new Set<string>()
  #whole = false
  constructor(content: Content) { this.#content = content }
  /** Another fight begins. */
  begin(): void {
    this.#beats = []
    this.#last = null
    this.#names = {}
    this.#party.clear()
    this.#bosses.clear()
    this.#whole = false
  }
  /** `goesOn`: the rest of the deed before it, which somebody was asked about in between. */
  add({ before, after, events, who }: Deed, goesOn = false): void {
    if (!before.encounter) return
    if (!this.#last) this.#whole = before.encounter.round <= 1
    this.#last = after
    for (const { creatures } of [before, after]) for (const [id, it] of Object.entries(creatures)) {
      this.#names[id] = it.name
      if (it.side === 'heroes' && before.encounter.positions[id]) this.#party.add(id)
      if (it.side !== 'heroes' && it.definition && this.#content.creature(it.definition).boss) this.#bosses.add(id)
    }
    if (events.every((e) => SILENT.has(e.type))) return
    const steps = shownAgain(cuesFor(events, after, this.#content))
    const beat = this.#beats.at(-1)
    if (goesOn && beat) return void (this.#beats[this.#beats.length - 1] = { ...beat, steps: [...beat.steps, ...steps], events: [...beat.events, ...events] })
    this.#beats.push({ round: before.encounter.round, who, actors: actorsOf(before, this.#content), steps, events })
  }
  /** Null: nothing has happened yet. */
  get fight(): Fight | null {
    const last = this.#last
    if (!last || this.#beats.length === 0) return null
    return { beats: [...this.#beats], last: actorsOf(last, this.#content), names: { ...this.#names }, party: [...this.#party], bosses: new Set(this.#bosses), rounds: last.encounter?.round ?? this.#beats.at(-1)!.round, whole: this.#whole }
  }
}
