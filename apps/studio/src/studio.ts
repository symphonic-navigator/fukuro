// The whole application without its looks: the scene being edited, the fight being played, settings, files.
import { setKeySwaps, setUiScale, translateKeys, uiHeight, uiScale, uiWidth, type Control, type Deeds } from '@fukuro/ui'
import game from 'virtual:game'
import gameCode from 'virtual:game-code'
import gameScripts from 'virtual:game-scripts'
import { ownCode } from './own-code.ts'
import { lookProblems, ownLines } from './own-looks.ts'
import written from 'virtual:rules-data'
import ownMusic from 'virtual:music'
import steps from 'virtual:saves'
import ownScenes from 'virtual:scenes'
import stories from 'virtual:stories'
import { pageStore, PictureGuard, Recorder, type PlayLog, type Report, type Store as Notes } from '@fukuro/blackbox'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { fetched, HERO_ASSETS, useMovements } from '@fukuro/assets-heroes'
import type { Library as Movements, Uses } from '@fukuro/movement'
import { areasAround, heroVoiceOf, MixSchema, type Ducking, type Mix, begin, difficultyOf, isUnder, levelName, levelProblem, levelRows, levelsIn, readChoice, settingsOfChoice, startLevel, underSettings, type Choosing, type LevelChoice, type LevelKind, type LevelRow, type LevelRules, beginsAt, groundOf, isDirected, joined, itemsForStory, openStory, partsNow, prepare, prepareNext, runSettingsOf, readBars, seatFor, seatsOf, steeredBy, surrounded, travel, type HeroBars, type Journey, type MusicList, type Prepared, type RunSettings, type Scene, type SceneCreature, type StoryWorld } from '@fukuro/crpg'
import { type Difficulty } from '@fukuro/mind'
import { faultsOfLines, type FirstHint, type Part } from '@fukuro/game'
import { withGameSettings, type CombatWords, type Settings as StorySettings, type Story } from '@fukuro/story'
import { moodOf, sceneView } from './game/scene-view.ts'
import { expressionNow, isPainted, pictureNow, readCard, type Card, type Likeness } from '@fukuro/portraits'
import type { Face, Picture } from '@fukuro/ui'
import type { Mouth } from '@fukuro/body'
import { Catalog, ownWords, spendOf, Stage, withOwn, type FaceShot, type ActorView, type Hit, type Limits, type Point2, type Level, type Overlays, type Look } from '@fukuro/render'
import { Album, browserStore, type Store } from './album.ts'
import { freeKey, placeOf } from './blocks.ts'
import { Draft, markOf, readDraft } from './draft.ts'
import { Editor } from './editor.ts'
import { CREATURE_FRAME, creatureShot, FACE_FRAME, Faces, roomFor, shotOf, sitterOf } from './faces.ts'
import type { OpenFiles } from './open-files.ts'
import { namesIn } from './screenplay.ts'
import { Review } from './review.ts'
import { Dreams } from './game/dream.ts'
import { Arrival } from './game/arrival.ts'
import { Backstage } from './game/backstage.ts'
import { wordsAt } from './game/combat.ts'
import { Overture } from './game/overture.ts'
import { Replay, whenOf } from './game/replay.ts'
import type { Why } from './story/meeting.ts'
import { addChapters, goTo, readsNow } from './game/book.ts'
import { Commander } from './game/commander.ts'
import { Desk } from './game/desk.ts'
import { actorsOf, actorOf, voiceOf } from './game/looks.ts'
import { Leveling } from './game/leveling.ts'
import { qualityName, Tuning } from './game/quality.ts'
import { againFor, orderAgain, peoplesAgain, sceneAgain, type Teaches } from './game/anew.ts'
import { chosenIn, Making, type Choice } from './game/making.ts'
import { missingMods, missingWords, withMade } from './game/save-steps.ts'
import { ON_BREAK } from './game/score.ts'
import { readSave, Session, withPictures, type Beginning } from './game/session.ts'
import { helper, type Helper, type Line } from './game/helper.ts'
import MindWorker from './game/mind-worker.ts?worker&inline'
import { brainOf, composerOf, waysOf } from './game/minds.ts'
import { contentOf, scriptsOf, type GameRules } from './game/rules.ts'
import { readLists, writeList } from './game/lists.ts'
import { Music } from './game/music.ts'
import { isQuick, Marching, stepSounds } from './game/noises.ts'
import { goingAlong, isFree, RISE_SOUND, whoRises } from './game/rises.ts'
import { Speaker } from './game/speaker.ts'
import { Teller, type Line as Spoken } from './game/teller.ts'
import { Tray } from './game/tray.ts'
import { mixOnTop, PlaceSound, readMix, together } from './game/place-sound.ts'
import { Sky } from './game/weather.ts'
import { IDLE_PAD, looksSame, type PadView } from './pad/view.ts'
import { hasTrack, mixes, soundBook, voices } from './recordings.ts'
import { sheetsOf, type Sheet } from './maps.ts'
import { glossaryOf } from './gui/glossary.ts'
import { Fresh } from './game/fresh.ts'
import { choiceOf, DEFAULTS, marchOf, paceOf, settingsFrom, type Settings } from './settings.ts'
import { forgetMusic, mouthNow, playAmbience, playDie, playFile, playMusic, playScore, playSound, readySounds, restSound, setDucking, setLevels, setRoom, soundOutput, voiceSounds, volumeOfEffects, volumeOfShows } from './sound.ts'
import { scenesIn } from './scene-check.ts'
import { fileName, nameIn, readScene, writeScene } from './scene-file.ts'
import { Snapshots } from './snapshots.ts'
import { dropScene, keep, ownMix, storeMix, listMovements, listMusic, listScenes, recall, storeMusic, storeScene, storeSave } from './storage.ts'
import { withScripts } from './code.ts'
import { Closeup } from './story/closeup.ts'
import { readRepertoire, setUses, unknownMovement } from './movements.ts'
import { itemsOfStories, Library } from './story/library.ts'
import { readSavedTale, Tale, wordsOfAim, type SavedTale, type TaleOptions } from './story/tale.ts'
import { currentActor, lay, look, looksOf, progressOf, type AnyCommand, type CommandOf, type Content, type GameState } from '@fukuro/rules'
import type { Dressing } from './dressing.ts'
import type { LevelDesk } from './level-desk.ts'
import type { Workshop } from './workshop.ts'

/** What counts in the end, after all layers. */
const { definitions } = lay(written)
export const rules: GameRules = { definitions: written, items: itemsOfStories(stories, definitions), experience: game.experience }
/** What a game decides by code. */
export const scripts = scriptsOf(gameScripts)
export const content = contentOf(rules, scripts)
/** The words of the rules that this game explains. */
const glossary = glossaryOf(content)
let worker: Helper | null = null
/** A worker thinks and looks for long ways, so that the picture never waits for either. Without one, all of that happens here. */
const helping = (): Helper => (worker ??= helper(() => new MindWorker() as Line, rules, { gone: (why) => console.warn(`Thinking happens on the main thread: ${why}.`) }))
export const library = new Library(stories, content, scripts.hooks)
/** The items of the rules, as any story can name them. */
export const storyThings = itemsForStory(content)
export const code = withScripts(ownCode, scripts)
const musicScripts = [...ownMusic.scripts, ...scripts.music]
const ENGINE_IDS = new Set([...BASE_ASSETS, ...HERO_ASSETS].map((asset) => asset.id))
/** Those of the game and its mods take the place of ours with the same name. */
export const catalog = new Catalog(...withOwn([BASE_ASSETS, HERO_ASSETS], code.assets))
let taken: Snapshots | null = null
/** Small pictures of things and faces, taken once for everybody. */
export const snapshots = (): Snapshots => (taken ??= new Snapshots(catalog))
export const isOwn = (asset: string): boolean => !ENGINE_IDS.has(asset) || code.assets.some((it) => it.id === asset)
/** Tells this page apart from others that are open. */
export const PAGE = Math.random().toString(36).slice(2, 10)
/** For the music: when the game begins there. */
const sounding = (scene: Scene) => ({ ...scene, hour: beginsAt(scene, content) })
const EMPTY: Scene = { name: 'New scene', size: [16, 12], floor: 'floor.flagstones', mood: 'cellar', walls: [], props: [], difficult: [], ground: [], traps: [], creatures: [], secrets: [], spots: [], terrain: [], camps: [], nights: [], landmarks: [], map: 'known', passages: [], hills: [], regions: [], items: [], begins: 'walking', floors: [], stairs: [], objects: [], links: [], factions: {}, groups: [], patrols: [], places: [], fights: [], 'music-areas': [], weather: [], roofs: [], triggers: [], tags: [], territories: [], shows: [] }

/** While playing, the tilt goes along with the zoom: flat beside a figure, steep from afar. Only a part of a large scene shows. */
const PLAYING: Limits = { near: 6, far: 40, pitch: { near: (20 * Math.PI) / 180, far: (50 * Math.PI) / 180 } }
const EDITING: Limits = { near: 5, far: 80 }
/** Seconds until the picture is dark. */
const CURTAIN = 0.45
/** Seconds in a round, the unit in which the rules count time. */
const ROUND = 6
/** For finding out what the limits should be. */
const FREE: Limits = { near: 2, far: 120, pitch: [(5 * Math.PI) / 180, (89 * Math.PI) / 180] }

/** The controller, as far as the screen shows it. */
export type Side = 'log' | 'numbers' | null
export { DEFAULTS, type Settings }

/** Those a save needs and this game lacks. A text that cannot be read has none. */
const modsMissingIn = (text: string) => { try { return missingMods(JSON.parse(text), PLAYED) } catch { return [] } }
/** The game that is open, as its saves know it. */
const PLAYED = { id: game.id, version: game.version, steps, mods: game.mods }

/** Who is on a picture. `asked`: the looks that a leaning asks for. */
export interface Sitter { id: string; look: Look; face: Face; health?: number | undefined; mood?: string | undefined; asked?: readonly string[] | undefined }

/** What stands around the play: a title, a pause menu. */
export interface Menu { /** One of them is on the screen. */ readonly showing: boolean; toggle(): void; back(): void; /** The list of saves. */ saves(): void }
/** WebGL even where WebGPU could draw: with "?gl" in the address. */
export const drawing = { webgl: new URLSearchParams(location.search).has('gl') }

/** The light around somebody with a new level. Dark, because light adds up: they have to be seen through it. */
const LIFT = '#4a3208'
export class Studio {
  /** In a finished game nothing can be edited. This leads out of the play, back to the title. */
  leave: (() => void) | null = null
  /** Keeps the game that is being played, if the graphics chip is gone. In a finished game the player does it. */
  rescue: (() => boolean) | null = null
  /** The menus around the play, in a finished game. */
  menu: Menu | null = null
  /** Time stands still: a menu is open, or the page is in the background. */
  paused = false
  mode: 'edit' | 'play' = 'edit'
  readonly editor = new Editor(content, catalog, EMPTY)
  /** The scene from above lies over the picture while somebody builds. */
  mapOpen = false
  commander: Commander | null = null
  desk: Desk | null = null
  /** The story that is being played, in scenes that have one. */
  tale: Tale | null = null
  /** The file of the scene that is being played, and the folder of the story that is told. */
  place: string | null = null
  told: string | undefined
  /** The picture goes dark while the party is on the way to another scene. */
  curtain: { name: string; dark: boolean; /** How much of the figures has come. */ share?: number | null } | null = null
  /** From the evening to the morning. */
  readonly dreams = new Dreams(() => this.#storyFor().content.settings.dream, () => this.#changed())
  settings: Settings = settingsFrom(recall<Partial<Settings>>('settings', {}))
  /** The interface is out of the way, for a look at the picture. What asks something is there all the same. */
  bare = false
  /** What the automatic quality has settled on. */
  quality: Level = 'high'
  /** For reports and measurements: "medium (automatic)", or what the player's own is made of. */
  get drawnWith(): string { const { quality, ownQuality } = this.settings; return quality === 'own' && ownQuality ? ownWords(ownQuality) : `${this.quality}${quality === 'auto' ? ' (automatic)' : ''}` }
  get qualityName(): string { return qualityName(this.settings.quality) }
  scenes: Record<string, string> = {}
  notice: { text: string; bad: boolean } | null = null
  seed = 1
  /** Whose numbers are shown during a fight. */
  inspected: string | null = null
  /** The player is making a hero for this scene. */
  making: Making | null = null
  /** Somebody who was left half done. They wait until the player comes back to them. */
  #half: { key: string; scene: string; choice: Choice } | null = null
  /** A hero who has just been made, and whose first day is still to be prepared. */
  #dawn: { key: string; id?: string; tale?: Tale; /** They have learned everything anew: first the levels, then the day. */ again?: 'levels' | 'day' } | null = null
  /** The camera at the hero who is being made, and how to give it back. */
  #portrayed: { stage: Stage; near: string; back: () => void } | null = null
  /** The side from which whoever learns anew is seen, in the middle of whatever stands around them. */
  #side: { making: Making; yaw: number } | null = null
  /** The camera has no limits for now. */
  freeCamera = false
  pad: PadView = IDLE_PAD
  /** Does what a button of the controller does right now, for whoever clicks its hint. */
  press: ((control: Control, hold: boolean) => void) | null = null
  /** What every button does right now, also what the line at the bottom leaves out. For tests with simulated hands. */
  deeds: (() => Deeds) | null = null
  /** Into the action bar with the keyboard or a controller. The pilot sets it. */
  enterBar: () => void = () => this.desk?.enterBar()
  /** Onto the score with the keys. The controller fills it in. */
  readSheet: () => void = () => {}
  /** The look of the interface until a story changes it. Null: the usual one. */
  readonly interface: string | null = game.interface ?? null
  /** The panel beside the fight. */
  side: Side = null
  stage: Stage | null = null
  album = new Album(null)
  /** Photos for whoever has no painted portrait. */
  readonly faces = new Faces(snapshots, () => this.#changed())
  /** The voice in which somebody says what the hero says. Null for whoever has only one. */
  readonly heroVoice = (who: string | null): string | null => {
    const creature = who === null ? undefined : this.session?.snapshot.shown.creatures[who]
    return creature ? heroVoiceOf(voices, { own: voiceOf(creature, content), pronoun: creature.pronoun, hero: this.tale?.isHero(who!) ?? false }) : null
  }
  /** What the mixer calls whoever speaks: their voice, their character, or their key in the scene. */
  #voiceOf(who: string | null): string {
    if (who === null) return 'narrator'
    const hero = this.heroVoice(who)
    if (hero !== null) return hero
    return voiceOf(this.session?.snapshot.shown.creatures[who], content) ?? this.session?.scene.creatures.find((it) => it.key === who)?.character?.replace(/^character\./, '') ?? who
  }
  readonly speaker = new Speaker({
    voiceOf: (id) => voiceOf(this.session?.snapshot.shown.creatures[id], content), now: () => performance.now() / 1000, random: Math.random,
    play: (file, voice) => { if (this.settings.volume > 0) playFile(file, this.settings.volume, undefined, voice, 'calls') },
  })
  /** Who of the conversation is heard right now. */
  #heard: string | null = null
  /** What the mouth of somebody in the conversation does. Null: it is not their turn. */
  readonly mouthOf = (id: string): Mouth | null => (this.#heard === id ? mouthNow() : null)
  readonly teller = new Teller({
    play: (file, done, who, text) => (this.settings.volume > 0 ? playFile(file, this.settings.volume, done, this.#voiceOf(who), 'voices', text) : null), voice: this.heroVoice,
    wait: (seconds, done) => { const it = { left: seconds, done }; this.#pauses.add(it); return () => this.#pauses.delete(it) },
    speaking: (who) => { this.#heard = who; this.stage?.setTalking(who, mouthNow) },
    gesture: (who, movement) => { const wrong = unknownMovement(movement, this.movements); if (wrong) console.warn(wrong); else this.stage?.gesture(who, movement) },
  })
  /** What somebody says in passing. The text stands over their head as long as it takes. */
  bark: Spoken | null = null
  /** Where the text stands instead of over a head, while a sequence lets somebody speak. */
  barkAt: { x: number; y: number; height?: number } | null = null
  readonly barker = new Teller({
    play: (file, done, who, text) => (this.settings.volume > 0 ? playFile(file, this.settings.volume, done, this.#voiceOf(who), 'voices', text) : null), voice: this.heroVoice,
    wait: (seconds, done) => { const it = { left: seconds, done }; this.#pauses.add(it); return () => this.#pauses.delete(it) },
    speaking: (who) => this.stage?.setTalking(who, mouthNow),
    gesture: (who, movement) => { const wrong = unknownMovement(movement, this.movements); if (wrong) console.warn(wrong); else this.stage?.gesture(who, movement) },
    line: (line) => { this.bark = line; this.#changed() }, now: () => this.#clock, least: 3, covered: () => this.backstage.combat.banner !== null || this.tale?.night != null || voiceSounds() || this.curtain?.dark === true,
  })
  readonly tray = new Tray({
    shown: () => this.settings.rolls, hurried: () => Boolean(this.tale?.talk) && uiWidth() < 900, speed: () => this.pace, changed: () => this.#changed(),
    isMine: (id) => this.session !== null && steeredBy(this.session.snapshot.shown, content, id) === 'player',
    begins: () => this.backstage.combat.giveWay(),
    heard: (die) => { if (this.settings.dice > 0) playDie(die.seconds, die.percent || die.faces === '' ? 'plain' : die.natural === 20 && die.faces.at(-1) !== 'm' ? 'great' : die.natural === 1 && die.faces.startsWith('m') ? 'awful' : 'plain', this.settings.dice) },
  })
  readonly backstage: Backstage
  /** How a fight begins, while the player sees it. */
  /** Looking back at the last fight. */
  readonly recap = new Replay({
    stage: () => this.stage,
    calm: () => this.settings.criticals === 'none',
    changed: () => { if (this.recap.open) this.tale?.spread(); this.#changed() },
    closed: (take) => {
      this.#limit()
      this.tale?.redraw()
      const goods = this.tale?.goods
      if (take && goods && !goods.trades && goods.canTakeAll) goods.takeAll()
    },
  })
  readonly overture = new Overture(() => { if (!this.overture.now) this.#begun(); this.#changed() })
  #spreads = false
  /** Gives the camera back after it. */
  #framed: (() => void) | null = null
  /** Pages of the book that the game brings. */
  readonly parts = code.parts as readonly Part[]
  /** Lines that the game adds to pages. */
  readonly lines = ownLines
  /** The fight whose end has been celebrated. */
  #won: Session | null = null
  /** Playing and editing have different panels, so the table is fitted into the picture anew. */
  #refit = false
  #cover = { left: 0, right: 0, top: 0, bottom: 0 }
  /** The same on the picture, which is never zoomed. */
  get #covered() { const { left, right, top, bottom } = this.#cover; const by = uiScale(); return { left: left * by, right: right * by, top: top * by, bottom: bottom * by } }
  #listeners = new Set<() => void>()
  #version = 0
  #shownScene: Scene | null = null
  /** What the stage was built from. */
  #built = ''
  #plain: Story<StoryWorld> | null = null
  #unwatch: (() => void) | null = null
  #closeup = new Closeup()
  /** Stories that cannot be read. */
  #broken = new Set<string>()
  /** Notes errors and hangs. The reports stay in this browser until somebody copies them. */
  readonly recorder: Recorder
  /** What reports and the play log say about the program. */
  readonly about: () => Record<string, unknown>
  /** What happens in this visit, written down for whoever makes the game. Null: nobody asked for it. */
  log: PlayLog | null = null
  /** A report nobody has seen yet. */
  news: Report | null = null
  /** Counts the pictures: another number, and the table is made anew. */
  picture = 0
  /** Whether a lost picture could be written down to go on with after a reload. */
  safe = true
  readonly guard = new PictureGuard({
    changed: () => this.#changed(),
    rebuild: () => {
      this.#old = this.stage
      this.picture++
      this.#changed()
    },
    ended: (how, losses) => {
      if (this.#loss) this.recorder.amend(this.#loss, { ended: how === 'back' ? 'the picture came back' : 'the picture did not come back', losses })
      this.#loss = null
      clearInterval(this.#timer)
      if (how === 'broken') return
      keep('resume', null)
      this.say('The picture is back.')
    },
  })
  #loss: Report | null = null
  #old: Stage | null = null
  #timer: ReturnType<typeof setInterval> | undefined
  /** Whoever waits for a picture. */
  #waiting: (() => void)[] = []
  /** Time goes by, in seconds. */
  tick(seconds: number): void {
    if (this.paused || !this.guard.ok) return
    const { reading } = this
    // Whoever had to wait for the player acts now.
    if (this.#read !== null && reading === null) this.session?.goOn()
    this.#read = reading
    if (reading === null) this.overture.tick(seconds)
    if (this.overture.now || this.#spreads) this.stage?.spread(this.overture.ring)
    this.#spreads = this.overture.now !== null
    this.#clock += seconds
    for (const it of [...this.#pauses]) if ((it.left -= seconds) <= 0) (this.#pauses.delete(it), it.done())
    this.dreams.tick(seconds)
    this.recap.tick(seconds, this.backstage.combat.banner !== null)
    if (this.tale?.roaming) this.recap.walksOn(seconds)
    // The next fight is another one.
    else if (this.tale?.fighting && this.recap.offered) this.recap.forget()
    // Nobody walks up to the party in the dark.
    // And nobody walks on while the camera shows what somebody has found far away.
    if (!this.curtain?.dark && !this.dreams.holds && !this.stage?.elsewhere) this.tale?.tick(seconds)
    this.backstage.tick(seconds)
    this.sky.step(seconds)
    this.surroundings.step(seconds)
    this.#riseNow(seconds)
    this.#turnNow()
    // The party walks into another area, or night falls, without anything else changing on the screen.
    if ((this.mode === 'play' || this.backstage.shows.names.length > 0) && (this.#unheard += seconds) > 0.25) {
      this.#sound()
      const before = this.#areas.join()
      if (this.mode === 'play' && this.session?.scene.shows.some((it) => it.area !== undefined) && this.areas.join() !== before) this.#changed()
    }
  }
  /** The page or the wheel for which time stands still. Sound, music, weather and what moves on the spot go on. */
  get reading(): string | null { return this.mode === 'play' ? readsNow(this) : null }
  #read: string | null = null
  #unheard = 0
  #areas: readonly string[] = []
  #areasOf: Scene | null = null
  /** The areas of the scene where the leader is, for shows that run only there. */
  get areas(): readonly string[] {
    const { session } = this
    if (session?.scene !== this.#areasOf) this.#areas = []
    this.#areasOf = session?.scene ?? null
    const place = session && this.#whereabouts(session)
    if (session && place) this.#areas = areasAround(session.scene['music-areas'], place, this.#areas)
    return this.#areas
  }
  /** Rain, lightning and thunder of the scene that is played. */
  readonly sky = new Sky({
    look: () => this.settings.lightning, strike: (it) => this.stage?.strike(it), ready: (sound) => readySounds([sound]),
    thunder: (sound, { loud, muffle }) => playSound(sound, { loud, muffle }),
  })
  /** The part of `sounds/mix.yaml` that was changed here. */
  #ownMix: Mix = MixSchema.safeParse(ownMix()).data ?? MixSchema.parse({})
  /** Kinds of rooms, and who steps back for whom. */
  mix = mixOnTop([...mixes, this.#ownMix])
  /** The window in which everything one hears can be made louder or quieter. */
  mixerOpen = false
  showMixer(open: boolean): void { this.mixerOpen = open; this.#changed() }
  /** What the place around the leader sounds like, and its room. */
  readonly surroundings = new PlaceSound(this.mix.rooms, (sound, options) => playSound(sound, options))
  /** While editing: somebody listens to the scene, or to one of its areas. */
  hearing: { area?: string } | null = null
  /** What happens after a while. A pause holds it back. */
  #pauses = new Set<{ left: number; done(): void }>()
  /** Seconds that have gone by, without those in which everything stood still. */
  #clock = 0
  readonly music = new Music(musicScripts, { has: hasTrack, warn: (text) => this.say(text, true) })
  /** A sequence had the camera when the table was drawn last. */
  #showing = false
  /** The fight of a story that is on the screen. */
  #fighting = false

  /** `notes`: where error reports are kept. `about`: more lines for each report. */
  /** Keeps what is not saved yet, so that a page that loads anew loses nothing. */
  readonly draft = new Draft(this.editor, {
    keep: (draft) => keep('draft', draft), later: (work) => { setTimeout(work, 800) },
    write: (scene) => writeScene(scene, this.album.lasting ? () => undefined : this.album.find),
  })
  /** Everything a scene can name. */
  readonly game = { content, library, catalog, rooms: () => this.mix.rooms, movements: () => Object.keys(this.movements), scripts: musicScripts, nights: scripts.nights, code, scenes: scenesIn(() => this.scenes, (text) => { const read = readScene(text, content); return read.ok ? read.scene : null }) }
  /** The scene with its regions in it. */
  #whole = (scene: Scene): Scene => joined(scene, this.game.scenes.raw)
  /** The region that is being built, with its neighbours. Null: it has none, or nobody wants to see them. */
  get around(): ReturnType<typeof surrounded> | null {
    const { scenes } = this.game
    const { file, scene } = this.editor
    if (this.mode !== 'edit' || this.leave || !this.settings.showAround || file === null || scene.regions.length > 0) return null
    const within = scenes.within(file)
    const whole = within === null ? null : scenes.raw(within)
    if (!whole) return null
    const from = [scene, whole, ...whole.regions.map((region) => scenes.raw(region.scene))]
    if (this.#around?.from.length !== from.length || this.#around.from.some((it, i) => it !== from[i])) this.#around = { from, made: surrounded(scene, file, whole, scenes.raw) }
    return this.#around.made
  }
  #around: { from: (Scene | null)[]; made: ReturnType<typeof surrounded> } | null = null
  readonly review = new Review(this.game, () => this.#changed())
  /** The files of the game as text. A finished game has none. */
  files: OpenFiles | null = null
  /** Another scene shall be opened, but this one is not saved. */
  leaving: { file: string | null; then?: (() => void) | undefined } | null = null
  /** Somebody else has written the file since it was opened, and now it would be overwritten. */
  conflict: string | null = null
  constructor({ notes = pageStore, about }: { notes?: Notes; about?(): Record<string, unknown> } = {}) {
    this.recorder = new Recorder({ store: notes, id: PAGE, now: () => performance.now(), date: () => new Date(), about: this.about = () => ({ ...this.#about(), ...about?.() }), game: () => this.#opened()?.text ?? null })
    this.backstage = new Backstage(this, content, code, Object.assign({}, ...gameCode.map((it) => it.files)), scripts.combat)
    setLevels(this.mix)
    setKeySwaps(this.settings.keys)
    translateKeys(() => this.mode === 'play' || this.leave !== null)
    addChapters(this.parts, (id) => this.backstage.mayOpen(id))
    this.editor.whole = this.#whole
    this.editor.subscribe(() => {
      if (!this.leave) this.draft.follow()
      this.#changed()
    })
    // Later: whatever went wrong may have been in the middle of telling everybody.
    this.recorder.heard = (report) => { if (report.kind !== 'graphics') queueMicrotask(() => { this.news = report; this.#changed() }) }
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  version = (): number => this.#version
  /** Something is to be seen differently, without anything having changed in the game. */
  refreshPicture(): void { this.#changed() }
  /** Where movements are made. It comes from outside, like the files, so that no finished game carries it along. */
  workshop?: Workshop
  /** What the interface looks like, to choose and to try on. From outside as well. */
  dressing?: Dressing
  /** The window in which the levels of difficulty are made. */
  levelDesk?: LevelDesk
  #resting = false
  /** Something covers the whole scene and needs the graphics chip for itself. */
  rest(on: boolean): void {
    this.#resting = on
    this.stage?.rest(on)
  }
  #moving = ''
  /** What figures can do right now. */
  movements: Movements = {}
  /** From now on figures move like this. */
  moveBy(all: Movements, uses: Uses): void {
    const now = JSON.stringify([all, uses])
    if (now === this.#moving) return
    this.#moving = now
    this.movements = all
    useMovements(all)
    setUses(uses)
    this.#shownScene = null
    this.#changed()
    ;(this.tale ?? this.session)?.redraw()
  }
  /** The file of the open scene as text. What is not saved yet is not in it. */
  showText(): void {
    const { file } = this.editor
    if (!file) return this.say('Save the scene first. Then it has a file.', true)
    void this.files?.show(`scenes/${file}.yaml`)
  }
  /** What the things of a story are called, for a file of it. */
  readonly namesFor = (path: string): ((id: string) => string) => namesIn([...definitions, ...(library.folders[path.split('/')[1] ?? '']?.definitions ?? [])])
  /** The file of the open story that defines this. Undefined if it comes from the rules, or if there are no files here. */
  sourceOf(id: string): string | undefined {
    const name = this.session ? this.told : this.editor.scene.story
    const found = name === undefined || !this.files ? undefined : library.folders[name]?.definitions.find((it) => (it.data as { id?: unknown } | null)?.id === id)
    return found?.source && `stories/${found.source.replaceAll('\\', '/')}`
  }
  /** Opens it at the line with these words. */
  showStory(id: string, words = `id: ${id}`): void {
    const file = this.sourceOf(id)
    if (file) void this.files?.show(file, words)
  }
  /** The list of quests, or the page of one. */
  showQuests(id?: string, story?: string): void {
    const { files } = this
    if (!files) return
    files.shelf = 'quests'
    const source = id === undefined ? undefined : library.folders[story ?? '']?.definitions.find((it) => (it.data as { id?: unknown } | null)?.id === id)?.source
    if (source === undefined) return void files.show()
    void files.show(`stories/${source.replaceAll('\\', '/')}`, `id: ${id}`)
  }
  #changed(): void {
    this.#version++
    if (this.mode === 'edit' && !this.leave) this.review.follow(this.editor.scene, this.editor.file)
    this.#draw()
    this.backstage.follow()
    this.#sound()
    for (const listener of this.#listeners) listener()
    this.#prepareDay()
  }
  /** The first day of a new hero: as soon as nobody talks or fights any more, the page opens on which they choose their spells. */
  #prepareDay(): void {
    const { tale, desk } = this
    const { id, tale: whose, again } = this.#dawn ?? {}
    if (!id || !tale || !desk || this.curtain) return
    if (tale !== whose || tale.fighting) { this.#dawn = null; return }
    if (!tale.roaming) return
    // The levels first. The day begins when their page is closed again.
    if (again === 'day' && desk.page) {
      // Whoever has gone on to the spells by themselves is not led there again.
      if (desk.page === 'spells' && desk.selected === id) this.#dawn = null
      return
    }
    const levels = again === 'levels' && look(tale.game.world.game, content, (w) => progressOf(w, id)).ready > 0
    if (!levels && !desk.spells.people.includes(id)) { this.#dawn = null; return }
    // Not in the middle of a change, and not between two sentences of a conversation that goes on.
    queueMicrotask(() => {
      const dawn = this.#dawn
      if (dawn?.id !== id || dawn.again !== again || this.tale !== tale || !tale.roaming) return
      this.#dawn = levels ? { ...dawn, again: 'day' } : null
      desk.select(id)
      if (levels) { if (goTo(this, 'hero')) desk.open('level'); return this.say('What you have lived through still counts: take your levels again.') }
      if (goTo(this, 'spells')) this.say(again ? 'Everything is new: choose the spells you have in mind.' : 'Your first day: choose the spells you have in mind.')
    })
  }
  /** What the place and its weather sound like where the leader stands, or behind a screen such as the title. */
  #surroundings(fighting: boolean): void {
    const { session, tale, mode } = this
    const { backdrop, screens } = this.backstage
    const scene = screens.now ? backdrop?.scene : mode === 'play' ? session?.scene : this.hearing || this.backstage.trying ? this.editor.scene : undefined
    const [place, talking] = [screens.now || mode !== 'play' || !session ? null : this.#whereabouts(session), !screens.now && Boolean(tale?.talk || tale?.asking)]
    const state = tale && !tale.fighting ? tale.now.world.game : session?.snapshot.state
    const weather = this.sky.follow(scene, !scene ? null : {
      weather: scene.weather, roofs: scene.roofs, land: scene.land === undefined ? undefined : catalog.land(scene.land),
      place, talking, state: (id) => tale?.story.value(tale.now, id),
    })
    const around = this.surroundings.follow(scene, !scene ? null : {
      scene: sounding(scene), place, talking, fighting: !screens.now && fighting, clock: screens.now || mode !== 'play' || !state ? 0 : state.clock * ROUND, ...(mode === 'play' ? {} : { area: this.hearing?.area }),
    })
    setRoom(this.surroundings.room)
    setDucking(this.settings.ducking ? this.mix.ducking : null)
    playAmbience({ ...together(weather, around), ...this.sky.bedsOf(this.backstage.shows.beds) })
  }
  /** The music of the scene that is being played. It steps back while people talk. */
  #sound(): void {
    const { session, tale, settings } = this
    const fighting = tale ? tale.fighting && !tale.outcome : session?.snapshot.state.encounter?.winner === null
    this.#unheard = 0
    this.#surroundings(Boolean(fighting))
    const [volume, state] = [settings.volume * settings.music, tale && !tale.fighting ? tale.now.world.game : session?.snapshot.state]
    volumeOfShows(settings.volume, volume)
    volumeOfEffects(settings.volume * settings.effects)
    const { backdrop, music, silent, screens } = this.backstage
    if (silent) return playMusic({}, this.music.box)
    if (music !== null) return playMusic({ [music]: volume }, this.music.box)
    if (screens.now && backdrop) return playMusic(this.music.mix({ scene: sounding(backdrop.scene), clock: 0, fighting: false, talking: false, place: null, state: () => undefined }, volume, settings.talk), this.music.box)
    if (this.mode !== 'play' || !session || !state) return playMusic(this.music.mix(null, volume), this.music.box)
    playMusic(this.music.mix({
      scene: sounding(this.played!), clock: state.clock * ROUND, fighting, talking: Boolean(tale?.talk || tale?.asking), place: this.#whereabouts(session),
      state: (id) => tale?.story.value(tale.now, id),
    }, volume, settings.talk), this.music.box)
  }
  /** Where the leader is. A fight without a story keeps to where its heroes began. */
  #whereabouts({ scene }: Session): { x: number; y: number; height?: number } | null {
    if (this.tale) return this.tale.leader === null ? null : this.tale.middleOf(this.tale.leader)
    const first = scene.creatures.find((c) => (c.side ?? (c.hero ? 'heroes' : 'monsters')) === 'heroes')
    return first ? { x: first.at[0] + 0.5, y: first.at[1] + 0.5, height: first.height ?? 0 } : null
  }
  /** Plays a track or a list while editing. The same one again, or null: silence. */
  listen(name: string | null): void {
    this.music.heard = name === this.music.heard ? null : name
    this.#changed()
  }
  /** While editing: lets the scene be heard as it sounds, or one of its areas. The same again, or null: silence. */
  hear(what: { area?: string } | null): void {
    this.hearing = what === null || (this.hearing !== null && this.hearing.area === what.area) ? null : what
    this.#changed()
  }
  /** Changes a kind of room, or something about who steps back, for the whole game. */
  setMix<K extends 'rooms' | 'ducking'>(part: K, name: K extends 'rooms' ? string : keyof Ducking, value: K extends 'rooms' ? Mix['rooms'][string] : Ducking[keyof Ducking]): Promise<void> { return this.#mixing(part, name, value) }
  /** Makes a group, a sound, a track or a voice louder or quieter. `keep`: writes it down; without it one only hears it. */
  setLoudness(kind: LevelKind, name: string, level: number, keep = true): Promise<void> {
    if (keep) return this.#mixing(kind, name, level)
    setLevels({ ...this.mix, [kind]: { ...this.mix[kind], [name]: level } })
    return Promise.resolve()
  }
  /** Everything that was changed here, for a page that cannot write into the folder of the game. */
  get changedMix(): Partial<Mix> { return Object.fromEntries(Object.entries(this.#ownMix).filter(([, said]) => Object.keys(said).length > 0)) }
  /** One after the other, or they would write over each other. */
  #writing: Promise<unknown> = Promise.resolve()
  async #mixing(part: keyof Mix, name: string, value: unknown): Promise<void> {
    this.#ownMix = { ...this.#ownMix, [part]: { ...this.#ownMix[part], [name]: value } }
    this.mix = mixOnTop([...mixes, this.#ownMix])
    this.surroundings.rooms = this.mix.rooms
    setLevels(this.mix)
    this.#changed()
    const written = this.#writing.then(() => storeMix([part, name], value, this.#ownMix))
    this.#writing = written
    if (!(await written)) this.say('This could not be kept. It is gone when the page closes.', true)
  }
  /** Changes a list of tracks or adds one. Null deletes it. */
  async setList(name: string, list: MusicList | null): Promise<void> {
    const { [name]: _, ...others } = this.music.lists
    this.music.box.lists = list ? { ...others, [name]: list } : others
    if (!list && this.music.heard === name) this.music.heard = null
    this.#changed()
    if (!(await storeMusic(name, list && writeList(list)))) this.say('This browser keeps nothing here. The list is gone when the page closes.', true)
  }
  /** The scene that is being played, with what somebody has given its scripts meanwhile. */
  get played(): Scene | null {
    const scene = this.session?.scene ?? null
    return scene && this.#tuned?.of === scene ? this.#tuned.scene : scene
  }
  #tuned: { of: Scene; scene: Scene } | null = null
  /** The scene that is being played is the one in the editor. */
  get tunesFile(): boolean { return this.session !== null && !this.leave && this.place === this.editor.file && this.session.scene.name === this.editor.scene.name }
  /** Changes what the scripts of the played scene are given, and the scene in the editor along with it. `change` says whether it has found its place. */
  tune(change: (scene: Scene) => boolean): void {
    const { session, played } = this
    if (!session || !played) return
    const scene = structuredClone(played)
    if (!change(scene)) return
    this.#tuned = { of: session.scene, scene }
    if (this.tunesFile && change(structuredClone(this.editor.scene))) this.editor.edit((it) => { change(it) })
    else this.#changed()
  }
  get session(): Session | null { return this.commander?.session ?? null }
  showMap(open: boolean): void {
    this.mapOpen = open
    if (!open) this.editor.height = 0
    this.#changed()
  }
  /** Whatever the pointer points for: the story while nobody fights, otherwise the fight. */
  get table(): Tale | Commander | null { return this.tale && !this.tale.fighting ? this.tale : this.commander }

  // ---- the stage ----

  /** The screen between two places. The finished game puts it up, and whoever travels waits behind the dark. */
  readonly arrival = new Arrival({
    next: () => new Promise((resolve) => { const late = setTimeout(resolve, 1000); requestAnimationFrame(() => { clearTimeout(late); resolve() }) }),
    now: () => performance.now(), frames: () => this.stage?.frames ?? null, blind: () => !this.guard.ok || this.unable || this.backstage.screens.picture !== null, figures: () => this.#figures(), fetched, posing: () => this.faces.posing, changed: () => this.#changed(),
  })
  /** Figures of the scene who are not to be seen yet, such as those who come in the middle of a fight. */
  #hidden = { all: 0, coming: 0 }
  #figures(): { all: number; coming: number } {
    const { all, coming } = this.stage?.figures ?? { all: 0, coming: 0 }
    if (this.mode === 'edit') return { all, coming }
    return { all: all + this.#hidden.all, coming: coming + this.#hidden.coming }
  }
  /** Fetches the files of everybody in a state before somebody needs them. */
  #bring(state: GameState): void {
    const looks = look(state, content, (w) => Object.keys(state.creatures).map((id) => actorOf(w, id, { x: 0, y: 0 }).look))
    const wait = looks.flatMap((it) => { const coming = catalog.get(it.asset, 'figure')?.loading?.(it); return coming ? [coming] : [] })
    const mine = this.#hidden = { all: wait.length, coming: wait.length }
    for (const it of wait) void it.catch(() => {}).then(() => { mine.coming-- })
  }
  /** While the player reads the title, the figures of the first scene are on their way already. */
  bringStart(): void { this.#bring(this.editor.prepared.state) }

  /** What the interface covers at each edge, in the pixels of the styles. */
  cover(left: number, right: number, top: number, bottom: number): void {
    this.#cover = { left, right, top, bottom }
    this.stage?.setCover(this.#covered)
    // The table is fitted in when the camera is free again.
    if (this.stage?.camera.held) return
    if (this.#refit) this.stage?.camera.frame(this.editor.scene.size)
    if (this.#refit && this.session) this.#lookAtTurn()
    if (this.#refit && this.tale && this.stage) this.stage.camera.zoom(19 / this.stage.camera.distance)
    this.#refit = false
  }

  /** The browser took the graphics chip away. The game stands still until there is a new picture. */
  lost(why: string): void {
    if (this.guard.state === 'lost' || this.guard.state === 'broken') return
    this.#loss ??= this.recorder.graphics(why || 'The browser gave no reason')
    // The page itself may not live much longer either.
    this.safe = this.rescue ? this.rescue() : keep('resume', this.#opened())
    clearInterval(this.#timer)
    this.#timer = setInterval(() => { if (!document.hidden) this.guard.tick(0.25) }, 250)
    this.guard.lost()
  }
  /** Everything that is open, as text. */
  #opened(): { text: string; file: string | null } | null {
    const { editor, session } = this
    if (session) return { text: this.saveText(this.album.lasting)!, file: editor.file }
    return { text: writeScene(editor.scene, this.album.lasting ? () => undefined : this.album.find), file: editor.file }
  }
  /** What a report says about the program. No names of people, no keys. */
  #about(): Record<string, unknown> {
    const { session, tale, stage, settings, editor } = this
    const encounter = session?.snapshot.state.encounter
    const { memory } = performance as { memory?: { usedJSHeapSize: number } }
    return {
      game: game.id, engine: __ENGINE__, scene: (session?.scene ?? editor.scene).name,
      doing: this.mode === 'edit' ? 'building' : encounter && (!tale || tale.fighting) ? `fighting, round ${encounter.round}` : tale?.talk ? 'talking' : 'walking',
      seed: this.mode === 'play' ? this.seed : undefined,
      picture: stage ? `${stage.drawn.width} × ${stage.drawn.height}, ${this.drawnWith}${settings.steady ? ', steady edges' : ''}${settings.upscale ? (settings.steady ? ', enlarged' : ', FSR') : ''}, ${stage.backend}` : 'none',
      'graphics chip': this.#chip ?? undefined, window: `${innerWidth} × ${innerHeight} at ${devicePixelRatio}, interface ${Math.round(uiScale() * 100)}%`, browser: navigator.userAgent,
      'camera follows': settings.follow, models: `${(fetched().come / 1e6).toFixed(1)} of ${(fetched().size / 1e6).toFixed(1)} MB`,
      memory: memory ? `${Math.round(memory.usedJSHeapSize / 2 ** 20)} MB` : undefined, 'open for': `${Math.round(performance.now() / 1000)} s`,
    }
  }
  #chip: string | null = null
  /** Goes on when there is a picture to see it in. */
  async #seen(): Promise<void> {
    while (!this.stage || !this.guard.ok) await new Promise<void>((resolve) => this.#waiting.push(resolve))
  }
  async #film(steps: Parameters<Stage['play']>[0]): Promise<void> {
    if (!this.stage || !this.guard.ok) await this.#seen()
    const { stage, session } = this
    if (stage) stage.criticals = session && !wordsAt(this.combatWords, session.scene.combat).criticals ? 'none' : this.settings.criticals
    await stage?.play(steps)
  }
  async #dice(work: () => Promise<void>): Promise<void> {
    if (!this.stage || !this.guard.ok) await this.#seen()
    await work()
  }

  /** This browser cannot draw the table. The table says so. */
  unable = false
  async attach(element: HTMLElement): Promise<Stage> {
    const after = this.#old
    const make = Stage.create(element, catalog, { after, onLost: (why) => this.lost(why), run: (part, work) => this.recorder.run(part, work), quality: choiceOf(this.settings), upscale: this.settings.upscale, steady: this.settings.steady, limit: this.settings.limit, forceWebGL: drawing.webgl, autoFrom: matchMedia('(pointer: coarse)').matches ? 'medium' : 'high', onCue: (cue) => { this.speaker.heard(cue); this.backstage.cue(cue) },
      onSound: ({ names, loud = 1 }, { near, pan }) => this.#noise(names, loud * near, pan),
      onStep: (step) => { if (this.#marching.lets(step.leads, performance.now() / 1000)) for (const { names, loud } of stepSounds(step)) this.#noise(names, loud, step.pan) },
      onProblem: (text) => queueMicrotask(() => this.say(text, true)), onQuality: (quality) => { this.quality = quality; this.#changed() } })
    const stage = await make.catch((error: unknown) => {
      this.guard.failed()
      this.unable = true
      throw error
    })
    this.#old = null
    this.stage = stage
    this.#chip = stage.chip
    this.#built = ''
    this.#shownScene = null
    this.backstage.rebuild()
    stage.setCover(this.#covered)
    readySounds(soundBook.names.filter(isQuick))
    if (this.#resting) stage.rest(true)
    this.#limit()
    stage.follow = this.settings.follow
    stage.march = marchOf(this.settings)
    this.quality = stage.quality
    stage.speed = this.paused ? 0 : this.pace
    this.#changed()
    // A game that is being played draws its figures only when something changes.
    ;(this.tale ?? this.session)?.redraw()
    this.guard.built()
    for (const go of this.#waiting.splice(0)) go()
    return stage
  }
  /** Somebody can go up a level. It is told as soon as nothing else has the player's eyes. */
  #riseNow(seconds: number): void {
    const { tale, stage, session } = this
    const did = tale?.rises.step(seconds, () => isFree(this, tale), () => whoRises(this))
    if (!tale || !session || !did) return
    if (did === 'missed') for (const it of session.messages.all.filter((m) => m.kind === 'level')) session.messages.forget(it.id)
    if (did === 'begins') {
      this.#noise([RISE_SOUND], 1, 0)
      const { now } = tale.rises
      for (const id of [...now, ...[...goingAlong(session.snapshot.state, session.content)].flatMap(([pet, master]) => (now.includes(master) ? [pet] : []))]) {
        const at = stage?.where(id)
        if (at) void stage!.play([[{ type: 'flash', who: id, color: '#ffcf7a' }, { type: 'burst', squares: [`${at.x - 0.5},${at.y - 0.5}`], color: LIFT, height: at.height ?? 0 }]])
      }
    }
    this.#changed()
  }
  readonly #marching = new Marching()
  /** The first of these that somebody has recorded. */
  #noise(names: readonly string[], loud: number, pan: number): void {
    const name = soundBook.first(names)
    if (name && loud > 0.01) playSound(name, { loud, pan })
  }
  /** The stage that knows how the ground of this game looks. */
  #painted: Stage | null = null
  /** Somebody takes a picture for a map. */
  #posing = false
  #draw(): void {
    if (this.#posing) return
    const { stage, editor, commander, table } = this
    if (!stage) return
    stage.speed = this.paused ? 0 : this.pace
    const { backstage } = this
    backstage.stage((name) => this.game.scenes.find(name))
    // A picture lies over the whole table: the scene behind it only says what is to be heard.
    if (backstage.screens.picture !== null) return
    const { backdrop } = backstage
    const making = backdrop ? null : this.making
    const scene = making?.scene ?? backstage.scene
    // Whoever learns anew does so in the middle of the world: only they change, not the place.
    const place = making?.again ? backstage.scene : scene
    const seen = backdrop || (making && !making.again) ? place : this.around?.scene ?? place
    const shown = making?.again ? scene : seen
    if (this.#shownScene !== shown) {
      const view = { ...sceneView(seen, content), ...(seen === place ? {} : { edge: true }) }
      const built = JSON.stringify(view)
      if (built !== this.#built) stage.setScene(view)
      this.#built = built
      stage.setFloors((x, y, near) => { const ground = groundOf(scene, catalog.footprint, catalog.land); const at = ground.locate(x, y, near); return at ? ground.heightAt(at) : near })
      if (!commander || backdrop || making) {
        const { state, ids } = backdrop ?? making?.prepared ?? editor.prepared
        // Whoever is made stands there alone.
        stage.setActors(look(state, content, (w) => scene.creatures.filter((entry) => !making || entry.key === making.key).map((entry) => {
          const actor: ActorView = { ...actorOf(w, ids[entry.key]!, { x: 0, y: 0 }), at: { x: Math.floor(entry.at[0]), y: Math.floor(entry.at[1]), height: entry.height ?? 0 }, seat: seatFor(seatsOf(groundOf(scene, catalog.footprint, catalog.land)), entry) ?? null }
          if (entry.key === making?.key) Object.assign(actor, { look: { ...actor.look, calm: true }, facing: Math.round((this.#sideOf(making, stage) * 180) / Math.PI) })
          if (!backdrop && !making && !this.leave) return actor
          // Behind a title they are people, not pieces of a game.
          const { color: _color, health: _health, signs: _signs, states: _states, ...person } = actor
          return person
        })))
      }
      this.#shownScene = shown
    }
    if (this.#painted !== stage) { this.#painted = stage; stage.setPaints(code.grounds) }
    backstage.aim()
    const { look: wanted } = backstage
    if (stage.look !== wanted) {
      stage.setLook(code.looks.find((it) => it.name === wanted) ?? null)
      if (wanted !== null && stage.look !== wanted) backstage.broken.add(wanted)
    }
    stage.setGhost(backdrop || making || table || this.recap.open || this.leave ? null : editor.held)
    if (backdrop || this.recap.open) {
      stage.setOverlays({ grid: false })
      return stage.hover(null)
    }
    this.#portray(making, stage)
    if (scene.parts) stage.setParts(this.tale?.parts ?? partsNow(scene, () => undefined))
    if (making) {
      stage.setOverlays({ grid: false })
      return stage.hover(null)
    }
    const overlays: Overlays = table ? table.overlays() : editor.overlays(this.settings.showBlocked)
    const places = this.tale?.placeOverlay() ?? null
    if (places) Object.assign(overlays, { squares: { ...overlays.squares, place: places.squares }, raised: { ...places.raised, ...overlays.raised } })
    // In a fight the grid shows only while someone plans a move.
    if (!this.settings.showTeam) Object.assign(overlays, { helps: [], pairs: [] })
    stage.setOverlays({ ...overlays, grid: this.settings.showGrid && (this.overture.now ? true : commander ? commander.actor !== null : !this.leave) })
    stage.hover((table ?? editor).hit?.actor ?? null)
    stage.others = this.#othersSeen()
    stage.acting = this.session?.snapshot.busy ?? false
    stage.busy = this.mode === 'play' && !!(this.tale?.talk || this.tale?.showing || this.#framed)
    this.#closeup.follow(this.tale, stage, () => this.#limit())
    const showing = this.tale?.showing ?? false
    const over = this.#showing && !showing
    this.#showing = showing
    if (!over) return
    this.#limit()
    const { left, right, top, bottom } = this.#cover
    this.cover(left, right, top, bottom)
  }
  /** The camera goes to the hero who is being made, and back when it is over. */
  #portray(making: Making | null, stage: Stage): void {
    const on = this.#portrayed
    // In the middle of a game anything can stand around them.
    stage.clear = making?.again ? ROOM_TO_SHOW : 0
    if (!making) {
      if (!on) return
      this.#portrayed = null
      on.back()
      return this.#limit()
    }
    // The figure fills the height that the panel leaves free.
    const share = Math.min(1, Math.max(0.2, 1 - (this.#cover.top + this.#cover.bottom) / uiHeight()))
    // Eyes are where the height of the hero has them.
    const taller = making.shape['height']! / 172
    // Ears on top of the head need room above it.
    const above = making.choice.looks.ears ? 1 : 0
    const near = `${making.near} ${share.toFixed(2)} ${taller} ${above}`
    if (on?.stage === stage && on.near === near) return
    const { camera } = stage
    const first = on?.stage !== stage
    const back = first ? camera.push() : on.back
    this.#portrayed = { stage, near, back }
    const { at } = making.scene.creatures.find((c) => c.key === making.key)!
    const [distance, eye, raise] = making.near === 'face' ? [(1.25 + above * 0.15) / share, 0.95 * taller, 0.09 + above * 0.04 + (taller - 1) * 1.05] : [(3.9 * Math.max(1, taller)) / share ** 0.9, 0.78, -0.24 + (taller - 1) * 0.3]
    camera.setLimits({ near: distance, far: distance, pitch: Math.asin(eye / distance) })
    camera.zoom(1)
    camera.raise = raise
    camera.look(Math.floor(at[0]) + 0.5, Math.floor(at[1]) + 0.5)
    if (first) camera.yaw = this.#sideOf(making, stage)
  }
  /** The camera's angle at the hero who is being made. In the middle of a game a house or a barrel may be in the way, so it looks for a free side. */
  #sideOf(making: Making, stage: Stage): number {
    if (!making.again) return FROM_THE_FRONT
    if (this.#side?.making !== making) {
      const entry = making.scene.creatures.find((c) => c.key === making.key)!
      const at = { x: Math.floor(entry.at[0]) + 0.5, y: Math.floor(entry.at[1]) + 0.5, ...(entry.height === undefined ? {} : { height: entry.height }) }
      const angles = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((n) => FROM_THE_FRONT + (n * Math.PI) / 6)
      this.#side = { making, yaw: stage.sideFor(at, { tall: (making.shape['height']! / 172) * 1.15, reach: 4.5, eye: 1 }, angles) }
    }
    return this.#side.yaw
  }
  /** Turns around the hero who is being made. */
  turnHero(by: number): void {
    if (this.making) this.stage?.camera.rotate(by, 0)
  }
  /**
   * Lets the player make the hero whom this scene leaves to them. Gives the scene with that hero, or null if the player would rather go back.
   * A scene that leaves nobody to the player is given back at once.
   */
  make(): Promise<Scene | null> {
    const { shown: scene } = this.editor
    if (this.making || !chosenIn(scene)) return Promise.resolve(this.making ? null : scene)
    return new Promise((resolve) => {
      const { settings } = this.#storyFor(scene.story).content
      const daybreak = this.walks(scene) && settings['first-day'] === 'prepare'
      const done = (made: Scene | null) => {
        const { key, choice, untouched } = this.making!
        this.#half = made || untouched ? null : { key, scene: scene.name, choice }
        this.#dawn = made && daybreak ? { key } : null
        this.making = null
        this.#shownScene = null
        this.#changed()
        resolve(made)
      }
      const from = this.#half?.scene === scene.name && this.#half.key === chosenIn(scene)!.key ? this.#half.choice : null
      this.making = new Making(scene, { content, changed: () => this.#changed(), done, from, daybreak, mythic: settings.mythic === 'announced' })
      this.#shownScene = null
      this.#changed()
    })
  }
  /** Somebody learns everything anew in the middle of the game, on the same screen. Gives the order for the rules, or null if they leave. */
  async learnAgain(id: string, { gold, everything, peoples, newGear = false }: Teaches): Promise<CommandOf<'retrain'> | null> {
    const { tale, session } = this
    if (this.making || !tale || !session) return null
    const { game } = tale.game.world
    const at = tale.places[id] ?? { x: 0, y: 0 }
    const { settings } = this.#storyFor(tale.scene.story).content
    const order = await new Promise<CommandOf<'retrain'> | null>((resolve) => {
      const done = (made: Scene | null) => {
        this.making = null
        this.#shownScene = null
        const hero = made && chosenIn(made)?.hero
        if (hero && everything) session.setPortrait(id, chosenIn(made)!.portrait ?? null)
        resolve(hero ? orderAgain(id, hero, everything, newGear) : null)
      }
      this.making = new Making(sceneAgain(tale.scene, game, id, at, session.portraits[id], everything ? peoplesAgain(tale.scene, peoples) : []), { content, changed: () => this.#changed(), done, daybreak: true, mythic: settings.mythic === 'announced', again: againFor(game, content, id, gold, everything, newGear) })
      this.#shownScene = null
      this.#changed()
    })
    if (order) this.#dawn = { key: id, id, tale, again: 'levels' }
    return order
  }
  get soundOutput() { return soundOutput() }
  /** How fast everything goes right now. */
  get pace(): number { return this.recap.open ? 1 : paceOf(this.settings, this.session?.snapshot.shown, content) }
  /** Puts the interface out of the way, or brings it back. */
  hideAll(on: boolean): void {
    if (this.bare === on) return
    this.bare = on
    this.#changed()
  }
  /** Stops time and sound, and lets them go on. */
  /** `aloud`: the sound goes on, so that whoever speaks can finish. */
  pause(on: boolean, aloud = false): void {
    if (on === this.paused) return
    this.paused = on
    if (!aloud) restSound(on)
    this.backstage.shows.pause(on)
    if (this.stage) this.stage.speed = on ? 0 : this.pace
    this.#changed()
  }
  point(hit: Hit | null): void {
    (this.table ?? this.editor).point(hit)
  }
  #fresh = new Fresh()
  /** The words of the rules that are explained. */
  readonly glossary = glossary
  #turnNow(): void {
    const encounter = this.session?.snapshot.state.encounter
    this.#fresh.seen(!encounter ? '' : this.commander?.actor ? `${encounter.round}/${this.commander.actor}` : null, performance.now())
  }
  /** A click or a tap on the table while playing. */
  click(hit: Hit | null): void {
    this.recorder.during('click', () => {
      if (this.table === this.tale) return void this.tale?.click(hit)
      const commander = this.commander
      this.#turnNow()
      // The last click of the walk is no order for whoever's turn has just begun. A click on somebody is aimed.
      if (commander?.actor && hit && !hit.actor && !commander.armed && this.#fresh.tooSoon(performance.now())) return
      if (hit) commander?.click(hit)
    })
  }
  /** Takes back the last thing that was said to be done. */
  takeBack(): boolean { return this.desk ? this.desk.leaveBar() || this.desk.unaim(true) : false }
  /** Hints the player has read. They belong to the player, not to a saved game. */
  hintsRead: readonly string[] = recall<string[]>('hints', [])
  setHintsRead(ids: readonly string[]): void {
    this.hintsRead = [...new Set(ids)]
    keep('hints', this.hintsRead)
    this.#changed()
  }
  /** The small card that is on the screen now: gui/FirstHint.tsx. */
  firstHint: FirstHint | null = null
  showHint(hint: FirstHint | null): void {
    if (this.firstHint === hint) return
    this.firstHint = hint
    this.#changed()
  }
  /** Whoever has read it does not get it again. */
  readHint(): void {
    if (this.firstHint) this.setHintsRead([...this.hintsRead, this.firstHint.id])
    this.showHint(null)
  }
  noMoreHints(): void { this.readHint(); this.set({ hints: false }) }
  /** Somebody holds the key that shows what can be used. With the setting on, it hides them. */
  glancing = false
  glance(on: boolean): void {
    if (this.glancing === on) return
    this.glancing = on
    this.#changed()
  }
  get showsUses(): boolean { return this.settings.showUses !== this.glancing }
  setPad(part: Partial<PadView>): void {
    const old = this.pad
    this.pad = { ...old, ...part }
    // The mouse is put away, wherever it lies. On the bar it would go on looking at a skill, and hide the squares one can walk to.
    if (this.pad.active) this.desk?.lookAt(null)
    if (!looksSame(old, this.pad)) this.#changed()
  }
  showSide(side: Side): void {
    this.side = side
    this.#changed()
  }
  /** Looks closely at an enemy: whoever is named, or pointed at, or was looked at last, or the first one. Says whether there is somebody. */
  lookClosely(id: string | null = null): boolean {
    const bestiary = this.desk?.bestiary
    const who = bestiary && [id, this.commander?.hit?.actor, this.inspected, bestiary.foes[0]].find((it) => bestiary.isFoe(it))
    if (!who || !bestiary) return false
    this.inspected = who
    return bestiary.look(who)
  }
  inspect(id: string | null): void {
    this.inspected = id
    this.#changed()
  }
  set(part: Partial<Settings>): void {
    this.settings = { ...this.settings, ...part }
    keep('settings', this.settings)
    if ((part.quality !== undefined || (part.ownQuality !== undefined && this.settings.quality === 'own')) && this.stage) {
      this.stage.setQuality(choiceOf(this.settings))
      this.quality = this.stage.quality
    }
    if (part.size !== undefined) setUiScale(part.size)
    if (part.keys !== undefined) setKeySwaps(part.keys)
    if (part.limit !== undefined && this.stage) this.stage.limit = part.limit
    if (part.upscale !== undefined) this.stage?.setUpscale(part.upscale)
    if (part.steady !== undefined) this.stage?.setSteady(part.steady)
    if (part.follow !== undefined && this.stage) this.stage.follow = part.follow
    if (this.stage) this.stage.march = marchOf(this.settings)
    if (part.confirms !== undefined && this.commander) this.commander.confirms = part.confirms
    if (part.onBreak !== undefined && this.session) this.session.score.onBreak = part.onBreak
    if (part.endTurns !== undefined && this.session) this.session.score.endTurns = part.endTurns
    this.#changed()
  }
  say(text: string | null, bad = false): void {
    this.notice = text === null ? null : { text, bad }
    this.#changed()
  }

  // ---- playing ----

  /** The settings of a story and the game, for those who walk and fight. */
  #houseOf(story = this.told): RunSettings {
    const { settings } = this.#storyFor(story).content
    if (this.#house?.of !== settings) this.#house = { of: settings, run: runSettingsOf(settings) }
    return this.#house.run
  }
  #house: { of: object; run: RunSettings } | null = null
  /** How clever enemies are, and how far they go: what the game says, or the level above it. */
  difficulty(story = this.told): Difficulty { return difficultyOf(this.#houseOf(story)) }

  // ---- levels of difficulty ----

  /** The level the next game begins with, or the running one is played with. Null: this game has none. */
  level: LevelChoice | null = startLevel(content, game.difficulty)
  /** Everything the page of the levels asks for. `playing`: the level is that of the running game. */
  choosing(playing = this.mode === 'play'): Choosing {
    const { ownSettings } = this.#storyFor(playing ? this.told : this.editor.scene.story).content
    if (this.#rows?.of !== ownSettings) this.#rows = { of: ownSettings, rows: levelRows(content, ownSettings, game.difficulty) }
    return { content, rows: this.#rows.rows, rules: game.difficulty, taken: playing ? this.level : null }
  }
  #rows: { of: object; rows: LevelRow[] } | null = null
  readonly levels = levelsIn(content)
  /** Whether there is anything to choose. */
  get hasLevels(): boolean { return this.level !== null && (this.levels.length > 1 || game.difficulty['own-level']) }
  /** From now on it is this level, also in the middle of a game. Says why it cannot be, or null. */
  setLevel(choice: LevelChoice): string | null {
    const problem = levelProblem(this.choosing(), choice)
    if (problem !== null) return problem
    this.level = choice
    if (this.mode === 'play' && this.session) {
      this.session.difficulty = this.difficulty()
      this.#settle()
    }
    this.#changed()
    return null
  }
  /** The page of the levels, while it is open. */
  leveling: Leveling | null = null
  /** Opens the page of the levels. Gives back what was taken, or null. Before a new game it is only chosen, in a running one it counts at once. */
  chooseLevel(): Promise<LevelChoice | null> {
    const start = this.level
    if (!start || this.leveling) return Promise.resolve(null)
    return new Promise((resolve) => {
      this.leveling = new Leveling({
        start, choosing: () => this.choosing(), changed: () => this.#changed(), say: (text) => this.say(text, true),
        done: (choice) => {
          this.leveling = null
          if (choice) this.setLevel(choice)
          this.#changed()
          resolve(choice)
        },
      })
      this.notice = null
      this.#changed()
    })
  }
  /** Shows the page of the levels with others than those of the game. Nothing comes of what is taken there. */
  tryLevels(levels: Content, rules: LevelRules): void {
    const start = startLevel(levels, rules)
    if (!start || this.leveling) return
    const rows = levelRows(levels, this.usualSettings(), rules)
    this.leveling = new Leveling({ start, choosing: () => ({ content: levels, rows, rules, taken: null }), changed: () => this.#changed(), say: (text) => this.say(text, true), done: () => { this.leveling = null; this.#changed() } })
    this.#changed()
  }
  /** The page of the quality, while it is open. */
  tuning: Tuning | null = null
  chooseQuality(): void {
    if (this.tuning) return
    this.tuning = new Tuning({ taken: () => this.settings, now: () => this.quality, set: (part) => this.set(part), changed: () => this.#changed(), say: (text) => this.say(text, true), done: () => { this.tuning = null; this.#changed() } })
    this.notice = null
    this.#changed()
  }
  /** Tells everybody anew while the page of the quality shows how fast it goes. */
  tell(): void { this.#changed() }
  /** A page that lies above all menus, and closes by itself. */
  get choosingNow(): Leveling | Tuning | null { return this.tuning ?? this.leveling }
  /** A new game: whatever a loaded one was played with is forgotten. */
  forgetLevel(): void { this.level = startLevel(content, game.difficulty) }
  /** The settings without any level. */
  usualSettings(): StorySettings { return this.#storyFor(this.mode === 'play' ? this.told : this.editor.scene.story).content.ownSettings }
  /** Those who can show what a level does: the party, or whoever will be in it. */
  shownWith(): { state: GameState; heroes: string[] } {
    const playing = this.mode === 'play' && this.session
    const { state, ids } = playing ? { state: playing.snapshot.state, ids: playing.ids } : this.editor.prepared
    const first = this.desk?.selected
    const heroes = [...(playing && first ? [first] : []), ...(playing && this.desk ? this.desk.party : []), ...Object.values(ids).filter((id) => state.creatures[id]?.side === 'heroes' && state.creatures[id]?.ancestry !== null)]
    return { state, heroes: [...new Set(heroes)] }
  }
  get levelName(): string { return levelName(content, this.level) }
  /** Brings the running game under its level. In the middle of a blow or a question it waits for the end of it. */
  #settle(): void {
    if (!this.session || this.mode !== 'play') return
    const settings = this.#houseOf()
    if (this.tale) return this.tale.settle(settings)
    const { state, busy, question } = this.session.real
    if (state.encounter && !busy && !question && !state.pending && !isUnder(state, settings)) this.session.adopt(underSettings(state, settings, content))
  }
  #begin(prepared: Prepared, scene: Scene, before: Record<string, Likeness> = {}): void {
    const { falling, goOn } = this.#houseOf(scene.story)
    const begun = begin(scene, prepared, content, catalog.footprint, catalog.land, { partyCanDie: falling === 'dies', goOn })
    if (!begun.ok) return this.say(`The fight cannot begin: ${begun.reason}.`, true)
    this.#at(scene)
    this.#open({ scene, ids: prepared.ids, state: begun.state, events: begun.events, portraits: { ...portraitsOf(scene, prepared.ids), ...before } })
  }
  #open(beginning: Beginning, told: { saved?: SavedTale; renewed?: boolean; arrived?: TaleOptions['arrived'] } | null = null): void {
    this.#bring(beginning.state)
    this.#unwatch?.()
    this.overture.end()
    this.recap.forget()
    this.tale?.close(Boolean(told?.arrived))
    this.tale = null
    this.#fighting = false
    this.session?.close()
    this.tray.clear()
    this.#refit = this.mode === 'edit'
    this.music.begin()
    this.hearing = null
    forgetMusic()
    this.mode = 'play'
    this.notice = null
    this.inspected = null
    this.#shownScene = null
    const session = new Session(content, {
      setActors: (views) => this.stage?.setActors([...views, ...(this.tale?.watchers() ?? [])]), play: (steps) => this.#film(steps), skip: () => { this.tray.skip(); this.stage?.skip() }, roll: (...lanes) => this.#dice(() => this.tray.roll(...lanes)), along: (...lanes) => this.tray.along(...lanes), tell: (...lanes) => this.tray.tell(...lanes), aim: (aim) => this.stage?.aim(aim),
    }, { brain: brainOf(helping(), content), composer: composerOf(helping()), ...beginning })
    session.watch = (command, work) => {
      if (command.type !== 'think') {
        const words = JSON.stringify(command)
        this.recorder.crumb(words.slice(0, 200), words)
      }
      return this.recorder.during(`rules: ${command.type}`, work)
    }
    this.recorder.crumb(`Play: ${beginning.scene.name}`)
    // What the save brings counts more than what this browser remembers.
    session.bars = { ...this.#oldBars(), ...session.bars }
    this.commander = new Commander(session)
    this.commander.confirms = this.settings.confirms
    session.difficulty = this.difficulty()
    session.holds = () => this.reading !== null
    session.score.linger = 900
    session.score.onBreak = ON_BREAK.includes(this.settings.onBreak) ? this.settings.onBreak : 'ask'
    session.score.endTurns = this.settings.endTurns
    session.score.heard = (what) => { if (this.settings.dice > 0) playScore(what, this.settings.dice) }
    const desk = new Desk(this.commander, () => this.#changed(), (bars) => keep('bars', { ...this.#oldBars(), ...bars, ...Object.fromEntries(desk.party.filter((id) => !bars[id]).map((id) => [id, undefined])) }))
    this.desk = desk
    desk.picked = (id) => { this.tale?.lead(id); this.#lookAt(id) }
    this.#unwatch = this.commander.subscribe(() => {
      this.tale?.follow()
      desk.follow()
      this.#settle()
      this.#beginFight(session)
      this.#cheer(session)
      this.#changed()
    })
    const story = told && this.#storyFor()
    if (story) {
      this.tale = new Tale({
        again: (who, teaches) => this.learnAgain(who, teaches),
        story, scene: beginning.scene, ids: beginning.ids, ground: groundOf(beginning.scene, catalog.footprint, catalog.land), content, session, linger: 1200, ending: (outcome, rounds) => this.backstage.ending(outcome, rounds), ended: (outcome, { title, sub }) => { this.backstage.combat.pop(outcome, title, sub); this.#changed() }, cheers: () => this.backstage.combat.banner?.kind === 'won' || this.recap.holds, looksBack: (outcome) => this.#looksBack(outcome), stops: () => this.settings.stops, begins: () => wordsAt(this.combatWords, beginning.scene.combat).begin, opens: (why, at) => this.#opens(why, at), ways: waysOf(helping()), others: this.game.scenes, speed: () => this.settings.speed, haste: () => this.settings.haste, leader: () => desk.selected, saved: told.saved, renewed: told.renewed ?? false, arrived: told.arrived, place: this.place, travel: (journey) => this.#travel(journey), dream: () => this.dreams.begin(), tell: (lines, after) => (after ? this.teller.add(lines) : this.teller.tell(lines)), answer: (line) => this.settings.volume > 0 && this.teller.begin(line), bark: (lines) => (lines.length > 0 ? this.barker.add(lines) : this.barker.hush()), scripts: code.fights, nights: scripts.nights, sequences: stories[this.told ?? '']?.sequences ?? {}, says: (lines, at) => { const over = this.barker.telling(lines); this.barkAt = at; return { over: over.then(() => { this.barkAt = null }), stop: () => { this.barkAt = null; this.barker.hush() } } }, changed: () => { this.#settle(); desk.follow(); this.#frameMeeting(); this.#changed() },
        reading: () => desk.page !== null, holds: () => this.reading !== null,
        screen: {
          setActors: (views) => { if (!this.recap.open) this.stage?.setActors(views) }, play: (steps) => this.#film(steps), roll: (throws) => this.#dice(() => this.tray.roll(throws)), tell: (throws) => this.tray.tell(throws), skip: () => { this.tray.skip(); this.stage?.skip() },
          pose: (poses) => { if (!this.making && !this.recap.open) this.stage?.pose(poses) }, setStates: (states) => this.stage?.setStates(states), camera: () => this.stage?.camera ?? null,
          gesture: (who, movement) => { const wrong = unknownMovement(movement, this.movements); if (wrong) throw new Error(wrong); return this.stage?.gesture(who, movement) ?? null },
          sound: (name, how) => playSound(name, how),
        },
      })
      desk.road = this.tale
      this.tale.did = (who, what) => desk.did(who, what)
      this.tale.turns = (aim) => this.recorder.crumb(`Road: ${wordsOfAim(aim)}`)
      this.tale.casts = (who, what, atOnce, at) => this.commander?.expect(who, what, atOnce, at)
      this.tale.strikes = (who, at, what) => this.commander?.strike(who, at, (why) => this.say(`${this.tale?.nameOf(who)} can't strike ${this.tale?.nameOf(at)} yet: ${why}.`, true), what)
      this.#fighting = this.tale.fighting
      this.#changed()
      this.#limit()
      void this.tale.start().then(() => this.#lookAtTurn())
      if (this.tale.fighting) void session.start()
      return
    }
    this.#changed()
    this.stage?.setActors(actorsOf(session.snapshot.state, content))
    this.#limit()
    this.#lookAtTurn()
    this.#someone(session, 'start')
    void session.start()
  }
  /** Whom nothing may hide besides the party: everybody who fights, and whoever is talked to. */
  #othersSeen(): ReadonlySet<string> {
    const { tale, session } = this
    const { encounter } = session?.snapshot.shown ?? {}
    if (encounter && (!tale || tale.fighting)) return new Set(encounter.order.map((it) => it.creature))
    const voice = tale?.talk?.view.voice
    const who = voice ? tale!.creatureOf(voice) : null
    return new Set(who ? [who] : [])
  }
  /** Time stands still while the player sees who has begun it, and why. Null: they do not want to, or the game does not. */
  #opens(why: Why, at: Point2): Promise<void> | null {
    if (!wordsAt(this.combatWords, this.session!.scene.combat).reason) return null
    const over = this.overture.begin(this.settings.opening, why, at)
    if (!over || !this.stage) return over
    // The conversation gives the camera back before the fight takes it.
    this.#closeup.follow(this.tale, this.stage, () => this.#limit())
    this.#frame(at, (why.whom && this.tale?.middleOf(why.whom)) || at)
    return over
  }
  /** Both of them are in the picture, with some air around them, until #unframe(). */
  #frame(one: Point2, other: Point2): void {
    this.#unframe()
    const { camera } = this.stage!
    this.#framed = camera.push()
    this.stage!.still = true
    camera.loose = true
    camera.look((one.x + other.x) / 2, (one.y + other.y) / 2)
    // A narrow window shows less at the sides, and a low one below.
    const small = Math.max(1, (1.5 * uiHeight()) / uiWidth(), 560 / uiHeight())
    camera.zoom(Math.max(camera.distance, (9 + Math.hypot(one.x - other.x, one.y - other.y) * 1.3) * small) / camera.distance)
  }
  #unframe(): void {
    if (!this.#framed) return
    this.#framed()
    this.#framed = null
    if (this.stage) this.stage.still = false
  }
  /** Whom the plate about enemies in sight speaks of. */
  #met = ''
  #frameMeeting(): void {
    const { meeting } = this.tale ?? {}
    const at = meeting && (meeting.do === 'strike' ? meeting.at : meeting.foes[0]!)
    const key = meeting ? `${meeting.who} ${at}` : ''
    if (key === this.#met || !this.stage) return
    this.#met = key
    const [one, other] = meeting ? [this.tale!.middleOf(meeting.who), this.tale!.middleOf(at!)] : []
    if (one && other) this.#frame(one, other)
    else if (!this.overture.now) this.#unframe()
  }
  /** The first one may act. */
  #begun(): void {
    this.backstage.combat.over()
    this.#unframe()
    if (this.session && this.tale?.fighting) this.#lookAtTurn()
  }
  /** Why the fight has begun, where the game shows it. */
  get shownWhy(): Why | null { const { tale, session } = this; return tale?.fighting && session && wordsAt(this.combatWords, session.scene.combat).reason ? tale.begun : null }
  /** Whether this game stops when enemies come in sight. */
  get meets(): boolean { return this.#storyFor().content.settings['stop-for-enemies'] }
  /** A story has come to blows: the camera and the heroes take note. */
  #beginFight(session: Session): void {
    const fighting = this.tale?.fighting ?? false
    if (fighting === this.#fighting) return
    this.#fighting = fighting
    if (!fighting) return
    this.#won = null
    // The conversation gives the camera back before the fight takes it.
    if (this.stage) this.#closeup.follow(this.tale, this.stage, () => this.#limit())
    if (!this.overture.now) this.#lookAtTurn()
    this.#someone(session, 'start')
  }
  /** The bars this browser remembers, without those that can't be read any more. */
  #oldBars(): Record<string, HeroBars> {
    return readBars(recall<unknown>('bars', {}), content)
  }
  #limit(): void {
    if (this.recap.open) return
    this.stage?.camera.setLimits(this.freeCamera ? FREE : this.commander ? PLAYING : EDITING)
  }
  /** The camera goes to whomever the player picks. It goes along with them, unless it is somebody else's turn. */
  #lookAt(id: string): void {
    if (this.tale?.talk || this.#framed) return
    this.stage?.focus(id, this.table === this.tale || this.commander?.actor === id)
  }
  /** Closer or farther. After somebody has moved the view away, coming closer leads back to the selected one. */
  zoom(factor: number): void {
    const camera = this.stage?.camera
    const id = this.mode === 'play' && camera?.loose && !this.tale?.talk ? (this.table === this.tale ? this.tale?.leader : this.desk?.selected) : null
    camera?.zoom(factor, (id && this.table?.middleOf(id)) || undefined)
  }
  setFreeCamera(on: boolean): void {
    this.freeCamera = on
    this.#limit()
    this.#changed()
  }
  #lookAtTurn(): void {
    const { encounter } = this.session!.snapshot.state
    const actor = encounter ? currentActor(encounter) : this.tale?.leader
    if (actor) this.stage?.focus(actor)
  }
  /** The first hero on their feet who has something to say. */
  #someone(session: Session, moment: 'start' | 'won'): void {
    const { state } = session.snapshot
    look(state, content, (w) => Object.values(state.creatures).filter((c) => c.side === 'heroes' && w.isUp(c.id)).map((c) => c.id)).some((id) => this.speaker.say(id, moment))
  }
  #cheer(session: Session): void {
    const { state, busy } = session.real
    if (busy || this.#won === session || state.encounter?.winner !== 'heroes') return
    this.#won = session
    this.#someone(session, 'won')
  }
  /** Begins the fight. The same seed gives the same dice. `chosen`: the scene with the hero whom the player has made. */
  play(seed = Math.floor(Math.random() * 1e6), chosen = this.editor.scene): void {
    this.seed = seed
    let scene: Scene
    try { scene = this.#whole(chosen) } catch (error) { return this.say((error as Error).message, true) }
    const settings = this.#houseOf(scene.story)
    const prepared = prepare(scene, content, { seed, settings })
    this.#chosen = chosen === this.editor.scene ? null : chosen
    // A scene one can leave goes on after its fight.
    if (!this.walks(scene) && !isDirected(scene) && scene.passages.length === 0) return this.#begin(prepared, scene)
    this.#at(scene)
    this.#open({ scene, ids: prepared.ids, state: prepared.state, portraits: portraitsOf(scene, prepared.ids) }, {})
    if (this.#dawn) this.#dawn = this.tale && prepared.ids[this.#dawn.key] ? { ...this.#dawn, id: prepared.ids[this.#dawn.key]!, tale: this.tale } : null
  }
  /** Plays once more from where Play began, with new dice, also when the party is in another scene by now. The hero whom the player has made stays. */
  replay(): void {
    this.recorder.crumb('Restart')
    this.play(undefined, this.#chosen ?? this.editor.scene)
  }
  /** What was played last, if it is not simply the scene in the editor. */
  #chosen: Scene | null = null
  /** Whether a scene is played as a story, and not as one fight. */
  /** Whether Play begins with walking around, and not with initiative. */
  walks(scene: Scene): boolean { return scene.begins === 'walking' || this.hasStory(scene) }
  hasStory(scene: Scene): boolean { return this.storyOf(scene) !== null }
  /** Without a story of its own, a scene has one in which nothing happens. So there is only one way to walk around. */
  /** How fights look here, as the settings say it. */
  /** What the large words say after a victory. */
  get wonWords(): string { return wordsAt(this.combatWords, this.session?.scene.combat).won || 'Victory' }
  /** The game shows won fights again, so the player can say how often. */
  get looksBack(): boolean { return this.combatWords.replay !== 'off' }
  #looksBack(outcome: string): boolean {
    const when = whenOf(wordsAt(this.combatWords, this.session!.scene.combat).replay, this.settings.replay)
    if (outcome !== 'won' || when === 'off') return this.recap.forget(), false
    return this.recap.keep(this.session!.reel.fight, when)
  }
  get combatWords(): CombatWords { return this.#storyFor().content.settings.combat }
  #storyFor(told = this.told): Story<StoryWorld> {
    const story = this.storyNamed(told) ?? (this.#plain ??= openStory(content, { definitions: withGameSettings([], game.settings) }))
    // Stories are opened once and stay open, so the level is laid above whichever is played now.
    if (this.#under.get(story) !== this.level) {
      story.content.setLevel(settingsOfChoice(content, this.level))
      this.#under.set(story, this.level)
    }
    return story
  }
  #under = new WeakMap<Story<StoryWorld>, LevelChoice | null>()
  storyOf(scene: Scene): Story<StoryWorld> | null { return this.storyNamed(scene.story) }
  storyNamed(story: string | undefined): Story<StoryWorld> | null {
    if (story === undefined || this.#broken.has(story)) return null
    try {
      return library.find(story)
    } catch (error) {
      this.#broken.add(story)
      console.error(error)
      this.notice = { text: `The story "${story}" cannot be read. pnpm story check stories/${story} says why.`, bad: true }
      return null
    }
  }
  /** The same enemies again, for the heroes as they are now. */
  playOn(rest: boolean): void {
    const { session } = this
    if (!session) return
    this.#begin(prepareNext(session.scene, session.snapshot.state, session.ids, content, { rest, settings: this.#houseOf(session.scene.story) }), session.scene, session.portraits)
  }

  // ---- from scene to scene ----

  /** Says in which file the scene lies that is about to be played. */
  #at(scene: Scene): void {
    this.place = this.editor.shown === scene ? this.editor.file : this.#fileOf(scene)
    this.told = scene.story
    this.curtain = null
    this.dreams.end()
  }
  /** The only file with a scene of this name, or null. */
  #fileOf({ name }: Scene): string | null {
    const files = Object.keys(this.scenes).filter((file) => nameIn(this.scenes[file]!) === name)
    return files.length === 1 ? files[0]! : null
  }
  /** A scene of the game, as somebody who builds it has it in front of them right now. */
  #sceneIn(file: string): Scene { return !this.leave && this.editor.file === file ? this.#whole(this.editor.scene) : this.#sceneOf(file) }
  /** A scene as it lies in its file, with its regions. */
  #sceneOf(file: string): Scene { return this.#whole(this.#written(file)) }
  #written(file: string): Scene {
    const text = this.scenes[file] ?? ownScenes[file]
    if (text === undefined) throw new Error(`there is no scene "${file}"`)
    const read = readScene(text, content)
    if (!read.ok) throw new Error(`the scene "${file}": ${read.problem}`)
    return read.scene
  }
  /** The same for the sheets: null if there is none. */
  sceneAt(file: string): Scene | null { return this.game.scenes.find(file) }
  /** The pictures below the map of a scene. */
  sheets(file: string | null): Promise<Sheet[]> { return sheetsOf(file, this.game.scenes) }
  /** A scene from above, as the address of a picture. Tools ask for it: what is on the stage is gone afterwards. `scale`: pixels for each square, but `most` on a side. */
  async mapPicture(file: string, scale: number, most: number): Promise<string> {
    const [scene, stage] = [this.sceneAt(file), this.stage]
    if (!scene || !stage) throw new Error(`There is no scene "${file}", or nothing to draw it on.`)
    // A map shows the place by day, also if one comes there at night.
    // The title goes on drawing otherwise.
    this.#posing = true
    stage.setQuality('high')
    stage.setLook(null)
    stage.setActors([])
    stage.setScene({ ...sceneView(scene, content), mood: moodOf(moodOf(scene.mood, content).hour === undefined ? scene.mood : 'day', content) })
    // What a place brings in files arrives later than the place itself.
    while (stage.figures.coming > 0) await new Promise((done) => setTimeout(done, 50))
    await stage.settle(4)
    return (await stage.fromAbove(Math.min(scale, most / Math.max(...scene.size)))).toDataURL('image/webp', 0.82)
  }
  #after(seconds: number): Promise<void> { return new Promise((done) => this.#pauses.add({ left: seconds, done })) }
  /** The party leaves the scene and arrives in another one. The picture is dark meanwhile. Says why it cannot be done, or null. */
  async #travel(journey: Journey): Promise<string | null> {
    const { tale, session, desk } = this
    if (!tale || !session) return null
    if (tale.game.world.scene === null) return 'This scene has no file yet, so nobody would find the way back. Save it first'
    let scene: Scene
    try {
      scene = this.#sceneIn(journey.to)
      if (scene.story !== undefined && scene.story !== this.told) throw new Error(`"${scene.name}" belongs to another story`)
    } catch (error) {
      return `They cannot go there: ${(error as Error).message}.`
    }
    this.curtain = { name: scene.name, dark: true }
    this.#changed()
    await this.#after(CURTAIN)
    // Somebody has loaded another game, or stopped playing.
    if (this.tale !== tale) return null
    try {
      const { game } = tale
      const ground = groundOf(scene, catalog.footprint, catalog.land)
      const world = travel(game.world, tale.deps, { ...tale.deps, scene, ground }, journey, game.story.fates)
      const { selected } = desk ?? {}
      const from = this.place
      this.place = journey.to
      this.#open({ scene, ids: world.ids, state: world.game, log: session.real.log, bars: session.bars, spellLists: session.spellLists, loreRead: session.loreRead, portraits: { ...portraitsOf(scene, world.ids), ...session.portraits } }, { arrived: { game: { ...game, world }, from, unsaid: tale.unsaid } })
      this.barker.only((who) => this.tale?.isHere(who) ?? false)
      if (selected && world.places[selected] && this.desk) this.desk.selected = selected
    } catch (error) {
      if (this.tale === tale) { this.curtain = null; this.place = tale.game.world.scene }
      console.error(error)
      return `They cannot go there: ${(error as Error).message}.`
    }
    this.recorder.crumb(`Travel: ${scene.name}`)
    // Not before there is something to see.
    await this.#seen()
    await this.#after(0.35)
    // Nobody begins to say anything in the dark, but whoever is speaking finishes.
    const rested = this.paused
    this.pause(true, voiceSounds())
    await this.arrival.settle((share) => { if (this.curtain?.dark && this.curtain.share !== share) { this.curtain = { ...this.curtain, share }; this.#changed() } })
    if (!rested) this.pause(false)
    const curtain = this.curtain
    if (!curtain) return null
    this.curtain = { name: scene.name, dark: false }
    this.#changed()
    await this.#after(1.6)
    if (this.curtain?.dark === false) { this.curtain = null; this.#changed() }
    return null
  }

  // ---- portraits ----

  /** The picture of a creature in the game, as it is now. `whole` without the frame around the face. */
  pictureOf(sitter: Omit<Sitter, 'asked'>, whole = false): Picture | undefined {
    const creature = this.session?.snapshot.shown.creatures[sitter.id]
    return this.pictureFrom(this.session?.portraits[sitter.id], { mood: this.tale?.moodOf(sitter.id), ...sitter, asked: creature && looksOf(creature, content.leanings) }, whole)
  }
  /** Whether a figure from a game's own code says that it has a face for portraits. */
  hasFace(look: Look): boolean { return catalog.get(look.asset, 'figure')?.face === true }
  /** A painted picture, or else a photo of the figure. Undefined: a drawn face has to do, for now or because the figure has none. */
  pictureFrom(portrait: Likeness | null | undefined, { id, look: figure, face, health = 1, mood, asked = [] }: Sitter, whole = false): Picture | undefined {
    if (isPainted(portrait)) {
      const src = this.album.find(pictureNow(portrait, { health, mood, asked })) ?? this.album.find(portrait.picture)
      if (src) return { src, ...(whole ? {} : { frame: portrait.frame }) }
    }
    const wishes = isPainted(portrait) ? {} : portrait ?? {}
    const creature = creatureShot(figure, this.hasFace(figure), whole)
    if (creature) { const src = this.faces.find(whole ? `${id} whole` : id, creature); return src ? { src, clear: true, square: true, back: wishes.back, ...(whole ? {} : { frame: CREATURE_FRAME }) } : undefined }
    const photo = (now: number) => { const sitter = sitterOf(figure, expressionNow(wishes, { health: now, mood }), face.grown, this.hasFace(figure)); return sitter && { look: sitter, face: shotOf(wishes, roomFor(sitter, face.grown)) } }
    const wish = photo(health)
    // Whoever is hurt in a fight looks like it at once.
    const src = wish && this.faces.find(id, wish, photo(health > 0.5 ? 0 : 1)!)
    return src ? { src, clear: true, back: wishes.back, ...(whole ? {} : { frame: FACE_FRAME }) } : undefined
  }
  /** Whoever has a photo for a portrait can sit in front of the camera in person: how they look, and how the photo is taken. Null: they have a painted one, no face, or the player wants still ones. */
  sittingFor({ id, look: figure, face, health = 1 }: Omit<Sitter, 'asked' | 'mood'>): { look: Look; shot: FaceShot } | null {
    const portrait = this.session?.portraits[id]
    const { quality, ownQuality } = this.settings
    if (isPainted(portrait) || !spendOf(quality === 'own' && ownQuality ? ownQuality : this.quality).faces) return null
    const sitter = sitterOf(figure, expressionNow(portrait ?? {}, { health, mood: this.tale?.moodOf(id) }), face.grown, this.hasFace(figure))
    return sitter && { look: sitter, shot: shotOf(portrait ?? {}, roomFor(sitter, face.grown)) }
  }
  /** Puts something on, takes it off, picks it up: an order in a fight, done at once between fights. Says why not. */
  dress(command: AnyCommand): string | null {
    if (this.tale && !this.commander?.session.snapshot.state.encounter) return this.tale.dress(command)
    this.commander?.order(command)
    return null
  }
  /** Changes the portrait in the fight, and in the scene, so that the next fight has it too. */
  setPortrait(id: string, portrait: Likeness | null): void {
    const { session, editor } = this
    if (!session) return
    session.setPortrait(id, portrait)
    const key = Object.entries(session.ids).find(([, creature]) => creature === id)?.[0]
    if (key && editor.scene.creatures.some((c) => c.key === key)) this.setPortraitInScene(key, portrait)
  }
  setPortraitInScene(key: string, portrait: Likeness | null): void {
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
    this.curtain = null
    this.dreams.end()
    this.overture.end()
    this.recap.forget()
    this.tale?.close()
    this.tale = null
    this.#fighting = false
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
  /** The game as text. Without `slim` the pictures go along. */
  saveText(slim = false, before = false): string | null {
    const { session, tale, told, place } = this
    const kept = before ? tale?.saveBefore() ?? null : tale?.save()
    if (kept === null) return null
    return session?.save(slim ? undefined : this.album.find, { ...(this.level ? { difficulty: this.level } : {}), ...(tale ? { tale: kept, ...(told === undefined ? {} : { told }) } : {}) }, PLAYED, this.#filed(kept?.fighting ?? false)) ?? null
  }
  /** Whether the scene that is being played lies in its file just like that. During a fight the save has a copy anyway: every square counts. */
  #filed(fighting: boolean): { place: string | null; filed: boolean; copy: boolean } {
    const { session, place, tale } = this
    if (!session || place === null || !tale) return { place, filed: false, copy: false }
    const text = this.scenes[place]
    if (this.#compared?.scene !== session.scene || this.#compared.text !== text) {
      let filed: Scene | null = null
      // A file that cannot be read any more, or that has lost a region, is not the one that is being played.
      try { filed = this.#sceneOf(place) } catch { /* The save keeps the scene itself. */ }
      const same = filed !== null && (this.#copy === session.scene || writeScene(withMade(filed, session.scene), () => undefined) === writeScene(session.scene, () => undefined))
      this.#compared = { scene: session.scene, text, same }
    }
    const { same } = this.#compared
    return { place, filed: same && !fighting, copy: same && fighting }
  }
  /** The scene of a fight that was saved, as the game had it then. After the fight the one of today takes its place. */
  #copy: Scene | null = null
  #compared: { scene: Scene; text: string | undefined; same: boolean } | null = null
  /** A stored save with its pictures, to be taken elsewhere. */
  completeSave(text: string): string { return withPictures(text, this.album.find) }
  saveFight(name: string): string | null {
    // The pictures are in the album. Only where that forgets them they have to go into the save.
    const text = this.saveText(this.album.lasting)
    if (!text) return null
    const kept = storeSave({ name, at: new Date().toISOString(), text })
    this.say(kept ? `Saved as "${name}".` : 'This browser keeps nothing here. Copy the text of the save instead.', !kept)
    return text
  }
  /** A save that was played with mods which are not here. It waits for a yes. */
  lacking: { words: string; go(): Promise<boolean> } | null = null
  /** Takes a saved fight or a scene, whatever the text is. `anyway`: also without the mods it was played with. */
  async loadText(text: string, anyway = false): Promise<boolean> {
    if (text.trimStart().startsWith('{') && text.includes('fukuro-studio-save')) {
      const missing = anyway ? [] : modsMissingIn(text)
      if (missing.length > 0) {
        this.lacking = { words: missingWords(missing), go: () => this.loadText(text, true) }
        this.#changed()
        return false
      }
      const save = readSave(text, content, { ...PLAYED, scene: (file) => this.#sceneOf(file) })
      if (!save.ok) return this.say(save.problems[0]!, true), false
      const saved = readSavedTale(save.tale)
      const told = save.told ?? save.scene.story
      if (saved && told !== undefined && !this.storyNamed(told)) return this.say(`This game belongs to the story "${told}", which is not here.`, true), false
      // Everything that can fail comes before the game that is being played is put away.
      try {
        if (saved) for (const text of [saved.story, ...(saved.calm ? [saved.calm.story] : [])]) this.#storyFor(told).load(text)
      } catch (error) {
        return this.say(`The story inside this save cannot be read. ${(error as Error).message}`, true), false
      }
      await this.album.takeIn(save.pictures)
      this.level = readChoice(save.difficulty, content, game.difficulty)
      // What is built is the file. A scene with regions is played as something larger.
      if (save.filed && save.place !== null) this.#openInEditor(this.#written(save.place), save.place)
      else this.#openInEditor(save.scene, null)
      // Older saves do not say where they were made.
      this.place = save.place ?? this.#fileOf(save.scene)
      this.told = told
      this.curtain = null
      this.dreams.end()
      this.#copy = save.copy ? save.scene : null
      this.#open(save, saved ? { saved, renewed: save.filed && !saved.fighting } : null)
      if (save.notes.length > 0) this.say(save.notes.join(' '))
      return true
    }
    const read = readScene(text, content)
    if (!read.ok) return this.say(read.problem, true), false
    await this.album.takeIn(read.pictures)
    this.edit()
    this.#openInEditor(read.scene, null)
    return true
  }

  // ---- scenes ----

  async refresh(): Promise<void> {
    this.scenes = await listScenes()
    const { lists, problems } = readLists(await listMusic())
    this.music.box.lists = lists
    for (const problem of problems) console.warn(`music/${problem}`)
    const movements = readRepertoire(await listMovements())
    for (const problem of movements.problems) console.warn(`movements/${problem}`)
    this.moveBy(movements.all, movements.uses)
    this.#changed()
  }
  /** Opens another scene. Asks first if something would get lost. */
  async go(file: string | null, then?: () => void): Promise<void> {
    if (this.editor.dirty && this.mode === 'edit') {
      this.leaving = { file, then }
      return this.#changed()
    }
    this.leaving = null
    await this.openScene(file)
    then?.()
  }
  /** The answer to that question. */
  async leaveNow(save: boolean): Promise<void> {
    const { leaving } = this
    this.leaving = null
    if (save) await this.saveScene()
    this.#changed()
    if (!leaving || (save && this.editor.dirty)) return
    await this.openScene(leaving.file)
    leaving.then?.()
  }
  async openScene(file: string | null): Promise<void> {
    const read = file === null ? { ok: true as const, scene: EMPTY, pictures: {} } : readScene(this.scenes[file] ?? '', content)
    if (!read.ok) return this.say(read.problem, true)
    await this.album.takeIn(read.pictures)
    if (this.mode === 'play') this.edit()
    this.#openInEditor(read.scene, file)
    this.recorder.crumb(`Open: ${read.scene.name}`)
    keep('last', file)
  }
  /** `saved` and `base`: how the scene is in its file, if there are changes already. */
  #openInEditor(scene: Scene, file: string | null, saved = scene, base = file === null ? null : this.#markOf(file)): void {
    this.making?.cancel()
    this.#chosen = null
    this.draft.base = base
    this.conflict = null
    this.editor.open(scene, file, saved)
  }
  #markOf(file: string): string | null { return this.scenes[file] === undefined ? null : markOf(this.scenes[file]) }
  /** Asks first if somebody else has written the file meanwhile. `anyway`: writes over it. `copy`: into a file of its own. */
  async saveScene(how: 'ask' | 'anyway' | 'copy' = 'ask'): Promise<void> {
    const { editor } = this
    const files = await listScenes()
    // A scene without a file never takes the place of another one with the same name.
    const file = editor.file !== null && how !== 'copy' ? editor.file : freeKey(fileName(editor.scene.name), Object.keys(files).map((key) => ({ key })))
    if (how === 'ask' && editor.file !== null && files[file] !== undefined && markOf(files[file]) !== this.draft.base) {
      this.scenes = files
      this.conflict = file
      return this.#changed()
    }
    this.conflict = null
    const text = writeScene(editor.scene, this.album.find)
    const place = await storeScene(file, text)
    if (place) {
      this.draft.base = markOf(text)
      editor.markSaved(file)
      keep('last', file)
    }
    this.say(place ? `Scene saved in ${place}.` : 'This browser keeps nothing here. Copy the text of the scene instead.', !place)
    await this.refresh()
  }
  /** The same scene once more, under another name. */
  async copyScene(): Promise<void> {
    const names = Object.values(this.scenes).map(nameIn)
    const base = this.editor.scene.name.replace(/ \(copy( \d+)?\)$/, '')
    let [name, n] = [`${base} (copy)`, 1]
    while (names.includes(name)) name = `${base} (copy ${++n})`
    this.editor.edit((scene) => { scene.name = name })
    await this.saveScene('copy')
  }
  async deleteScene(file: string): Promise<void> {
    if (!(await dropScene(file))) return this.say('This browser keeps nothing here, so nothing can be deleted either.', true)
    const name = nameIn(this.scenes[file] ?? '') || file
    await this.refresh()
    if (this.editor.file === file) await this.openStart()
    this.say(`"${name}" is deleted.`)
  }
  /** The scene as it is in its file. */
  async revertScene(): Promise<void> {
    await this.refresh()
    await this.openScene(this.editor.file)
  }
  /** Shows a part of the scene, such as "creatures.odo", "objects.gate" or "at 3,5". */
  show(where: string): void {
    const place = placeOf(this.editor.scene, where)
    if (!place) return
    if (place.selection) this.editor.select(place.selection)
    if (place.at && this.stage) {
      this.stage.camera.loose = true
      this.stage.camera.look(place.at[0], place.at[1])
    }
  }
  /** The page is about to load anew, because somebody has changed a file. The game that is being played goes on afterwards. */
  hold(): void {
    if (this.leave) return
    this.draft.flush()
    this.files?.flush()
    if (this.mode === 'play') keep('resume', { ...this.#opened(), why: 'reload' })
  }
  /** `store`: where pictures lie, when it is not the browser itself that keeps them. */
  async start(store?: Store): Promise<void> {
    const [problem] = [...code.problems, ...lookProblems, ...faultsOfLines(ownLines, code)]
    if (problem) this.say(problem, true)
    const album = new Album(store ?? await browserStore())
    await album.open()
    this.album = album
    await this.refresh()
    if (this.leave) return this.openStart()
    const resume = recall<{ text: string; file: string | null; why?: 'reload' } | null>('resume', null)
    // Only once: if it is the game that breaks the page, the next start has to go another way.
    keep('resume', null)
    if (resume && (await this.#resume(resume))) return
    if (await this.#takeUp()) return
    const last = recall<string | null>('last', null)
    if (last && this.scenes[last]) await this.openScene(last)
    else await this.openStart()
  }
  /** The scene the game begins with. */
  async openStart(): Promise<void> {
    await this.openScene(game.start !== undefined && game.start in this.scenes ? game.start : (Object.keys(this.scenes)[0] ?? null))
  }
  /** Goes on where a page ended that had lost its picture, or was loaded anew. */
  async #resume({ text, file, why }: { text: string; file: string | null; why?: 'reload' }): Promise<boolean> {
    if (!(await this.loadText(text))) return false
    const { scene } = this.editor
    if (this.mode === 'play') {
      // The save holds the scene as it was played. What is being built is in the draft, or in the file.
      const draft = readDraft(recall('draft', null))
      if (!(draft && draft.file === file && (await this.#takeUp())) && file !== null) {
        const filed = readScene(this.scenes[file] ?? '', content)
        this.#openInEditor(filed.ok ? filed.scene : scene, file)
      }
    } else if (!(await this.#takeUp())) this.#takeOver(scene, file, file === null ? null : this.#markOf(file))
    this.say(why === 'reload' ? 'A file has changed, so the page was loaded anew. The game goes on.' : 'Back where the picture was lost.')
    return true
  }
  /** A scene with changes, over how it is in its file. */
  #takeOver(scene: Scene, file: string | null, base: string | null): void {
    const filed = file === null ? null : readScene(this.scenes[file] ?? '', content)
    const same = filed?.ok && writeScene(filed.scene, this.album.find) === writeScene(scene, this.album.find)
    if (same) return this.#openInEditor(scene, file)
    this.#openInEditor(scene, file, filed?.ok ? filed.scene : EMPTY, base)
    this.draft.follow()
  }
  /** Goes on building where the page was closed or loaded anew. */
  async #takeUp(): Promise<boolean> {
    const draft = readDraft(recall('draft', null))
    if (!draft) return false
    const read = readScene(draft.text, content)
    if (!read.ok) {
      // It stays where it is: perhaps a definition is missing only for now.
      this.say(`Your unsaved changes cannot be read at the moment: ${read.problem}`, true)
      return false
    }
    await this.album.takeIn(read.pictures)
    this.#takeOver(read.scene, draft.file, draft.base)
    if (!this.editor.dirty) keep('draft', null)
    else if (draft.file !== null && this.#markOf(draft.file) !== draft.base) this.say(`Your unsaved changes are back. The file scenes/${draft.file}.yaml was changed meanwhile: saving will ask you which one counts.`, true)
    else this.say('Your unsaved changes are back.')
    return true
  }
}
/** So many squares around somebody who learns anew nothing stands in the picture. */
const ROOM_TO_SHOW = 7
/** The angle at which a hero who is being made is seen. */
const FROM_THE_FRONT = 0.35
const portraitsOf = (scene: Scene, ids: Record<string, string>): Record<string, Likeness> => Object.fromEntries(scene.creatures.flatMap((c) => (c.portrait && ids[c.key] ? [[ids[c.key]!, c.portrait]] : [])))
