// A fight of a scene with everything around it and nobody watching: for tests, for the simulator, and for whoever builds one.
import { decide, DIFFICULTIES, goOnThinking, makeUpMinds, think, type Difficulty, type Minds, type Said as Heard, type Thought } from '@fukuro/mind'
import { answer, currentActor, execute, type AnyCommand, type Content, type GameEvent, type GameState, type Json } from '@fukuro/rules'
import { afterLastBlow, aroundFight, beginFight } from './brawl.ts'
import type { Said } from './direct.ts'
import { groundOf, type FootprintOf, type LandOf } from './ground.ts'
import { difficultyOf, tableOf, type SceneTable } from './minds.ts'
import type { FightScript } from './orders.ts'
import type { RunDeps, RunEvent, RunSettings } from './run.ts'
import { prepare, type Scene } from './scene.ts'
import { isFoe } from './sides.ts'
import type { StoryWorld } from './story.ts'
import { sceneWorld } from './tale.ts'

export interface StageOptions {
  seed?: number
  difficulty?: Difficulty
  scripts?: readonly FightScript[]
  /** Keys of those the fight begins with. Without it everybody who is against the party. */
  against?: readonly string[]
  landOf?: LandOf
  settings?: Partial<RunSettings>
}
export interface Step { actor: string | null; thought: Thought | null; commands: AnyCommand[]; events: GameEvent[]; said: Said[]; heard: Heard[]; things: RunEvent[]; effects: Record<string, Json>[] }
/** One fight, step by step. */
export class Stage {
  readonly deps: RunDeps
  readonly ids: Record<string, string>
  readonly table: SceneTable
  world: StoryWorld
  state: GameState
  minds: Minds
  steps: Step[] = []
  /** What the last blow brings about has happened. */
  #closed = false
  constructor(scene: Scene, content: Content, footprintOf: FootprintOf, options: StageOptions = {}) {
    const { seed = 1, scripts = [], landOf, settings, difficulty = settings ? difficultyOf(settings) : DIFFICULTIES.normal } = options
    this.deps = { scene, content, ground: groundOf(scene, footprintOf, landOf), scripts, ...(settings ? { settings } : {}) }
    const prepared = prepare(scene, content, { seed, ...(settings ? { settings } : {}) })
    this.ids = prepared.ids
    const world = sceneWorld(this.deps, prepared)
    const against = options.against?.flatMap((key) => this.ids[key] ?? []) ?? Object.keys(world.places).filter((id) => isFoe(world, this.deps, id))
    const begun = beginFight(world, against, this.deps)
    if (!begun.ok) throw new Error(`The fight cannot begin: ${begun.reason}.`)
    this.world = begun.world
    this.state = begun.state
    this.table = tableOf(scene, this.ids, content, difficulty, () => ({ world: this.world, deps: this.deps }))
    this.minds = makeUpMinds(this.state, this.table, () => true, seed).minds
    this.steps.push({ actor: null, thought: null, commands: [], events: begun.events, said: [], heard: [], things: [], effects: [] })
    this.around()
  }
  get over(): boolean { return this.state.encounter === null || this.state.encounter.winner !== null }
  get actor(): string | null { return this.state.encounter && !this.over ? currentActor(this.state.encounter) : null }
  keyOf(id: string): string { return Object.keys(this.ids).find((key) => this.ids[key] === id) ?? id }
  /** Does it. A refused order says why. */
  do(command: AnyCommand, reply?: string): GameEvent[] | string {
    const { content } = this.deps
    let result = execute(this.state, command, content)
    while (result.status === 'question') result = answer(result.state, reply ?? decide(result.question, result.preview, this.minds, this.table), content)
    if (result.status === 'rejected') return result.reason
    const { actor } = this
    this.state = result.state
    if (this.state.encounter) {
      const told = goOnThinking(this.state, result.events, this.minds, this.table, () => true, actor)
      this.minds = told.minds
      this.steps.at(-1)?.heard.push(...told.said)
    }
    this.steps.at(-1)?.commands.push(command)
    this.steps.at(-1)?.events.push(...result.events)
    return result.events
  }
  /** What happens around the fight before the next turn. */
  around(): void {
    for (let i = 0; i < 12 && !this.over; i++) {
      const { world, commands, said, events, effects } = aroundFight(this.world, this.state, this.deps)
      this.world = world
      const step = this.steps.at(-1)!
      step.said.push(...said)
      step.things.push(...events)
      step.effects.push(...effects)
      for (const command of commands) if (!this.over) {
        const done = this.do(command)
        if (typeof done === 'string') throw new Error(`${command.type}: ${done}`)
      }
      if (commands.length === 0) return
    }
    if (!this.over || this.#closed) return
    this.#closed = true
    const { world, said, effects } = afterLastBlow(this.world, this.state, this.deps)
    this.world = world
    this.steps.at(-1)!.said.push(...said)
    this.steps.at(-1)!.effects.push(...effects)
  }
  /** One command of whoever acts now: by order, or by their own mind. */
  next(order?: AnyCommand): Step {
    const { actor } = this
    if (actor === null) throw new Error('The fight is over.')
    const thought = order ? null : think(this.state, actor, this.minds, this.table)
    if (thought) this.minds = thought.minds
    this.steps.push({ actor, thought, commands: [], events: [], said: [], heard: [...(thought?.said ?? [])], things: [], effects: [] })
    const command = order ?? thought!.command
    const done = this.do(command)
    if (typeof done === 'string') {
      if (order) throw new Error(`${command.type}: ${done}`)
      this.do({ type: 'end-turn', actor })
    }
    this.around()
    return this.steps.at(-1)!
  }
  /** Until so many rounds are over, or the fight. `orders` leads some of them. */
  play(rounds = 30, orders?: (actor: string) => AnyCommand | null): this {
    for (let i = 0; i < 4000 && !this.over && this.state.encounter!.round <= rounds; i++) this.next((this.actor && orders?.(this.actor)) || undefined)
    return this
  }
}
