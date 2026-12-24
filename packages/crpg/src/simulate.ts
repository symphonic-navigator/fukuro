// Lets the simple AI play both sides, for balance and as a test of the rules themselves.
import { answer, execute, type AnyCommand, type Content, type GameEvent, type GameState } from '@fukuro/rules'
import { chooseCommand, decide } from './ai.ts'

export interface Fought {
  winner: string
  rounds: number
  commands: number
  state: GameState
  events: GameEvent[]
}
export interface SimulateOptions {
  maxCommands?: number
  onStep?(state: GameState, command: AnyCommand, events: GameEvent[]): void
  /** May replace the state after every step and at every question, for example by saving and loading it. */
  between?(state: GameState): GameState
}
/** Plays a fight that has already begun to its end. */
export function playOut(start: GameState, content: Content, options: SimulateOptions = {}): Fought {
  const { maxCommands = 3000, between = (state) => state } = options
  let state = start
  const events: GameEvent[] = []
  let commands = 0
  while (state.encounter && state.encounter.winner === null) {
    if (commands++ > maxCommands) throw new Error(`the fight does not end (round ${state.encounter.round})`)
    const actor = state.encounter.order[state.encounter.current]!.creature
    const command = chooseCommand(state, actor, content)
    let result = execute(state, command, content)
    while (result.status === 'question') result = answer(between(result.state), decide(result.question, result.preview, content), content)
    if (result.status === 'rejected') throw new Error(`${actor}: ${JSON.stringify(command)} was rejected: ${result.reason}`)
    events.push(...result.events)
    options.onStep?.(result.state, command, result.events)
    state = between(result.state)
  }
  return { winner: state.encounter?.winner ?? 'nobody', rounds: state.encounter?.round ?? 0, commands, state, events }
}
