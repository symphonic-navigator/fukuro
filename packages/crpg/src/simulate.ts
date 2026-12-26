// Lets the minds play both sides, for balance and as a test of the rules themselves.
import { decide as decideBy, dialsOf, DIFFICULTIES, goOnThinking, makeUpMinds, newMinds, think, type Difficulty, type Extra, type Minds, type Said, type Table, type Thought } from '@fukuro/mind'
import { answer, execute, type AnyCommand, type Content, type GameEvent, type GameState, type World } from '@fukuro/rules'
import { chooseCommand, decide } from './ai.ts'

export interface Fought {
  winner: string
  rounds: number
  commands: number
  state: GameState
  events: GameEvent[]
  minds: Minds
}
export interface SimulateOptions {
  maxCommands?: number
  onStep?(state: GameState, command: AnyCommand, events: GameEvent[], thought: Thought | null, said: Said[]): void
  /** May replace the state after every step and at every question, for example by saving and loading it. */
  between?(state: GameState): GameState
  /** Who thinks with the simple mind of the first days instead. For comparing. */
  simple?(id: string): boolean
  table?: Table
}
/** Settings for a fight without a scene: heroes are heroes, everybody else is what their stat block says. */
export function plainTable(content: Content, more: { difficulty?: Difficulty; extras?(w: World, id: string): Extra[] } = {}): Table {
  const known = new Map<string, ReturnType<typeof dialsOf>>()
  return {
    content,
    dials(w, id) {
      const old = known.get(id)
      if (old) return old
      const { definition, side } = w.creature(id)
      const hero = definition === null && side === 'heroes'
      const found = dialsOf(w, id, { extras: [...(hero ? [{ from: 'party', manners: { kind: 'kind.hero' } }] : []), ...(more.extras?.(w, id) ?? [])], difficulty: hero ? DIFFICULTIES.normal : (more.difficulty ?? DIFFICULTIES.normal) })
      known.set(id, found)
      return found
    },
  }
}
/** Plays a fight that has already begun to its end. */
export function playOut(start: GameState, content: Content, options: SimulateOptions = {}): Fought {
  const { maxCommands = 3000, between = (state) => state, simple = () => false, table = plainTable(content) } = options
  const thinks = (id: string) => !simple(id)
  let state = start
  let { minds } = start.encounter && !start.encounter.order.every((e) => simple(e.creature)) ? makeUpMinds(start, table, thinks, 7) : { minds: newMinds(7) }
  const events: GameEvent[] = []
  let commands = 0
  let stuck = 0
  while (state.encounter && state.encounter.winner === null) {
    if (commands++ > maxCommands) throw new Error(`the fight does not end (round ${state.encounter.round})`)
    const actor = state.encounter.order[state.encounter.current]!.creature
    const thought = thinks(actor) ? think(state, actor, minds, table) : null
    if (thought) minds = thought.minds
    const command = thought?.command ?? chooseCommand(state, actor, content)
    const settle = (from: AnyCommand) => {
      let result = execute(state, from, content)
      while (result.status === 'question') result = answer(between(result.state), thinks(result.question.decider) ? decideBy(result.question, result.preview, minds, table) : decide(result.question, result.preview, content), content)
      return result
    }
    let result = settle(command)
    if (result.status === 'rejected') {
      // What it believed was wrong. It has lost its turn if nothing better comes to it.
      if (!thought) throw new Error(`${actor}: ${JSON.stringify(command)} was rejected: ${result.reason}`)
      options.onStep?.(state, command, [], thought, [])
      stuck++
      result = settle({ type: 'end-turn', actor })
      if (result.status === 'rejected') throw new Error(`${actor} cannot end its turn: ${result.reason}`)
    }
    events.push(...result.events)
    state = between(result.state)
    const told = goOnThinking(state, result.events, minds, table, thinks, actor)
    minds = told.minds
    options.onStep?.(state, command, result.events, thought, [...(thought?.said ?? []), ...told.said])
  }
  void stuck
  return { winner: state.encounter?.winner ?? 'nobody', rounds: state.encounter?.round ?? 0, commands, state, events, minds }
}
