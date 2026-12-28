// The score on the screen: a turn written down before it is played. The looking ahead is done in @fukuro/crpg,
// this keeps the notes, plays them beat by beat, and stops when the melody breaks.
import { handOver, keyOf, kit, Rehearser, steeredBy, type Ability, type Link, type Note, type Outlook, type Rehearsal, type Shortcut } from '@fukuro/crpg'
import { look, together, currentActor, whyNot, type AnyCommand, type Content, type GameState } from '@fukuro/rules'
import type { Snapshot } from './session.ts'

/** What the score needs from the fight. */
export interface Players {
  readonly content: Content
  readonly real: Snapshot
  perform(commands: Note['command'][]): Promise<{ well: boolean; problem: string | null }[]>
}
/** A note as it stands on the paper. */
export interface Written extends Outlook {
  title: string
  /** What the hero does, as in the skill bar. Null for walking. */
  ability: Ability | null
  target: string | null
  fate: 'open' | 'now' | 'well' | 'badly'
}
/** These end the turn, and a score is about what happens inside of one. */
const LAST = ['end-turn', 'delay', 'ready']
/** As many as fit on the paper. */
export const LONGEST_SCORE = 16

export class Score {
  /** Somebody writes. Orders become notes. */
  open = false
  playing = false
  selected: number | null = null
  /** For how long the finished page stays, in milliseconds. */
  linger = 0
  message: string | null = null
  /** Something sounds: a beat begins, a deed fails, or the last one is done. */
  heard: (what: { kind: 'beat' | 'break' | 'end'; voices: number[]; beat: number; linked: boolean }) => void = () => {}
  #players: Players
  #changed: () => void
  #rehearser: Rehearser
  #notes: Note[] = []
  #known: { base: GameState; found: Rehearsal } | null = null
  #view: { now: Snapshot; snapshot: Snapshot } | null = null
  /** Whose turn it is on the paper. */
  #writer: string | null = null
  #past: Written[] = []
  #now: number[] = []
  /** The page as it is while a beat plays. The fight changes under it, the writing doesn't. */
  #page: Written[] | null = null
  /** Lines from played notes: they are facts by now, and looking ahead no longer finds them. */
  #ties = new Map<number, Link[]>()
  #count = 0

  constructor(players: Players, changed: () => void) {
    this.#players = players
    this.#changed = changed
    this.#rehearser = new Rehearser(players.content)
  }

  // ---- what is seen ----

  #found(): Rehearsal {
    const base = this.#players.real.state
    if (this.#known?.base !== base) this.#known = { base, found: this.#rehearser.rehearse(base, this.#notes) }
    return this.#known.found
  }
  /** While somebody writes, everything on the screen shows how things would stand after the last note. */
  view(now: Snapshot): Snapshot {
    if (this.playing) return now.busy || now.question ? now : { ...now, busy: true }
    if (!this.open || now.busy || now.question) return now
    if (this.#view?.now !== now) {
      const { state } = this.#found()
      const hoped = (this.#writer && handOver(state, this.#writer, this.#players.content)) || state
      this.#view = { now, snapshot: { ...now, state: hoped, shown: hoped } }
    }
    return this.#view.snapshot
  }
  /** Who has a line. */
  get voices(): string[] {
    const { state } = this.#players.real
    const group = state.encounter && currentActor(state.encounter) ? look(state, this.#players.content, (w) => together(w)) : []
    const ids = [...new Set([...this.#past.map((n) => n.note.command.actor), ...group, ...this.#notes.map((n) => n.command.actor)])]
    return ids.sort((a, b) => (state.encounter?.order.find((e) => e.creature === b)?.initiative ?? 0) - (state.encounter?.order.find((e) => e.creature === a)?.initiative ?? 0) || a.localeCompare(b))
  }
  /** Every note, also the played ones. */
  get notes(): Written[] {
    if (this.#page) return this.#page.map((n) => (this.#now.includes(n.note.id) ? { ...n, fate: 'now' } : n))
    const played = this.#played
    return [...this.#past, ...this.#found().notes.map((o): Written => ({ ...o, ...this.#words(o.note.command), links: [...(this.#ties.get(o.note.id) ?? []), ...o.links], beat: o.beat + played, fate: 'open' }))]
  }
  get beats(): number { return Math.max(0, ...this.notes.map((n) => n.beat + 1)) }
  get #played(): number { return Math.max(0, ...this.#past.map((n) => n.beat + 1)) }
  /** Is there anything left to play? */
  get ready(): boolean { return this.open && !this.playing && this.#found().notes.some((o) => o.problem === null) }
  /** Lines between heroes. What one does for oneself is no secret. */
  static between(notes: Written[], note: Written): (Link & { note: Written })[] {
    return note.links.flatMap((link) => { const from = notes.find((n) => n.note.id === link.from); return from && from.note.command.actor !== note.note.command.actor ? [{ ...link, note: from }] : [] })
  }
  #words(command: Note['command']): Pick<Written, 'title' | 'ability' | 'target'> {
    const { state } = this.#players.real
    const c = command as Record<string, unknown> & Note['command']
    const targets = Array.isArray(c['targets']) ? (c['targets'] as string[]) : typeof c['target'] === 'string' ? [c['target']] : []
    const target = targets.find((id) => id !== c.actor) ?? targets[0] ?? null
    const shortcut = shortcutOf(command, state, this.#players.content)
    const ability = shortcut && (kit(state, this.#players.content, c.actor).find((a) => a.key === keyOf(shortcut)) ?? null)
    const title = ability?.name ?? ({ move: 'Walk', 'stand-up': 'Stand up', equip: 'Draw', stow: 'Put away', 'pick-up': 'Pick up' } as Record<string, string>)[c.type] ?? c.type
    return { title, ability, target }
  }

  // ---- writing ----

  toggle(): void { if (this.open) this.close(); else this.begin() }
  begin(): void {
    const { busy, question, state } = this.#players.real
    const actor = state.encounter && state.encounter.winner === null ? currentActor(state.encounter) : null
    if (this.open || busy || question || !actor || steeredBy(state, this.#players.content, actor) !== 'player') return
    this.#past = []
    this.#notes = []
    this.#ties.clear()
    this.message = null
    this.selected = null
    this.#writer = actor
    this.open = true
    this.#again()
  }
  /** Puts the paper away. What has been played stays played. */
  close(): void {
    if (!this.open || this.playing) return
    this.open = false
    this.#notes = []
    this.#past = []
    this.#again()
  }
  #again(): void {
    this.#known = null
    this.#view = null
    this.#changed()
  }
  /** An order that is only written down. */
  write(raw: AnyCommand): void {
    const command = raw as Note['command']
    this.message = null
    if (command.type === 'switch') this.#writer = String(command['to'])
    else if (LAST.includes(command.type)) this.message = 'That ends the turn. Play the score first.'
    else if (this.#notes.length >= LONGEST_SCORE) this.message = 'The paper is full.'
    else {
      const problem = whyNot(this.view(this.#players.real).state, command, this.#players.content)
      if (problem) this.message = `Not possible: ${problem}.`
      else {
        const note = { id: ++this.#count, command }
        this.#notes = [...this.#notes, note]
        this.selected = note.id
        this.#writer = command.actor
        this.#sort()
      }
    }
    this.#again()
  }
  /** The list keeps the order in which the beats fall. */
  #sort(): void { this.#notes = this.#rehearser.rehearse(this.#players.real.state, this.#notes).notes.map((o) => o.note) }
  select(id: number | null): void {
    this.selected = id
    this.#changed()
  }
  remove(id: number): void {
    if (this.playing || !this.#notes.some((n) => n.id === id)) return
    this.#notes = this.#notes.filter((n) => n.id !== id)
    this.selected = null
    this.message = null
    this.#sort()
    this.#again()
  }
  /** Takes the last note back. Says whether there was one. */
  undo(): boolean {
    const last = this.#notes.reduce<Note | null>((a, b) => (a && a.id > b.id ? a : b), null)
    if (!this.open || this.playing || !last) return false
    this.remove(last.id)
    return true
  }
  /** Puts a note on another beat, as the screen counts them. Whoever needs something still waits for it. */
  move(id: number, beat: number): void {
    const note = this.#notes.find((n) => n.id === id)
    if (this.playing || !note) return
    const to = Math.max(0, Math.min(beat - this.#played, LONGEST_SCORE - 1))
    const found = this.#found().notes
    const old = found.find((o) => o.note.id === id)!.beat
    const others = found.filter((o) => o.note.id !== id)
    // Later: behind everything on that beat. Earlier: in front of it.
    const index = others.filter((o) => (to > old ? o.beat <= to : o.beat < to)).length
    const moved: Note = { id, command: note.command, wish: to }
    this.#notes = [...others.slice(0, index).map((o) => o.note), moved, ...others.slice(index).map((o) => o.note)]
    this.message = null
    this.selected = id
    this.#sort()
    this.#again()
  }

  // ---- playing ----

  /** The turn is over, or the fight is closed. */
  stop(): void { this.playing = false }
  async play(): Promise<void> {
    if (!this.ready) return
    this.playing = true
    this.message = null
    this.selected = null
    this.#again()
    while (this.playing) {
      const before = this.notes.filter((n) => n.fate === 'open')
      const beat = Math.min(...before.map((n) => n.beat))
      const group = before.filter((n) => n.beat === beat && n.problem === null)
      if (group.length === 0) break
      this.#page = this.notes
      this.#now = group.map((n) => n.note.id)
      const voices = this.voices
      const rows = (list: Written[]) => list.map((n) => voices.indexOf(n.note.command.actor))
      this.heard({ kind: 'beat', voices: rows(group), beat, linked: group.some((n) => Score.between(this.notes, n).some((l) => l.helps)) })
      this.#changed()
      const results = await this.#players.perform(group.map((n) => n.note.command))
      this.#now = []
      this.#page = null
      if (!this.playing) return
      const done = group.map((n, i): Written => ({ ...n, fate: results[i]?.well ? 'well' : 'badly', problem: results[i]?.problem ?? null }))
      this.#past = [...this.#past, ...done]
      for (const n of before.filter((o) => !group.includes(o))) {
        const kept = n.links.flatMap((l) => { const from = this.#past.find((d) => d.note.id === l.from); return from ? [{ ...l, helps: l.helps && from.fate === 'well' }] : [] })
        this.#ties.set(n.note.id, kept)
      }
      this.#notes = this.#notes.filter((n) => !group.some((g) => g.note.id === n.id)).map(({ wish: _, ...n }) => n)
      this.#known = null
      this.message = this.#broken(before, done)
      const failed = done.filter((n) => n.fate === 'badly')
      if (failed.length > 0) this.heard({ kind: 'break', voices: rows(failed), beat, linked: this.message !== null })
      else if (this.#notes.length === 0) this.heard({ kind: 'end', voices: rows(done), beat, linked: this.#past.some((n) => Score.between(this.#past, n).length > 0) })
      if (this.message) break
      if (this.#notes.length === 0 && this.linger > 0) {
        // The finished page deserves a look.
        this.#changed()
        await new Promise((resolve) => setTimeout(resolve, this.linger))
      }
    }
    this.playing = false
    this.#sort()
    const over = this.#players.real.state.encounter?.winner !== null
    if (over || this.#notes.length === 0) (this.open = false, this.#notes = [], this.#past = [])
    else this.message ??= 'The rest cannot be played as it is written.'
    this.#again()
  }
  /** Something others have counted on did not happen: time to think again. */
  #broken(before: Written[], done: Written[]): string | null {
    const { state } = this.#players.real
    if (state.encounter?.winner !== null) return null
    const name = (id: string) => state.creatures[id]?.name ?? 'Somebody'
    const now = this.#found().notes
    for (const o of now) {
      const old = before.find((n) => n.note.id === o.note.id)
      if (!old || old.problem !== null) continue
      const who = `${name(o.note.command.actor)}: ${old.title}`
      const lost = done.find((d) => d.fate === 'badly' && old.links.some((l) => l.from === d.note.id && l.helps))
      const because = lost ? `${name(lost.note.command.actor)}'s ${lost.title} failed. ` : ''
      if (o.problem !== null) return `${because}${who} is not possible now: ${o.problem}.`
      if (lost && o.good < old.good) return `${because}${who} has ${o.good} good sides instead of ${old.good}.`
      if (lost) return `${because}${who} was built on it.`
    }
    return null
  }
}

/** The thing in the skill bar an order came from. */
export function shortcutOf(command: Note['command'], state: GameState, content: Content): Shortcut | null {
  const c = command as Record<string, unknown> & Note['command']
  switch (c.type) {
    case 'attack': {
      const where = state.items[String(c['weapon'])]?.where
      return { kind: 'attack', hand: where?.at === 'worn' ? where.slot : String(c['weapon']), thrown: c['thrown'] === true }
    }
    case 'full-attack': return { kind: 'full-attack', style: (c['style'] as string[] | undefined) ?? [] }
    case 'charge': case 'trip': case 'disarm': case 'bull-rush': case 'step': case 'withdraw': return { kind: c.type }
    case 'total-defense': case 'search': return { kind: 'order', order: c.type }
    case 'escape': return { kind: 'order', order: c['all'] === true ? 'escape-all' : 'escape' }
    case 'cast': return { kind: 'spell', book: String(c['book']), spell: String(c['spell']), level: Number(c['level']) }
    case 'use': return { kind: 'action', action: String(c['action']) }
    case 'use-item': { const base = state.items[String(c['item'])]?.base; return base ? { kind: content.item(base).aims ? 'device' : 'potion', base } : null }
    default: return null
  }
}
