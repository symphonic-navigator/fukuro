// A small world of its own: enough to try out content, to test and to simulate. A real game brings its own host.
import { beats, chanceOf, PRONOUNS, type CheckRequest, type Host, type Holding, type Outlook, type Pronoun, type Vocabulary } from './host.ts'
import { hash, type Json } from './names.ts'
import { secondsOf, type Duration, type FateName } from './schema.ts'

type Bag = Record<string, number>
export interface RefWorld {
  clock: number
  main: string
  party: string[]
  reserve: string[]
  bags: { carried: Bag; stored: Bag; equipped: Bag }
  /** Character → fact → value. "name" and "pronoun" are what texts call them. */
  facts: Record<string, Record<string, Json>>
  /** Character → skill → bonus. A skill that is not listed counts as 0, null means it cannot be used at all. */
  skills: Record<string, Record<string, number | null>>
  here: string[]
  fates: Record<string, FateName>
  hostile: string[]
  /** The next rolls, for tests. They come before any other dice. */
  rolls: number[]
  dice: number
  /** Effects of the game that this world only takes note of. */
  done: { do: string; with: Record<string, Json> }[]
}
export type WorldInput = Partial<Omit<RefWorld, 'bags'>> & { bags?: Partial<RefWorld['bags']> }
export function newWorld(input: WorldInput = {}): RefWorld {
  const main = input.main ?? input.party?.[0] ?? 'hero'
  return {
    clock: 0, party: [main], reserve: [], facts: {}, skills: {}, here: [], fates: {}, hostile: [], rolls: [], dice: 1, done: [],
    ...input, main, bags: { carried: {}, stored: {}, equipped: {}, ...input.bags },
  }
}

export const REFERENCE_WORDS: Vocabulary = {
  skills: [], events: {}, interactions: [],
  facts: { pronoun: { kind: 'text', values: [...PRONOUNS], doc: 'What texts call them: she, he or they.' } },
  effects: {
    'advance-clock': { params: { 'days?': 'number', 'hours?': 'number', 'minutes?': 'number', 'seconds?': 'number' }, doc: 'Time passes.' },
    join: { changes: 'party', params: { character: 'character' }, doc: 'Somebody joins the party.' },
    part: { params: { character: 'character' }, doc: 'Somebody leaves the party, but stays where they are.' },
    arrive: { changes: 'nothing', params: { character: 'character' }, doc: 'Somebody comes to where the party is.' },
    'walk-off': { changes: 'nothing', params: { character: 'character' }, doc: 'Somebody goes away, and can come back.' },
  },
  actions: { fight: { params: { against: 'any' }, outcomes: ['won', 'lost', 'fled'], doc: 'A fight.' }, trade: { params: { merchant: 'merchant' }, outcomes: ['done'], doc: 'The shop of a merchant opens.' } },
}
const bagsIn = ['carried', 'stored', 'equipped'] as const
const put = (bag: Bag, item: string, count: number): Bag => {
  const { [item]: had = 0, ...rest } = bag
  return had + count > 0 ? { ...rest, [item]: had + count } : rest
}

/** Words of the game on top of the reference ones. Effects it does not know by itself land in "done". */
export function referenceHost(words: Partial<Vocabulary> = {}): Host<RefWorld> {
  const bonusOf = (world: RefWorld, { roller, skill }: CheckRequest) => {
    const bonus = world.skills[roller]?.[skill]
    return bonus === undefined ? 0 : bonus
  }
  return {
    vocabulary: {
      skills: words.skills ?? [], ...(words.kinds ? { kinds: words.kinds } : {}), facts: { ...REFERENCE_WORDS.facts, ...words.facts }, events: words.events ?? {}, interactions: words.interactions ?? [], ...(words.gestures ? { gestures: words.gestures } : {}), ...(words.moods ? { moods: words.moods } : {}),
      effects: { ...REFERENCE_WORDS.effects, ...words.effects }, actions: { ...REFERENCE_WORDS.actions, ...words.actions },
    },
    party: (world) => ({ main: world.main, present: world.party, reserve: world.reserve }),
    here: (world) => [...world.here, ...world.party],
    fact: (world, name, character) => world.facts[character]?.[name] ?? null,
    person(world, character) {
      const { name, pronoun } = world.facts[character] ?? {}
      return { ...(typeof name === 'string' ? { name } : {}), ...(PRONOUNS.includes(pronoun as Pronoun) ? { pronoun: pronoun as Pronoun } : {}) }
    },
    holdings: (world) => bagsIn.flatMap((where) => Object.entries(world.bags[where]).map(([item, count]): Holding => ({ item, count, where }))),
    give: (world, item, count, where = 'carried') => ({ ...world, bags: { ...world.bags, [where]: put(world.bags[where], item, count) } }),
    take(world, item, count) {
      const bags = { ...world.bags }
      for (const where of bagsIn) {
        const n = Math.min(count, bags[where][item] ?? 0)
        if (n > 0) bags[where] = put(bags[where], item, -n)
        count -= n
      }
      return { ...world, bags }
    },
    clock: (world) => world.clock,
    apply(world, effect, who) {
      const character = String(effect.with['character'] ?? who)
      const without = (list: string[]) => list.filter((c) => c !== character)
      switch (effect.do) {
        case 'advance-clock': return { ...world, clock: world.clock + secondsOf(effect.with as Duration) }
        case 'join': return { ...world, party: [...without(world.party), character], here: without(world.here) }
        case 'part': return { ...world, party: without(world.party), here: [...without(world.here), character] }
        case 'arrive': return { ...world, here: [...without(world.here), character] }
        case 'walk-off': return { ...world, here: without(world.here) }
        default: return { ...world, done: [...world.done, effect] }
      }
    },
    setFate: (world, character, fate) => {
      const { [character]: _, ...rest } = world.fates
      return { ...world, fates: fate === 'alive' ? rest : { ...rest, [character]: fate } }
    },
    setHostile: (world, character, hostile) => ({ ...world, hostile: [...world.hostile.filter((c) => c !== character), ...(hostile ? [character] : [])].sort() }),
    witnesses: (world, victim) => [...world.here, ...world.party].filter((c) => c !== victim && world.fates[c] === undefined),
    outlook(world, check): Outlook {
      const bonus = bonusOf(world, check)
      if (bonus === null) return { possible: false, because: `needs training in ${check.skill}` }
      return { possible: true, bonus, chance: chanceOf(check, bonus) }
    },
    check(world, check) {
      const bonus = bonusOf(world, check) ?? 0
      let next = world
      let natural: number
      if (world.rolls.length > 0) {
        natural = world.rolls[0]!
        next = { ...world, rolls: world.rolls.slice(1) }
      } else if (check.seed !== null) natural = (hash('d20', check.seed) % 20) + 1
      else {
        natural = (hash('d20', world.dice) % 20) + 1
        next = { ...world, dice: world.dice + 1 }
      }
      return { status: 'rolled', world: next, success: beats(check, natural, bonus), natural, bonus, total: natural + bonus }
    },
    save: (world) => world as unknown as Json,
    load: (json) => structuredClone(json) as unknown as RefWorld,
  }
}
