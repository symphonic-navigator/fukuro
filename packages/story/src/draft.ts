// The working copy. Everything happens here first; a commit makes it the game.
import type { Asker, Reader } from './conditions.ts'
import type { StoryContent } from './content.ts'
import type { Host } from './host.ts'
import { indexOf, LogIndex, remember } from './log.ts'
import { copyOf, type Json } from './names.ts'
import type { Problem } from './problems.ts'
import type { Condition, HookUse } from './schema.ts'
import type { Game, StoryEvent, StoryState } from './state.ts'

export interface Engine<W> { content: StoryContent; host: Host<W>; /** Hears every condition that a hook asks. The validator needs to know them. */ asked?: ((use: HookUse, condition: Condition) => void) | undefined }

/** Asks a game without changing it. */
export const readerOf = <W>({ content, host }: Engine<W>, game: Game<W>, asker: Asker = {}): Reader<W> => ({ content, host, story: game.story, world: game.world, index: indexOf(game.story.log), asker })

/** The world hears how the story stands, if it wants to know. */
export const handed = <W>({ host, content }: Engine<W>, game: Game<W>): Game<W> => (host.hand ? { ...game, world: host.hand(game.world, game.story, content) } : game)

export class Draft<W> {
  readonly engine: Engine<W>
  readonly base: Game<W>
  /** May be changed in place, except for its log: use log(). */
  readonly story: StoryState
  world: W
  readonly events: StoryEvent[] = []
  readonly problems: Problem[] = []
  readonly #index: LogIndex
  /** Who of the party has brought this about, if the game has said so. They are "speaker" where nobody talks. */
  by: string | null = null
  /** Who set which state in this round of a commit. Two that disagree are worth a warning. */
  writes: Map<string, { value: string; source: string }> | null = null

  constructor(engine: Engine<W>, game: Game<W>) {
    this.engine = engine
    this.base = game
    const { log, ...rest } = game.story
    this.story = { ...copyOf(rest), log }
    this.world = game.world
    this.#index = new LogIndex(indexOf(log))
  }
  /** A draft that has come far already: everything since "base" counts as part of it. */
  static over<W>(engine: Engine<W>, base: Game<W>, now: Game<W>): Draft<W> {
    const draft = new Draft(engine, now)
    const since = now.story.log.slice(base.story.log.length)
    return Object.assign(draft, { base, events: since }) as Draft<W>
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
    return handed(this.engine, { story: { ...this.story, log }, world: this.world })
  }
}
