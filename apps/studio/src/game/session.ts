// One running fight: commands go in, the film plays, the log grows. Knows nothing about React.
import {
  answer, currentActor, execute, keepSettings, loadGame, look, openQuestion, saveGame, setReaction, together,
  type AnyCommand, type Content, type GameEvent, type GameState, type Question, type ReactionSetting, type Result,
} from '@fukuro/rules'
import { LikenessSchema, packed, readPictures, type Likeness, type Pictures } from '@fukuro/portraits'
import { brainHere, decide, DIFFICULTIES, goingOn, makingUp, newMinds, ponder, thinking, type Brain, type Difficulty, type Intention, type Minds, type Said, type Thought } from '@fukuro/mind'
import { describeAll, describeSaid, findsOf, handOver, onTheWay, readBars, readMinds, readSpellLists, refit, runUp, SceneSchema, steeredBy, tableOf, fallTogether, wentWell, tells, throwsOf, type SceneTable, type HeroBars, type SpellList, type LiveFight, type LogLine, type Scene, type Throw } from '@fukuro/crpg'
import type { ThingPicture } from '@fukuro/game'
import type { ActorView, Aim, Cue } from '@fukuro/render'
import { z } from 'zod'
import { cuesFor } from './cues.ts'
import { arriving, rushAfter, stageRush, type Rush } from './rush.ts'
import { actorsOf } from './looks.ts'
import { Messages, type MessageKind } from './messages.ts'
import { Reel } from './reel.ts'
import { lift, NO_GAME, stamp, type PlayedGame } from './save-steps.ts'
import type { Composer } from './minds.ts'
import { Score } from './score.ts'

/** The same game with another wish for the next roll, or without one. */
export function withArranged(state: GameState, arranged: GameState['arranged']): GameState {
  const { arranged: _, ...rest } = state
  return arranged ? { ...rest, arranged } : rest
}

/** The part of the stage a fight needs; tests use a silent one. */
export interface Screen {
  setActors(views: ActorView[]): void
  play(steps: Cue[][]): Promise<void>
  /** Shows dice before what they decide: one list for each deed that happens now. Without it, nobody waits for dice. */
  roll?(...lanes: Throw[][]): Promise<void>
  /** Lets dice fall while something else is seen, and nobody waits to read them: how many seconds they take, and when they lie. */
  along?(...lanes: Throw[][]): { seconds: number; done: Promise<void> }
  /** Shows throws that decide nothing, such as damage, and holds nothing up. */
  tell?(...lanes: Throw[][]): void
  /** Somebody aims at somebody, and the die for it is about to fall: whoever watches may look there already. */
  aim?(aim: Aim): void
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
const TONES: Partial<Record<MessageKind, LogLine['tone']>> = { quest: 'turn', done: 'good', level: 'good', healed: 'good', rested: 'good', injury: 'bad', bad: 'bad' }
interface Film { events: GameEvent[]; after: GameState; who: string | null }
const actingIn = ({ encounter }: GameState): string | null => (encounter && encounter.winner === null ? currentActor(encounter) : null)

/** Who takes which part in the running fight. `led`: the player has given them an order. `fought`: the round in which they last shot, struck or cast. */
const PartSchema = z.object({ led: z.array(z.string()), fought: z.record(z.string(), z.number()) })
type Part = z.infer<typeof PartSchema>
const nobodyYet = (): Part => ({ led: [], fought: {} })
export interface Beginning { scene: Scene; ids: Record<string, string>; state: GameState; events?: GameEvent[]; log?: LogLine[]; bars?: Record<string, HeroBars>; spellLists?: SpellList[]; loreRead?: Record<string, number>; portraits?: Record<string, Likeness>; /** What those think whom nobody leads, from a saved fight. */ minds?: Minds | null; /** Who has done what in it. */ part?: Part; /** Where they think: in a worker, or here. */ brain?: Brain; /** Where the score is worked out, if not here and at once. */ composer?: Composer }

/** A piece of the film: the dice that fall before it, and what is told beside it. */
interface Take { throws: Throw[]; told: Throw[]; events: GameEvent[] }
export class Session {
  readonly scene: Scene
  /** Entry of the scene → creature. */
  readonly ids: Record<string, string>
  readonly content: Content
  /** The action bars the player has changed, by creature. They are saved with the fight. */
  bars: Record<string, HeroBars>
  /** Which spells everybody prepares, by names the player gave. Saved with the game. */
  spellLists: SpellList[]
  /** How far the player has read about whom, in steps of what the party knows. What is known beyond that is new. Saved with the game. */
  loreRead: Readonly<Record<string, number>>
  /** Portraits by creature. They are saved with the fight. */
  portraits: Record<string, Likeness>
  #screen: Screen
  #now: Snapshot
  #listeners = new Set<() => void>()
  /** Events of the open command that have been shown already: after an answer it runs again from its beginning. */
  #told = 0
  /** Standing answers given during a command. They count for the rules from the next one on. */
  #standing: { creature: string; kind: string; choice: string }[] = []
  #closed = false
  #lineId = 0
  /** The turn that is being written down, if any. While it is, the snapshot shows how things would stand then. */
  readonly score: Score
  /** The world around the fight: what happens there at the end of a round. */
  around: ((state: GameState) => AnyCommand[]) | null = null
  /** The running world this fight belongs to. Only with it the minds know of places, phases and scripts. */
  live: () => LiveFight | null = () => null
  /** The player reads a page or holds a wheel open: what has begun ends, and nobody begins anything new by themselves. Whoever closes it calls goOn(). */
  holds: () => boolean = () => false
  /** Heroes who are cut off from the fight run there by themselves, until the player has given them an order in it. */
  runs = true
  #part: Part
  /** What everybody thinks whom nobody leads. Null: there is no fight, or they still have to make up their minds. */
  #minds: Minds | null
  #table: SceneTable
  /** What somebody had in mind before they thought better of it, until they act. */
  dropped: Record<string, Intention> = {}
  /** What the player is told on the screen, whoever says it. */
  readonly messages = new Messages(() => this.#tell())
  /** The fight so far, for whoever wants to see it again. */
  readonly reel: Reel
  readonly #brain: Brain
  /** They are making up their minds right now, about this state. */
  #making: { state: GameState; minds: Promise<Minds | null> } | null = null
  /** Somebody thinks about their next deed, and nobody has to ask twice. */
  #thinking = false
  /** The last thought of the mind that acts now, for whoever wants to know why. */
  thought: Thought | null = null
  /** Goes around every piece of work of the rules, so that a hang or an error can be traced to it. `think`: the AI chooses. */
  watch: <T>(command: { type: string; actor?: string }, work: () => T) => T = (_, work) => work()
  /** Waits for the end of an action that asks the player something. */
  #finished: ((events: GameEvent[]) => void) | null = null

  constructor(content: Content, screen: Screen, { scene, ids, state, events = [], log = [], bars = {}, spellLists = [], loreRead = {}, portraits = {}, minds = null, part = nobodyYet(), brain = brainHere(content), composer }: Beginning) {
    // What it does on this thread can be traced as well.
    this.#brain = { muse: (seen) => this.watch({ type: 'think', actor: seen.me }, () => brain.muse(seen)) }
    this.reel = new Reel(content)
    this.#minds = minds
    this.#part = part
    this.#table = tableOf(scene, ids, content, DIFFICULTIES.normal, () => this.live())
    this.bars = bars
    this.spellLists = spellLists
    this.loreRead = loreRead
    this.portraits = portraits
    this.ids = ids
    this.scene = scene
    this.content = content
    this.#screen = screen
    this.#lineId = (log.at(-1)?.seq ?? -1) + 1
    this.#now = { state, shown: state, log, question: null, busy: false, notice: null }
    this.#screen.setActors(actorsOf(state, content))
    this.score = new Score(this, () => {
      const { shown } = this.snapshot
      if (!this.#now.busy) this.#screen.setActors(actorsOf(shown, this.content))
      this.#tell()
    }, composer)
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
  get snapshot(): Snapshot { return this.score?.view(this.#now) ?? this.#now }
  /** How things really stand, whatever is being planned. */
  get real(): Snapshot { return this.#now }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  #set(part: Partial<Snapshot>): void {
    this.#now = { ...this.#now, ...part }
    this.#tell()
  }
  /** A story puts the world in its place: between the fights, or at the beginning of one. */
  put(state: GameState, events: GameEvent[] = []): void {
    this.score.stop()
    this.#told = 0
    this.#standing = []
    this.#minds = null
    this.#part = nobodyYet()
    this.dropped = {}
    this.#making = null
    this.thought = null
    // What has happened in a fight can still be looked at after it, until the next one begins.
    if (state.encounter && state.encounter.winner === null) this.reel.begin()
    this.#set({ state, shown: state, question: null, busy: false, notice: null })
    this.score.close()
    this.#say(events, state)
  }
  /** Nobody acts while the player sees how the fight begins. */
  hold(on: boolean): void { this.#set({ busy: on }) }
  /** The story has changed something in the middle of a fight, such as the bag. Everything else goes on. */
  adopt(state: GameState): void {
    this.#set({ state, shown: state })
    // Whoever has changed sides shows it at once.
    if (!this.#now.busy) this.redraw()
  }
  /** What the next roll of the party shows, for whoever tries out a game. Null: the dice decide again. Says why not. */
  arrange(natural: number | null, keep = false): string | null {
    // An open question runs its command again from the beginning, so its dice have to stay.
    if (this.#now.busy || this.#now.question || this.#now.state.pending) return 'Not while something else happens.'
    this.adopt(withArranged(this.#now.state, natural === null ? undefined : { natural, side: 'heroes', keep }))
    return null
  }
  /** Something has happened outside of a fight. */
  record(events: GameEvent[], state: GameState): void { this.#say(events, state) }
  /** Lines for the log that do not come from the rules. */
  write(...lines: Omit<LogLine, 'seq'>[]): void {
    if (lines.length > 0) this.#set({ log: [...this.#now.log, ...lines.map((line) => ({ ...line, seq: this.#lineId++ }))].slice(-LONGEST) })
  }
  /** Something has happened: the player sees it, and finds it in the log later. */
  announce(kind: MessageKind, title: string, text: string, pictures: readonly ThingPicture[] = []): void {
    if (this.messages.add(kind, title, text, pictures)) this.write({ tone: TONES[kind] ?? 'plain', kind: 'message', text: title ? `${title}: ${text}` : text, details: [] })
  }
  /** Words that nobody in the rules has said. */
  narrate(lines: { who: string | null; text: string }[]): void {
    const { state } = this.#now
    this.write(...lines.map(({ who, text }) => ({ tone: 'plain' as const, text: who === null ? text : `${state.creatures[who]?.name ?? 'Somebody'}: “${text}”`, details: [] })))
  }
  #tell(): void { for (const listener of this.#listeners) listener() }
  /** The screen has been made anew and knows nobody. */
  redraw(): void { this.#screen.setActors(actorsOf(this.snapshot.shown, this.content)) }
  #execute(state: GameState, command: AnyCommand): Result { return this.watch(command, () => execute(state, command, this.content)) }
  #answer(state: GameState, choice: string): Result { return this.watch({ type: `answer ${choice}` }, () => answer(state, choice, this.content)) }
  close(): void {
    this.#closed = true
    this.score.stop()
    this.#screen.skip()
  }

  /** An order for the creature whose turn it is. */
  async order(command: AnyCommand): Promise<void> {
    if (this.#now.busy || this.#now.question) return
    if (this.score.open) return this.score.write(command)
    const { state } = this.#now
    const result = this.#execute(state, command)
    // Looking at another hero is no order.
    if (result.status !== 'rejected' && command.type !== 'switch' && state.encounter) this.#lead(currentActor(state.encounter))
    await this.#take(result)
    await this.#go()
  }
  async reply(choice: string, always = false): Promise<void> {
    const { question } = this.#now
    if (!question || this.#now.busy) return
    if (always) this.#standing.push({ creature: question.decider, kind: question.kind, choice })
    this.#set({ question: null })
    await this.#take(this.#answer(this.#now.state, choice))
    await this.#go()
  }
  setController(id: string, controller: 'player' | 'ai'): void {
    // An open question belongs to whoever it was put to.
    this.#change((state) => { keepSettings(state); state.creatures[id]!.controller = controller })
    void this.#go()
  }
  /** What a reaction is set to from now on, for a hero or with null for everybody. Without `part` a hero is like everybody again. */
  setReaction(who: string | null, id: string, part: ReactionSetting | null): void { this.#change((state) => setReaction(state, this.content, who, id, part)) }
  /** A standing answer to another kind of question, or none: ask me. */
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
  setPortrait(id: string, portrait: Likeness | null): void {
    const { [id]: _old, ...rest } = this.portraits
    this.portraits = portrait ? { ...rest, [id]: portrait } : rest
    this.#set({})
  }
  /** Ends the show of this action: no more dice, no more film. The log still tells everything. */
  skip(): void {
    this.#skipped = true
    if (this.#rush) this.#rush = { ...this.#rush, slow: false }
    this.#screen.skip()
  }
  #skipped = false
  /** Somebody charges, and has not got there yet. A question may come in between. */
  #rush: Rush | null = null
  /** The player leads the heroes who are far away, or lets them run. */
  setRuns(on: boolean): void {
    this.runs = on
    // Whoever lets them run means those they have led as well.
    if (on) this.#part = { ...this.#part, led: [] }
    this.#set({})
    void this.#go()
  }
  /** Whoever has had an order in this fight is led by the player from then on. */
  #lead(who: string | null): void {
    if (who !== null && !this.#part.led.includes(who) && steeredBy(this.#now.state, this.content, who) === 'player') this.#part = { ...this.#part, led: [...this.#part.led, who] }
  }
  /** Is this hero cut off from the fight, so that they run there without an order? */
  runsThere(state: GameState, who: string): boolean {
    const { led, fought } = this.#part
    if (!this.runs || !this.around || !state.encounter || led.includes(who)) return false
    const { round } = state.encounter
    return onTheWay(state, who, this.content, Object.keys(fought).filter((id) => fought[id]! >= round - 1))
  }

  #say(events: GameEvent[], state: GameState): void {
    const lines = describeAll(events, state, this.content).map((line) => ({ ...line, seq: this.#lineId++ }))
    if (lines.length > 0) this.#set({ log: [...this.#now.log, ...lines].slice(-LONGEST) })
    if (state.encounter) for (const e of events) {
      const who = e.type === 'attack' ? e.attacker : e.type === 'cast' ? e.caster : e.type === 'used' ? e.actor : null
      if (who !== null) this.#part = { ...this.#part, fought: { ...this.#part.fought, [who]: state.encounter.round } }
    }
    // Help that has run out without a word is missed when it is needed. The log has said it already.
    for (const e of events) {
      // Whoever plays looks at the ground before the heroes, not at the log.
      if (e.type === 'found' && state.creatures[e.who]?.side === 'heroes') {
        const trap = state.zones[e.secret]?.trap !== undefined
        this.messages.add(trap ? 'danger' : 'found', e.check ? `${state.creatures[e.who]!.name} notices${trap ? ' a trap' : ''}` : 'Discovered', e.name, [], state.secrets[e.secret]?.text ?? '')
      }
      if (e.type !== 'removed' || e.reason !== 'over' || state.creatures[e.target]?.side !== 'heroes' || this.content.feature(e.feature).kind !== 'spell-effect') continue
      this.messages.add('ended', 'No longer at work', `${this.content.feature(e.feature).name} (${state.creatures[e.target]!.name})`)
    }
  }
  /** Cuts what happened into pieces, each beginning with its dice. */
  #scenes(events: GameEvent[], after: GameState): Take[] {
    const scenes: Take[] = [{ throws: [], told: [], events: [] }]
    for (const event of events) {
      const throws = this.#screen.roll ? throwsOf(event, after, this.content) : []
      // Only what decides something is waited for. How much it does is told once it has happened.
      if (throws.some((t) => !tells(t))) scenes.push({ throws: throws.filter((t) => !tells(t)), told: throws.filter(tells), events: [event] })
      else {
        scenes.at(-1)!.events.push(event)
        scenes.at(-1)!.told.push(...throws, ...(this.#screen.roll ? findsOf(event, this.content) : []))
      }
    }
    return scenes.map((scene) => ({ ...scene, ...fallTogether(scene.throws, scene.told) }))
  }
  /** Shows what happened. Several films run together: their dice fall at the same time, and so do their blows. */
  async #show(films: Film[], goesOn = false, asks = false): Promise<void> {
    let before = this.#now.shown
    for (const { events, after, who } of films) {
      this.reel.add({ before, after, events, who }, goesOn)
      before = after
    }
    const cut = films.map(({ events, after }) => {
      const scenes = this.#scenes(events, after).map((scene) => ({ ...scene, after }))
      // Dice of deeds that happen together fall together. Only a walk that leads up to a die is seen before it.
      if (films.length > 1 && scenes.length > 1 && !scenes[0]!.events.some((e) => e.type === 'moved')) scenes.splice(0, 2, { ...scenes[1]!, told: [...scenes[0]!.told, ...scenes[1]!.told], events: [...scenes[0]!.events, ...scenes[1]!.events] })
      return scenes
    })
    const reels = fallsLast(cut)
    // The dice of this piece have fallen already, while the one before it was seen.
    let fallen = false
    for (let i = 0; i < Math.max(...reels.map((r) => r.length)); i++) {
      const now = reels.flatMap((r) => (r[i] ? [r[i]!] : []))
      // Neither the log nor a figure may give a result away before its die lies.
      const lanes = now.map((s) => s.throws).filter((t) => t.length > 0)
      const blows = now.flatMap(({ events: [first] }) => (first?.type === 'attack' ? [first] : []))
      if (lanes.length > 0 && blows.length > 0 && !this.#skipped && !fallen) this.#screen.aim?.({ who: blows.map((it) => it.attacker), at: blows.map((it) => it.target) })
      if (lanes.length > 0 && !this.#skipped && !fallen) await this.#screen.roll!(...lanes)
      fallen = false
      if (this.#closed) return
      for (const { events, after } of now) this.#say(events, after)
      const told = now.map((s) => s.told)
      if (told.some((t) => t.length > 0) && !this.#skipped) this.#screen.tell?.(...told)
      const cues = now.map(({ events, after }) => cuesFor(events, after, this.content).filter((step) => films.length === 1 || step[0]!.type !== 'focus'))
      let steps = Array.from({ length: Math.max(0, ...cues.map((c) => c.length)) }, (_, k) => cues.flatMap((c) => c[k] ?? []))
      let along = Promise.resolve()
      const next = reels[0]![i + 1]
      if (films.length === 1 && now[0] && !this.#skipped) {
        const staged = stageRush(steps, now[0].events, this.#rush, next?.events[0], asks)
        ;({ steps, rush: this.#rush } = staged)
        // No pause before the blow of a charge: its die falls while they run.
        if (staged.arrives && next!.throws.length > 0 && this.#screen.along) {
          // Whatever comes before the run is seen first. Only how somebody takes the blow on the way may go together with the die.
          const before = steps.splice(0, steps.length - 1)
          const last = before.length > 1 ? before.splice(-1) : []
          if (before.length > 0) await this.#screen.play(before)
          if (this.#closed) return
          if (!this.#skipped) {
            const { seconds, done } = this.#screen.along(next!.throws)
            const began = performance.now()
            if (last.length > 0) await this.#screen.play(last)
            if (this.#closed) return
            steps = arriving(steps, Math.max(0, seconds - (last.length > 0 ? (performance.now() - began) / 1000 : 0)))
            along = done
            fallen = true
          }
        }
      } else if (films.length === 1 && now[0]) this.#rush = rushAfter(now[0].events, this.#rush)
      if (!this.#skipped) await Promise.all([this.#screen.play(steps), along])
      if (this.#closed) return
    }
    if (!asks) this.#rush = null
    // What came after the press in the same piece may have begun slow motion.
    if (this.#skipped) this.#screen.skip()
  }
  /** Deeds of several creatures on one beat: the rules do them one after the other, the screen shows them as one. Says of each whether it went well, or why it couldn't be done. */
  async perform(commands: (AnyCommand & { actor: string })[], skip: (at: number, state: GameState) => boolean = () => false): Promise<{ well: boolean; problem: string | null; skipped?: boolean }[]> {
    const results: { well: boolean; problem: string | null; skipped?: boolean }[] = []
    let films: Film[] = []
    const said: Said[] = []
    this.#skipped = false
    const project = async () => {
      const last = films.at(-1)
      if (!last) return
      await this.#show(films)
      films = []
      if (this.#closed) return
      this.#hear(said.splice(0), last.after)
      this.#screen.setActors(actorsOf(last.after, this.content))
      this.#set({ shown: last.after })
    }
    if (commands.length > 0 && !this.#minds) {
      this.#set({ busy: true })
      await this.#mindful(this.#now.state)
    }
    for (const [at, command] of commands.entries()) {
      if (this.#closed) break
      if (skip(at, this.#now.state)) {
        results.push({ well: true, problem: null, skipped: true })
        continue
      }
      const side = this.#now.state.creatures[command.actor]?.side ?? ''
      const ready = handOver(this.#now.state, command.actor, this.content)
      let result: Result = ready ? this.#execute(ready, refit(command, ready, this.content)) : { status: 'rejected', reason: 'does not act now' }
      while (result.status === 'question') {
        const choice = this.#choiceFor(result.question, result.preview)
        if (choice === null) break
        result = this.#answer(result.state, choice)
      }
      if (result.status === 'rejected') {
        results.push({ well: false, problem: result.reason })
        continue
      }
      this.#lead(command.actor)
      this.#set({ busy: true, notice: null })
      let { events } = result
      if (result.status === 'question') {
        // Everybody else finishes first. Then the player has the word, and the deed goes on after the answer.
        await project()
        if (this.#closed) break
        const finished = new Promise<GameEvent[]>((resolve) => { this.#finished = resolve })
        await this.#take(result)
        events = await finished
        this.#finished = null
        this.#set({ busy: true })
      } else {
        this.#set({ state: result.state })
        said.push(...await this.#ponder(events, result.state, command.actor))
        if (this.#closed) break
        films.push({ events, after: result.state, who: command.actor })
      }
      results.push({ well: wentWell(events, this.#now.state, this.content, side), problem: null })
    }
    await project()
    if (!this.#closed) this.#set({ shown: this.#now.state, busy: false })
    return results
  }
  /** Everybody who acts together ends their turn, seen on the screen, or only `who`. Says whether somebody the player leads comes next. */
  async finishTurns(who?: readonly string[]): Promise<boolean> {
    const acting = () => { const { encounter } = this.#now.state; return encounter && encounter.winner === null ? currentActor(encounter) : null }
    const group = () => look(this.#now.state, this.content, (w) => together(w))
    // Whoever has ended their turn already need not do it again.
    const left = new Set(group().filter((id) => (who?.includes(id) ?? true) && !this.#now.state.encounter!.ended.includes(id)))
    for (let actor = acting(); actor !== null && left.size > 0; actor = acting()) {
      if (!left.delete(actor)) {
        // Somebody has the turn who shall keep it: they wait for a moment.
        const next = who && group().find((id) => left.has(id))
        if (!next) break
        const result = this.#execute(this.#now.state, { type: 'switch', actor, to: next })
        if (result.status !== 'done') { left.delete(next); continue }
        await this.#take(result)
        if (this.#closed) return false
        if (acting() !== next) left.delete(next)
        continue
      }
      const finished = new Promise<GameEvent[]>((resolve) => { this.#finished = resolve })
      await this.#take(this.#execute(this.#now.state, { type: 'end-turn', actor }))
      if (this.#closed) return false
      await finished
      this.#finished = null
    }
    // The new round may bring something of its own, as whoever directs the fight wants it.
    if (!who && acting() !== null) for (const command of this.around?.(this.#now.state) ?? []) if (acting() !== null) await this.#take(this.#execute(this.#now.state, command))
    const next = acting()
    return next !== null && steeredBy(this.#now.state, this.content, next) === 'player'
  }
  goOn(): void { void this.#go() }
  tell(text: string): void { this.messages.add('bad', '', text) }
  /** Shows a result; questions for the AI are answered on the way. */
  async #take(result: Result): Promise<void> {
    if (result.status === 'rejected') {
      this.#finished?.([])
      this.messages.add('bad', '', `Not possible: ${result.reason}.`)
      return this.#set({ notice: `Not possible: ${result.reason}.`, busy: false })
    }
    const after = result.status === 'question' ? result.preview : result.state
    const before = this.#now.state
    if (before.encounter && before.encounter.winner === null && !this.#minds) {
      this.#set({ busy: true })
      await this.#mindful(before)
      if (this.#closed) return
    }
    const fresh = result.events.slice(this.#told)
    const goesOn = this.#told > 0
    this.#told = result.status === 'question' ? result.events.length : 0
    this.#set({ state: result.state, busy: true, notice: null })
    // They think about what comes next while everybody watches what has just happened.
    const thoughts = result.status === 'done' && before.encounter ? this.#ponder(result.events, result.state, currentActor(before.encounter)) : Promise.resolve([])
    this.#skipped = false
    await this.#show([{ events: fresh, after, who: actingIn(before) }], goesOn, result.status === 'question')
    if (this.#closed) return
    const said = await thoughts
    if (this.#closed) return
    this.#hear(said, after)
    this.#screen.setActors(actorsOf(after, this.content))
    // Someone may have changed hands meanwhile, so the newest state counts.
    this.#set({ shown: result.status === 'question' ? after : this.#now.state, busy: false })
    if (result.status === 'question') return this.#asked(result)
    this.#finished?.(result.events)
    const standing = this.#standing.splice(0)
    if (standing.length > 0) this.#change((state) => { for (const s of standing) if (state.creatures[s.creature]) state.creatures[s.creature]!.policies[s.kind] = s.choice })
  }
  /** What is answered without the player: standing answers, and whatever the AI has to say. */
  #choiceFor(question: Question, preview: GameState): string | null {
    const standing = this.#standing.find((s) => s.creature === question.decider && s.kind === question.kind && question.options.some((o) => o.id === s.choice))
    return standing?.choice ?? (steeredBy(preview, this.content, question.decider) === 'ai' ? decide(question, preview, this.#minds ?? newMinds(), this.#table) : null)
  }
  async #asked({ question, preview }: { question: Question; preview: GameState }): Promise<void> {
    const choice = this.#choiceFor(question, preview)
    if (choice !== null) return this.#take(this.#answer(this.#now.state, choice))
    this.#set({ question })
  }
  /** Plays all turns of the AI until a player has to say something. */
  async #go(): Promise<void> {
    if (this.#now.busy || this.#thinking) return
    for (;;) {
      const { state, question } = this.#now
      const actor = state.encounter && state.encounter.winner === null ? currentActor(state.encounter) : null
      if (this.#closed || question || this.#now.busy || !actor || this.holds()) return
      if (!this.#minds) {
        await this.#mindful(state)
        if (this.#now.state !== state) continue
        if (this.#now.busy) return
      }
      const news = this.around?.(state) ?? []
      if (news.length > 0) {
        for (const command of news) if (this.#now.state.encounter?.winner === null) await this.#take(this.#execute(this.#now.state, command))
        continue
      }
      // Without an order there may still be news, from the story.
      if (this.#now.state !== state) continue
      const alone = steeredBy(state, this.content, actor) !== 'ai'
      // Heroes who gather wait in their turn, until the last one is there.
      const waits = steeredBy(state, this.content, actor) === 'player' ? this.score.waits() : null
      if (alone && !waits && !this.runsThere(state, actor)) return
      const command = waits ?? (alone ? runUp(state, actor, this.content) : await this.#next(state, actor))
      // Something else has happened meanwhile: a thought about yesterday is worth nothing.
      if (!command) continue
      // Nobody has ordered this, so the player is told why it happens.
      if (alone && !waits && command.type === 'move') this.announce('note', '', `${state.creatures[actor]!.name} is cut off from the fight, and runs there.`)
      let result = this.#execute(state, command)
      // What it believed was wrong, or somebody runs into a wall: a refused order would come again and again.
      if (result.status === 'rejected') result = this.#execute(state, { type: 'end-turn', actor })
      await this.#take(result)
      if (this.#now.state === state) return
    }
  }

  // ---- those whom nobody leads ----

  /** How clever they are, and how far they go. Counts from their next thought on. */
  get difficulty(): Difficulty { return this.#table.difficulty }
  set difficulty(next: Difficulty) {
    const { cleverness, tricks = true } = this.difficulty
    if (next.cleverness !== cleverness || (next.tricks ?? true) !== tricks) this.#table = tableOf(this.scene, this.ids, this.content, next, () => this.live())
  }
  get minds(): Minds | null { return this.#minds }
  get table(): SceneTable { return this.#table }
  #thinks = (id: string): boolean => this.#now.state.creatures[id] !== undefined && steeredBy(this.#now.state, this.content, id) === 'ai'
  /** Before anything happens in a fight, everybody has a plan. Null: it is over before they have one. */
  #mindful(state: GameState): Promise<Minds | null> {
    if (this.#minds) return Promise.resolve(this.#minds)
    if (this.#making?.state === state) return this.#making.minds
    const making = { state, minds: ponder(makingUp(state, this.#table, this.#thinks, seedOf(state)), this.#brain).then((told) => {
      if (this.#closed || this.#making !== making) return null
      this.#making = null
      this.#hear(told.said, state)
      return (this.#minds = told.minds)
    }) }
    this.#making = making
    return making.minds
  }
  /** What the creature does whose turn it is. Null: its thought came too late. */
  async #next(state: GameState, actor: string): Promise<AnyCommand | null> {
    this.#thinking = true
    this.#set({ busy: true })
    const thought = await ponder(thinking(state, actor, this.#minds!, this.#table), this.#brain)
    this.#thinking = false
    if (this.#closed) return null
    if (this.#now.state !== state) { this.#set({ busy: false }); return null }
    this.thought = thought
    this.#rethink(thought.minds, null)
    this.#hear(thought.said, state)
    return thought.command
  }
  /** Something has happened: they see it, learn from it, and make new plans. */
  async #ponder(events: GameEvent[], state: GameState, acted: string | null): Promise<Said[]> {
    const minds = this.#minds
    if (!state.encounter || !minds) return []
    const told = await ponder(goingOn(state, events, minds, this.#table, this.#thinks, acted), this.#brain)
    if (this.#minds !== minds) return []
    this.#rethink(told.minds, acted)
    return told.said
  }
  /** Whoever wants something else than before crosses out the old. Whoever has just acted begins anew. */
  #rethink(minds: Minds, acted: string | null): void {
    const dropped: Record<string, Intention> = {}
    for (const [id, { intention: now }] of Object.entries(minds.by)) {
      const [old, older] = [this.#minds?.by[id]?.intention, this.dropped[id]]
      if (id === acted) continue
      if (old && now && old.what.key !== now.what.key) dropped[id] = old
      else if (older && now && older.what.key !== now.what.key) dropped[id] = older
    }
    this.dropped = dropped
    this.#minds = minds
  }
  #hear(said: Said[], state: GameState): void {
    const lines = describeSaid(said, state, this.content).map((line) => ({ ...line, seq: this.#lineId++ }))
    if (lines.length > 0) this.#set({ log: [...this.#now.log, ...lines].slice(-LONGEST) })
  }

  // ---- saving ----

  /** With `find`, the pictures of the portraits are written along, so the text is complete by itself. `at`: the file of the scene. If it is `filed` there just as it is played, the save does without it. `copy`: it is, but for now the save has it with it. */
  save(find: (id: string) => string | undefined = () => undefined, more: Record<string, unknown> = {}, played: PlayedGame = NO_GAME, at: { place: string | null; filed: boolean; copy?: boolean } = { place: null, filed: false }): string {
    const pictures = packed([...Object.values(this.portraits), ...this.scene.creatures.flatMap((c) => (c.portrait ? [c.portrait] : []))], find)
    return JSON.stringify({ format: 'fukuro-studio-save', place: at.place, ...(at.filed ? {} : { scene: this.scene, ...(at.copy ? { copy: true } : {}) }), ids: this.ids, bars: this.bars, spellLists: this.spellLists, loreRead: this.loreRead, portraits: this.portraits, pictures, log: this.#now.log.slice(-300), minds: this.#minds, part: this.#part, game: JSON.parse(saveGame(this.#now.state)), ...stamp(played), ...more })
  }
}

/**
 * Films that run together are of different lengths, but the rules did one deed after the other. Whoever falls in a later deed has
 * still been part of the earlier ones, so that film begins later: no die may fall for or against the dead, and none after the fight is over.
 */
function fallsLast<T extends Take>(films: T[][]): (T | undefined)[][] {
  const reels: (T | undefined)[][] = []
  for (const film of films) {
    let wait = 0
    for (const [at, { events }] of film.entries()) {
      const over = events.some((e) => e.type === 'combat-ended')
      const down = new Set(events.flatMap((e) => (e.type === 'died' || e.type === 'dropped' ? [e.who] : [])))
      if (!over && down.size === 0) continue
      const last = Math.max(-1, ...reels.map((reel) => reel.findLastIndex((take) => take?.throws.some((t) => over || down.has(t.who) || (t.target !== null && down.has(t.target))) ?? false)))
      wait = Math.max(wait, last - at)
    }
    reels.push([...Array.from({ length: wait }, () => undefined), ...film])
  }
  return reels
}
/** The minds have dice of their own. Where they begin says nothing about those of the fight. */
const seedOf = (state: GameState): number => [...JSON.stringify([state.clock, state.encounter?.positions])].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 0x01000193), 0x811c9dc5)

/** Puts the pictures of the portraits into a save that was written without them. */
export function withPictures(text: string, find: (id: string) => string | undefined): string {
  const save = JSON.parse(text)
  const portraits = [...Object.values((save.portraits ?? {}) as Record<string, Likeness>), ...((save.scene?.creatures ?? []) as { portrait?: Likeness }[]).flatMap((c) => (c.portrait ? [c.portrait] : []))]
  return JSON.stringify({ ...save, pictures: { ...packed(portraits, find), ...save.pictures } })
}

/** What one hears does not depend on the squares, so a copy of a scene sounds as the scene does today. */
function soundingLike(scene: Scene, today: () => unknown): Scene {
  let now: Scene | undefined
  try { now = today() as Scene | undefined } catch { /* It sounds as it did. */ }
  if (!now) return scene
  const { music: _music, sound: _sound, ...rest } = scene
  return { ...rest, ...(now.music ? { music: now.music } : {}), ...(now.sound ? { sound: now.sound } : {}), 'music-areas': now['music-areas'], weather: now.weather, roofs: now.roofs }
}

export type LoadedSession = ({ ok: true; notes: string[]; pictures: Pictures; /** What a story has saved along. */ tale?: unknown; /** The level it is played with. */ difficulty?: unknown; /** The file of the scene, if the save knows it. */ place: string | null; /** The scene comes from the game and not from the save. */ filed: boolean; /** It comes from the save, but is only what the game had when the fight began. */ copy: boolean; /** The folder of the story that is told. Undefined: that of the scene. */ told?: string } & Beginning) | { ok: false; problems: string[] }
export function readSave(text: string, content: Content, played: PlayedGame = NO_GAME): LoadedSession {
  let raw: { format?: unknown; scene?: unknown; ids?: unknown; log?: unknown; bars?: unknown; spellLists?: unknown; loreRead?: unknown; portraits?: unknown; pictures?: unknown; game?: unknown; tale?: unknown; minds?: unknown; part?: unknown; place?: unknown; told?: unknown; difficulty?: unknown; copy?: unknown }
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, problems: ['This is not a saved game.'] }
  }
  if (raw?.format !== 'fukuro-studio-save') return { ok: false, problems: ['This is not a saved game.'] }
  const lifted = lift(raw as Record<string, unknown>, played)
  if (!lifted.ok) return { ok: false, problems: [lifted.problem] }
  raw = lifted.save
  const place = typeof raw.place === 'string' ? raw.place : null
  const filed = raw.scene === undefined && place !== null
  let written = raw.scene
  if (filed) {
    try {
      if (!played.scene) throw new Error(`the scene "${place}" is not here`)
      written = played.scene(place)
    } catch (error) {
      return { ok: false, problems: [`This save is in a scene that cannot be opened: ${(error as Error).message}.`] }
    }
  }
  const scene = SceneSchema.safeParse(written)
  if (!scene.success) return { ok: false, problems: ['The scene inside this save cannot be read.'] }
  const copy = !filed && place !== null && raw.copy === true
  const known = z.record(z.string(), z.string()).safeParse(raw.ids ?? {})
  const loreRead = z.record(z.string(), z.number()).safeParse(raw.loreRead ?? {})
  const portraits = z.record(z.string(), LikenessSchema).safeParse(raw.portraits ?? {})
  const game = loadGame(JSON.stringify(raw.game), content)
  if (!game.ok) return game
  return { ok: true, place, filed, copy, difficulty: raw.difficulty, ...(typeof raw.told === 'string' ? { told: raw.told } : {}), scene: copy ? soundingLike(scene.data, () => played.scene?.(place)) : scene.data, ids: known.data ?? {}, bars: readBars(raw.bars, content), spellLists: readSpellLists(raw.spellLists), loreRead: loreRead.data ?? {}, portraits: portraits.data ?? {}, pictures: readPictures(raw.pictures), state: game.state, log: Array.isArray(raw.log) ? (raw.log as LogLine[]) : [], notes: [...lifted.notes, ...game.notes], tale: raw.tale, minds: readMinds(raw.minds), part: PartSchema.safeParse(raw.part).data ?? nobodyYet() }
}
