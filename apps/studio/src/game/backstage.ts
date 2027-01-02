// The Studio as a host for the code of a game: what shows see and hear here, and which of them run.
import { bytesOf } from '@fukuro/assets-heroes'
import { beginsAt, hourOf, isOn, middleOf, prepare, SILENCE, type Scene } from '@fukuro/crpg'
import { Calls, linesAt, Screens, Shows, type LineOnPage, type Part, type ScreenHost, type Clock, type CombatScript, type Effect, type GameView, type NoiseOptions, type OpenCode, type Person, type Wanted } from '@fukuro/game'
import type { Cue } from '@fukuro/render'
import { currentActor, look, type Content, type GameState } from '@fukuro/rules'
import { hasTrack, trackBytes } from '../recordings.ts'
import { Combat, surprised, wordsAt, type Moment } from './combat.ts'
import { mainMusic, playSound, soundForShows } from '../sound.ts'
import type { Studio } from '../studio.ts'

const ROUND = 6
/** A foot in squares. */
const FOOT = 0.2
export interface Trying { show: string; with: Wanted['with'] }

/** Everybody the shows and panels can see. */
export function peopleOf(state: GameState, content: Content, ids: readonly string[], keys: ReadonlyMap<string, string>, characters: ReadonlyMap<string, string>): Person[] {
  return look(state, content, (w) => ids.filter((id) => state.creatures[id]).map((id) => {
    const [creature, maxHp] = [state.creatures[id]!, w.stat(id, 'hp').total]
    const hp = creature.dead ? Math.min(0, w.hp(id)) : w.hp(id)
    const marks: Record<string, number> = {}
    for (const it of Object.values(state.instances)) if (it.bearer.kind === 'creature' && it.bearer.id === id && it.source !== 'build') marks[it.feature] = (marks[it.feature] ?? 0) + 1
    return { id, key: keys.get(id) ?? null, character: characters.get(id) ?? null, name: creature.name, side: creature.side, mine: creature.side === 'heroes', hp, maxHp, health: maxHp <= 0 ? 0 : Math.max(0, Math.min(1, hp / maxHp)), up: !creature.dead && w.isUp(id), marks }
  }))
}
const turned = (record: Readonly<Record<string, string>>) => new Map(Object.entries(record).map(([key, id]) => [id, key]))

export class Backstage {
  readonly code: OpenCode
  readonly calls: Calls
  readonly shows: Shows
  readonly combat: Combat
  readonly screens: Screens
  /** Who does what a screen asks for, in a finished game. In the Studio most of it does not exist. */
  hands: Pick<ScreenHost, 'can' | 'do' | 'over' | 'picture'> | null = null
  /** The show that somebody tries out while editing. */
  trying: Trying | null = null
  /** The scene behind the screen that shows. */
  backdrop: { scene: Scene; state: GameState; ids: Record<string, string> } | null = null
  /** Looks that turned out to be broken. */
  readonly broken = new Set<string>()
  #studio: Studio
  #content: Content
  #steps = new Set<(dt: number) => void>()
  #seen: { state: GameState; ids: string; people: Person[] } | null = null
  #later = false
  /** The camera of a screen. */
  #camera: (() => void) | null = null
  #screen: string | null = null

  constructor(studio: Studio, content: Content, code: OpenCode, files: Readonly<Record<string, () => Promise<string>>>, combat: readonly CombatScript[] = []) {
    this.#studio = studio
    this.#content = content
    this.code = code
    this.calls = new Calls((text, name, error) => {
      studio.recorder.error(error, name)
      queueMicrotask(() => studio.say(text, true))
    })
    this.combat = new Combat(combat, this.calls, () => studio.tray.makeRoom())
    this.shows = new Shows(code.shows, {
      guest: () => studio.stage?.guest() ?? null, quality: () => studio.stage?.art ?? 'high', lightning: () => studio.stage?.lightning ?? 0, inside: () => studio.sky.inside, strike: (bolt) => studio.sky.strike(bolt), sound: (name, options) => this.#sound(name, options), scene: () => this.scene, camera: () => studio.stage?.camera ?? null,
      place: (name) => this.#place(name),
      audio: () => soundForShows(), track: (name) => (hasTrack(name) ? trackBytes(name) : null),
      file: (name) => (Object.hasOwn(files, name) ? files[name]!().then(bytesOf) : null),
      banner: (title, { sub, seconds }) => { this.combat.pop('show', title, sub, seconds); this.#soon() },
      playing: mainMusic, tempos: code.tempos, calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches, changed: () => this.#soon(),
    }, this.calls)
    this.screens = new Screens(code.screens, {
      can: (action) => this.hands?.can(action) ?? (action === 'new-game' || action === 'quit'),
      do: (action) => {
        if (this.hands) return this.hands.do(action)
        this.screens.close()
        if (action === 'new-game') studio.play()
      },
      over: (screen) => this.hands?.over(screen), picture: () => this.hands?.picture?.() ?? null, every: this.every, changed: () => this.#soon(),
    }, this.calls)
  }
  /** Shows say so in the middle of other things. The Studio looks when those are done. */
  #soon(): void {
    if (this.#later) return
    this.#later = true
    queueMicrotask(() => { this.#later = false; this.#studio.refreshPicture() })
  }
  every: Clock = (step) => {
    this.#steps.add(step)
    return () => { this.#steps.delete(step) }
  }
  tick(seconds: number): void { for (const step of [...this.#steps]) step(seconds) }
  /** What is on the stage. */
  get scene(): Scene { return this.backdrop?.scene ?? this.#studio.session?.scene ?? this.#studio.editor.shown }
  /** The look for the whole picture: a show comes first, then a screen, then what the player has chosen, then the scene. */
  get look(): string | null {
    const { settings } = this.#studio
    const wanted = this.shows.look ?? this.screens.now?.look ?? (settings.look === '' ? this.scene.look ?? null : settings.look === 'none' ? null : settings.look)
    return wanted !== null && this.broken.has(wanted) ? null : wanted
  }
  view(): GameView {
    const { session, tale, editor, mode } = this.#studio
    const still = this.backdrop ?? (mode === 'play' && session ? null : editor.prepared)
    if (still) return { scene: this.scene.name, mode: 'calm', round: null, turn: null, ...hourOf(beginsAt(this.scene, this.#content), 0), people: this.#people(still.state, Object.values(still.ids), still.ids, {}), state: () => undefined }
    const roaming = tale && !tale.fighting
    const state = roaming ? tale.now.world.game : session!.snapshot.shown
    const { encounter } = state
    const fighting = tale ? tale.fighting && !tale.outcome : encounter?.winner === null
    return {
      scene: session!.scene.name, mode: fighting ? 'fight' : tale?.talk || tale?.asking ? 'talk' : 'calm',
      round: fighting ? encounter?.round ?? null : null, turn: fighting && encounter ? currentActor(encounter) : null,
      ...hourOf(beginsAt(session!.scene, this.#content), state.clock * ROUND),
      people: this.#people(state, [...new Set([...Object.keys(encounter?.positions ?? {}), ...(tale?.people ?? [])])], session!.ids, tale?.now.world.creatures ?? {}),
      state: (id) => tale?.story.value(tale.now, id),
    }
  }
  #everybody: { state: GameState; people: Person[] } | null = null
  /** All who are in the game, wherever they are. */
  everybody(): Person[] {
    const { session, tale } = this.#studio
    if (!session) return []
    const state = tale && !tale.fighting ? tale.now.world.game : session.snapshot.shown
    if (this.#everybody?.state !== state) this.#everybody = { state, people: peopleOf(state, this.#content, Object.keys(state.creatures), turned(session.ids), turned(tale?.now.world.creatures ?? {})) }
    return this.#everybody.people
  }
  /** The lines of the game at a place of a page that is about somebody. */
  lines(at: string, about: string): LineOnPage[] {
    if (!this.#studio.lines.some((it) => it.at === at)) return []
    return linesAt(at, about, { lines: this.#studio.lines, scripts: this.code.lines, people: this.everybody(), game: this.view(), calls: this.calls })
  }
  /** Whether a page of the game can be opened now. */
  mayOpen(id: string): boolean {
    const when = (this.code.parts as readonly Part[]).find((it) => it.id === id)?.page?.when
    if (!when) return true
    let may = false
    this.calls.run(`the part "${id}"`, () => { may = when(this.view()) })
    return may
  }
  /** Reading everybody costs a little, and most of the time nothing has changed. */
  #people(state: GameState, ids: string[], keys: Record<string, string>, characters: Readonly<Record<string, string>>): Person[] {
    const all = ids.join()
    if (this.#seen?.state !== state || this.#seen.ids !== all) this.#seen = { state, ids: all, people: peopleOf(state, this.#content, ids, turned(keys), turned(characters)) }
    return this.#seen.people
  }
  #place(name: string): { x: number; y: number; height: number } | null {
    const who = this.view().people.find((p) => p.key === name || p.character === name || p.id === name)
    const at = who && this.#studio.stage?.where(who.id)
    if (at) return { x: at.x, y: at.y, height: (at.height ?? 0) * FOOT }
    const { spots, passages, objects } = this.scene
    const way = passages.find((it) => it.key === name)
    if (way) return { x: way.at[0], y: way.at[1], height: (way.height ?? 0) * FOOT }
    const spot = spots.find((it) => it.key === name)
    if (spot) return { x: spot.at[0], y: spot.at[1], height: (spot.height ?? 0) * FOOT }
    const object = objects.find((it) => it.key === name)
    return object ? { x: middleOf(object).at[0], y: middleOf(object).at[1], height: middleOf(object).height * FOOT } : null
  }
  /** Sounds from somewhere are as loud as those of whoever stands there. */
  #sound(name: string, { at, loud = 1, ...options }: NoiseOptions): void {
    const from = at === undefined ? null : this.#place(at)
    if (at !== undefined && !from) throw new Error(`nobody and nothing here is called "${at}"`)
    const { near = 1, ...side } = (from && this.#studio.stage?.hears(from)) ?? {}
    playSound(name, { ...options, ...side, loud: loud * near })
  }
  /** Which shows run right now. Before the stage is drawn, and again after it. */
  follow(): void {
    const { mode, session } = this.#studio
    const { now } = this.screens
    if (this.trying && (mode !== 'edit' || now)) this.trying = null
    const { trying } = this
    const view = this.view()
    const areas = this.#studio.areas
    const wanted: Wanted[] = this.screens.picture !== null ? [] : now ? (now.shows ?? []).map(({ show, with: given = {} }, i) => ({ key: `${now.name} ${i}`, show, with: given }))
      : trying ? [{ key: 'try', ...trying }]
        : mode === 'play' && session ? this.#studio.played!.shows.map((it, i) => ({ it, key: String(i) })).filter(({ it }) => isOn(it, view.mode, view.state, areas)).map(({ it, key }) => ({ key, show: it.show, with: it.with })) : []
    if (wanted.length > 0 || this.shows.names.length > 0) this.shows.follow(wanted, view, trying !== null || now !== null)
    else this.shows.close()
    const playing = mode === 'play' && !now ? session : null
    const banner = this.combat.follow(playing, playing && this.#moment(view))
    if (banner) session!.write({ tone: 'turn', kind: 'message', text: [banner.title, banner.sub, banner.line?.replace(/\.$/, '')].filter(Boolean).join('. ').replace('!.', '!'), details: [] })
  }
  #moment(view: GameView): Moment {
    const { session, tale, overture } = this.#studio
    return { view, words: wordsAt(this.#studio.combatWords, session!.scene.combat), why: tale?.begun ?? null, stays: overture.now !== null, surprise: surprised(session!.snapshot.shown), edge: this.shows.edge }
  }
  /** A fight has ended well enough. Null: the game says nothing about it. */
  ending(outcome: 'won' | 'fled' | 'parted', rounds: number): { title: string; sub: string } | null {
    const { title, sub } = this.combat.look(outcome, this.#moment(this.view()), rounds)
    return title ? { title, sub } : null
  }
  cue(cue: Cue): void {
    if (cue.type === 'moment') {
      this.combat.pop(cue.kind, cue.title, cue.sub, cue.seconds + 0.4)
      this.#soon()
    }
    const { session, combatWords } = this.#studio
    if (cue.type === 'fate' && session && wordsAt(combatWords, session.scene.combat).fallen) {
      session.messages.add(cue.kind, cue.title, cue.text)
      this.#soon()
    }
    this.shows.cue(cue)
  }
  /** Tries a show out. The same one again, or null: enough. */
  try(it: Trying | null): void {
    this.trying = it && this.trying?.show === it.show ? null : it
    this.#studio.refreshPicture()
  }
  /** The show that is being tried out gets other values. */
  tune(it: Trying): void {
    if (this.trying?.show !== it.show) return
    this.trying = it
    this.#studio.refreshPicture()
  }
  /** Another screen may have another scene behind it. True: the stage has to be set anew. */
  stage(read: (scene: string) => Scene | null): void {
    const { now } = this.screens
    if ((now?.name ?? null) === this.#screen) return
    this.#screen = now?.name ?? null
    this.#camera?.()
    this.#camera = null
    const scene = now?.scene === undefined ? null : read(now.scene)
    if (now?.scene !== undefined && !scene) this.calls.failed(`the screen "${now.name}"`, new Error(`there is no scene "${now.scene}"`))
    this.backdrop = scene && { scene, ...prepare(scene, this.#content, { seed: 1 }) }
  }
  /** After the scene is on the stage: the screen takes the camera. */
  aim(): void {
    const camera = this.#studio.stage?.camera
    const { now } = this.screens
    if (!now || !camera || this.#camera) return
    this.#camera = camera.push(true)
    if (now.shot) camera.put(now.shot)
  }
  /** The stage is another one, and nothing of the old one counts any more. Its camera may still be the same, so it is given back first. */
  rebuild(): void {
    this.shows.rebuild()
    this.#camera?.()
    this.#camera = null
  }
  /** The music of the screen. Null: that of the scene. */
  get music(): string | null { return this.screens.now?.music ?? null }
  get silent(): boolean { return this.shows.music || this.music === SILENCE }
  /** What a panel wants to change. Says why not. */
  change = (effects: Effect[]): string | null => this.#studio.tale?.change(effects) ?? (this.#studio.tale ? null : 'There is no story here.')
}
