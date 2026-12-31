// The score: a turn that is written down before it is played, deed by deed, for everybody who acts together.
// It looks ahead with the real rules and dice that show what one hopes for. Nothing here changes the game.
import { answer, currentActor, execute, goodFaces, hopedDice, look, movesOf, together, whyNot, type AnyCommand, type Content, type GameEvent, type GameState } from '@fukuro/rules'
import { decide } from './ai.ts'
import { offersOf } from './offers.ts'
import { decides, throwsOf, type Throw } from './throws.ts'

export interface Note { id: number; command: AnyCommand & { actor: string }; /** Not before this beat, if somebody wants it to wait. */ wish?: number; /** So many times everybody who acts together has finished their turns before it. Left out: not at all. */ bar?: number }
/** What a deed is worth at one moment, in numbers that can be compared. */
export interface Worth {
  /** Why it can't be done then. */
  problem: string | null
  /** The first die that decides it: its own, or that of whoever resists. Null if none is thrown. */
  die: Throw | null
  /** Nothing at all is left to chance: no die, no armor in the way of a spell, no spell resistance. */
  sure: boolean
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
export interface Rehearsal { notes: Outlook[]; beats: number; /** How things stand if everything goes well, except for a blow that would win the fight: what comes after it is only needed if it fails. */ state: GameState }

/** On paper the fight goes on after a victory, so that the rest can still be written. */
const undecided = (state: GameState): GameState => (state.encounter ? { ...state, encounter: { ...state.encounter, winner: null } } : state)
/** The same on paper: a victory that is only hoped for does not end anything. */
export function handOverOnPaper(state: GameState, to: string, content: Content): GameState | null {
  const next = handOver(state, to, content)
  return next && next !== state ? undecided(next) : next
}
/** Whoever has the turn hands it over if somebody else is meant. */
export function handOver(state: GameState, to: string, content: Content): GameState | null {
  const now = state.encounter && currentActor(state.encounter)
  if (!now || now === to) return state
  if (!look(state, content, (w) => together(w)).includes(to)) return null
  const result = execute(state, { type: 'switch', actor: now, to }, content)
  return result.status === 'done' ? result.state : null
}
/** A turn that can be written: whose, and after how many bar lines. */
export interface Seat { who: string; bar: number }
/** Who can be written in here, in the order of their turns. */
export function seats(state: GameState, content: Content, bar = 0): Seat[] {
  if (!state.encounter || state.encounter.winner !== null) return []
  const place = new Map(state.encounter.order.map((e, i) => [e.creature, [-e.initiative, i] as const]))
  return look(state, content, (w) => together(w).filter((id) => w.rule(id, 'can-act'))).map((who) => ({ who, bar }))
    .sort((a, b) => place.get(a.who)![0] - place.get(b.who)![0] || place.get(a.who)![1] - place.get(b.who)![1])
}
/**
 * The bar line: everybody who acts together finishes their turn. If one of the same hand comes next, the score goes on with them,
 * with everything that a new turn or round brings. Otherwise `who` acts first, and the paper ends here.
 */
export function nextBar(state: GameState, content: Content): { state: GameState | null; who: string | null } {
  const { encounter } = state
  const first = encounter && encounter.winner === null ? currentActor(encounter) : null
  if (!first) return { state: null, who: null }
  const hand = (s: GameState, id: string) => look(s, content, (w) => `${w.sideOf(id)} ${w.handOf(id)}`)
  const ours = hand(state, first)
  const left = new Set(look(state, content, (w) => together(w)).filter((id) => !encounter!.ended.includes(id)))
  let now = state
  for (let actor: string | null = first; actor !== null && left.delete(actor); actor = now.encounter && currentActor(now.encounter)) {
    let result = execute(now, { type: 'end-turn', actor }, content)
    while (result.status === 'question') result = answer(result.state, decide(result.question, result.preview, content), content)
    if (result.status === 'rejected') return { state: null, who: actor }
    now = result.state
    if (!now.encounter || now.encounter.winner !== null) return { state: null, who: null }
  }
  const next = now.encounter ? currentActor(now.encounter) : null
  return next !== null && hand(now, next) === ours ? { state: now, who: null } : { state: null, who: next }
}
/** The same deed from where one stands by then: a walk needs another path. */
export function refit(command: Note['command'], state: GameState, content: Content): Note['command'] {
  if (command.type !== 'move' && command.type !== 'withdraw') return command
  const end = (command['path'] as { x: number; y: number }[]).at(-1)!
  const move = look(state, content, (w) => movesOf(w, command.actor)).find((m) => m.at.x === end.x && m.at.y === end.y)
  return move ? { ...command, path: move.path } : command
}
/** Everybody who lies on the ground or is dead. */
export const fallen = (state: GameState, content: Content): Set<string> => look(state, content, (w) => new Set(Object.keys(state.creatures).filter((id) => !w.isUp(id))))
/** Deeds that are meant for the fallen themselves. */
const FOR_THE_FALLEN = ['targets-dead', 'only-dying']
/**
 * Deeds that nobody needs any more: everybody they are aimed at is an enemy who has fallen. With them goes a walk that led only there.
 * Whoever is in `known` lay there before, so a deed against them is meant that way.
 */
export function needless(notes: readonly Pick<Outlook, 'note' | 'links'>[], state: GameState, content: Content, known: ReadonlySet<string>): Set<number> {
  const down = fallen(state, content)
  const found = look(state, content, (w) => new Set(notes.filter(({ note: { command } }) => {
    const { actor, action: name, target, targets } = command as Note['command'] & { action?: unknown; target?: unknown; targets?: unknown }
    const at = [...(Array.isArray(targets) ? targets : []), target].filter((id): id is string => typeof id === 'string')
    const action = typeof name === 'string' ? content.action(name) : undefined
    if (action && (action.aid || action.tags.some((t) => FOR_THE_FALLEN.includes(t)))) return false
    return at.length > 0 && at.every((id) => down.has(id) && !known.has(id) && !w.isAlly(actor, id))
  }).map(({ note }) => note.id)))
  // From behind, so that a walk before a walk goes as well.
  for (const { note } of [...notes].reverse()) {
    if (note.command.type !== 'move') continue
    const uses = notes.flatMap((n) => n.links.filter((l) => l.from === note.id && (l.helps || l.opens)).map((l) => ({ id: n.note.id, opens: l.opens })))
    const later = notes.slice(notes.findIndex((n) => n.note.id === note.id) + 1).filter((n) => n.note.command.actor === note.command.actor)
    if (uses.some((l) => l.opens) && uses.every((l) => found.has(l.id)) && later.every((n) => found.has(n.note.id))) found.add(note.id)
  }
  return found
}
/** Did everything that was thrown go our way? */
export const wentWell = (events: GameEvent[], state: GameState, content: Content, side: string): boolean =>
  events.flatMap((e) => throwsOf(e, state, content)).filter(decides).every((t) => t.good === (state.creatures[t.who]?.side === side))

/** From an ordinary number to the highest one: the first that is enough. */
const HOPES = [11, 14, 17, 19, 20]
/** Our die and theirs, if it goes wrong. */
const FEARS = [[1, 2], [1, 20]] as const
interface Tried { worth: Worth; state: GameState | null; wins: boolean; /** It would win the fight: how things stand if the dice go against us instead. Null: it wins anyway. */ missed: GameState | null; /** Damage to our own side. */ hurts: number }
const no = (problem: string): Tried => ({ worth: { problem, die: null, sure: false, good: 0, harm: 0, heal: 0 }, state: null, wins: false, missed: null, hurts: 0 })
function attempt(before: GameState, { command }: Note, content: Content): Tried {
  const { actor } = command
  const side = before.creatures[actor]?.side
  if (side === undefined) return no('is not there')
  const ready = handOverOnPaper(before, actor, content)
  if (!ready) return no('does not act now')
  const fitting = refit(command, ready, content)
  const reason = whyNot(ready, fitting, content)
  if (reason) return no(reason)
  // Whoever tries out the game has a wish for the real roll, not for looking ahead.
  const { arranged: _, ...unarranged } = ready
  const run = (us: number, them?: number) => {
    let result = execute({ ...unarranged, dice: hopedDice(side, us, them) }, fitting, content)
    while (result.status === 'question') result = answer(result.state, decide(result.question, result.preview, content), content)
    return result
  }
  const onward = (state: GameState): GameState => ({ ...state, dice: before.dice, ...(before.arranged ? { arranged: before.arranged } : {}) })
  let last: Tried | null = null
  for (const us of HOPES) {
    const result = run(us)
    if (result.status === 'rejected') return no(result.reason)
    const { state, events } = result
    // Getting through spell resistance comes before the die of the deed itself.
    const throws = events.filter((e) => e.type !== 'check' || e.check !== 'spell-resistance').flatMap((e) => throwsOf(e, state, content)).filter(decides)
    const die = throws.find((t) => t.who === actor) ?? throws.find((t) => t.kind === 'save' && state.creatures[t.who]?.side !== side) ?? null
    const own = die?.who === actor
    const sum = (type: 'damage' | 'heal') => events.reduce((total, e) => total + (e.type === type && (state.creatures[e.target]?.side === side) === (type === 'heal') ? e.amount : 0), 0)
    const winner = state.encounter?.winner ?? null
    // The look ahead goes on after a victory, so that the rest can still be written.
    const next = undecided(onward(state))
    last = { worth: { problem: null, die, sure: die === null && !events.some((e) => e.type === 'check' || (e.type === 'roll' && e.use === 'chance')), good: die ? (own ? goodFaces(die.faces) : 20 - goodFaces(die.faces)) : 20, harm: sum('damage'), heal: sum('heal') }, state: next, wins: winner === side, missed: null, hurts: events.reduce((n, e) => n + (e.type === 'damage' && state.creatures[e.target]?.side === side ? e.amount : 0), 0) }
    if (wentWell(events, state, content, side)) break
  }
  // What comes after a victory on paper is only needed if it fails. First only our own die goes wrong, then theirs go well, too.
  if (last!.wins) for (const [us, them] of FEARS) {
    const result = run(us, them)
    if (result.status !== 'done' || result.state.encounter?.winner !== null) continue
    last!.missed = onward(result.state)
    break
  }
  return last!
}

export class Rehearser {
  readonly content: Content
  #base: GameState | null = null
  #known = new Map<string, Tried>()
  #lines = new Map<string, ReturnType<typeof nextBar>>()
  constructor(content: Content) { this.content = content }

  /** Everything before is part of the key, so a change at the end costs nothing for the beginning. */
  #run(base: GameState, notes: Note[]): Tried[] {
    if (base !== this.#base) (this.#base = base, this.#known.clear(), this.#lines.clear())
    let state = base
    let key = ''
    let won = false
    let bar = 0
    return notes.map((note) => {
      // The bar lines before it, each worked out once for the same beginning.
      for (; bar < (note.bar ?? 0); bar++) {
        const line = this.#line(state, key)
        if (!line.state) return no(line.who === null ? 'the fight is over by then' : `${state.creatures[line.who]?.name ?? 'Somebody else'} acts first`)
        ;({ state } = line)
        key += '|'
      }
      key += `|${JSON.stringify(note.command)}`
      let tried = this.#known.get(key)
      if (!tried) {
        tried = attempt(state, note, this.content)
        this.#known.set(key, tried)
      }
      if (won) tried = { ...tried, worth: { ...tried.worth, problem: 'the fight is won by then' } }
      won ||= tried.wins && tried.missed === null
      // Whatever is written after the last blow is for the case that it fails.
      state = tried.missed ?? tried.state ?? state
      return tried
    })
  }
  #line(state: GameState, key: string): ReturnType<typeof nextBar> {
    let line = this.#lines.get(key)
    if (!line) this.#lines.set(key, (line = hopeful(state, this.content)))
    return line
  }
  /** How things stand at the beginning of each bar that can be written, the first one included. One more than has been written, if one of ours comes next. */
  bars(base: GameState, notes: Note[]): GameState[] {
    const last = Math.max(0, ...notes.map((n) => n.bar ?? 0))
    const found: GameState[] = [base]
    for (let bar = 0; bar <= last; bar++) {
      const until = notes.filter((n) => (n.bar ?? 0) <= bar)
      const line = this.#line(this.rehearse(base, until).state, `bars ${JSON.stringify(until.map((n) => [n.bar ?? 0, n.command]))}`)
      if (!line.state) break
      found.push(line.state)
    }
    return found
  }
  rehearse(base: GameState, notes: Note[]): Rehearsal {
    let order = [...notes].sort((a, b) => (a.bar ?? 0) - (b.bar ?? 0))
    let found = this.#look(base, order)
    // Deeds that don't need each other may change places, so that the list is in the order of the beats.
    for (let i = 0; i < 3; i++) {
      const sorted = found.map((o, at) => ({ o, at })).sort((a, b) => (a.o.note.bar ?? 0) - (b.o.note.bar ?? 0) || a.o.beat - b.o.beat || a.at - b.at).map(({ o }) => o.note)
      if (sorted.every((n, at) => n === order[at])) break
      order = sorted
      found = this.#look(base, order)
    }
    const tried = this.#run(base, order)
    return { notes: found, beats: Math.max(0, ...found.map((o) => o.beat + 1)), state: tried.reduce((state, t) => t.missed ?? t.state ?? state, base) }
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
      // Nor before anything of an earlier turn.
      const earlier = notes.slice(0, i).flatMap((n, k) => ((n.bar ?? 0) < (note.bar ?? 0) ? [beats[k]!] : []))
      const beat = Math.max(note.wish ?? 0, 0, ...own.map((b) => b + 1), ...needed.map((b) => b + 1), ...earlier.map((b) => b + 1))
      beats.push(beat)
      // Only the last step of a chain is a line: a trip helps, not the walk before it.
      const direct = links[i]!.filter((l) => !links[i]!.some((m) => m.from !== l.from && links[at.get(m.from)!]!.some((x) => x.from === l.from)))
      return { ...whole[i]!.worth, note, beat, links: direct, wins: whole[i]!.wins }
    })
  }
  /** Puts a deed where it does the most for the others: at the end of its turn, or in front of somebody it helps. */
  place(base: GameState, notes: Note[], note: Note): { notes: Note[]; before: number | null } {
    const bar = note.bar ?? 0
    const old = this.rehearse(base, notes).notes.map((o) => o.note)
    const last = this.rehearse(base, [...old, note]).notes
    let best = { notes: last.map((o) => o.note), before: null as number | null, worth: total(last, note.id) }
    old.forEach((there, i) => {
      // Never in front of what one has written for oneself before, and never into another turn.
      if ((there.bar ?? 0) !== bar || old.slice(i).some((n) => (n.bar ?? 0) === bar && n.command.actor === note.command.actor)) return
      const list = [...old.slice(0, i), note, ...old.slice(i)]
      // Who needs whom takes a run for every deed. Most places are no better, and a single run says so.
      const tried = this.#run(base, list)
      if (tried[i]!.worth.problem !== null || total(tried.map(({ worth }, at) => ({ ...worth, note: list[at]! })), note.id) <= best.worth + 0.01) return
      const found = this.rehearse(base, list).notes
      if (found.find((o) => o.note.id === note.id)!.problem !== null) return
      const worth = total(found, note.id)
      if (worth > best.worth + 0.01) best = { notes: found.map((o) => o.note), before: (found.find((o) => o.links.some((l) => l.from === note.id && l.helps))?.note ?? there).id, worth }
    })
    return { notes: best.notes, before: best.before }
  }
  /** Everything a page needs, at once. */
  work(base: GameState, { notes: list, place, help }: Task): Sheet {
    const placed = place ? this.place(base, list, place) : null
    const notes = placed?.notes ?? this.rehearse(base, list).notes.map((o) => o.note)
    const found = this.rehearse(base, notes)
    const barsOf = [...new Set(notes.map((n) => n.bar ?? 0))]
    const ends = Object.fromEntries(barsOf.map((bar) => [bar, bar === Math.max(...barsOf) ? found.state : this.rehearse(base, notes.filter((n) => (n.bar ?? 0) <= bar)).state]))
    const starts = this.bars(base, notes)
    return { notes, found, starts, ends, before: placed?.before ?? null, helps: help === undefined ? null : this.#helps(base, found, starts, help) }
  }
  /** Everybody else tries everything they can on paper. */
  #helps(base: GameState, { notes }: Rehearsal, starts: GameState[], id: number): Help[] {
    const at = notes.findIndex((o) => o.note.id === id)
    if (at < 0) return []
    const goal = notes[at]!.note
    const bar = goal.bar ?? 0
    const before = notes.slice(0, at).map((o) => o.note)
    // As it stands right before the deed.
    const stand = before.some((n) => (n.bar ?? 0) === bar) || bar === 0 ? this.rehearse(base, before).state : starts[bar]
    const offers = stand ? seats(stand, this.content).flatMap(({ who }) => { const ready = who === goal.command.actor ? null : handOver(stand, who, this.content); return ready ? offersOf(ready, this.content, who, goal.command) : [] }) : []
    return this.helpers(base, notes.map((o) => o.note), id, offers)
  }
  /** Who could do something for this deed: every offer is tried in front of it. The best come first. */
  helpers(base: GameState, notes: Note[], id: number, offers: Note['command'][], most = 5): Help[] {
    const old = this.rehearse(base, notes).notes
    const i = old.findIndex((o) => o.note.id === id)
    const goal = old[i]
    if (!goal) return []
    const list = old.map((o) => o.note)
    const bar = goal.note.bar === undefined ? {} : { bar: goal.note.bar }
    const found = offers.flatMap((command): Help[] => {
      if (command.actor === goal.note.command.actor) return []
      // Only what is needed is tried: the deed itself first, and the rest if it is of any use.
      const tried = this.#run(base, [...list.slice(0, i), { id: -1, command, ...bar }, ...list.slice(i)])
      const [mine, then] = [tried[i]!.worth, tried[i + 1]!.worth]
      if (mine.problem !== null || then.problem !== null || tried[i]!.hurts > 0) return []
      // Nobody else may lose their deed for it.
      if (tried.slice(i + 1).some((t, k) => t.worth.problem !== null && old[i + k]!.problem === null)) return []
      const opens = goal.problem !== null
      const [sides, harm] = opens ? [0, 0] : [then.good - goal.good, then.harm + then.heal - goal.harm - goal.heal]
      return opens || sides > 0 || (sides === 0 && harm > 0) ? [{ command, sides, harm, opens, good: mine.good, die: mine.die !== null, sure: mine.sure, at: i }] : []
    })
    const gain = (h: Help) => (h.opens ? 20 : h.sides + h.harm / 3) * h.good
    // Of several ways to do the same, the best is enough.
    const kind = ({ command }: Help) => { const c = command as Record<string, unknown> & Note['command']; return JSON.stringify([c.actor, c.type, c['spell'] ?? c['action']]) }
    const best = found.sort((a, b) => gain(b) - gain(a))
    return best.filter((h, i) => best.findIndex((o) => kind(o) === kind(h)) === i).slice(0, most)
  }
}
/** What somebody could do for a deed, tried out. */
export interface Help {
  command: Note['command']
  sides: number
  harm: number
  opens: boolean
  /** Its own good sides, and whether it throws at all. */
  good: number
  die: boolean
  /** Nothing is left to chance. */
  sure: boolean
  /** Where in the list it would stand. */
  at: number
}
/** Something to work out on paper, as plain data, so that another thread can do it as well. `place`: this note is written where it does the most. `help`: who could do something for the note with this number? */
export interface Task { notes: Note[]; place?: Note; help?: number }
/** A page with everything that has to be worked out for it. */
export interface Sheet {
  /** In the order of their beats. */
  notes: Note[]
  found: Rehearsal
  /** How things stand at the beginning of each bar that can be written. */
  starts: GameState[]
  /** How things stand at the end of each bar that has something written in it. */
  ends: Record<number, GameState>
  /** The note in front of which `place` was written, because it helps there. */
  before: number | null
  helps: Help[] | null
}
/** What a page is worth without one of its deeds, to compare two orders. */
const total = (found: readonly (Worth & { note: Note })[], leave: number): number => found.filter((o) => o.note.id !== leave).reduce((n, o) => n + (o.problem !== null ? -200 : 0) + o.good * (1 + o.harm / 20) + o.harm + o.heal, 0)
/** How often everything goes well, from 0 to 1. What stands behind a victory is not needed for it. */
export const chanceOf = (notes: Outlook[]): number => notes.slice(0, notes.findIndex((o) => o.wins) + 1 || notes.length).filter((o) => o.problem === null && o.die !== null).reduce((n, o) => (n * o.good) / 20, 1)
/** The bar line on paper: whoever is ours resists what they can, and the real dice are left alone. */
function hopeful(state: GameState, content: Content): ReturnType<typeof nextBar> {
  const actor = state.encounter && currentActor(state.encounter)
  const side = actor ? state.creatures[actor]?.side : undefined
  if (side === undefined) return { state: null, who: null }
  const { arranged, ...rest } = state
  const line = nextBar({ ...rest, dice: hopedDice(side, HOPES[0]!) }, content)
  return line.state ? { ...line, state: { ...line.state, dice: state.dice, ...(arranged ? { arranged } : {}) } } : line
}
