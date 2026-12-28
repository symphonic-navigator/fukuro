// Helpers for tests, here and in every package that brings its own content.
import { buildContent, type AnyHandler, type Content, type ContentPack } from './content.ts'
import { answer, change, execute, type AnyCommand, type Result } from './commands.ts'
import { CORE } from './core.ts'
import { scriptedDice } from './dice.ts'
import type { EventBody, EventOf, GameEvent } from './events.ts'
import { addHero, addMonster, type HeroSpec } from './build.ts'
import { newGame, type BattleMap, type GameState } from './state.ts'
import { look } from './commands.ts'
import type { World } from './world.ts'

export const pack = (name: string, definitions: object[], handlers: AnyHandler[] = [], more: Partial<ContentPack> = {}): ContentPack =>
  ({ name, definitions: definitions.map((data) => ({ data })), handlers, ...more })
export const contentOf = (...packs: ContentPack[]): Content => buildContent([CORE, ...packs])

export const openField = (width = 20, height = 20): BattleMap => ({ width, height, walls: [], obstacles: [], difficult: [] })

/** Drives a game in a test: set it up, do things, look at what happened. */
export class Table {
  state: GameState
  readonly content: Content
  events: GameEvent[] = []
  last: Result | null = null

  constructor(content: Content, state: GameState = newGame({ fingerprint: content.fingerprint })) {
    this.content = content
    this.state = state
  }
  hero(spec: Partial<HeroSpec> & Pick<HeroSpec, 'name' | 'classes'>): string {
    return this.edit((w) => addHero(w, { ancestry: 'ancestry.human', scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, ...spec }))
  }
  monster(id: string, options: Parameters<typeof addMonster>[2] = {}): string {
    return this.edit((w) => addMonster(w, id, options))
  }
  edit<T>(edit: (w: World) => T): T {
    const { state, events, result } = change(this.state, this.content, edit)
    this.state = state
    this.events = events
    return result
  }
  look<T>(read: (w: World) => T): T {
    return look(this.state, this.content, read)
  }
  /** The next dice results; after them the seeded generator goes on. */
  dice(...next: number[]): this {
    this.state = { ...this.state, dice: scriptedDice(next, 7) }
    return this
  }
  /** Starts a fight with everyone on the given squares; the first in the list acts first. */
  fight(positions: Record<string, [number, number]>, map = openField(), unaware: string[] = []): this {
    const ids = Object.keys(positions)
    this.dice(...ids.map((_, i) => Math.max(1, 20 - i)))
    this.do({ type: 'start-combat', map, unaware, positions: Object.fromEntries(ids.map((id) => [id, { x: positions[id]![0], y: positions[id]![1], layer: 0 }])) })
    const order = this.state.encounter!.order
    order.sort((a, b) => ids.indexOf(a.creature) - ids.indexOf(b.creature))
    return this
  }
  /** Gives the turn to a creature without anything else happening, everybody aware. */
  turnOf(id: string): this {
    this.edit((w) => {
      const e = w.state.encounter!
      e.acted = Object.keys(e.positions)
      e.current = e.order.findIndex((entry) => entry.creature === id)
      e.turns[id] = { standard: 1, move: 1, swift: 1, moved: false, stepped: false, attacks: [], hits: [], started: true }
    })
    return this
  }
  /** Executes a command that has to work. Questions get the given answers in order, then "no". */
  do(command: AnyCommand, ...answers: string[]): GameEvent[] {
    let result = execute(this.state, command, this.content)
    while (result.status === 'question') {
      this.last = result
      const { options, offers } = result.question
      const said = answers.shift() ?? options.at(-1)!.id
      // To a reaction "yes" means the first thing that is offered.
      result = answer(result.state, offers && said === 'yes' ? options[0]!.id : said, this.content)
    }
    this.last = result
    if (result.status === 'rejected') throw new Error(`${command.type} was rejected: ${result.reason}`)
    this.state = result.state
    this.events = result.events
    return result.events
  }
  /** The reason why a command is refused. */
  refused(command: AnyCommand): string {
    const result = execute(this.state, command, this.content)
    if (result.status !== 'rejected') throw new Error(`${command.type} was not refused`)
    return result.reason
  }
  happened<T extends EventBody['type']>(type: T): EventOf<T>[] {
    return this.events.filter((e) => e.type === type) as unknown as EventOf<T>[]
  }
  hp = (id: string): number => this.look((w) => w.hp(id))
  has = (id: string, feature: string): boolean => this.look((w) => w.has(id, feature))
  stat = (id: string, name: string, query = {}): number => this.look((w) => w.stat(id, name, query).total)
}
