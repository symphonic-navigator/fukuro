// One running fight: commands go in, the film plays, the log grows. Knows nothing about React.
import {
  answer, currentActor, execute, loadGame, openQuestion, saveGame,
  type AnyCommand, type Content, type GameEvent, type GameState, type Question, type Result,
} from '@fukuro/rules'
import { packed, PortraitSchema, readPictures, type Pictures, type Portrait } from '@fukuro/portraits'
import { BarSchema, chooseCommand, decide, describeAll, SceneSchema, throwsOf, type Bar, type LogLine, type Scene, type Throw } from '@fukuro/crpg'
import type { ActorView, Cue } from '@fukuro/render'
import { z } from 'zod'
import { cuesFor } from './cues.ts'
import { actorsOf } from './looks.ts'

/** The part of the stage a fight needs; tests use a silent one. */
export interface Screen {
  setActors(views: ActorView[]): void
  play(steps: Cue[][]): Promise<void>
  /** Shows dice before what they decide. Without it, nobody waits for dice. */
  roll?(throws: Throw[]): Promise<void>
  skip(): void
}
export interface Snapshot {
  state: GameState
  /** How things stand on the screen: during a question the half-done action counts. */
  shown: GameState
  log: LogLine[]
  question: Question | null
  /** Nobody can give orders: something plays, or the AI thinks. */
  busy: boolean
  notice: string | null
}
const LONGEST = 5000

export interface Beginning { scene: Scene; ids: Record<string, string>; state: GameState; events?: GameEvent[]; log?: LogLine[]; bars?: Record<string, Bar>; portraits?: Record<string, Portrait> }

export class Session {
  readonly scene: Scene
  /** Entry of the scene → creature. */
  readonly ids: Record<string, string>
  readonly content: Content
  /** Skill bars the player has changed, by creature. They are saved with the fight. */
  bars: Record<string, Bar>
  /** Portraits by creature. They are saved with the fight. */
  portraits: Record<string, Portrait>
  #screen: Screen
  #now: Snapshot
  #listeners = new Set<() => void>()
  /** Events of the open command that have been shown already: after an answer it runs again from its beginning. */
  #told = 0
  /** Standing answers given during a command. They count for the rules from the next one on. */
  #standing: { creature: string; kind: string; choice: string }[] = []
  #closed = false
  #lineId = 0

  constructor(content: Content, screen: Screen, { scene, ids, state, events = [], log = [], bars = {}, portraits = {} }: Beginning) {
    this.bars = bars
    this.portraits = portraits
    this.ids = ids
    this.scene = scene
    this.content = content
    this.#screen = screen
    this.#lineId = log.length
    this.#now = { state, shown: state, log, question: null, busy: false, notice: null }
    this.#screen.setActors(actorsOf(state, content))
    this.#say(events, state)
  }
  /** Lets the first creature act, or puts the open question of a loaded game. */
  start(): Promise<void> {
    const open = openQuestion(this.#now.state, this.content)
    if (!open) return this.#go()
    this.#told = open.events.length
    this.#screen.setActors(actorsOf(open.preview, this.content))
    this.#set({ shown: open.preview })
    return this.#asked(open).then(() => this.#go())
  }
  get snapshot(): Snapshot { return this.#now }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  #set(part: Partial<Snapshot>): void {
    this.#now = { ...this.#now, ...part }
    for (const listener of this.#listeners) listener()
  }
  /** A story puts the world in its place: between the fights, or at the beginning of one. */
  put(state: GameState, events: GameEvent[] = []): void {
    this.#told = 0
    this.#standing = []
    this.#set({ state, shown: state, question: null, busy: false, notice: null })
    this.#say(events, state)
  }
  close(): void {
    this.#closed = true
    this.#screen.skip()
  }

  /** An order for the creature whose turn it is. */
  async order(command: AnyCommand): Promise<void> {
    if (this.#now.busy || this.#now.question) return
    await this.#take(execute(this.#now.state, command, this.content))
    await this.#go()
  }
  async reply(choice: string, always = false): Promise<void> {
    const { question } = this.#now
    if (!question || this.#now.busy) return
    if (always) this.#standing.push({ creature: question.decider, kind: question.kind, choice })
    this.#set({ question: null })
    await this.#take(answer(this.#now.state, choice, this.content))
    await this.#go()
  }
  setController(id: string, controller: 'player' | 'ai'): void {
    this.#change((state) => { state.creatures[id]!.controller = controller })
    void this.#go()
  }
  /** A standing answer, or none: ask me. */
  setPolicy(id: string, kind: string, choice: string | null): void {
    // An open command has to run again under the same rules.
    if (this.#now.state.pending && choice !== null) return void this.#standing.push({ creature: id, kind, choice })
    this.#change((state) => {
      if (choice === null) delete state.creatures[id]!.policies[kind]
      else state.creatures[id]!.policies[kind] = choice
    })
  }
  #change(edit: (state: GameState) => void): void {
    const state = structuredClone(this.#now.state)
    edit(state)
    const shown = this.#now.shown === this.#now.state ? state : structuredClone(this.#now.shown)
    if (shown !== state) edit(shown)
    this.#set({ state, shown })
  }
  setPortrait(id: string, portrait: Portrait | null): void {
    const { [id]: _old, ...rest } = this.portraits
    this.portraits = portrait ? { ...rest, [id]: portrait } : rest
    this.#set({})
  }
  /** Ends the show of this action: no more dice, no more film. The log still tells everything. */
  skip(): void {
    this.#skipped = true
    this.#screen.skip()
  }
  #skipped = false
  dismiss(): void { this.#set({ notice: null }) }

  #say(events: GameEvent[], state: GameState): void {
    const lines = describeAll(events, state, this.content).map((line) => ({ ...line, seq: this.#lineId++ }))
    if (lines.length > 0) this.#set({ log: [...this.#now.log, ...lines].slice(-LONGEST) })
  }
  /** Cuts what happened into pieces, each beginning with its dice. */
  #scenes(events: GameEvent[], after: GameState): { throws: Throw[]; events: GameEvent[] }[] {
    const scenes: { throws: Throw[]; events: GameEvent[] }[] = [{ throws: [], events: [] }]
    for (const event of events) {
      const throws = this.#screen.roll ? throwsOf(event, after, this.content) : []
      if (throws.length > 0) scenes.push({ throws, events: [event] })
      else scenes.at(-1)!.events.push(event)
    }
    return scenes
  }
  /** Shows a result; questions for the AI are answered on the way. */
  async #take(result: Result): Promise<void> {
    if (result.status === 'rejected') return this.#set({ notice: `Not possible: ${result.reason}.`, busy: false })
    const after = result.status === 'question' ? result.preview : result.state
    const fresh = result.events.slice(this.#told)
    this.#told = result.status === 'question' ? result.events.length : 0
    this.#set({ state: result.state, busy: true, notice: null })
    this.#skipped = false
    // Neither the log nor a figure may give a result away before its die lies.
    for (const { throws, events } of this.#scenes(fresh, after)) {
      if (throws.length > 0 && !this.#skipped) await this.#screen.roll!(throws)
      if (this.#closed) return
      this.#say(events, after)
      if (!this.#skipped) await this.#screen.play(cuesFor(events, after, this.content))
      if (this.#closed) return
    }
    this.#screen.setActors(actorsOf(after, this.content))
    // Someone may have changed hands meanwhile, so the newest state counts.
    this.#set({ shown: result.status === 'question' ? after : this.#now.state, busy: false })
    if (result.status === 'question') return this.#asked(result)
    const standing = this.#standing.splice(0)
    if (standing.length > 0) this.#change((state) => { for (const s of standing) if (state.creatures[s.creature]) state.creatures[s.creature]!.policies[s.kind] = s.choice })
  }
  async #asked({ question, preview }: { question: Question; preview: GameState }): Promise<void> {
    const standing = this.#standing.find((s) => s.creature === question.decider && s.kind === question.kind && question.options.some((o) => o.id === s.choice))
    const choice = standing?.choice ?? (preview.creatures[question.decider]?.controller === 'ai' ? decide(question, preview, this.content) : null)
    if (choice !== null) return this.#take(answer(this.#now.state, choice, this.content))
    this.#set({ question })
  }
  /** Plays all turns of the AI until a player has to say something. */
  async #go(): Promise<void> {
    if (this.#now.busy) return
    for (;;) {
      const { state, question } = this.#now
      const actor = state.encounter && state.encounter.winner === null ? currentActor(state.encounter) : null
      if (this.#closed || question || this.#now.busy || !actor || state.creatures[actor]!.controller !== 'ai') return
      const before = state
      await this.#take(execute(state, chooseCommand(state, actor, this.content), this.content))
      // A rejected order would come again and again.
      if (this.#now.state === before) return void (await this.#take(execute(before, { type: 'end-turn', actor }, this.content)))
    }
  }

  // ---- saving ----

  /** With `find`, the pictures of the portraits are written along, so the text is complete by itself. */
  save(find: (id: string) => string | undefined = () => undefined, more: Record<string, unknown> = {}): string {
    const pictures = packed([...Object.values(this.portraits), ...this.scene.creatures.flatMap((c) => (c.portrait ? [c.portrait] : []))], find)
    return JSON.stringify({ format: 'fukuro-studio-save', scene: this.scene, ids: this.ids, bars: this.bars, portraits: this.portraits, pictures, log: this.#now.log.slice(-300), game: JSON.parse(saveGame(this.#now.state)), ...more })
  }
}

export type LoadedSession = ({ ok: true; notes: string[]; pictures: Pictures; /** What a story has saved along. */ tale?: unknown } & Beginning) | { ok: false; problems: string[] }
export function readSave(text: string, content: Content): LoadedSession {
  let raw: { format?: unknown; scene?: unknown; ids?: unknown; log?: unknown; bars?: unknown; portraits?: unknown; pictures?: unknown; game?: unknown; tale?: unknown }
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, problems: ['This is not a saved game.'] }
  }
  if (raw?.format !== 'fukuro-studio-save') return { ok: false, problems: ['This is not a saved game.'] }
  const scene = SceneSchema.safeParse(raw.scene)
  if (!scene.success) return { ok: false, problems: ['The scene inside this save cannot be read.'] }
  const known = z.record(z.string(), z.string()).safeParse(raw.ids ?? {})
  const bars = z.record(z.string(), BarSchema).safeParse(raw.bars ?? {})
  const portraits = z.record(z.string(), PortraitSchema).safeParse(raw.portraits ?? {})
  const game = loadGame(JSON.stringify(raw.game), content)
  if (!game.ok) return game
  return { ok: true, scene: scene.data, ids: known.data ?? {}, bars: bars.data ?? {}, portraits: portraits.data ?? {}, pictures: readPictures(raw.pictures), state: game.state, log: Array.isArray(raw.log) ? (raw.log as LogLine[]) : [], notes: game.notes, tale: raw.tale }
}
