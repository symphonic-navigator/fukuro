// What the code of a game may contain, and what it gets to work with. It names neither the Studio nor any other host.
import type { FightScript, MusicList, Params, ParamValue, Scene, ShowMode } from '@fukuro/crpg'
import type { Asset, Cue, PictureLook, Quality, Shot } from '@fukuro/render'
import type { Effect, Json } from '@fukuro/story'
import type { ComponentType } from 'react'
import type { Group, PointLight } from 'three/webgpu'

export type { Asset, Effect, MusicList, Params, ParamValue, PictureLook, Shot, ShowMode }

// ---- what everybody sees ----

export interface Person {
  /** The creature in the rules. Another one in every game. */
  id: string
  /** The key in the scene, if the scene brought them. */
  key: string | null
  /** Who they are in the story, such as "character.innkeeper". */
  character: string | null
  name: string
  side: string
  /** Belongs to the party. */
  mine: boolean
  hp: number
  maxHp: number
  /** 0 to 1. */
  health: number
  /** On their feet and awake. */
  up: boolean
}
/** The game at one moment, for looking at. */
export interface GameView {
  /** The name of the scene. */
  scene: string
  mode: ShowMode
  /** Of the fight, beginning with 1. Null while nobody fights. */
  round: number | null
  /** Whose turn it is, as an ID. */
  turn: string | null
  /** 0 to 24, with fractions, and the day, beginning with 1. */
  hour: number
  day: number
  people: readonly Person[]
  /** The value of a state of the story, undefined if there is none. */
  state(id: string): Json | undefined
}
/** Somebody by the key in the scene, by the story, or by ID. */
export const personIn = (game: GameView, name: string): Person | null => game.people.find((p) => p.key === name || p.character === name || p.id === name) ?? null

// ---- shows ----

export interface Tempo { /** Beats per minute. */ bpm: number; /** Where the first beat is, in seconds. */ first: number }
export interface TakeOptions {
  /** Where to begin, in seconds of the recording. */
  from?: number
  /** Once it gets to the second place, it goes on from the first one. */
  loop?: readonly [number, number]
  /** Without it, what the game says in `tempos`. */
  tempo?: Tempo
  /** 0 to 1, on top of what the player has set. */
  volume?: number
  /** Seconds to fade in, and out at the end. */
  fade?: number
}
/** Music that a show plays. The music of the scene waits meanwhile. */
export interface Take {
  /** Where in the recording it is, in seconds. */
  readonly time: number
  /** Beats since the first one, with fractions. It counts on through loops. Null without a tempo, negative before the first beat. */
  readonly beat: number | null
  /** False: there is no recording or no sound. The time goes on all the same. */
  readonly heard: boolean
  /** Goes on somewhere else, at once. */
  to(from: number, loop?: readonly [number, number]): void
  stop(): void
}
export interface ShowEvents {
  /** A fight begins, and nobody fights any more. */
  fight: { game: GameView }
  peace: { game: GameView }
  round: { round: number }
  turn: { who: Person | null }
  health: { who: Person; before: number }
  down: { who: Person }
  /** Something happens on the table: a strike, an arrow, a spell. */
  cue: Cue
  /** A beat of the music. `of`: 0 to 3 in its bar. */
  beat: { beat: number; bar: number; of: number }
  /** The program waits, such as an app in the background. Time and music of shows stand still by themselves. */
  pause: object
  resume: object
  /** Anything may have changed. */
  change: { game: GameView; before: GameView | null }
}
/** What a show has while it runs. Whatever it does here is undone when it ends. */
export interface ShowStage {
  /** The parameters, with the defaults filled in. */
  readonly with: Readonly<Record<string, ParamValue>>
  readonly game: GameView
  /** Somebody tries the show out while editing. Nobody fights, so begin with the interesting part. */
  readonly preview: boolean
  /** Seconds this show had run already when the picture had to be built anew, as after a lost graphics device. As a rule 0. */
  readonly ran: number
  /** What stands on the table, as the scene file says it: its size, walls, props and so on. Only for reading. */
  readonly scene: Readonly<Scene>
  /** When the show began. */
  readonly quality: Quality
  /** The player has asked the system for less motion. Flashes and shaking are nearly off already. */
  readonly calm: boolean
  /** It aborts when the show ends. For everything of your own that is not made here. */
  readonly signal: AbortSignal
  /** Your meshes. Squares as units: scene (x, y) is (x, z) here, and y points up. */
  readonly group: Group
  /** Before every picture. Gives back how to stop it. */
  every(step: (dt: number, now: number) => void): () => void
  wait(seconds: number): Promise<void>
  on<Name extends keyof ShowEvents>(event: Name, tell: (event: ShowEvents[Name]) => void): () => void
  /** Where somebody or something is at this moment: a creature, a spot or an object of the scene by its key. In squares, height in squares too. */
  place(name: string): { x: number; y: number; height: number } | null
  /** Only at the beginning: a new light later makes the picture stutter. Set its `intensity` and `position`. The quality limits how many shine. */
  light(color: string, reach?: number): PointLight
  /** The lights of the scene. 1 is as usual. */
  dim(level: number, seconds?: number): void
  /** The whole picture lights up once. */
  flash(color?: string, strength?: number, seconds?: number): void
  shake(strength?: number, seconds?: number): void
  /** Another look for the whole picture. Null: as before. */
  look(name: string | null): void
  /** Holds the camera until release(), or until the show ends. Without seconds it is a cut. */
  camera: { look(shot: Shot & { on?: string }, seconds?: number): Promise<void>; release(): void; /** Where it looks at this moment, whoever holds it. */ now(): Required<Shot> }
  /** A file in "code/files". Nothing happens if it is missing. */
  sound(file: string, options?: { volume?: number; rate?: number }): void
  /** For sounds that are worked out on the spot. Null: nobody can hear anything, or not yet. */
  readonly audio: { context: AudioContext; out: AudioNode } | null
  music: {
    take(track: string, options?: TakeOptions): Promise<Take>
    /** Beats of what plays right now, whoever plays it. */
    readonly beat: number | null
  }
  /** The show is over. It begins again only after it was not wanted for a while. */
  end(): void
}
export interface Show {
  name: string
  doc: string
  params?: Params
  /** Sets everything up. The show runs until it is not wanted any more, or until it calls end(). */
  run(stage: ShowStage): void | Promise<void>
}

// ---- panels ----

export type Clock = (step: (dt: number) => void) => () => void
export type PanelPlace = 'top' | 'left' | 'right' | 'bottom' | 'middle' | 'full'
export interface PanelProps {
  game: GameView
  /** Changes the game, with the effects a story has too. Says why not. */
  change(effects: Effect[]): string | null
  /** The clock of the program, before every picture. It stands still in a pause. Gives back how to stop it. */
  every: Clock
}
export interface Panel {
  name: string
  doc: string
  place: PanelPlace
  /** Without it: always. */
  during?: ShowMode
  show: ComponentType<PanelProps>
}

// ---- screens ----

/** The places in a game where a host looks for a screen. A game may leave out any of them, and add others that its own screens lead to. */
export const HOOK_POINTS = {
  title: 'When the program starts, and after a game is over',
  intro: 'After "new game", before the first scene',
  loading: 'While something is being loaded',
  pause: 'When the player stops for a moment',
  'game-over': 'When the party has lost',
  credits: 'At the end of the game',
} as const
/** What a screen can ask of its host. Ask `can` first: hosts differ, and more may come. */
export type ScreenAction = 'new-game' | 'continue' | 'load' | 'settings' | 'quit' | 'install' | 'update' | (string & {})
export interface ScreenPowers {
  readonly name: string
  can(action: ScreenAction): boolean
  do(action: ScreenAction): void
  /** To another screen. done() leads back here. */
  go(screen: string): void
  /** The clock of the program, before every picture. It stands still in a pause. Gives back how to stop it. */
  every: Clock
  /** This screen is over. The host decides what comes next, or the one before it shows again. */
  done(): void
}
export interface Screen {
  /** One of HOOK_POINTS, or a name of your own. */
  name: string
  doc: string
  /** A file in "scenes", without ".yaml", as background. */
  scene?: string
  /** Where the camera begins. */
  shot?: Shot
  shows?: readonly { show: string; with?: Readonly<Record<string, ParamValue>> }[]
  look?: string
  /** A track, a list, or "silence". Without it the music of the scene. */
  music?: string
  show?: ComponentType<{ screen: ScreenPowers }>
}

// ---- parts of the interface ----

/** Something that lies on somebody: a condition, a spell, a stance. */
export interface Effected { name: string; harms: boolean; /** The name of a symbol, and its color. */ glyph: string; color: string }
/** One of the player's own, for the pages of the book. */
export interface Hero extends Person {
  /** "Fighter 3, Rogue 1" */
  classes: string
  kin: string
  dead: boolean
  /** False: stays at home, or waits in the camp. */
  along: boolean
  effects: readonly Effected[]
}
/** What a page shows and what it can do, ready-made. Ours get exactly the same. A page that is not listed gets none of its own yet. */
export interface Pages {
  /** Who comes along, and the night. */
  camp: {
    data: {
      /** Those along first. `because`: why they cannot change places, or null. */
      people: readonly (Hero & { because: string | null })[]
      /** Why nobody can change places here and now, or null. */
      noSwap: string | null
      /** Why nobody can sleep here and now, or null. */
      noRest: string | null
      /** There is a camp to go to. */
      canVisit: boolean
      /** The party is in the camp and can go back. */
      visiting: boolean
    }
    orders: {
      /** Brings somebody along, or sends them home. */
      swap(id: string): void
      rest(): void
      /** To the camp, or back from it. */
      visit(on: boolean): void
    }
  }
}
type Unlisted = { data: Readonly<Record<string, never>>; orders: Readonly<Record<string, never>> }
export type PageOf<Id extends string> = Id extends keyof Pages ? Pages[Id] : Unlisted
export interface PartProps<Id extends string = string> {
  /** What this page shows. */
  data: PageOf<Id>['data']
  /** What this page can do. */
  orders: PageOf<Id>['orders']
  game: GameView
  /** Everybody who belongs to the player, those along first. */
  party: readonly Hero[]
  /** The ID of the hero who is selected. */
  selected: string
  select(id: string): void
  /** Opens another page of the book by its id. Null closes the book. False: not possible now. */
  open(page: string | null): boolean
  /** What the player has picked on this page, or null. It is forgotten when the page closes. */
  chosen: string | null
  choose(key: string | null): void
  change(effects: Effect[]): string | null
  every: Clock
}
/** Pages of the engine's book. A part with one of these names takes its place. */
export const PAGE_IDS = ['map', 'journal', 'hero', 'gear', 'skills', 'spells', 'bestiary', 'camp'] as const
/** What stands in the wheel of the menu, on the road and in a fight. */
export const WHEEL_IDS = ['map', 'journal', 'hero', 'gear', 'skills', 'camp', 'sneak', 'rounds', 'numbers', 'log', 'camera', 'score'] as const
export interface Part<Id extends string = string> {
  /** One of PAGE_IDS takes the place of our page: its pennant, its key and its buttons stay. Any other name is a page more. */
  id: Id
  doc: string
  /** The pennant. A page more needs one; a page in the place of ours can have another name and symbol with it. */
  page?: {
    name: string
    /** The name of a symbol. */
    glyph: string
    /** A page more stands behind this one. Without it: at the end. */
    after?: string
    /** Whether it can be opened now. Without it: always. */
    when?(game: GameView): boolean
    /** Takes the places of these in the wheel of the menu. All eight places are taken, so something has to go. */
    wheel?: readonly (typeof WHEEL_IDS)[number][]
  }
  /** Places on this page where lines can stand, such as "stars.person". Show them with <Lines>. */
  places?: readonly string[]
  show: ComponentType<PartProps<Id>>
  /** The engine puts this in: the part of a lower layer that this one covers. It shows if this one breaks. */
  below?: Part
}

// ---- lines ----

/** Places on pages of the engine where a game can add lines, and whom they are about. */
export const LINE_PLACES = {
  'hero.facts': 'On the page of a hero, below the numbers. About the hero',
  'gear.facts': 'On the page Gear, below the figure. About the hero',
  'camp.person': 'On the page Camp, below each face. About that person',
} as const
export interface LineScene {
  /** Whom the line is about: whoever the page shows, unless the line names somebody. */
  source: Person
  /** Whom it is about as well, if the line names somebody. */
  target: Person | null
  /** Whatever else stands under "with". */
  params: Readonly<Record<string, ParamValue>>
  game: GameView
}
/** A number, words, or a bar from 0 to 1. Null: there is no line. */
export type LineValue = number | string | { bar: number; text?: string } | null
export interface LineScript {
  name: string
  doc: string
  params?: Params
  /** Only looks. It runs whenever something may have changed, so it has to be quick. */
  value(ctx: LineScene): LineValue
}

// ---- all of it ----

export interface GameCode {
  assets?: Asset[]
  shows?: Show[]
  panels?: Panel[]
  looks?: PictureLook[]
  screens?: Screen[]
  /** Pages of the book: in the place of ours, or more of them. */
  parts?: Part<never>[]
  /** Scripts behind the lines in interface/lines.yaml. */
  lines?: LineScript[]
  /** Scripts that have a say in what enemies do. A scene names them in the "orders" of a fight. */
  fights?: FightScript[]
  /** Beats of recordings, by track. */
  tempos?: Record<string, Tempo>
  /** Styles for panels and screens. The colors of the interface are there as variables, such as var(--ui-panel). */
  css?: string
}
/** What the code of a game gets when it is loaded. */
export interface Engine {
  /** Counts up when something is added or changed here. */
  readonly version: number
  /** The bytes of a file in "code/files". */
  file(name: string): Promise<ArrayBuffer>
  has(name: string): boolean
}
export const ENGINE_VERSION = 1
export type CodeOfGame = (engine: Engine) => GameCode
/** The default export of "code/index.ts". */
export const defineCode = (make: CodeOfGame): CodeOfGame => make
export const defineShow = (show: Show): Show => show
export const definePanel = (panel: Panel): Panel => panel
export const defineLook = (look: PictureLook): PictureLook => look
export const defineScreen = (screen: Screen): Screen => screen
export const defineLine = (line: LineScript): LineScript => line
/** The id decides what the page is given. */
export const definePart = <const Id extends string>(part: Part<Id>): Part<never> => part as unknown as Part<never>
