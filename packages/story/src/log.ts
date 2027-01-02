// The memory of the story: every entry in order, and quick answers about them.
import type { ParamsOf } from './host.ts'
import { keyOf } from './names.ts'
import type { StoryEvent } from './state.ts'

/** Entries the engine writes. A game adds its own in its vocabulary. */
export const EVENTS: Record<string, { params: ParamsOf; doc: string }> = {
  talk: { params: { dialogue: 'dialogue', who: 'text', player: 'text' }, doc: 'A conversation began.' },
  said: { params: { dialogue: 'dialogue', node: 'text' }, doc: 'A node was entered. "open" and "locked" list the options that were shown, "lines" what was said.' },
  chosen: { params: { option: 'text', dialogue: 'dialogue', who: 'text', player: 'text' }, doc: 'An option was picked.' },
  check: { params: { check: 'text', skill: 'text', roller: 'text', success: 'flag', 'critical?': 'text', 'noticed?': 'flag' }, doc: 'A roll in a conversation. "critical" is success or failure, if a natural 20 or 1 led to an outcome of its own. "noticed" is true if somebody has noticed what helped. It is written down once it is final, however often it was rolled.' },
  left: { params: { dialogue: 'dialogue', early: 'flag' }, doc: 'A conversation ended.' },
  gained: { params: { item: 'item', count: 'number' }, doc: 'The player has more of an item than at the last commit.' },
  lost: { params: { item: 'item', count: 'number' }, doc: 'The player has less of an item than at the last commit.' },
  entered: { params: { place: 'place' }, doc: 'The party entered a place.' },
  attacked: { params: { character: 'character', by: 'text' }, doc: 'Somebody was attacked. "witnesses" noticed it.' },
  fate: { params: { character: 'character', is: 'text', was: 'text', by: 'text' }, doc: 'What became of a character. "witnesses" noticed it.' },
  hostile: { params: { character: 'character', now: 'flag' }, doc: 'A character turned against the party, or made peace.' },
  action: { params: { action: 'text', outcome: 'text' }, doc: 'A fight, a trade or the like is over.' },
  quest: { params: { quest: 'text', is: 'text', outcome: 'text' }, doc: 'A quest changed its status.' },
  renamed: { params: { quest: 'text', name: 'text', before: 'text' }, doc: 'A quest the player knows has another name now: see `names` of a quest.' },
  objective: { params: { objective: 'text', quest: 'text', is: 'text' }, doc: 'An objective was done, or passed.' },
  deed: { params: { deed: 'text', who: 'text' }, doc: 'Somebody of the party has done something that people can mind. "heard" lists whom it has moved.' },
  step: { params: { state: 'text', of: 'text', toward: 'text', step: 'text', is: 'text' }, doc: 'A number has reached a step, or left it: "is" says "reached" or "left". "toward" is only there for states from one to another. "state" has to be named.' },
  moved: { params: { state: 'text', owner: 'text', by: 'number' }, doc: 'A number that players see somewhere has moved. It is there for the interface: conditions ask for the state, or for `step`. "owner" is whose it is, or "a>b", "source" what has done it.' },
  barked: { params: { bark: 'text', line: 'text', who: 'text' }, doc: 'Somebody has said something in passing. "text" is what the player read.' },
  'wants-to-talk': { params: { dialogue: 'dialogue', who: 'character' }, doc: 'Somebody has something to say from now on, and waits for a quiet moment: see `wants-to-talk` of a dialogue. "who" is its voice.' },
  'too-late': { params: { dialogue: 'dialogue', who: 'character' }, doc: 'Somebody wanted to talk, nobody has listened, and now the story has overtaken it.' },
  reacted: { params: { reaction: 'text' }, doc: 'A reaction fired.' },
}

const NONE: readonly StoryEvent[] = []

/**
 * Answers questions about a log without reading all of it. It grows in layers: a working copy adds a layer of its own
 * and never touches the ones below, so older games keep their view of the past.
 */
export class LogIndex {
  #below: LogIndex | null
  #depth: number
  /** Under the type, and under the type with each of its words, such as "entered place place.crypt". */
  #byType = new Map<string, StoryEvent[]>()
  /** What "ofType" has put together from all layers. The ones below never change. */
  #all = new Map<string, readonly StoryEvent[]>()
  /** What was found for questions that mean the same whoever asks. */
  #answers = new WeakMap<object, { from: unknown; found: readonly StoryEvent[] }>()
  #chosen = new Set<string>()
  #offered = new Set<string>()
  #most = new Map<string, number>()

  constructor(below: LogIndex | null = null) {
    this.#below = below
    this.#depth = below ? below.#depth + 1 : 0
    // Many layers would make every question slow.
    if (this.#depth > 40) {
      const layers: LogIndex[] = []
      for (let layer = below; layer; layer = layer.#below) layers.unshift(layer)
      this.#below = null
      this.#depth = 0
      for (const layer of layers) {
        for (const [type, events] of layer.#byType) this.#byType.set(type, [...(this.#byType.get(type) ?? []), ...events])
        for (const key of layer.#chosen) this.#chosen.add(key)
        for (const key of layer.#offered) this.#offered.add(key)
        for (const [item, n] of layer.#most) this.#most.set(item, Math.max(n, this.#most.get(item) ?? 0))
      }
    }
  }
  add(event: StoryEvent): void {
    this.#answers = new WeakMap()
    this.#file(event.type, event)
    for (const [field, value] of Object.entries(event)) {
      if (field === 'type') continue
      for (const word of new Set([value].flat())) if (typeof word === 'string') this.#file(`${event.type} ${field} ${keyOf(word)}`, event)
    }
    if (event.type === 'chosen') this.#chosen.add(keyOf(String(event['option'])))
    if (event.type === 'said') for (const id of event['open'] as string[]) this.#offered.add(keyOf(id))
    // What somebody began with was never gained. It is noticed when it goes.
    const had = event.type === 'gained' ? Number(event['have']) : event.type === 'lost' ? Number(event['have']) + Number(event['count']) : 0
    if (had > 0) this.#most.set(String(event['item']), Math.max(had, this.#most.get(String(event['item'])) ?? 0))
  }
  #file(under: string, event: StoryEvent): void {
    this.#all.delete(under)
    const list = this.#byType.get(under)
    if (list) list.push(event)
    else this.#byType.set(under, [event])
  }
  /** Entries of a type with a word in a field, oldest first. */
  with(type: string, field: string, word: string): readonly StoryEvent[] {
    return this.ofType(`${type} ${field} ${keyOf(word)}`)
  }
  /** What "find" finds among the entries of a type. Where a layer has none of them, the one below knows it already. `from`: what else the answer depends on. */
  answer(question: object, type: string, from: unknown, find: (index: LogIndex) => readonly StoryEvent[]): readonly StoryEvent[] {
    const known = this.#answers.get(question)
    if (known && known.from === from) return known.found
    const found = this.#below && !this.#byType.has(type) ? this.#below.answer(question, type, from, find) : find(this)
    this.#answers.set(question, { from, found })
    return found
  }
  chosen(option: string): boolean {
    return this.#chosen.has(keyOf(option)) || (this.#below?.chosen(option) ?? false)
  }
  offered(option: string): boolean {
    return this.#offered.has(keyOf(option)) || (this.#below?.offered(option) ?? false)
  }
  /** The most of an item that the player ever had at the end of a commit. */
  most(item: string): number {
    return Math.max(this.#most.get(item) ?? 0, this.#below?.most(item) ?? 0)
  }
  /** All entries of a type, oldest first. */
  ofType(type: string): readonly StoryEvent[] {
    const known = this.#all.get(type)
    if (known) return known
    const own = this.#byType.get(type) ?? NONE
    const older = this.#below?.ofType(type) ?? NONE
    const all = older.length === 0 ? own : own.length === 0 ? older : [...older, ...own]
    this.#all.set(type, all)
    return all
  }
}

const known = new WeakMap<readonly StoryEvent[], LogIndex>()
export function indexOf(log: readonly StoryEvent[]): LogIndex {
  let index = known.get(log)
  if (!index) {
    index = new LogIndex()
    for (const event of log) index.add(event)
    known.set(log, index)
  }
  return index
}
export const remember = (log: readonly StoryEvent[], index: LogIndex): void => void known.set(log, index)
