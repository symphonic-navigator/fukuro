// The score on the screen: a turn written down before it is played. The looking ahead is done in @fukuro/crpg,
// this keeps the notes, plays them beat by beat, and stops when the melody breaks.
import { apart, chanceOf, fallen, gather, gathering, handOverOnPaper, keyOf, kit, needless, Rehearser, seats, steeredBy, type Ability, type Gathering, type Help, type Link, type Note, type Outlook, type Rehearsal, type Seat, type Sheet, type Shortcut, type Task } from '@fukuro/crpg'
import { currentActor, whyNot, type AnyCommand, type Content, type GameState } from '@fukuro/rules'
import type { Composer } from './minds.ts'
import type { Snapshot } from './session.ts'

/** What the score needs from the fight. */
export interface Players {
  readonly content: Content
  readonly real: Snapshot
  /** `skip` is asked right before each deed, with how things stand by then. */
  perform(commands: Note['command'][], skip: (at: number, state: GameState) => boolean): Promise<{ well: boolean; problem: string | null; skipped?: boolean }[]>
  /** Everybody who acts together finishes their turn, or only `who`. Says whether one of ours comes next. */
  finishTurns(who?: readonly string[]): Promise<boolean>
  /** Lets the others act. */
  goOn(): void
  /** Tells the player something the score has decided. */
  tell(text: string): void
}
/** A note as it stands on the paper. */
export interface Written extends Outlook {
  title: string
  /** What the hero does, as in the skill bar. Null for walking. */
  ability: Ability | null
  target: string | null
  /** Spared: not played, because the enemy it was meant for has fallen before. */
  fate: 'open' | 'now' | 'well' | 'badly' | 'spared'
}
/** What to do when a deed fails that others have counted on: ask, play on, or stop so that the rest can be changed. */
export type OnBreak = 'ask' | 'play' | 'change'
export const ON_BREAK: readonly OnBreak[] = ['ask', 'play', 'change']
/** A deed that others have counted on has failed, and this is what it means for one of them. */
export interface Broken { by: Written | null; who: Written; now: Outlook }
/** Somebody who could help, as it is offered. */
export interface Offer extends Help, Pick<Written, 'title' | 'ability' | 'target'> {}
/** Where a new turn begins on the paper. */
export interface BarLine { /** In front of this beat. */ beat: number; round: number; /** The number of the round is another one. */ turns: boolean; /** Those who end their turn there without a deed. */ idle: string[] }
/** These change the order of turns, and a score follows it. */
const LAST = ['delay', 'ready']
/** As many as fit on the paper. */
export const LONGEST_SCORE = 16

/** An empty page is no work, so nobody has to wait for it. */
const isEmpty = (task: Task): boolean => task.notes.length === 0 && !task.place

export class Score {
  /** Somebody writes. Orders become notes. */
  open = false
  playing = false
  selected: number | null = null
  /** Somebody looks at that note. Without it, it has only just been written. */
  looking = false
  /** For how long the finished page stays, in milliseconds. */
  linger = 0
  message: string | null = null
  onBreak: OnBreak = 'ask'
  /** Whoever took part ends their turn as soon as everything is played. */
  endTurns = false
  /** The rope that broke, until somebody decides. */
  broken: Broken | null = null
  /** Who could help with the selected note. Null: nobody has asked. */
  offers: Offer[] | null = null
  /** Somebody asks what it means to gather everybody. */
  meeting = false
  /** The sheet is there only for that question. */
  #called = false
  /** Something sounds: a beat begins, a deed fails, or the last one is done. */
  heard: (what: { kind: 'beat' | 'break' | 'end'; voices: number[]; beat: number; linked: boolean }) => void = () => {}
  #players: Players
  #changed: () => void
  #rehearser: Rehearser
  #notes: Note[] = []
  #known: { base: GameState; notes: Note[]; sheet: Sheet } | null = null
  #view: { now: Snapshot; snapshot: Snapshot } | null = null
  /** Whose turn it is on the paper. */
  #writer: Seat | null = null
  #past: Written[] = []
  /** Bar lines that have been played. */
  #lines: BarLine[] = []
  #now: number[] = []
  /** The page as it is while a beat plays. The fight changes under it, the writing doesn't. */
  #page: Written[] | null = null
  /** Lines from played notes: they are facts by now, and looking ahead no longer finds them. */
  #ties = new Map<number, Link[]>()
  #count = 0
  /** Who lay on the ground when the playing began. */
  #lying: ReadonlySet<string> = new Set()
  /** Who waits for whom, until everybody is together. */
  #plan: Gathering | null = null
  #gathered: { state: GameState; found: Gathering | null; apart: string | null } | null = null

  /** `composer`: whoever does the trying out, on another thread. Without one it is done here, at once. */
  constructor(players: Players, changed: () => void, composer: Composer | null = null) {
    this.#composer = composer
    this.#players = players
    this.#changed = changed
    this.#rehearser = new Rehearser(players.content)
  }

  // ---- what is seen ----

  /** The page with all that belongs to it. Whoever has a composer finds it here already. */
  #sheet(): Sheet {
    const base = this.#players.real.state
    if (this.#known?.base !== base || this.#known.notes !== this.#notes) this.#known = { base, notes: this.#notes, sheet: this.#rehearser.work(base, { notes: this.#notes }) }
    return this.#known.sheet
  }
  #found(): Rehearsal { return this.#sheet().found }
  /** How things stand at the beginning of each turn that can be written. */
  #starts(): GameState[] { return this.#sheet().starts }
  /** Every turn that can be written, in their order. */
  get seats(): Seat[] { return this.open ? this.#starts().flatMap((state, bar) => seats(state, this.#players.content, bar)) : [] }
  /** Whose turn is being written. */
  get writer(): Seat | null { return this.open ? this.#writer : null }
  /** How things stand after everything that is written for a turn. */
  #after(bar: number): GameState { const { ends, starts, found } = this.#sheet(); return ends[bar] ?? starts[bar] ?? found.state }
  /** While somebody writes, everything on the screen shows how things would stand after the last note. */
  view(now: Snapshot): Snapshot {
    if (this.playing) return now.busy || now.question ? now : { ...now, busy: true }
    if (!this.open || now.busy || now.question) return now
    if (this.#view?.now !== now) {
      const hoped = this.#stand(this.#writer)
      this.#view = { now, snapshot: { ...now, state: hoped, shown: hoped } }
    }
    return this.#view.snapshot
  }
  /** Who has a line. */
  get voices(): string[] {
    if (this.playing && this.#cast) return this.#cast
    const { state } = this.#players.real
    const ids = [...new Set([...this.#past.map((n) => n.note.command.actor), ...this.seats.map((s) => s.who), ...this.#notes.map((n) => n.command.actor)])]
    return ids.sort((a, b) => (state.encounter?.order.find((e) => e.creature === b)?.initiative ?? 0) - (state.encounter?.order.find((e) => e.creature === a)?.initiative ?? 0) || a.localeCompare(b))
  }
  /** Every note, also the played ones. */
  get notes(): Written[] {
    if (this.#page) return this.#page.map((n) => (this.#now.includes(n.note.id) ? { ...n, fate: 'now' } : n))
    const played = this.#played
    return [...this.#past, ...this.#found().notes.map((o): Written => ({ ...o, ...this.#words(o.note.command), links: [...(this.#ties.get(o.note.id) ?? []), ...o.links], beat: o.beat + played, fate: 'open' }))]
  }
  /** Where one turn ends and the next begins. The last one may have nothing written behind it yet. */
  get lines(): BarLine[] {
    const played = this.#lines
    if (this.playing && this.#page) return [...played, ...this.#written]
    return [...played, ...this.#openLines()]
  }
  /** The open ones, as they were when the beat began. */
  #written: BarLine[] = []
  #cast: string[] | null = null
  #openLines(): BarLine[] {
    const starts = this.#starts()
    const notes = this.#found().notes
    const last = Math.max(this.#writer?.bar ?? 0, ...notes.map((o) => o.note.bar ?? 0))
    const found: BarLine[] = []
    for (let bar = 1; bar <= last; bar++) {
      const [state, before] = [starts[bar], starts[bar - 1]]
      if (!state || !before) break
      const beats = notes.filter((o) => (o.note.bar ?? 0) >= bar).map((o) => o.beat)
      const beat = (beats.length > 0 ? Math.min(...beats) : Math.max(0, ...notes.map((o) => o.beat + 1))) + this.#played
      const round = state.encounter!.round
      const busy = new Set([...notes.filter((o) => (o.note.bar ?? 0) === bar - 1).map((o) => o.note.command.actor), ...(bar === 1 ? this.#past.filter((n) => n.beat >= (this.#lines.at(-1)?.beat ?? 0)).map((n) => n.note.command.actor) : [])])
      found.push({ beat, round, turns: round !== before.encounter!.round, idle: seats(before, this.#players.content).map((s) => s.who).filter((id) => !busy.has(id)) })
    }
    return found
  }
  /** How often everything that is left goes well, from 0 to 1. Null: nothing is left to chance. */
  get chance(): number | null {
    if (this.playing || !this.open) return null
    const { notes } = this.#found()
    return notes.some((o) => o.die !== null && o.problem === null) ? chanceOf(notes) : null
  }
  get beats(): number { return Math.max(0, ...this.notes.map((n) => n.beat + 1)) }
  get #played(): number { return Math.max(0, ...this.#past.map((n) => n.beat + 1)) }
  /** Is there anything left to play? */
  get ready(): boolean { return this.open && !this.playing && (this.trying || this.#found().notes.some((o) => o.problem === null)) }
  /** Lines between heroes. What one does for oneself is no secret. */
  static between(notes: Written[], note: Written): (Link & { note: Written })[] {
    return note.links.flatMap((link) => { const from = notes.find((n) => n.note.id === link.from); return from && from.note.command.actor !== note.note.command.actor ? [{ ...link, note: from }] : [] })
  }
  /** Names and symbols are asked for many times a second, and reading what somebody can do costs a little. */
  #named = { state: null as GameState | null, words: new Map<Note['command'], Pick<Written, 'title' | 'ability' | 'target'>>(), kits: new Map<string, Ability[]>() }
  #words(command: Note['command']): Pick<Written, 'title' | 'ability' | 'target'> {
    const { state } = this.#players.real
    if (this.#named.state !== state) this.#named = { state, words: new Map(), kits: new Map() }
    let words = this.#named.words.get(command)
    if (!words) this.#named.words.set(command, (words = this.#read(command, state)))
    return words
  }
  #kit(state: GameState, id: string): Ability[] {
    let all = this.#named.kits.get(id)
    if (!all) this.#named.kits.set(id, (all = kit(state, this.#players.content, id)))
    return all
  }
  #read(command: Note['command'], state: GameState): Pick<Written, 'title' | 'ability' | 'target'> {
    const c = command as Record<string, unknown> & Note['command']
    const targets = Array.isArray(c['targets']) ? (c['targets'] as string[]) : typeof c['target'] === 'string' ? [c['target']] : []
    const target = targets.find((id) => id !== c.actor) ?? targets[0] ?? null
    const shortcut = shortcutOf(command, state, this.#players.content)
    const ability = shortcut && (this.#kit(state, c.actor).find((a) => a.key === keyOf(shortcut)) ?? null)
    const title = ability?.name ?? ({ move: 'Walk', 'stand-up': 'Stand up', equip: 'Draw', arrange: 'Change weapons', stow: 'Put away', 'pick-up': 'Pick up' } as Record<string, string>)[c.type] ?? c.type
    return { title, ability, target }
  }

  // ---- trying out ----

  /** Something is being tried out, and the page is not yet what it will be. */
  get trying(): boolean { return this.#waiting > 0 }
  #composer: Composer | null
  #waiting = 0
  #queue: Promise<void> = Promise.resolve()
  /** Another one when the paper is put away: nobody waits any more for what was asked before. */
  #paper = 0
  /** One change of the page after the other. `prepare` is asked when it is its turn, and says what has to be tried out. Null: nothing. */
  #try(prepare: () => Task | null, then: (sheet: Sheet) => void): void {
    if (!this.#composer) {
      const task = prepare()
      if (task) this.#lay(this.#players.real.state, this.#rehearser.work(this.#players.real.state, task), then)
      return this.#again()
    }
    const paper = this.#paper
    const run = async () => {
      try {
        while (paper === this.#paper && !this.playing) {
          const task = prepare()
          if (!task) break
          const base = this.#players.real.state
          const sheet = isEmpty(task) ? this.#rehearser.work(base, task) : await this.#ask(base, task)
          if (paper !== this.#paper || this.playing) break
          // The world has changed meanwhile: what was found is worth nothing.
          if (base !== this.#players.real.state) continue
          this.#lay(base, sheet, then)
          break
        }
      } finally {
        this.#waiting--
        if (paper === this.#paper) this.#again()
      }
    }
    // Who waits for nobody begins at once. An error is heard of, and the next one goes on anyway.
    const done = this.#waiting++ === 0 ? run() : this.#queue.then(run)
    this.#queue = done.catch((error: unknown) => queueMicrotask(() => { throw error }))
    if (this.#waiting > 0) this.#again()
  }
  async #ask(base: GameState, task: Task): Promise<Sheet> {
    const here = () => this.#rehearser.work(base, task)
    return this.#composer && !isEmpty(task) ? this.#composer(base, task, here) : here()
  }
  #lay(base: GameState, sheet: Sheet, then: (sheet: Sheet) => void): void {
    this.#notes = sheet.notes
    this.#known = { base, notes: sheet.notes, sheet }
    then(sheet)
  }
  /** While it plays: the rest of the page as things stand now, before anybody looks at it. */
  async #look(): Promise<void> {
    while (this.playing) {
      const base = this.#players.real.state
      const sheet = await this.#ask(base, { notes: this.#notes })
      if (base === this.#players.real.state) return this.#lay(base, sheet, () => {})
    }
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
    this.broken = null
    this.offers = null
    this.#lines = []
    this.#writer = { who: actor, bar: 0 }
    this.open = true
    this.#again()
  }
  /** Puts the paper away. What has been played stays played. Says whether there was one. */
  close(): boolean {
    if (!this.open || this.playing) return false
    this.#empty()
    this.#again()
    return true
  }
  #empty(): void {
    this.#paper++
    this.open = false
    this.meeting = this.#called = false
    this.broken = null
    this.offers = null
    this.#notes = []
    this.#past = []
    this.#lines = []
  }
  #again(): void {
    this.#view = null
    this.#changed()
  }
  /** An order that is only written down. */
  write(raw: AnyCommand): void {
    const command = raw as Note['command']
    this.message = null
    this.meeting = this.#called = false
    this.broken = null
    this.offers = null
    const seat = this.#writer
    const bar = seat?.bar ?? 0
    /** The player may be writing for somebody else by now. */
    const goOn = (to: Seat) => { if (this.#writer === seat) this.#writer = to }
    let id = 0
    this.#try(() => {
      if (command.type === 'switch') goOn({ who: String(command['to']), bar })
      else if (command.type === 'end-turn') { if (!this.#step(1)) this.message = 'That ends the turn. Play the score first.' }
      else if (LAST.includes(command.type)) this.message = 'That changes the order of turns. Play the score first.'
      else if (this.#notes.length >= LONGEST_SCORE) this.message = 'The paper is full.'
      else {
        const problem = whyNot(this.#stand(seat), command, this.#players.content)
        if (problem) this.message = `Not possible: ${problem}.`
        else {
          goOn({ who: command.actor, bar })
          const note: Note = { id: id ||= ++this.#count, command, ...(bar > 0 ? { bar } : {}) }
          return { notes: this.#notes, place: note }
        }
      }
      return null
    }, ({ notes, before }) => {
      this.selected = id
      this.looking = false
      const helped = before === null ? null : notes.find((n) => n.id === before)
      if (helped) this.message = `Written in front of ${this.#name(helped.command.actor)}: ${this.#words(helped.command).title}, because it helps.`
    })
  }
  /** How things stand for whoever writes. */
  #stand(seat: Seat | null): GameState {
    const state = this.#after(seat?.bar ?? 0)
    return (seat && handOverOnPaper(state, seat.who, this.#players.content)) || state
  }
  #name(id: string): string { return this.#players.real.state.creatures[id]?.name ?? 'Somebody' }
  /** Another turn is written from here on. False: nobody of ours comes next. */
  #step(by: 1 | -1): boolean {
    const all = this.seats
    const to = all[all.findIndex((s) => s.who === this.#writer?.who && s.bar === this.#writer.bar) + by]
    if (to) this.#writer = to
    return to !== undefined
  }
  /** The turn behind the last one on the paper, if one of ours comes before any enemy. */
  get later(): Seat | null {
    const last = Math.max(this.#writer?.bar ?? 0, ...this.#notes.map((n) => n.bar ?? 0))
    return this.playing ? null : this.seats.find((s) => s.bar === last + 1) ?? null
  }
  /** The number of the round in which a later turn is played, if it is another one than before. */
  roundAt(bar: number): number | null {
    const [now, before] = [this.#starts()[bar], this.#starts()[bar - 1]]
    return now && before && now.encounter!.round !== before.encounter!.round ? now.encounter!.round : null
  }
  /** The next turn that can be written, or the one before. Behind the last one comes the first. */
  step(by: 1 | -1): boolean {
    if (!this.open || this.playing) return false
    this.message = null
    let went = this.#step(by)
    const round = went ? undefined : this.seats.at(by > 0 ? 0 : -1)
    if (round && (round.who !== this.#writer?.who || round.bar !== this.#writer.bar)) (this.#writer = round, went = true)
    if (went) this.#again()
    return went
  }
  /** Writes for somebody. Without `bar` the turn of theirs that is closest. Says whether they have one. */
  turnTo(who: string, bar?: number): boolean {
    if (!this.open || this.playing) return false
    const now = this.#writer?.bar ?? 0
    const to = this.seats.filter((s) => s.who === who && (bar === undefined || s.bar === bar)).sort((a, b) => Math.abs(a.bar - now) - Math.abs(b.bar - now))[0]
    if (!to) return false
    this.#writer = to
    this.message = null
    this.#again()
    return true
  }
  /** Who could help with this note? Everybody tries everything on paper. */
  ask(id: number | null = this.selected): void {
    const goal = this.#found().notes.find((o) => o.note.id === id)?.note
    if (this.playing || !goal) return
    this.selected = goal.id
    this.looking = true
    this.message = null
    this.#try(() => (this.selected === goal.id && this.looking && this.#notes.some((n) => n.id === goal.id) ? { notes: this.#notes, help: goal.id } : null), ({ helps }) => {
      // Somebody looks at another note by now.
      if (this.selected !== goal.id || !this.looking) return
      const found = helps!.map((help): Offer => ({ ...help, ...this.#words(help.command) }))
      this.offers = found.length > 0 ? found : null
      if (!this.offers) this.message = 'Nobody has anything left that would help here.'
    })
  }
  /** Takes one of the offers: it is written in front of the deed it helps. */
  accept(index: number): void {
    const offer = this.offers?.[index]
    const goal = this.#notes.find((n) => n.id === this.selected)
    if (!offer || !goal || this.playing) return
    this.offers = null
    this.#try(() => {
      const list = this.#notes
      const at = list.findIndex((n) => n.id === goal.id)
      if (at < 0) return null
      if (list.length >= LONGEST_SCORE) { this.message = 'The paper is full.'; return null }
      const note: Note = { id: ++this.#count, command: offer.command, ...(goal.bar === undefined ? {} : { bar: goal.bar }) }
      return { notes: [...list.slice(0, at), note, ...list.slice(at)] }
    }, () => {})
  }
  /** Asks nobody any more. Says whether there was a question. */
  forget(): boolean {
    if (!this.offers) return false
    this.offers = null
    this.#changed()
    return true
  }
  /** After a rope has broken: the rest can be changed. */
  change(): void {
    if (!this.broken) return
    this.selected = this.broken.who.note.id
    this.looking = true
    this.broken = null
    this.#changed()
  }
  select(id: number | null): void {
    this.selected = id
    this.looking = id !== null
    this.offers = null
    this.#changed()
  }
  remove(id: number): void {
    if (this.playing || !this.#notes.some((n) => n.id === id)) return
    this.selected = null
    this.message = null
    this.broken = null
    this.offers = null
    // Whoever has nothing left in a later turn that is gone writes in the last one there is.
    this.#try(() => ({ notes: this.#notes.filter((n) => n.id !== id) }), () => this.#seat())
  }
  /** The turn that was being written may be gone: an enemy who was held no longer is. */
  #seat(): void {
    const all = this.seats
    if (this.#writer && !all.some((s) => s.who === this.#writer!.who && s.bar === this.#writer!.bar)) this.#writer = all.at(-1) ?? null
  }
  /** Takes the last note back. Says whether there was one. */
  undo(): boolean {
    if (!this.open || this.playing) return false
    // What is still being tried out is written as well, so it is the first to go.
    if (this.trying) {
      this.selected = null
      this.message = null
      this.offers = null
      this.#try(() => { const last = this.#newest(); return last && { notes: this.#notes.filter((n) => n !== last) } }, () => { this.selected = null; this.#seat() })
      return true
    }
    const last = this.#newest()
    if (last) this.remove(last.id)
    return last !== null
  }
  #newest(): Note | null { return this.#notes.reduce<Note | null>((a, b) => (a && a.id > b.id ? a : b), null) }
  /** Puts a note on another beat, as the screen counts them. Whoever needs something still waits for it. */
  move(id: number, beat: number): void {
    if (this.playing || !this.#notes.some((n) => n.id === id)) return
    this.message = null
    this.selected = id
    const to = Math.max(0, Math.min(beat - this.#played, LONGEST_SCORE - 1))
    this.#try(() => {
      const found = this.#found().notes
      const mine = found.find((o) => o.note.id === id)
      if (!mine) return null
      const { note, beat: old } = mine
      // Never across a bar line.
      const others = found.filter((o) => o !== mine)
      // Later: behind everything on that beat. Earlier: in front of it.
      const bar = note.bar ?? 0
      const index = others.filter((o) => { const b = o.note.bar ?? 0; return b < bar || (b === bar && (to > old ? o.beat <= to : o.beat < to)) }).length
      const moved: Note = { id, command: note.command, wish: to, ...(bar > 0 ? { bar } : {}) }
      return { notes: [...others.slice(0, index).map((o) => o.note), moved, ...others.slice(index).map((o) => o.note)] }
    }, () => {})
  }

  // ---- playing ----

  /** The turn is over, or the fight is closed. */
  stop(): void { this.playing = false }
  async play(): Promise<void> {
    // Whoever has just written something plays it too.
    const paper = this.#paper
    while (this.trying) await this.#queue
    if (paper !== this.#paper || !this.ready) return
    this.playing = true
    this.meeting = this.#called = false
    this.message = null
    this.selected = null
    this.broken = null
    this.offers = null
    this.#again()
    // Whoever lies there already is struck because the player wants it.
    const known = this.#lying = fallen(this.#players.real.state, this.#players.content)
    const spared: Written[] = []
    while (this.playing) {
      const before = this.notes.filter((n) => n.fate === 'open')
      const can = before.filter((n) => n.problem === null)
      if (can.length === 0) break
      // Everything of this turn is played: over the bar line.
      if (can.every((n) => (n.note.bar ?? 0) > 0)) {
        if (!await this.#cross()) break
        // A new round may bring something nobody has reckoned with.
        if (this.#stops(this.#breaks(before, []))) break
        continue
      }
      const beat = Math.min(...can.map((n) => n.beat))
      const group = can.filter((n) => n.beat === beat)
      this.#page = this.notes
      this.#written = this.#openLines()
      this.#now = group.map((n) => n.note.id)
      const voices = this.#cast ??= this.voices
      const rows = (list: Written[]) => list.map((n) => voices.indexOf(n.note.command.actor))
      this.heard({ kind: 'beat', voices: rows(group), beat, linked: group.some((n) => Score.between(this.notes, n).some((l) => l.helps)) })
      this.#changed()
      const results = await this.#players.perform(group.map((n) => n.note.command), (at, state) => needless(before, state, this.#players.content, known).has(group[at]!.note.id))
      this.#now = []
      if (!this.playing) return this.#leaf()
      const done = group.map((n, i): Written => ({ ...n, fate: results[i]?.skipped ? 'spared' : results[i]?.well ? 'well' : 'badly', problem: results[i]?.problem ?? null }))
      // What has lost its enemy is not played, and whoever wanted to do it keeps what it costs. After a victory nobody needs anything.
      const { state } = this.#players.real
      const idle = state.encounter?.winner === null ? needless(before, state, this.#players.content, known) : new Set<number>()
      done.push(...before.filter((n) => !group.includes(n) && idle.has(n.note.id)).map((n): Written => ({ ...n, fate: 'spared', problem: null })))
      spared.push(...done.filter((n) => n.fate === 'spared'))
      this.#past = [...this.#past, ...done]
      for (const n of before.filter((o) => !done.some((d) => d.note.id === o.note.id))) {
        const kept = n.links.flatMap((l) => { const from = this.#past.find((d) => d.note.id === l.from); return from ? [{ ...l, helps: l.helps && from.fate === 'well' }] : [] })
        this.#ties.set(n.note.id, kept)
      }
      this.#notes = this.#notes.filter((n) => !done.some((d) => d.note.id === n.id)).map(({ wish: _, ...n }) => n)
      this.#page = this.#page?.map((n) => done.find((d) => d.note.id === n.note.id) ?? n) ?? null
      await this.#look()
      this.#leaf()
      if (!this.playing) return
      const broken = this.#breaks(before, done)
      const failed = done.filter((n) => n.fate === 'badly')
      if (failed.length > 0) this.heard({ kind: 'break', voices: rows(failed), beat, linked: broken !== null })
      else if (this.#notes.length === 0) this.heard({ kind: 'end', voices: rows(done), beat, linked: this.#past.some((n) => Score.between(this.#past, n).length > 0) })
      if (this.#stops(broken)) break
      if (this.#notes.length === 0 && this.linger > 0) {
        // The finished page deserves a look.
        this.#changed()
        await new Promise((resolve) => setTimeout(resolve, this.linger))
      }
    }
    if (!this.playing) return
    if (this.endTurns && spared.length === 0 && (this.#notes.length === 0 || (this.onBreak === 'play' && !this.message)) && await this.#rest()) return
    this.playing = false
    this.#cast = null
    this.#lay(this.#players.real.state, this.#sheet(), () => {})
    const over = this.#players.real.state.encounter?.winner !== null
    // Whoever plays on lets go of what has become impossible.
    if (this.onBreak === 'play' && !this.message) this.#notes = []
    if (over || (this.#notes.length === 0 && spared.length === 0)) this.#empty()
    else if (this.#notes.length === 0) {
      // They still have their action: the paper stays, and they are the next to write.
      const { note } = spared.find((n) => n.target !== null) ?? spared[0]!
      this.message = this.#thanks(spared)
      this.#writer = { who: note.command.actor, bar: note.bar ?? 0 }
      this.#seat()
    } else {
      this.message = [this.message ?? 'The rest cannot be played as it is written.', ...(spared.length > 0 ? [this.#thanks(spared)] : [])].join(' ')
      const { encounter } = this.#players.real.state
      this.#writer = { who: this.#notes[0]?.command.actor ?? (encounter && currentActor(encounter)) ?? '', bar: this.#notes[0]?.bar ?? 0 }
      this.#seat()
    }
    this.#again()
  }
  /** Everything is played: whoever took part ends their turn, and the others go on. Whoever has let go of a deed, or did nothing in this turn, keeps it. False: nobody had to. */
  async #rest(): Promise<boolean> {
    if (this.#players.real.state.encounter?.winner !== null) return false
    const [from, kept] = [this.#lines.at(-1)?.beat ?? 0, new Set(this.#notes.map((n) => n.command.actor))]
    const who = [...new Set(this.#past.filter((n) => n.beat >= from).map((n) => n.note.command.actor))].filter((id) => !kept.has(id))
    if (who.length === 0) return false
    this.#page = this.notes
    this.#written = []
    this.#changed()
    await this.#players.finishTurns(who)
    this.#leaf()
    // Closed meanwhile.
    if (!this.playing) return true
    this.playing = false
    this.#empty()
    this.#again()
    this.#players.goOn()
    return true
  }

  // ---- gathering ----

  /** Who could wait for whom, so that everybody acts together. Null: nobody has to, or it can't be done now. */
  get gathering(): Gathering | null { return this.#torn()?.found ?? null }
  /** Why nobody can gather now. Null: they can, there is nobody to gather, or nobody of ours has the turn. */
  get apart(): string | null { return this.#torn()?.apart ?? null }
  /** What is written changes nothing: it has not happened yet. */
  #torn(): { found: Gathering | null; apart: string | null } | null {
    const { state, busy, question } = this.#players.real
    const actor = state.encounter && state.encounter.winner === null ? currentActor(state.encounter) : null
    if (this.playing || busy || question || !actor || steeredBy(state, this.#players.content, actor) !== 'player') return null
    if (this.#gathered?.state !== state) {
      const why = apart(state, this.#players.content)
      const words = why?.is === 'together' ? 'All of you act together already.'
        : why?.is === 'last' ? `Nobody of yours acts after ${this.#name(why.at)} in this round. Try it at the beginning of the next one.`
        : why?.is === 'begun' ? `${why.who.map((id) => this.#name(id)).join(' and ')} ${why.who.length === 1 ? 'has' : 'have'} done something already and can't wait any more.` : null
      this.#gathered = { state, found: gathering(state, this.#players.content), apart: words }
    }
    return this.#gathered
  }
  /** Asks first: this is who waits, and who acts before. Without a sheet one opens for the question, and goes with it. If it can't be done, it says why. */
  meet(asks: boolean): void {
    if (this.playing || this.broken) return
    const called = this.#called
    this.#called = false
    this.meeting = false
    this.message = null
    if (!asks) { if (!called || !this.close()) this.#changed(); return }
    if (this.gathering === null) {
      const { apart } = this
      if (apart !== null && !this.open) this.#players.tell(apart)
      this.message = apart
      return this.#changed()
    }
    if (!this.open) { this.begin(); this.#called = this.open }
    this.offers = null
    this.meeting = this.open
    this.#changed()
  }
  /** Everybody who can waits for the last one. What is written goes. Then the paper opens by itself. */
  gather(): void {
    const plan = this.gathering
    if (!plan) return
    this.#empty()
    this.#plan = plan
    this.#again()
    this.#players.goOn()
  }
  /** One of ours has the turn: what the plan asks of them. Null: it is up to the player. */
  waits(): AnyCommand | null {
    if (!this.#plan) return null
    const { state } = this.#players.real
    const next = gather(state, this.#players.content, this.#plan)
    if (next === null || typeof next !== 'string') return next
    const { at } = this.#plan
    this.#plan = null
    if (next === 'together') this.begin()
    else this.#players.tell(`Nobody waits any longer: ${this.#name(at)} cannot act.`)
    return null
  }
  /** Everybody ends their turn, and the next ones go on. False: the music stops. */
  async #cross(): Promise<boolean> {
    const { real, content } = this.#players
    const [line] = this.#openLines()
    // Nobody ends a turn for a score that can't go on.
    const next = this.#starts()[1]
    if (!next || !line) {
      const first = this.#found().notes.find((o) => (o.note.bar ?? 0) > 0)
      this.message = `The rest is not possible: ${first?.problem ?? 'an enemy acts first'}.`
      return false
    }
    this.#page = this.notes
    this.#written = this.#openLines()
    this.#changed()
    const ours = await this.#players.finishTurns()
    if (!this.playing) { this.#leaf(); return false }
    if (!ours || seats(this.#players.real.state, content).length === 0) {
      // Somebody has shaken off what held them. They act now, and the paper is worth nothing any more.
      this.playing = false
      this.#leaf()
      this.#empty()
      this.heard({ kind: 'break', voices: [], beat: line.beat, linked: true })
      this.#again()
      this.#players.goOn()
      return false
    }
    this.#lines = [...this.#lines, line]
    this.#notes = this.#notes.filter((n) => (n.bar ?? 0) > 0).map(({ bar, ...n }) => (bar! > 1 ? { ...n, bar: bar! - 1 } : n))
    this.#writer = seats(this.#players.real.state, content)[0]!
    await this.#look()
    this.#leaf()
    return this.playing
  }
  /** The page that was kept while something played is put away. */
  #leaf(): void { this.#page = null; this.#cast = null }
  /** Says what has broken, and whether the music stops for it. */
  #stops(broken: Broken | null): boolean {
    const stops = broken !== null && this.onBreak !== 'play'
    this.message = stops ? this.#lament(broken) : null
    if (!stops) return false
    if (this.onBreak === 'ask') this.broken = broken
    this.selected = broken.who.note.id
    this.looking = true
    return true
  }
  /** Something others have counted on did not happen: time to think again. */
  #breaks(before: Written[], done: Written[]): Broken | null {
    const { state } = this.#players.real
    if (state.encounter?.winner !== null) return null
    const { notes: now, state: hoped } = this.#found()
    // On paper the enemy may be down by then, or the fight won. That is a hope and nothing broken: the real dice decide.
    const unneeded = needless(now, hoped, this.#players.content, this.#lying)
    const won = now.findIndex((o) => o.wins)
    for (const [at, o] of now.entries()) {
      if (o.problem !== null && (unneeded.has(o.note.id) || (won >= 0 && at > won))) continue
      const old = before.find((n) => n.note.id === o.note.id)
      if (!old || old.problem !== null) continue
      const lost = done.find((d) => d.fate === 'badly' && old.links.some((l) => l.from === d.note.id && l.helps)) ?? null
      if (lost || o.problem !== null) return { by: lost, who: old, now: o }
    }
    return null
  }
  /** Says which deeds nobody needed, and that nothing is lost. */
  #thanks(spared: Written[]): string {
    const aimed = spared.filter((n) => n.target !== null)
    const deeds = aimed.map((n) => `${this.#name(n.note.command.actor)}'s ${n.title}`).join(' and ')
    const down = [...new Set(aimed.map((n) => this.#name(n.target!)))]
    return `${down.join(' and ')} ${down.length === 1 ? 'is' : 'are'} down already, so nobody needed ${deeds}. Nothing is spent for it.`
  }
  #lament({ by, who: old, now }: Broken): string {
    const who = `${this.#name(old.note.command.actor)}: ${old.title}`
    const because = by ? `${this.#name(by.note.command.actor)}'s ${by.title} failed. ` : ''
    if (now.problem !== null) return `${because}${who} is not possible now: ${now.problem}.`
    return now.good < old.good ? `${because}${who} now works ${now.good * 5}% of the time instead of ${old.good * 5}%.` : `${because}${who} was built on it.`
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
    case 'charge': return { kind: c['push'] === true ? 'bull-rush' : 'charge' }
    case 'trip': case 'disarm': case 'bull-rush': case 'withdraw': return { kind: c.type }
    case 'total-defense': case 'search': return { kind: 'order', order: c.type }
    case 'escape': return { kind: 'order', order: c['all'] === true ? 'escape-all' : 'escape' }
    case 'cast': return { kind: 'spell', book: String(c['book']), spell: String(c['spell']), level: Number(c['level']) }
    case 'use': return { kind: 'action', action: String(c['action']) }
    case 'use-item': { const base = state.items[String(c['item'])]?.base; return base ? { kind: content.item(base).aims ? 'device' : 'potion', base } : null }
    default: return null
  }
}
