// What a script can ask about the whole game: the rules as they are at this moment, and the story as it stood at the end of its last commit.
// The story hands itself over by the host, see `hand`. The rules carry it along and never look into it.
import { BAG, copyState, look, OUTSIDE, outsideOf, seededDice, withOutside, type GameState, type World } from '@fukuro/rules'
import { eventsLike, evaluate, fateOf, ownersOf, readerOf, stepsOf, valueOf, type Condition, type FateName, type Host, type Json, type QuestStatus, type Reader, type StoryContent, type StoryEvent, type StoryState } from '@fukuro/story'
import { belongsToParty, stacksOf, type Stack } from './goods.ts'
import { hourOf } from './music.ts'
import { characterOf, type StoryWorld } from './story.ts'

/** The story beside the rules, as plain data. `world` is everything but the rules: they are newer than what the story knows. */
export interface Around { story: StoryState; world: Omit<StoryWorld, 'game'> }
/** Whoever can read it. */
export interface Teller { content: StoryContent; host: Host<StoryWorld> }
type Outside = Around & Teller

export const around = ({ game: _, ...world }: StoryWorld, story: StoryState, teller: Teller): Outside => ({ story, world, ...teller })
/** What goes along when a state is sent to another thread. */
export function aroundOf(state: GameState): Around | null {
  const it = outsideOf(state) as Outside | undefined
  return it ? { story: it.story, world: it.world } : null
}
export const withAround = (state: GameState, it: Around | null, teller: Teller | null): GameState => (it && teller ? withOutside(state, { ...it, ...teller } satisfies Outside) : state)

/** A state with what another one has around it. */
export const sameAround = (state: GameState, other: GameState): GameState => (OUTSIDE in other ? withOutside(state, outsideOf(other)) : state)

/** The whole game, only to be read. Without a story, as in a simulated fight, no condition is met and every state is null. */
export interface ScriptGame {
  /** Any condition that stories have in YAML. "speaker" is whoever the script works for. */
  test(condition: Condition): boolean
  /** A state of the story. `of`: a character, or a creature of the rules. */
  state(id: string, of?: string, toward?: string): Json
  /** The steps a number stands on, such as ["friend"]. */
  steps(id: string, of?: string, toward?: string): string[]
  /** Level, class, feature, money … and the words of the game. Without `who` it is about the main character. */
  fact(name: string, who?: string): Json
  /** How many of an item, or of a group of the story, the party has: in the bag, at home and on them. */
  count(item: string): number
  /** What lies in the bag, in a chest ("chest:" and its key) or at home ("stash"). */
  things(container?: string): Pick<Stack, 'spec' | 'name' | 'items' | 'count' | 'weight'>[]
  quest(id: string): QuestStatus
  fate(who: string): FateName
  /** Entries of the log of the story, the oldest first. */
  happened(event: string, fields?: Record<string, Json>): readonly StoryEvent[]
  /** Seconds since the game began, the day counted from 1, and the hour with its fractions. */
  readonly time: { seconds: number; day: number; hour: number }
  /** The name of its file. */
  readonly scene: string | null
  /** Characters of the story. Heroes it does not know go by their id in the rules. */
  readonly party: { main: string; present: string[]; reserve: string[] }
  /** What players read. */
  name(id: string): string
  /** Anything else. `label` says what it is about. What comes back is a copy, and the dice are not in there. */
  look<T extends Json>(label: string, read: (w: World) => T): T
}

const ROUND = 6
/** `who`: the creature the script works for. */
export function gameOf(w: World, who: string | null = null): ScriptGame {
  const it = outsideOf(w.state) as Outside | undefined
  const world = (): StoryWorld | null => (it ? { ...it.world, game: w.state } : null)
  const ask = <T>(read: (r: Reader<StoryWorld>) => T, otherwise: T): T => {
    const now = world()
    return now ? read(readerOf(it!, { story: it!.story, world: now }, { speaker: who === null ? null : characterOf(now, who) })) : otherwise
  }
  const named = (r: Reader<StoryWorld>, of: string | undefined) => (of !== undefined && w.state.creatures[of] ? characterOf(r.world, of) : of)
  return {
    test: (condition) => ask((r) => evaluate(condition, r).met, false),
    steps: (id, of, toward) => ask((r) => {
      const def = r.content.get('state', id)
      const owner = ownersOf(r, def, named(r, of), named(r, toward))[0]
      return owner === undefined ? [] : stepsOf(r, def, owner)
    }, []),
    state: (id, of, toward) => ask((r) => {
      const def = r.content.get('state', id)
      const owner = ownersOf(r, def, named(r, of), named(r, toward))[0]
      return owner === undefined ? null : copyOfJson(valueOf(r, def, owner))
    }, null),
    fact: (name, of) => ask((r) => r.host.fact(r.world, name, of ?? r.host.party(r.world).main), null),
    count(item) {
      const wanted = ask((r) => r.content.members(item), [item])
      return Object.values(w.state.items).filter((i) => wanted.includes(i.base) && belongsToParty(w.state, i)).length
    },
    things: (container = BAG) => stacksOf({ content: w.content }, Object.values(w.state.items).filter(({ where }) => where.at === 'in' && where.container === container)).map(({ spec, name, items, count, weight }) => ({ spec, name, items, count, weight })),
    quest: (id) => ask((r) => { r.content.get('quest', id); return r.story.quests[id]?.status ?? 'unknown' }, 'unknown'),
    fate: (of) => ask((r) => fateOf(r.story, named(r, of)!), 'alive'),
    happened: (event, fields) => ask((r) => eventsLike(r, { happened: event, ...(fields ? { with: fields } : {}) }), []),
    get time() { const seconds = w.state.clock * ROUND; return { seconds, ...hourOf(it?.world.begins ?? 12, seconds) } },
    get scene() { return it?.world.scene ?? null },
    get party() {
      return ask((r) => r.host.party(r.world), { main: w.state.party[0]?.creature ?? '', present: w.state.party.filter((m) => m.as !== 'reserve').map((m) => m.creature), reserve: w.state.party.filter((m) => m.as === 'reserve').map((m) => m.creature) })
    },
    name(id) {
      const creature = w.state.creatures[id]
      if (creature) return creature.name
      const def = w.content.find(id)
      return def && 'name' in def ? String(def.name) : ask((r) => r.content.nameOf(id), id)
    },
    look: (_, read) => {
      const { arranged: _arranged, ...state } = copyState(w.state)
      return copyOfJson(look({ ...state, dice: seededDice(0), pending: null }, w.content, read))
    },
  }
}
const copyOfJson = <T>(value: T): T => (value !== null && typeof value === 'object' ? structuredClone(value) : value)
