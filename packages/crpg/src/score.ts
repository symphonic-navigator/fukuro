// The score: a turn that is written down before it is played, deed by deed, for everybody who acts together.
// It looks ahead with the real rules and dice that show what one hopes for. Nothing here changes the game.
import { answer, currentActor, execute, goodFaces, hopedDice, look, optionsFor, together, whyNot, type AnyCommand, type Content, type GameEvent, type GameState } from '@fukuro/rules'
import { decide } from './ai.ts'
import { throwsOf, type Throw } from './throws.ts'

export interface Note { id: number; command: AnyCommand & { actor: string }; /** Not before this beat, if somebody wants it to wait. */ wish?: number }
/** What a deed is worth at one moment, in numbers that can be compared. */
export interface Worth {
  /** Why it can't be done then. */
  problem: string | null
  /** The first die that decides it: its own, or that of whoever resists. Null if none is thrown. */
  die: Throw | null
  /** Sides of that die that are good for us. */
  good: number
  /** Damage in the middle, if it works. */
  harm: number
  heal: number
}
export interface Link {
  from: number
  /** What the later deed has from the earlier one: sides of the die, damage, or that it can be done at all. */
  sides: number
  harm: number
  opens: boolean
  helps: boolean
}
export interface Outlook extends Worth { note: Note; beat: number; links: Link[]; /** It would decide the fight. */ wins: boolean }
export interface Rehearsal { notes: Outlook[]; beats: number; /** How things stand if everything goes well. */ state: GameState }

/** Whoever has the turn hands it over if somebody else is meant. */
export function handOver(state: GameState, to: string, content: Content): GameState | null {
  const now = state.encounter && currentActor(state.encounter)
  if (!now || now === to) return state
  if (!look(state, content, (w) => together(w)).includes(to)) return null
  const result = execute(state, { type: 'switch', actor: now, to }, content)
  return result.status === 'done' ? result.state : null
}
/** The same deed from where one stands by then: a walk needs another path. */
export function refit(command: Note['command'], state: GameState, content: Content): Note['command'] {
  if (command.type !== 'move' && command.type !== 'withdraw') return command
  const end = (command['path'] as { x: number; y: number }[]).at(-1)!
  const move = look(state, content, (w) => optionsFor(w, command.actor)).moves.find((m) => m.at.x === end.x && m.at.y === end.y)
  return move ? { ...command, path: move.path } : command
}
/** Did everything that was thrown go our way? */
export const wentWell = (events: GameEvent[], state: GameState, content: Content, side: string): boolean =>
  events.flatMap((e) => throwsOf(e, state, content)).filter((t) => t.kind !== 'confirm').every((t) => t.good === (state.creatures[t.who]?.side === side))

/** From an ordinary number to the highest one: the first that is enough. */
const HOPES = [11, 14, 17, 19, 20]
interface Tried { worth: Worth; state: GameState | null; wins: boolean }
function attempt(before: GameState, { command }: Note, content: Content): Tried {
  const no = (problem: string): Tried => ({ worth: { problem, die: null, good: 0, harm: 0, heal: 0 }, state: null, wins: false })
  const { actor } = command
  const side = before.creatures[actor]?.side
  if (side === undefined) return no('is not there')
  const ready = handOver(before, actor, content)
  if (!ready) return no('does not act now')
  const fitting = refit(command, ready, content)
  const reason = whyNot(ready, fitting, content)
  if (reason) return no(reason)
  // Whoever tries out the game has a wish for the real roll, not for looking ahead.
  const { arranged: _, ...unarranged } = ready
  let last: Tried | null = null
  for (const us of HOPES) {
    let result = execute({ ...unarranged, dice: hopedDice(side, us) }, fitting, content)
    while (result.status === 'question') result = answer(result.state, decide(result.question, result.preview, content), content)
    if (result.status === 'rejected') return no(result.reason)
    const { state, events } = result
    const throws = events.flatMap((e) => throwsOf(e, state, content))
    const die = throws.find((t) => t.who === actor) ?? throws.find((t) => t.kind === 'save' && state.creatures[t.who]?.side !== side) ?? null
    const own = die?.who === actor
    const sum = (type: 'damage' | 'heal') => events.reduce((total, e) => total + (e.type === type && (state.creatures[e.target]?.side === side) === (type === 'heal') ? e.amount : 0), 0)
    const winner = state.encounter?.winner ?? null
    // The look ahead goes on after a victory, so that the rest can still be written.
    const next = { ...state, dice: before.dice, ...(before.arranged ? { arranged: before.arranged } : {}), ...(state.encounter ? { encounter: { ...state.encounter, winner: null } } : {}) }
    last = { worth: { problem: null, die, good: die ? (own ? goodFaces(die.faces) : 20 - goodFaces(die.faces)) : 20, harm: sum('damage'), heal: sum('heal') }, state: next, wins: winner === side }
    if (wentWell(events, state, content, side)) break
  }
  return last!
}

export class Rehearser {
  readonly content: Content
  #base: GameState | null = null
  #known = new Map<string, Tried>()
  constructor(content: Content) { this.content = content }

  /** Everything before is part of the key, so a change at the end costs nothing for the beginning. */
  #run(base: GameState, notes: Note[]): Tried[] {
    if (base !== this.#base) (this.#base = base, this.#known.clear())
    let state = base
    let key = ''
    let won = false
    return notes.map((note) => {
      key += `|${JSON.stringify(note.command)}`
      let tried = this.#known.get(key)
      if (!tried) {
        tried = attempt(state, note, this.content)
        this.#known.set(key, tried)
      }
      if (won) tried = { ...tried, worth: { ...tried.worth, problem: 'the fight is won by then' } }
      won ||= tried.wins
      if (tried.state) ({ state } = tried)
      return tried
    })
  }
  rehearse(base: GameState, notes: Note[]): Rehearsal {
    let order = notes
    let found = this.#look(base, order)
    // Deeds that don't need each other may change places, so that the list is in the order of the beats.
    for (let i = 0; i < 3; i++) {
      const sorted = found.map((o, at) => ({ o, at })).sort((a, b) => a.o.beat - b.o.beat || a.at - b.at).map(({ o }) => o.note)
      if (sorted.every((n, at) => n === order[at])) break
      order = sorted
      found = this.#look(base, order)
    }
    const tried = this.#run(base, order)
    return { notes: found, beats: Math.max(0, ...found.map((o) => o.beat + 1)), state: tried.findLast((t) => t.state !== null)?.state ?? base }
  }
  #look(base: GameState, notes: Note[]): Outlook[] {
    const whole = this.#run(base, notes)
    const links: Link[][] = notes.map(() => [])
    // Without this one: what becomes of the later ones?
    notes.forEach((from, i) => {
      if (whole[i]!.worth.problem !== null) return
      const rest = this.#run(base, notes.filter((_, at) => at !== i))
      for (let j = i + 1; j < notes.length; j++) {
        const [now, without] = [whole[j]!.worth, rest[j - 1]!.worth]
        const opens = now.problem === null && without.problem !== null
        const closes = now.problem !== null && without.problem === null
        const both = now.problem === null && without.problem === null
        const sides = both ? now.good - without.good : 0
        const harm = both ? now.harm + now.heal - without.harm - without.heal : 0
        if (opens || closes || sides !== 0 || harm !== 0) links[j]!.push({ from: from.id, sides, harm, opens, helps: opens || (!closes && (sides || harm) > 0) })
      }
    })
    const at = new Map(notes.map((n, i) => [n.id, i]))
    const beats: number[] = []
    return notes.map((note, i) => {
      // One deed after the other for each of them, and nobody before what they need.
      const own = notes.slice(0, i).flatMap((n, k) => (n.command.actor === note.command.actor ? [beats[k]!] : []))
      const needed = links[i]!.map((l) => beats[at.get(l.from)!]!)
      const beat = Math.max(note.wish ?? 0, 0, ...own.map((b) => b + 1), ...needed.map((b) => b + 1))
      beats.push(beat)
      // Only the last step of a chain is a line: a trip helps, not the walk before it.
      const direct = links[i]!.filter((l) => !links[i]!.some((m) => m.from !== l.from && links[at.get(m.from)!]!.some((x) => x.from === l.from)))
      return { ...whole[i]!.worth, note, beat, links: direct, wins: whole[i]!.wins }
    })
  }
}
