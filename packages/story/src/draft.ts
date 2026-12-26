// The working copy. Everything happens here first; a commit makes it the game.
import type { Asker, Reader } from './conditions.ts'
import type { StoryContent } from './content.ts'
import type { Host } from './host.ts'
import { indexOf, LogIndex, remember } from './log.ts'
import type { Json } from './names.ts'
import type { Problem } from './problems.ts'
import type { Game, StoryEvent, StoryState } from './state.ts'

export interface Engine<W> { content: StoryContent; host: Host<W> }

export class Draft<W> {
  readonly engine: Engine<W>
  readonly base: Game<W>
  /** May be changed in place, except for its log: use log(). */
  readonly story: StoryState
  world: W
  readonly events: StoryEvent[] = []
  readonly problems: Problem[] = []
  readonly #index: LogIndex
  /** Who set which state in this round of a commit. Two that disagree are worth a warning. */
  writes: Map<string, { value: string; source: string }> | null = null

  constructor(engine: Engine<W>, game: Game<W>) {
    this.engine = engine
    this.base = game
    const { log, ...rest } = game.story
    this.story = { ...structuredClone(rest), log }
    this.world = game.world
    this.#index = new LogIndex(indexOf(log))
  }
  get content(): StoryContent {
    return this.engine.content
  }
  get host(): Host<W> {
    return this.engine.host
  }
  reader(asker: Asker = {}): Reader<W> {
    return { content: this.content, host: this.host, story: this.story, world: this.world, index: this.#index, asker }
  }
  log(type: string, fields: Record<string, Json>): StoryEvent {
    const event: StoryEvent = { ...fields, n: this.base.story.log.length + this.events.length + 1, at: this.host.clock(this.world), type }
    this.events.push(event)
    this.#index.add(event)
    return event
  }
  problem(code: string, message: string, id?: string, severity: Problem['severity'] = 'error'): void {
    this.problems.push({ code, severity, message, ...(id === undefined ? {} : { id }) })
  }
  /** The result as a value of its own. The draft must not be used after this. */
  finish(): Game<W> {
    const log = this.events.length === 0 ? this.base.story.log : [...this.base.story.log, ...this.events]
    if (this.events.length > 0) remember(log, this.#index)
    return { story: { ...this.story, log }, world: this.world }
  }
}
