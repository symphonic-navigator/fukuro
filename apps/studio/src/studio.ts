// The whole application without its looks: the scene being edited, the fight being played, settings, files.
import definitions from 'virtual:rules-data'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { HERO_ASSETS } from '@fukuro/assets-heroes'
import { BarSchema, begin, prepare, prepareNext, type Bar, type Prepared, type Scene, type SceneCreature } from '@fukuro/crpg'
import { pictureNow, readCard, type Card, type Portrait } from '@fukuro/portraits'
import type { Button, Hint, Picture } from '@fukuro/ui'
import { Catalog, Stage, type Hit, type Limits, type Overlays, type Quality, type QualityChoice } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { Album, browserStore } from './album.ts'
import { Editor } from './editor.ts'
import { Commander } from './game/commander.ts'
import { Desk } from './game/desk.ts'
import { actorsOf, actorOf, voiceOf } from './game/looks.ts'
import { readSave, Session, type Beginning } from './game/session.ts'
import { Speaker } from './game/speaker.ts'
import { Tray, type DiceShown } from './game/tray.ts'
import { playDie, playFile } from './sound.ts'
import { fileName, readScene, writeScene } from './scene-file.ts'
import { keep, listScenes, recall, storeScene, storeSave } from './storage.ts'
import { currentActor, look } from '@fukuro/rules'

export const content = rulesContent(definitions)
export const catalog = new Catalog(BASE_ASSETS, HERO_ASSETS)
const EMPTY: Scene = { name: 'New scene', size: [16, 12], floor: 'floor.flagstones', mood: 'cellar', walls: [], props: [], difficult: [], creatures: [], secrets: [], items: [] }

/** In a fight the camera keeps one angle, comes close to a figure, and shows only a part of a large scene. */
const PLAYING: Limits = { near: 6.5, far: 26, pitch: (48 * Math.PI) / 180 }
const EDITING: Limits = { near: 5, far: 80 }
/** For finding out what the limits should be. */
const FREE: Limits = { near: 2, far: 120, pitch: [(5 * Math.PI) / 180, (89 * Math.PI) / 180] }

/** The controller, as far as the screen shows it. */
export interface PadView {
  /** It was used last, not the mouse. */
  active: boolean
  type: 'xbox' | 'ps'
  /** It walks through the buttons on the screen; otherwise it points at the table. */
  hud: boolean
  /** About the marked button. */
  words: { text: string; bad: boolean } | null
  holding: Button | null
  /** What the buttons do right now. */
  hints: Hint[]
  /** Where it points, in pixels of the window. Changes without a notice. */
  at: { x: number; y: number } | null
}
export type Side = 'log' | 'numbers' | null
export interface Settings { quality: QualityChoice; karmic: boolean; speed: number; showBlocked: boolean; showGrid: boolean; upscale: boolean; showPace: boolean; volume: number; showCamera: boolean; follow: boolean; dice: DiceShown }
const DEFAULTS: Settings = { quality: 'auto', karmic: false, speed: 1, showBlocked: false, showGrid: true, upscale: true, showPace: false, volume: 0.8, showCamera: false, follow: true, dice: 'mine' }

export class Studio {
  mode: 'edit' | 'play' = 'edit'
  readonly editor = new Editor(content, catalog, EMPTY)
  commander: Commander | null = null
  desk: Desk | null = null
  settings: Settings = { ...DEFAULTS, ...recall<Partial<Settings>>('settings', {}) }
  /** What the automatic quality has settled on. */
  quality: Quality = 'high'
  scenes: Record<string, string> = {}
  notice: { text: string; bad: boolean } | null = null
  seed = 1
  /** Whose numbers are shown during a fight. */
  inspected: string | null = null
  stepping = false
  /** The camera has no limits for now. */
  freeCamera = false
  pad: PadView = { active: false, type: 'xbox', hud: false, words: null, holding: null, hints: [], at: null }
  /** The panel beside the fight. */
  side: Side = matchMedia('(min-width: 900px)').matches ? 'log' : null
  stage: Stage | null = null
  album = new Album(null)
  readonly speaker = new Speaker({
    voiceOf: (id) => voiceOf(this.session?.snapshot.shown.creatures[id]), now: () => performance.now() / 1000, random: Math.random,
    play: (file) => { if (this.settings.volume > 0) void playFile(file, this.settings.volume) },
  })
  readonly tray = new Tray({
    shown: () => this.settings.dice, speed: () => this.settings.speed, changed: () => this.#changed(),
    isMine: (id) => this.session?.snapshot.shown.creatures[id]?.controller === 'player',
    heard: (die) => { if (this.settings.volume > 0) playDie(die.seconds, die.natural === 20 && die.faces.at(-1) !== 'm' ? 'great' : die.natural === 1 && die.faces.startsWith('m') ? 'awful' : 'plain', this.settings.volume) },
  })
  /** The fight whose end has been celebrated. */
  #won: Session | null = null
  /** Playing and editing have different panels, so the table is fitted into the picture anew. */
  #refit = false
  #cover = { left: 0, right: 0, top: 0, bottom: 0 }
  #listeners = new Set<() => void>()
  #version = 0
  #shownScene: Scene | null = null
  #unwatch: (() => void) | null = null

  constructor() {
    this.editor.subscribe(() => this.#changed())
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  version = (): number => this.#version
  #changed(): void {
    this.#version++
    this.#draw()
    for (const listener of this.#listeners) listener()
  }
  get session(): Session | null { return this.commander?.session ?? null }

  // ---- the stage ----

  cover(left: number, right: number, top: number, bottom: number): void {
    this.#cover = { left, right, top, bottom }
    this.stage?.setCover(this.#cover)
    if (this.#refit) this.stage?.camera.frame(this.editor.scene.size)
    if (this.#refit && this.session) this.#lookAtTurn()
    this.#refit = false
  }

  async attach(element: HTMLElement): Promise<Stage> {
    const forceWebGL = new URLSearchParams(location.search).has('gl')
    const stage = await Stage.create(element, catalog, { quality: this.settings.quality, upscale: this.settings.upscale, forceWebGL, onCue: (cue) => this.speaker.heard(cue), onQuality: (quality) => { this.quality = quality; this.#changed() } })
    this.stage = stage
    stage.setCover(this.#cover)
    this.#limit()
    stage.follow = this.settings.follow
    this.quality = stage.quality
    stage.speed = this.settings.speed
    this.#changed()
    return stage
  }
  #draw(): void {
    const { stage, editor, commander } = this
    if (!stage) return
    const scene = this.session?.scene ?? editor.scene
    if (this.#shownScene !== scene) {
      const old = this.#shownScene
      const { floor, land, mood, size, walls, props, difficult } = scene
      if (!old || JSON.stringify([old.floor, old.land, old.mood, old.size, old.walls, old.props, old.difficult]) !== JSON.stringify([floor, land, mood, size, walls, props, difficult])) stage.setScene({ floor, ...(land ? { land } : {}), mood, size, walls, props, difficult })
      if (!commander) {
        const { state, ids } = editor.prepared
        stage.setActors(look(state, content, (w) => scene.creatures.map((entry) => actorOf(w, ids[entry.key]!, { x: Math.floor(entry.at[0]), y: Math.floor(entry.at[1]) }))))
      }
      this.#shownScene = scene
    }
    const overlays: Overlays = commander ? commander.overlays(this.stepping) : editor.overlays(this.settings.showBlocked)
    // In a fight the grid shows only while someone plans a move.
    stage.setOverlays({ ...overlays, grid: this.settings.showGrid && (!commander || commander.actor !== null) })
    stage.hover(commander ? (commander.hit?.actor ?? null) : (editor.hit?.actor ?? null))
  }
  setStepping(on: boolean): void {
    if (on === this.stepping) return
    this.stepping = on
    this.#changed()
  }
  point(hit: Hit | null): void {
    if (this.commander) this.commander.point(hit)
    else this.editor.point(hit)
  }
  setPad(part: Partial<PadView>): void {
    const old = this.pad
    this.pad = { ...old, ...part }
    const shown = ({ active, type, hud, words, holding, hints }: PadView) => JSON.stringify([active, type, hud, words, holding, hints])
    if (shown(old) !== shown(this.pad)) this.#changed()
  }
  showSide(side: Side): void {
    this.side = side
    this.#changed()
  }
  /** Opens the numbers of a creature, or puts them away. */
  toggleDetails(id: string | null): void {
    if (this.mode !== 'play') return
    const same = this.side === 'numbers' && (id === null || id === this.inspected)
    if (id) this.inspected = id
    this.showSide(same ? null : 'numbers')
  }
  inspect(id: string | null): void {
    this.inspected = id
    this.#changed()
  }
  set(part: Partial<Settings>): void {
    this.settings = { ...this.settings, ...part }
    keep('settings', this.settings)
    if (part.quality && this.stage) {
      this.stage.setQuality(part.quality)
      this.quality = this.stage.quality
    }
    if (part.upscale !== undefined) this.stage?.setUpscale(part.upscale)
    if (part.speed !== undefined && this.stage) this.stage.speed = part.speed
    if (part.follow !== undefined && this.stage) this.stage.follow = part.follow
    this.#changed()
  }
  say(text: string | null, bad = false): void {
    this.notice = text === null ? null : { text, bad }
    this.#changed()
  }

  // ---- playing ----

  #begin(prepared: Prepared, scene: Scene, before: Record<string, Portrait> = {}): void {
    const begun = begin(scene, prepared, content, catalog.footprint, catalog.land)
    if (!begun.ok) return this.say(`The fight cannot begin: ${begun.reason}.`, true)
    this.#open({ scene, ids: prepared.ids, state: begun.state, events: begun.events, portraits: { ...Object.fromEntries(scene.creatures.flatMap((c) => (c.portrait && prepared.ids[c.key] ? [[prepared.ids[c.key]!, c.portrait]] : []))), ...before } })
  }
  #open(beginning: Beginning): void {
    this.#unwatch?.()
    this.session?.close()
    this.tray.clear()
    this.#refit = this.mode === 'edit'
    this.mode = 'play'
    this.notice = null
    this.inspected = null
    this.#shownScene = null
    const session = new Session(content, {
      setActors: (views) => this.stage?.setActors(views), play: async (steps) => { await this.stage?.play(steps) }, skip: () => { this.tray.skip(); this.stage?.skip() }, roll: (throws) => this.tray.roll(throws),
    }, beginning)
    // What the save brings counts more than what this browser remembers.
    session.bars = { ...this.#oldBars(), ...session.bars }
    this.commander = new Commander(session)
    const desk = new Desk(this.commander, () => this.#changed(), (bars) => keep('bars', { ...this.#oldBars(), ...bars, ...Object.fromEntries(desk.party.filter((id) => !bars[id]).map((id) => [id, undefined])) }))
    this.desk = desk
    this.#unwatch = this.commander.subscribe(() => {
      desk.follow()
      this.#cheer(session)
      this.#changed()
    })
    this.#changed()
    this.stage?.setActors(actorsOf(session.snapshot.state, content))
    this.#limit()
    this.#lookAtTurn()
    this.#someone(session, 'start')
    void session.start()
  }
  /** The bars this browser remembers, without those that can't be read any more. */
  #oldBars(): Record<string, Bar> {
    return Object.fromEntries(Object.entries(recall<Record<string, unknown>>('bars', {})).flatMap(([id, bar]) => { const read = BarSchema.safeParse(bar); return read.success ? [[id, read.data]] : [] }))
  }
  #limit(): void {
    this.stage?.camera.setLimits(this.freeCamera ? FREE : this.commander ? PLAYING : EDITING)
  }
  setFreeCamera(on: boolean): void {
    this.freeCamera = on
    this.#limit()
    this.#changed()
  }
  #lookAtTurn(): void {
    const { encounter } = this.session!.snapshot.state
    const actor = encounter && currentActor(encounter)
    if (actor) this.stage?.focus(actor)
  }
  /** The first hero on their feet who has something to say. */
  #someone(session: Session, moment: 'start' | 'won'): void {
    const { state } = session.snapshot
    look(state, content, (w) => Object.values(state.creatures).filter((c) => c.side === 'heroes' && w.isUp(c.id)).map((c) => c.id)).some((id) => this.speaker.say(id, moment))
  }
  #cheer(session: Session): void {
    const { state, busy } = session.snapshot
    if (busy || this.#won === session || state.encounter?.winner !== 'heroes') return
    this.#won = session
    this.#someone(session, 'won')
  }
  /** Begins the fight. The same seed gives the same dice. */
  play(seed = Math.floor(Math.random() * 1e6)): void {
    this.seed = seed
    const { scene } = this.editor
    this.#begin(prepare(scene, content, { seed, karmic: this.settings.karmic }), scene)
  }
  /** The same enemies again, for the heroes as they are now. */
  playOn(rest: boolean): void {
    const { session } = this
    if (!session) return
    this.#begin(prepareNext(session.scene, session.snapshot.state, session.ids, content, { rest }), session.scene, session.portraits)
  }

  // ---- portraits ----

  /** The picture of a creature in the fight, as it is now. `whole` without the frame around the face. */
  pictureOf(id: string, health: number, whole = false): Picture | undefined {
    const portrait = this.session?.portraits[id]
    return portrait && this.pictureFrom(portrait, health, whole)
  }
  pictureFrom(portrait: Portrait, health = 1, whole = false): Picture | undefined {
    const src = this.album.find(pictureNow(portrait, { health })) ?? this.album.find(portrait.picture)
    return src ? { src, ...(whole ? {} : { frame: portrait.frame }) } : undefined
  }
  /** Changes the portrait in the fight, and in the scene, so that the next fight has it too. */
  setPortrait(id: string, portrait: Portrait | null): void {
    const { session, editor } = this
    if (!session) return
    session.setPortrait(id, portrait)
    const key = Object.entries(session.ids).find(([, creature]) => creature === id)?.[0]
    if (key && editor.scene.creatures.some((c) => c.key === key)) this.setPortraitInScene(key, portrait)
  }
  setPortraitInScene(key: string, portrait: Portrait | null): void {
    this.editor.editCreature(key, (entry) => { if (portrait) entry.portrait = portrait; else delete entry.portrait })
  }
  /** Reads a card. The character on it is only taken if it fits here. */
  async readCard(bytes: Uint8Array): Promise<(Card & { entry: Omit<SceneCreature, 'key' | 'at'> | null }) | null> {
    const card = readCard(bytes)
    if (!card) return null
    await this.album.takeIn(card.pictures)
    const read = readScene(JSON.stringify({ name: 'Card', size: [4, 4], creatures: [{ ...(typeof card.character === 'object' ? card.character : {}), key: 'card', at: [0, 0], portrait: card.portrait }] }), content)
    const entry = read.ok ? read.scene.creatures[0]! : null
    if (!entry?.hero && !entry?.monster) return { ...card, entry: null }
    const { key: _key, at: _at, ...rest } = entry
    return { ...card, entry: rest }
  }
  edit(): void {
    this.#unwatch?.()
    this.session?.close()
    this.tray.clear()
    this.commander = null
    this.desk = null
    this.#limit()
    this.#refit = this.mode === 'play'
    this.mode = 'edit'
    this.#shownScene = null
    this.#changed()
  }
  saveFight(name: string): string | null {
    // The pictures are in the album. Only where that forgets them they have to go into the save.
    const text = this.session?.save(this.album.lasting ? undefined : this.album.find)
    if (!text) return null
    const kept = storeSave({ name, at: new Date().toISOString(), text })
    this.say(kept ? `Saved as "${name}".` : 'This browser keeps nothing here. Copy the text of the save instead.', !kept)
    return text
  }
  /** Takes a saved fight or a scene, whatever the text is. */
  async loadText(text: string): Promise<boolean> {
    if (text.trimStart().startsWith('{') && text.includes('fukuro-studio-save')) {
      const save = readSave(text, content)
      if (!save.ok) return this.say(save.problems[0]!, true), false
      await this.album.takeIn(save.pictures)
      this.editor.open(save.scene, null)
      this.#open(save)
      if (save.notes.length > 0) this.say(save.notes.join(' '))
      return true
    }
    const read = readScene(text, content)
    if (!read.ok) return this.say(read.problem, true), false
    await this.album.takeIn(read.pictures)
    this.edit()
    this.editor.open(read.scene, null)
    return true
  }

  // ---- scenes ----

  async refresh(): Promise<void> {
    this.scenes = await listScenes()
    this.#changed()
  }
  async openScene(file: string | null): Promise<void> {
    const read = file === null ? { ok: true as const, scene: EMPTY, pictures: {} } : readScene(this.scenes[file] ?? '', content)
    if (!read.ok) return this.say(read.problem, true)
    await this.album.takeIn(read.pictures)
    if (this.mode === 'play') this.edit()
    this.editor.open(read.scene, file)
    keep('last', file)
  }
  async saveScene(): Promise<void> {
    const { editor } = this
    const file = editor.file ?? fileName(editor.scene.name)
    const place = await storeScene(file, writeScene(editor.scene, this.album.find))
    if (place) editor.markSaved(file)
    this.say(place ? `Scene saved in ${place}.` : 'This browser keeps nothing here. Copy the text of the scene instead.', !place)
    await this.refresh()
  }
  async start(): Promise<void> {
    const album = new Album(await browserStore())
    await album.open()
    this.album = album
    await this.refresh()
    const last = recall<string | null>('last', null)
    this.openScene(last && this.scenes[last] ? last : 'cave-lake' in this.scenes ? 'cave-lake' : (Object.keys(this.scenes)[0] ?? null))
  }
}
