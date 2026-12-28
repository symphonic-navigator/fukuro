// The workshop for movements, without its looks: what is open, what has changed, how to take it back, and what a hand does that pulls at a figure.
import {
  basis, CHANNELS, drop, dropKeys, duplicate, flatten, followAgain, handOf, keyedAt, keysOf, momentOf, momentsOf, NEAR, needsOf, partOf, poseAt, put, reachOf, report, shiftKeys, soften, stanceAt, stretch, use, valueAt, writeMovement, writeUses,
  type Extra, type Key, type Library, type Movement, type Mover, type Note, type PartId, type Recordings, type Uses,
} from '@fukuro/movement'
import { back, placed, turned, type Vec } from '@fukuro/body'
import { readRepertoire, type MovementFiles, type Repertoire, type Scope } from './movements.ts'

/** Parts one can take hold of in the picture, and the bone they are at. */
export const HOLDS = [{ part: 'right-hand', bone: 'RightHand' }, { part: 'left-hand', bone: 'LeftHand' }, { part: 'right-foot', bone: 'RightFoot' }, { part: 'left-foot', bone: 'LeftFoot' }, { part: 'hips', bone: 'Hips' }] as const satisfies readonly { part: PartId; bone: string }[]
export type Hold = (typeof HOLDS)[number]['part']
export const isHold = (part: PartId): part is Hold => HOLDS.some((it) => it.part === part)
interface State { all: Library; scopes: Readonly<Record<string, Scope>>; uses: Uses }
export interface WorkshopWays {
  list(): Promise<MovementFiles>
  /** Null deletes. Says where it went, or null. */
  store(scope: Scope, name: string, text: string | null): Promise<string | null>
  /** What is not saved yet survives a page that is loaded anew. */
  keep(draft: Draft | null): void
  recall(): Draft | null
  /** Figures of the game shall look at these from now on. */
  show(all: Library, uses: Uses): void
}
/** Changes that nobody has saved. `from`: the files as they were then. */
export interface Draft { state: State; from: MovementFiles }
export type Tab = 'change' | 'notes' | 'figures' | 'file'
const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n))
/** A frame of a film: one step with the arrow keys. */
const FRAME = 1 / 30
const STEPS = 100

export class Workshop {
  state: State = { all: {}, scopes: {}, uses: {} }
  /** As it lies in the files. */
  saved: State = this.state
  problems: string[] = []
  id = ''
  part: PartId = 'right-hand'
  tab: Tab = 'change'
  t = 0
  playing = true
  speed = 1
  /** Somebody holds a slider, a key or a hand. */
  held: string | null = null
  /** Goes up with everything that changes, so that the picture knows. */
  version = 0
  /** Whether the open game is another one than the engine. */
  ownGame = false
  #before: string[] = []
  #after: string[] = []
  #files: MovementFiles = { every: {}, game: null }
  #ways: WorkshopWays
  #listeners = new Set<() => void>()
  constructor(ways: WorkshopWays) { this.#ways = ways }

  subscribe = (listener: () => void): (() => void) => { this.#listeners.add(listener); return () => this.#listeners.delete(listener) }
  seen = (): number => this.version
  touch(): void { this.version++; for (const listener of this.#listeners) listener() }

  async open(recordings: Recordings | null): Promise<void> {
    this.#files = await this.#ways.list()
    const { problems, ...state }: Repertoire = readRepertoire(this.#files, recordings)
    this.ownGame = this.#files.game !== null
    this.state = this.saved = state
    this.problems = problems
    const draft = this.#ways.recall()
    if (draft) this.#takeUp(draft)
    if (!this.state.all[this.id]) this.id = Object.keys(this.state.all)[0] ?? ''
    this.touch()
  }
  /** What was not saved goes on top. If somebody has changed the same file meanwhile, the draft becomes a copy beside it, so that nothing is lost. */
  #takeUp({ state, from }: Draft): void {
    const all = { ...this.state.all }
    const scopes = { ...this.state.scopes }
    const now = this.#texts(this.saved)
    const was = readRepertoire(from)
    for (const [id, it] of Object.entries(state.all)) {
      const text = writeMovement(it)
      const before = was.all[id] && writeMovement(was.all[id])
      if (text === before && state.scopes[id] === was.scopes[id]) continue
      const strange = all[id] && writeMovement(all[id]) !== before && writeMovement(all[id]) !== text
      const at = strange ? `${id}-draft` : id
      all[at] = strange ? { ...it, name: `${it.name}, not saved` } : it
      scopes[at] = state.scopes[id] ?? 'every'
    }
    for (const id of Object.keys(was.all)) if (!state.all[id] && all[id] && now[id] === writeMovement(was.all[id]!)) { delete all[id]; delete scopes[id] }
    this.state = { all, scopes, uses: JSON.stringify(state.uses) === JSON.stringify(was.uses) ? this.state.uses : state.uses }
  }
  #texts = ({ all }: State): Record<string, string> => Object.fromEntries(Object.entries(all).map(([id, it]) => [id, writeMovement(it)]))
  get all(): Library { return this.state.all }
  get now(): Movement { return this.state.all[this.id]! }
  get basis() { return basis(this.all, this.id) }
  /** Whether it has changes that are in no file. */
  changed(id: string): boolean {
    const [now, before] = [this.state.all[id], this.saved.all[id]]
    return now !== before && (!now || !before || this.state.scopes[id] !== this.saved.scopes[id] || writeMovement(now) !== writeMovement(before))
  }
  get dirty(): boolean { return this.state !== this.saved && ([...new Set([...Object.keys(this.state.all), ...Object.keys(this.saved.all)])].some((id) => this.changed(id)) || writeUses(this.state.uses) !== writeUses(this.saved.uses)) }

  // ---- changing ----

  /** Everything that changes goes through here, so everything can be taken back. `tag` joins the steps of one pull. */
  change(next: Partial<State>, tag: string | null = null): void {
    if (tag === null || tag !== this.held) { this.#before.push(this.#snap()); if (this.#before.length > STEPS) this.#before.shift() }
    this.held = tag
    this.#after = []
    this.#set({ ...this.state, ...next })
  }
  #snap = () => JSON.stringify([this.state, this.id])
  #set(state: State): void {
    this.state = state
    if (!state.all[this.id]) this.id = Object.keys(state.all)[0] ?? ''
    this.t = Math.min(this.t, this.basis.seconds)
    this.#ways.keep(this.dirty ? { state, from: this.#files } : null)
    this.touch()
  }
  get canUndo(): boolean { return this.#before.length > 0 }
  get canRedo(): boolean { return this.#after.length > 0 }
  undo(): void { this.#travel(this.#before, this.#after) }
  redo(): void { this.#travel(this.#after, this.#before) }
  #travel(from: string[], to: string[]): void {
    const text = from.pop()
    if (text === undefined) return
    to.push(this.#snap())
    const [state, id] = JSON.parse(text) as [State, string]
    this.held = null
    this.id = id
    this.#set(state)
  }
  /** Writes what has changed. Says in a sentence where it went, or what went wrong. */
  async save(): Promise<{ ok: boolean; text: string }> {
    const [now, before] = [this.state, this.saved]
    const orders: [Scope, string, string | null][] = []
    for (const id of new Set([...Object.keys(before.all), ...Object.keys(now.all)])) {
      if (!this.changed(id)) continue
      if (before.all[id] && before.scopes[id] !== now.scopes[id]) orders.push([before.scopes[id]!, id, null])
      if (now.all[id]) orders.push([now.scopes[id]!, id, writeMovement(now.all[id])])
    }
    if (writeUses(now.uses) !== writeUses(before.uses)) orders.push([this.ownGame ? 'game' : 'every', 'uses', writeUses(now.uses)])
    // New files first: if something fails, a movement is rather there twice than not at all.
    orders.sort((a, b) => Number(a[2] === null) - Number(b[2] === null))
    let place = ''
    for (const [scope, name, text] of orders) {
      const went = await this.#ways.store(scope, name, text)
      if (went === null) return { ok: false, text: `"${name}" could not be saved. Copy it from the page "File", so that nothing gets lost.` }
      place = went
    }
    this.saved = now
    this.#files = await this.#ways.list()
    this.#ways.keep(this.dirty ? { state: this.state, from: this.#files } : null)
    this.#ways.show(now.all, now.uses)
    this.touch()
    return { ok: true, text: orders.length === 0 ? 'Nothing has changed.' : place === 'this browser' ? 'Saved in this browser. Copy the file for the repository.' : orders.length === 1 ? `Saved as ${place}` : `${orders.length} files saved` }
  }

  // ---- looking around ----

  pick(id: string): void {
    this.id = id
    this.t = 0
    this.playing = true
    this.held = null
    const needs = needsOf(this.all, id)
    if (needs.length > 0) this.part = needs.at(-1)!
    this.touch()
  }
  play(on = !this.playing): void {
    this.playing = on
    if (on && !this.basis.loop && this.t >= this.basis.seconds - 0.01) this.t = 0
    this.touch()
  }
  go(t: number): void { this.playing = false; this.t = momentOf({ ...this.basis, loop: this.basis.loop && (t < 0 || t > this.basis.seconds) }, t); this.touch() }
  step(frames: number): void { this.go(this.t + frames * FRAME) }
  choose(part: PartId): void { this.part = part; this.touch() }
  /** Time goes by. A movement that does not repeat waits a little at its end. */
  tick(dt: number): void {
    if (!this.playing || !this.now) return
    const { seconds, loop } = this.basis
    const next = this.t + dt * this.speed
    this.t = loop ? next % (seconds || 1) : next > seconds + 0.6 ? 0 : next
  }
  /** Close to a key that key is meant, so go there instead of making another one beside it. */
  snap(): void {
    if (this.basis.recording !== undefined) return
    const near = momentsOf(this.all, this.id, this.part).map((at) => ({ at, far: Math.abs(at - this.t) })).filter((it) => it.far < NEAR).sort((a, b) => a.far - b.far)[0]
    if (near) this.t = near.at
  }

  // ---- what buttons, sliders and keys do ----

  /** Corrections on a recording are small, so its sliders are finer. */
  range(channel: string): { least: number; most: number } {
    const { least, most, unit, extra } = CHANNELS.get(channel)!
    return this.basis.recording !== undefined && !extra && unit === 'cm' ? { least: -40, most: 40 } : { least, most }
  }
  value(channel: string): number { return valueAt(this.all, this.id, channel, Math.min(this.t, this.basis.seconds)) }
  slide(channel: string, value: number): void {
    if (this.held === null) { this.playing = false; this.snap() }
    this.change({ all: put(this.all, this.id, channel, this.t, value) }, `slide ${channel}`)
  }
  release(): void { this.held = null; this.touch() }
  setKey(): void {
    this.playing = false
    this.change({ all: partOf(this.part)!.channels.reduce((all, { key }) => put(all, this.id, key, this.t, this.value(key), true), this.all) })
  }
  dropKey(): void {
    this.snap()
    if (keyedAt(this.all, this.id, this.part, this.t).length > 0) this.change({ all: dropKeys(this.all, this.id, this.part, this.t) })
  }
  flatten(): void { this.change({ all: flatten(this.all, this.id, this.part, (key) => this.value(key)) }) }
  followAgain(): void { this.change({ all: followAgain(this.all, this.id, this.part) }) }
  soften(by: number): void { this.change({ all: soften(this.all, this.id, by) }) }
  stretch(seconds: number): void {
    this.t *= seconds / this.basis.seconds
    this.change({ all: stretch(this.all, this.id, seconds) }, 'length')
  }
  set(more: Partial<Pick<Movement, 'name' | 'loop' | 'marks' | 'notes'>>): void { this.change({ all: { ...this.all, [this.id]: { ...this.now, ...more } } }) }
  mark(name: string): void {
    const at = Math.round(this.t * 100) / 100
    this.set({ marks: [...this.now.marks.filter((it) => it.name !== name), { at, name }].sort((a, b) => a.at - b.at) })
  }
  note(text: string, by: string): void { this.set({ notes: [...this.now.notes, { at: Math.round(this.t * 100) / 100, part: this.part, by, text }] }) }
  changeNote(i: number, more: Partial<Note> | null): void { this.set({ notes: this.now.notes.flatMap((it, k) => (k !== i ? [it] : more === null ? [] : [{ ...it, ...more }])) }) }
  lookAt(i: number): void {
    const { at, part } = this.now.notes[i]!
    this.part = part
    this.tab = 'notes'
    this.go(at)
  }
  duplicate(options: { name: string; follows: boolean; needs: readonly Extra[]; scope: Scope }): void {
    const { all, id } = duplicate(this.all, this.id, options)
    this.change({ all, scopes: { ...this.state.scopes, [id]: options.scope } })
    this.tab = 'change'
    this.pick(id)
  }
  /** Something new, that stands and breathes. */
  begin(name: string, scope: Scope): void {
    const breath = (more: number, less: number): Key[] => [[0, less], [1.5, more], [3, less]]
    const seed: Library = { ...this.all, '': { name, seconds: 3, loop: true, needs: [], marks: [], keys: { 'chest.lean': breath(-1.5, 0), 'hips.height': breath(-1, -1.5) }, notes: [] } }
    const { all, id } = duplicate(seed, '', { name, follows: false })
    const { '': _, ...rest } = all
    this.change({ all: rest, scopes: { ...this.state.scopes, [id]: scope } })
    this.pick(id)
  }
  remove(): void {
    const { [this.id]: _, ...scopes } = this.state.scopes
    const uses = Object.fromEntries(Object.entries(this.state.uses).map(([who, moves]) => [who, Object.fromEntries(Object.entries(moves).filter(([, id]) => id !== this.id))] as const).filter(([, moves]) => Object.keys(moves).length > 0))
    const next = this.now.follows
    const all = drop(this.all, this.id)
    if (next && all[next]) this.id = next
    this.change({ all, scopes, uses })
  }
  asSaved(): void { const before = this.saved.all[this.id]; if (before) this.change({ all: { ...this.all, [this.id]: before } }) }
  give(who: string, pose: string | null): void {
    let { uses } = this.state
    for (const [other, id] of Object.entries(uses[who] ?? {})) if (id === this.id) uses = use(uses, who, other, null)
    this.change({ uses: pose === null ? uses : use(uses, who, pose, this.id) })
  }
  forClaude(): string { return `${report(this.all, this.id, this.saved.all[this.id])}\n` }
  file(): string { return writeMovement(this.now) }

  // ---- pulling at the figure ----

  #pull: { part: Hold; from: Record<'x' | 'y' | 'z', number>; tag: string } | null = null
  #pulls = 0
  /** Somebody takes hold of a hand, a foot or the hips. */
  grab(part: Hold, mover: Mover): void {
    this.playing = false
    this.part = part
    this.snap()
    const names = this.#axes(part)
    const pose = poseAt(this.all, this.id, this.t)
    const from = { x: pose[names[0]]!, y: pose[names[1]]!, z: pose[names[2]]! }
    // A hand can be told to be further away than the arm is long. Begin where it really is.
    if ((part === 'left-hand' || part === 'right-hand') && this.basis.recording === undefined) {
      const stance = stanceAt(this.all, this.id, this.t, mover)
      if (stance) [from.x, from.y, from.z] = handOf(mover.bones, mover.joints, stance, part === 'left-hand' ? 'left' : 'right')
    }
    this.#pull = { part, from, tag: `pull ${++this.#pulls}` }
    this.touch()
  }
  #axes = (part: Hold): [string, string, string] => [`${part}.${part === 'hips' ? 'sideways' : 'outward'}`, `${part}.height`, `${part}.forward`]
  /** `by`: how far from where it was taken, in meters, as seen from the ground. */
  pull(by: Vec, mover: Mover): void {
    if (!this.#pull) return
    const { part, from, tag } = this.#pull
    const stance = stanceAt(this.all, this.id, this.t, mover)
    if (!stance) return
    const hand = part === 'left-hand' || part === 'right-hand'
    const { arm, leg } = reachOf(mover.joints)
    const angle = (this.value('way.turn') * Math.PI) / 180
    // Hands go along with the chest, everything else with the way.
    const chest = placed(mover.bones, mover.joints, stance.turns, stance.hips).get('Spine')!.turn
    let [x, y, z] = turned(back(hand ? chest : [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)]), by).map((n) => (n * 100) / (hand ? arm : leg)) as Vec
    if (part.startsWith('right-')) x = -x
    const recorded = this.basis.recording !== undefined
    const [ax, ay, az] = this.#axes(part)
    const all = ([[ax, from.x + x], [ay, from.y + y], [az, from.z + z]] as const).reduce((all, [channel, value]) => {
      const { least, most } = CHANNELS.get(channel)!
      return put(all, this.id, channel, this.t, recorded ? clamp(value, -60, 60) : clamp(value, least, most))
    }, this.all)
    this.change({ all }, tag)
  }
  letGo(): void { this.#pull = null; this.release() }
  /** Moves the keys of the chosen part that lie at one moment. Says where they are then. */
  shift(from: number, to: number, tag: string): number {
    const { all, at } = shiftKeys(this.all, this.id, keyedAt(this.all, this.id, this.part, from), from, to)
    if (at !== from) this.change({ all }, tag)
    this.t = at
    return at
  }
  /** The way of a part through the whole movement, and where its keys are. In meters. */
  path(mover: Mover): { way: Vec[]; keys: Vec[] } {
    const hold = HOLDS.find((it) => it.part === this.part)
    if (!hold) return { way: [], keys: [] }
    const { seconds } = this.basis
    const at = (t: number): Vec => { const stance = stanceAt(this.all, this.id, Math.min(t, seconds * 0.9999), mover); return stance ? placed(mover.bones, mover.joints, stance.turns, stance.hips).get(hold.bone)!.at : [0, 0, 0] }
    return { way: Array.from({ length: 61 }, (_, i) => at((seconds * i) / 60)), keys: momentsOf(this.all, this.id, this.part).map(at) }
  }
  /** As it was before the changes. A new one is compared with its original. */
  before(mover: Mover) {
    const known = this.saved.all[this.id]
    const id = known ? this.id : this.now.follows
    const all = known ? this.saved.all : this.all
    if (!id || !all[id]) return null
    return stanceAt(all, id, (Math.min(this.t, this.basis.seconds) / this.basis.seconds) * basis(all, id).seconds, mover)
  }
  /** Extras the movement tells nothing about. */
  silent = (extras: readonly Extra[]): Extra[] => extras.filter((it) => !partOf(it)!.channels.some(({ key }) => keysOf(this.all, this.id, key)))
}
