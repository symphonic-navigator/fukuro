// A fight for minds: who is there, what they are like, and what happens next.
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { answer, currentActor, execute, FixtureSchema, type AnyCommand, type BattleMap, type GameEvent, type GameState } from '@fukuro/rules'
import { openField, Table as Board } from '@fukuro/rules/testing'
import { decide, dialsOf, DIFFICULTIES, goOnThinking, makeUpMinds, think, type Difficulty, type Manners, type Minds, type Said, type Table, type Thought } from '../src/index.ts'

export const content = rulesContent([...loadDefinitions(), { source: 'test', data: { id: 'feature.lovable', name: 'Lovable', kind: 'monster-ability', rules: [{ rule: 'harmless', set: true }] } }])
export interface Fighter { /** "fighter:3" or "creature.orc". */ is: string; at: [number, number]; side?: 'heroes' | 'monsters'; like?: Manners; group?: string; leads?: boolean }
interface Step { who: string; thought: Thought; events: GameEvent[] }
export interface Arena {
  ids: Record<string, string>; table: Table; board: Board; said: Said[]; minds: Minds; readonly state: GameState
  plan(from?: number): void
  /** What somebody would do now, without doing it. */
  ask(name: string, state?: GameState, minds?: Minds): Thought
  turnOf(name: string): Arena
  /** Something happens in front of everybody. */
  happens(events: object[]): Said[]
  /** Does it, and lets everybody see it. */
  does(command: AnyCommand, reply?: string): GameEvent[]
  /** One command of whoever acts now. */
  next(reply?: string): Step
  /** To the end of the fight, or for so many rounds. */
  play(rounds?: number, reply?: string): Step[]
  /** Hit points gone in front of everybody. */
  hurt(name: string, amount: number): void
}
export function arena(fighters: Record<string, Fighter>, { difficulty = DIFFICULTIES.normal as Difficulty, map = openField(24, 20) as BattleMap, seed = 1, things = {} as Record<string, object>, more = {} as Partial<Table> } = {}): Arena {
  const board = new Board(content)
  const ids: Record<string, string> = {}
  const like: Record<string, Fighter> = {}
  for (const [name, f] of Object.entries(fighters)) {
    const [kind, level] = f.is.split(':')
    const side = f.side ?? (level ? 'heroes' : 'monsters')
    const id = level ? board.hero({ ...hero(kind!, Number(level)), name, side, controller: 'ai' }) : board.monster(kind!, { name, side, controller: 'ai' })
    ids[name] = id
    like[id] = f
  }
  board.fight(Object.fromEntries(Object.entries(fighters).map(([name, f]) => [ids[name]!, f.at])), map)
  board.state.encounter!.fixtures = Object.fromEntries(Object.entries(things).map(([key, thing]) => [key, FixtureSchema.parse(thing)]))
  board.turnOf(Object.values(ids)[0]!)
  const table: Table = {
    content,
    dials: (w, id) => dialsOf(w, id, { difficulty, extras: like[id]?.like ? [{ from: 'test', manners: like[id].like }] : [] }),
    groupOf(id) { const group = like[id]?.group; return group === undefined ? null : { key: group, leader: Object.keys(like).find((other) => like[other]!.group === group && like[other]!.leads) ?? null } },
    ...more,
  }
  const all = () => true
  const game: Arena = {
    ids, table, board, said: [] as Said[],
    minds: null as unknown as Minds,
    get state(): GameState { return board.state },
    plan(from = seed): void { const told = makeUpMinds(board.state, table, all, from); game.minds = told.minds; game.said.push(...told.said) },
    ask(name: string, state = board.state, minds = game.minds): Thought { return think(state, ids[name]!, minds, table) },
    turnOf(name: string): Arena { board.turnOf(ids[name]!); return game },
    happens(events: object[]): Said[] { const told = goOnThinking(board.state, events as GameEvent[], game.minds, table, all, null); game.minds = told.minds; game.said.push(...told.said); return told.said },
    does(command: AnyCommand, reply?: string): GameEvent[] {
      const actor = currentActor(board.state.encounter!)
      let result = execute(board.state, command, content)
      while (result.status === 'question') result = answer(result.state, reply ?? decide(result.question, result.preview, game.minds, table), content)
      if (result.status === 'rejected') result = execute(board.state, { type: 'end-turn', actor: actor! }, content)
      if (result.status !== 'done') throw new Error('nothing can be done')
      board.state = result.state
      const told = goOnThinking(result.state, result.events, game.minds, table, all, actor)
      game.minds = told.minds
      game.said.push(...told.said)
      return result.events
    },
    next(reply?: string): Step {
      const who = currentActor(board.state.encounter!)!
      const thought = think(board.state, who, game.minds, table)
      game.minds = thought.minds
      game.said.push(...thought.said)
      return { who, thought, events: game.does(thought.command, reply) }
    },
    play(rounds = 40, reply?: string): Step[] {
      const steps: Step[] = []
      while (board.state.encounter!.winner === null && board.state.encounter!.round <= rounds && steps.length < 2000) steps.push(game.next(reply))
      return steps
    },
    hurt(name: string, amount: number): void { board.edit((w) => { w.damage({ target: ids[name]!, source: ids[name]!, parts: [{ amount, type: 'untyped', label: 'test' }] }) }); game.happens(board.events) },
  }
  game.plan()
  return game
}
