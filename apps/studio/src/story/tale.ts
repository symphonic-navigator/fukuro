// One story that is being played: walking, talking, fighting, and the journal. Knows nothing about React and nothing about pixels.
import {
  SEQUENCE_OUTCOME, type SequenceSound, type SequenceVoice, type SequenceWalk, standIn, walkerOf, beginsAt, sameAround, INJURED, breakageOf, strongest, act, groupOf, activeParty, afterFight, bodyOf, canBePut, containerOf, lootState, pilesWith, searched, arrivals, beginFight, isBeside, campOf, characterOf, coats, endFight, facingTo, factionsOf, afterLastBlow, aroundFight, goalsOf, meaningId, meaningWords, placeShown, placesHow, readings, squaresOfPlace, squaresWith, itemsThatMatter, inReach, inTouch, isFoe, isHidden, leaveCamp, middleOf, nameOfObject, nearDanger, nightBetween, objectShown, partsNow, partsOfCheck, roster, sceneWorld, caughtUp, isElsewhere, namedWorld, passageOpen, passageShown, settlePlaces, sideOf, stanceOf, statesShown, staysHome, strideOf, swap, unawareOf, usesOf, wayAheadOf, visible, visitCamp, sneakingSquares, spotsFor, standings, creptThrows, whyNoRest, whyNoSwap, whyNoVisit, hasRaids, nightHere, raidTonight, type NightHere, feed, hungryAt, sleepThrough, supperOf, type Supper,
  type Coat, type Companion, type FightScript, type NightScript, type GoodsDeps, type Journey, type ScenePassage, type Reading, type Morning, type Opening, type Order, type Place, type Places, type RunDeps, type RunEvent, type Scene, type Sequence, type SceneObject, type StoryWorld, type Throw, type Use,
  changedClothes, wornByParty,
  belongsToParty, leftBehind, coins, dropItems, forSale, isForSale, keeping, load, lookedAt, markNew, moneyIn, stacksOf, type Stack, unsellable, seatOf, restsHere, movementKept, bearing, followed, guideTo, nextOf, NO_QUEST, playerMap, AT_PIN, dropPin, followPin, leavePin, pinAt, pinGoal, pinOf, setPin, questGoals, withParts, storeyAt, storeysOf, shapesOf, type ShapeNow, type Guide, type OtherScenes, type Pin, type PlayerMap, type QuestGoal,
  partsWithHelp, deedAim, deedProblem, doDeed, doStrike, findsOf, isBlow, isStrike, kit, tells, throwsOf, fallTogether, type Ability,
  eyeOf, gazes, RUN, foesInSight, isExplored, isUnder, runSettingsOf, settingsOf, standsInHarm, underSettings, bestDisarmer, bestPicker, type Picker, triedLock, triedTrap, guardOf, trapShown, trapSpot, type Disarmer, type LogLine, type RunSettings, type Peril, regroup, setOff,
  fileNotes, libraryOf, notesOf, readNote, isNeedless,
} from '@fukuro/crpg'
import type { ThingPicture } from '@fukuro/game'
import { COINS, pictureOfThing } from '../gui/things.ts'
import { Rises } from '../game/rises.ts'
import type { Line } from '../game/teller.ts'
import type { Message, MessageKind } from '../game/messages.ts'
import { groupWords, reachWords, sightWords, strikeWords, surprises, whyWords, type Began, type Meeting, type Why } from './meeting.ts'
import { listed } from './peril.ts'
import { spotWords, standingWords, type SpotWords, type StandingWords } from './sneaking.ts'
import { knownTo, toldOf, wayShown } from './shown.ts'
import { along, cutSquares, findWay, placeNear, rememberWay, WALKER, type Ground, type Location } from '@fukuro/world'
import type { ActorView, CarriedLight, Cue, Hit, Overlays, Point2, Pose } from '@fukuro/render'
import { bareId, change, removeItem, space, BAG, together, checkKind, execute, facesOf, itemsIn, look, progressOf, seededDice, type Total, type AnyCommand, type CommandOf, type Content, type GameEvent, type GameState, type Point, type Roll, leaningShown, leanOf, type Lean } from '@fukuro/rules'
import { answersOf, dialoguesWith, EVERYONE, OWN } from '@fukuro/story'
import type { CheckDef, CheckView, Effect, Foreseen, Game, HelpView, Json, JournalEntry, Move, OptionView, OutsideEvent, Question, Report, Verdict, Wanting, Step, Story, StoryEvent, Talk } from '@fukuro/story'
import { isPlain, type Hint } from '../game/commander.ts'
import { cuesFor } from '../game/cues.ts'
import { actorOf, actorsOf, healthOf, lightCarriedBy, remainsOf, SIDE_COLORS } from '../game/looks.ts'
import type { FindsWays } from '../game/minds.ts'
import { withArranged, type Session } from '../game/session.ts'
import { Readying } from './ready.ts'
import { Plan, Reach, Strike, type Way } from './strike.ts'
import { withKept } from '../game/preparing.ts'
import { groundsOf } from '../game/grounds.ts'
import { Showing, type Moving, type Saying, type SequenceCamera } from './showing.ts'
import { againProblem, type Teaches } from '../game/anew.ts'
import { Atlas, marksOf, type MapMark } from './atlas.ts'
import { Counter, firstInWords, goodsDepsOf, inWords, placeOf, type Beside } from './goods.ts'

/** How a fight begins: also with a spell, and with creatures that are no characters beside those that are. */
/** `best`: who would begin, once it has been asked. */
interface Plans { world: World; short: boolean; of: Map<string, Plan | null>; best?: { who: string; at: string } | null }
interface Beginning extends Opening { /** Who has noticed whom, if that is why. */ noticed?: { by: string; who: string }; also?: string[]; cast?: { what: Ability['shortcut']; name: string; command: AnyCommand }; /** Whom the player has told `first` to strike. */ blow?: string; /** With what, if they have chosen a skill for it. */ what?: Ability['shortcut'] }
/** The part of the stage a story needs; tests use a silent one. */
export interface TaleScreen {
  setActors(views: ActorView[]): void
  play(steps: Cue[][]): Promise<void>
  roll(throws: Throw[]): Promise<void>
  /** Shows throws that decide nothing, such as damage, and holds nothing up. */
  tell?(throws: Throw[]): void
  skip(): void
  /** Where everybody is at this moment. */
  pose(poses: Pose[]): void
  /** Doors, hatches and levers. */
  setStates(states: Readonly<Record<string, string>>): void
  /** For sequences. Without one they run unseen. */
  camera?(): SequenceCamera | null
  /** Somebody does a movement of the game once. Null if they cannot. Throws if there is no such movement. */
  gesture?(who: string, movement: string): Moving | null
  /** A sound of a sequence. */
  sound?(name: string, how: SequenceSound): void
}
export interface Said { id: number; /** The creature, if it is one. */ who: string | null; name: string; text: string; kind: 'said' | 'mine' | 'roll' | 'aside'; good?: boolean; /** What the hero has done, not said. */ deed?: true }
/** What was said, one entry for each time somebody takes the word. Every roll stands for itself. */
export function turnsOf(lines: readonly Said[]): [Said, ...Said[]][] {
  const turns: [Said, ...Said[]][] = []
  for (const line of lines) {
    const last = turns.at(-1)
    if (last && line.kind !== 'roll' && last[0].kind === line.kind && last[0].who === line.who && last[0].name === line.name) last.push(line)
    else turns.push([line])
  }
  return turns
}
/** Somebody who wants to talk. */
export interface Wish extends Wanting {
  /** The creature who wants to. */
  id: string
  /** Whether everybody it needs is with the party when it rests. */
  beside: boolean
}
/** The roll the player is deciding about. Nothing of it is in the game yet. `kept`: what has helped with a roll that went wrong, and still does. */
export interface Trial { option: string; roller: string | undefined; with: readonly string[]; kept: readonly string[]; failed: Failure | null; refused: string | null }
type Failure = Extract<Step<World>, { status: 'failed' }>['roll']
const helpedBy = (event: StoryEvent): string => { const names = event['helps']; return Array.isArray(names) && names.length > 0 ? ` With ${(names as string[]).join(', ')}.` : '' }
/** How a fight ends that the story goes on after by itself. */
type Ending = 'won' | 'fled' | 'parted'
/** What has happened, without plain words and refusals. */
export type News = Message
export type Aim =
  | { do: 'talk'; id: string; character: string }
  /** Without a character: somebody who is against the party anyway. */
  | { do: 'attack'; id: string; character: string | null }
  | { do: 'use'; object: SceneObject; uses: Use[] }
  | { do: 'open'; spot: Scene['spots'][number] }
  /** A spell that harms or needs a place goes there. `because`: why it can't. */
  | { do: 'cast'; hit: Hit; because: string | null }
  /** To another scene. */
  | { do: 'leave'; passage: ScenePassage }
  /** Somebody who has fallen, or things on the ground. */
  | { do: 'search'; pile: string }
  /** A camp, or somebody who stays at home there: the window with the party opens. */
  | { do: 'company'; name: string; to: Location }
  | { do: 'walk'; to: Location }
  /** A trap they know of. `by`: whoever of them is best at it, and can. */
  | { do: 'trap'; key: string; by: Disarmer; to: Location }
  /** The party is told to attack, and this is a chest. */
  | { do: 'smash'; object: SceneObject }
  /** Somebody of the party a deed is meant for. */
  | { do: 'aid'; id: string }
  | { do: 'nothing'; id: string; because: string }
/** For whoever reads what has happened. */
export function wordsOfAim(aim: Aim): string {
  switch (aim.do) {
    case 'use': case 'smash': return `${aim.do} ${aim.object.key}`
    case 'open': return `open ${aim.spot.key}`
    case 'leave': return `leave by ${aim.passage.key}`
    case 'search': return `search ${aim.pile}`
    case 'trap': return `disarm ${aim.key}`
    case 'company': return `camp ${aim.name}`
    case 'walk': return `walk to ${aim.to.x.toFixed(1)}, ${aim.to.y.toFixed(1)}`
    case 'cast': return aim.because === null ? 'cast' : `cast, but ${aim.because}`
    case 'nothing': return `nothing with ${aim.id}: ${aim.because}`
    default: return `${aim.do} ${aim.id}`
  }
}
type World = StoryWorld
/** Seconds a question has to be there before a press counts as its answer. */
const READING = 0.4
/** Is it the same goal once more? On the ground nobody hits the same spot twice. */
const sameAim = (a: Aim, b: Aim) => (a.do === 'walk' && b.do === 'walk' ? a.to.layer === b.to.layer && Math.hypot(a.to.x - b.to.x, a.to.y - b.to.y) < 1 : a.do === 'trap' && b.do === 'trap' ? a.key === b.key : JSON.stringify(a) === JSON.stringify(b))
/** What a natural 1 and a natural 20 mean for the die: only where the author gave them an outcome of their own they are more than numbers. */
const extremes = (check: CheckDef | undefined): Pick<Roll, 'one' | 'twenty' | 'threat'> => {
  const twenty = check?.['critical-success'] !== undefined
  return { one: check?.['critical-failure'] !== undefined, twenty, ...(twenty ? { threat: 20 } : {}) }
}
/** Beats of the clock in one second, at ordinary speed. */
const BEATS = 10
/** Squares per second, for whoever walks or runs in a sequence. */
const [STROLLING, RUNNING] = [2, 4.6]
interface Stroll { x: number; y: number; height: number; facing: number; pace: number }
/** Of the way between the usual pace and the one of the player: how much of it one beat takes, up and down. And beats without danger before anybody hurries again. */
const [RISE, BRAKE, CALM] = [0.125, 0.34, 10]
/** From this many squares on, looking for a way takes long enough to be seen. */
const FAR = 12
/** Somebody this many squares away from the one who leads is not beside them. */
const FAR_OFF = 6
const USE_WORDS: Record<Use, string> = { open: 'Open', close: 'Close', unlock: 'Unlock', put: 'Use what belongs here', pick: 'Pick the lock', smash: 'Smash it open', pull: 'Pull', look: 'Look inside', jump: 'Jump down' }
/** What a use of a thing is called. */
export const useWords = (object: SceneObject, use: Use): string => (use === 'put' ? object['with-item']?.words : undefined) ?? USE_WORDS[use]
/** With the right item in the bag nobody is asked: it is used at once. */
const AT_ONCE: readonly (Use | undefined)[] = ['unlock', 'put']
export interface TaleOptions {
  story: Story<World>
  scene: Scene
  /** Entry of the scene → creature. */
  ids: Record<string, string>
  ground: Ground
  content: Content
  session: Session
  screen: TaleScreen
  /** New lines of a conversation, to be read aloud; none when it is over. `after`: whoever is speaking may finish first. */
  tell?: (lines: Line[], after?: boolean) => void
  /** The answer that the player has picked, to be read aloud. Says whether it can be heard. */
  answer?: (line: Line) => boolean
  /** Remarks in passing, to be shown over the head of whoever makes them and read aloud. None: be quiet, something else begins. Then it gives back what nobody has heard. */
  bark?: (lines: Line[]) => Line[] | void
  /** The player is busy with a page of the book. What they change there is spoken of once it is closed. */
  reading?: () => boolean
  /** A page or a wheel is open: nobody walks, nobody notices anybody, and nothing begins by itself until it is closed. */
  holds?: () => boolean
  /** Whom the player has selected. */
  leader: () => string | null
  changed: () => void
  /** How fast everything goes. */
  speed?: () => number
  /** How much faster than usual the party walks while no enemy is in sight, 1 to 3. */
  haste?: () => number
  /** How long a won fight stays on the screen before the story goes on by itself, in milliseconds. Without it somebody calls goOn(). */
  linger?: number
  /** What the player reads when a fight is over. Null: nothing. */
  ending?: (outcome: Ending, rounds: number) => { title: string; sub: string } | null
  /** Shows it. Without `cheers` a conversation that follows at once has it instead. */
  ended?: (outcome: Ending, words: { title: string; sub: string }) => void
  /** Whether the words about a won fight still stand there, or the player looks back at it. What the enemies have left waits for them, and so does whoever wants to talk. */
  cheers?: () => boolean
  /** A fight is over. True: the player sees it again first, and `cheers` is true as long as they do. */
  looksBack?: (outcome: Ending | 'lost') => boolean
  /** Looks for long ways somewhere else, so that the picture doesn't wait. Without it they are found here. */
  ways?: FindsWays
  /** Whether time stops when enemies come in sight. The game has to want it too. */
  stops?: () => boolean
  /** Shows how a fight begins: from where, and why. The first one acts when it resolves; null: at once. */
  opens?: (why: Why, at: Point2) => Promise<void> | null
  /** What a game calls a fight of which nobody knows why it begins. */
  begins?: () => string
  /** For new dice after a lost fight. */
  random?: () => number
  saved?: SavedTale | undefined
  /** The name of the file of this scene. Without one the party cannot leave it. */
  place?: string | null
  /** The scene has been changed since the game was saved: who is new in it comes too. */
  renewed?: boolean
  /** The game goes on here after the party came from another scene. */
  arrived?: { game: Game<World>; from: string | null; /** Remarks that still waited in the place before. */ unsaid?: Line[] } | undefined
  /** Takes the party to another scene. This tale is over then, and another one goes on. Says why it cannot be done, or null. */
  travel?: (journey: Journey) => Promise<string | null>
  /** The party falls asleep. It resolves when the picture is dark; then it is morning, and the picture comes back by itself. Without it the morning is there at once. */
  dream?: () => Promise<void>
  /** Somebody learns everything anew, on a screen of their own. Gives the order for the rules, or null if they leave. Without it nobody can. */
  again?: (who: string, teaches: Teaches) => Promise<CommandOf<'retrain'> | null>
  /** Somebody speaks in a sequence, at a place or over their head. Without it nobody does. */
  says?: (lines: Line[], at: Point2 | null) => Saying
  /** What the story can show, by the name it starts it with. */
  sequences?: Readonly<Record<string, Sequence>>
  /** The other scenes of the game, for quests that go on there. */
  others?: OtherScenes
  /** Scripts of the game that have a say in what enemies do. */
  scripts?: readonly FightScript[]
  /** Those that say who comes at night. */
  nights?: readonly NightScript[]
}
/** Where the quest goes on that the player follows. An arrow, a needle or a line of words can be made of it; how it looks is not said here. */
export interface Pointer {
  goal: QuestGoal
  /** Who is shown the way, and where they are in the picture. */
  who: string
  from: Point2
  /** The way on from here, one square long. Along the real way, around houses and over bridges. */
  toward: [number, number]
  /** Squares left to walk. */
  left: number
}
const onward = (way: Guide['way'], from: { x: number; y: number }) => { const { toward, left } = bearing(way, from); return { toward, left } }
/** Seconds after which the way is looked at again, and squares one may stray from it. */
const [LOOK_AGAIN, STRAYED] = [1, 1.5]
/** Seconds after which the small map may be worked out anew. */
const NEAR_AGAIN = 1
/** The floor the party is on, and what stands on it. */
export interface Around { map: PlayerMap; marks: MapMark[] }
export interface SavedTale { story: string; fighting: boolean; calm: { story: string } | null; /** How the fight that goes on began, for another try. Older saves do not know. */ entry?: { story: string; against: string[]; opening: Beginning }; /** Corners of squares, in saves from before people stood on places of their own. */ places?: Record<string, { x: number; y: number }> }
export function readSavedTale(raw: unknown): SavedTale | undefined {
  const it = raw as Partial<SavedTale> | null | undefined
  return it && typeof it.story === 'string' ? { story: it.story, fighting: it.fighting === true, calm: it.calm ?? null, ...(typeof it.entry?.story === 'string' ? { entry: { story: it.entry.story, against: it.entry.against ?? [], opening: it.entry.opening ?? {} } } : {}), ...(it.places ? { places: it.places } : {}) } : undefined
}

/** Who can act before anybody else does. */
const soonest = (state: GameState, content: Content): string[] => look(state, content, (w) => together(w))

const NOT_NOW = 'Not while something else happens.'

/** A conversation can turn into a fight. Before it is clear that it does not, nobody takes up a remark again. In seconds. */
const SETTLES = 0.5
export class Tale {
  readonly story: Story<World>
  readonly scene: Scene
  readonly session: Session
  readonly deps: RunDeps
  #game!: Game<World>
  /** The last commit of the story. */
  get game(): Game<World> { return this.#game }
  /** Whatever is a note goes from the bag into the library, however it has come there. Whatever else comes into the bag is new. */
  set game(next: Game<World>) {
    const game = this.#filed(next, this.scene.name)
    const world = this.#game ? markNew(this.#game.world, game.world) : game.world
    this.#game = world === game.world ? game : { ...game, world }
  }
  /** A game from before. What the player has looked at since stays looked at, and nothing in it is new only because it was gone for a while. */
  #goBack(game: Game<World>): void {
    const { fresh } = this.#game.world
    this.#game = { ...game, world: { ...game.world, fresh: game.world.fresh.filter((id) => fresh.includes(id)) } }
  }
  /** The player looks at something in the bag, by its ID or its place in a window: it is not new any more, and nor is what lies on the same pile. */
  lookAt(key: string): void {
    const { world } = this.game
    if (world.fresh.length === 0) return
    const at = placeOf(key)
    const items = at ? (at.side === 'bag' ? this.goods?.line('bag', at.id)?.items : undefined) : stacksOf(this.goodsDeps, itemsIn(world.game, BAG), keeping(world.game)).find((s) => s.items.includes(key))?.items
    const seen = lookedAt(world, items ?? [])
    if (seen !== world) this.#game = { ...this.game, world: seen }
  }
  /** `place`: where the party has found it. Null: in a save from before there were notes. */
  #filed(game: Game<World>, place: string | null): Game<World> {
    if (game.world.game.items === this.#known) return game
    const world = fileNotes(game.world, this.#o.content, place)
    this.#known = world.game.items
    return world === game.world ? game : { ...game, world }
  }
  /** The things of the game when they were last looked through for notes. */
  #known: GameState['items'] | null = null
  talk: Talk<World> | null = null
  /** The rules want to know something before they roll. */
  /** A question. With "go" it is about a step that the party has not taken yet, and nobody talks. */
  asking: { talk: Talk<World>; question: Question } | { talk: null; question: Question; go(yes: boolean, choice: string): void | Promise<void> } | null = null
  /** The thing this conversation is about, if it is one. */
  thing: { x: number; y: number } | null = null
  /** What was said in this conversation. */
  lines: Said[] = []
  /** What somebody has said in passing. It waits until nobody talks any more. */
  #remarks: Line[] = []
  /** Remarks that a conversation has cut off. They come once the party walks again, from whoever is still there. A fight or another scene makes them stale. */
  #cutOff: Line[] = []
  /** For how long the party has been free to walk since then, in seconds. */
  #freeFor = 0
  get news(): News[] { return this.session.messages.all.filter((it) => !it.going && it.kind !== 'note' && it.kind !== 'bad' && it.kind !== 'warn') }
  hit: Hit | null = null
  /** The next click attacks. */
  armed = false
  /** A hero is about to do something for somebody of the party: whom it can be meant for, and who is chosen already. */
  deed: { who: string; ability: Ability; whom: { id: string; problem: string | null }[]; count: number; chosen: string[] } | null = null
  /** A hero aims something that harms or needs a place, as in a fight. */
  strike: Strike | null = null
  journalOpen = false
  /** Shows the next piece of a conversation, while more was said than fits. Null: everything is in sight. */
  readOn: (() => void) | null = null
  /** The window with the bag, a chest or a shop. */
  goods: Counter | null = null
  /** Who has just got a level, until the player has heard of it. */
  readonly rises = new Rises()
  /** The map, while it is open. */
  map: Atlas | null = null
  /** The window in which one rests and says who comes along. */
  company = false
  /** Preparations: the card, doing it, and taking it back. */
  readonly ready: Readying
  /** The night that is just over, until somebody gets up. */
  night: Morning[] | null = null
  /** That night was cut short after so many hours, and a fight begins when they get up. Null: they have slept until the morning. */
  raid: { hours: number } | null = null
  fighting = false
  /** How the fight ended, until somebody has taken note of it. */
  outcome: 'won' | 'lost' | 'fled' | 'parted' | null = null
  /** Dice fall: nobody can choose right now. */
  busy = false
  complaint: string | null = null
  /** What has just been done, in words, until somebody has read it. */
  said: string | null = null
  /** They are on their way to another scene. */
  leaving = false
  /** What can be done with the thing one stands at, if it is more than one. */
  offer: { object: SceneObject; uses: Use[] } | null = null
  /** There is no way around something bad: they stand before it until the player says so. `aim`: where they were sent; null while the stick leads. `for`: seconds it has been there. */
  hurdle: { who: string; led: string | null; perils: Peril[]; aim: Aim | null; for: number; /** They have only just noticed it, and stand where they were. */ found?: true } | null = null
  /** What the player has turned to, for the second press. */
  #turned: Aim | null = null
  /** The player has said yes: this way, or as long as the stick leads. `in`: the leader has been in it by now. */
  #braves: { in: boolean; stick?: true } | null = null
  #o: TaleOptions
  #count = 0
  /** Entries of the log whose dice have fallen. */
  #seen = 0
  /** Whoever waits for somebody to arrive. */
  #journey: { who: string; done(arrived: boolean): void } | null = null
  #steering: [number, number] | null = null
  /** How often somebody has been told to go somewhere, or to do something else instead. */
  #walks = 0
  /** Beats that have not been played yet, and where everybody was before the last one. */
  #spare = 0
  /** How much of the haste the player likes the party has right now, 0 to 1. */
  #hurry = 0
  #wary = 0
  #before: Places = {}
  #shown: string[] = []
  #closed = false
  /** Seconds until the story goes on after a fight. */
  #lingering: number | null = null
  /** What the beaten have left, until it opens by itself. */
  #spoils: string[] | null = null
  /** The sequence that runs, and the game as it was before it. */
  #showing: { run: Showing; before: Game<World> } | null = null
  /** Whom a sequence lets walk, and where they are in the picture. The game knows nothing of it. */
  #strolls: ReadonlyMap<string, Stroll> | null = null
  /** Whom a sequence keeps out of the picture. */
  #unseen: ReadonlySet<string> = new Set()
  get #seenPeople(): string[] { return this.#unseen.size === 0 ? this.people : this.people.filter((id) => !this.#unseen.has(id)) }
  /** Before what led to this fight. */
  #calm: Game<World> | null = null
  /** How the next fight begins, and how this one did: for another try. */
  #opening: Beginning = {}
  #entry: { game: Game<World>; against: string[]; opening: Beginning } | null = null
  #watched: { at: number; world: World; squares: ReturnType<typeof sneakingSquares> } | null = null
  /** Who shall roll, where the player has said so. */
  #hands = new Map<string, string>()
  /** The experience of everybody when it was last looked at. */
  #earned: { state: GameState; of: Record<string, { experience: number; ready: number }> } | null = null
  #open: { game: Game<World>; keys: Set<string> } | null = null

  constructor(options: TaleOptions) {
    // Whatever changes the game is looked through for experience, so nobody who gives some has to say so.
    this.#o = { ...options, changed: () => { this.#counted(); options.changed() } }
    const { story, scene, ids, session, saved, arrived, ground, content, place = null } = options
    this.story = story
    this.#answers = new Map(answersOf(story.content).map(({ id, text }) => [id, text]))
    this.scene = scene
    this.session = session
    const load = (text: string) => {
      const loaded = story.load(text).game
      const game = { ...loaded, world: fileNotes(loaded.world, content, null) }
      const old = Object.entries(saved?.places ?? {}).filter(([id]) => !game.world.places[id] && game.world.game.creatures[id])
      const places = Object.fromEntries(old.map(([id, { x, y }]) => { const half = sideOf(game.world.game, content, id) / 2; return [id, { x: x + half, y: y + half, layer: 0, height: 0, facing: 0 }] }))
      const world = settlePlaces(namedWorld({ ...game.world, ids: { ...ids, ...game.world.ids }, places: { ...game.world.places, ...places } }, place), this.deps)
      return { ...game, world: options.renewed ? caughtUp(world, this.deps, game.story.fates) : world }
    }
    const matter = itemsThatMatter(story)
    this.deps = { scene, ground, content, factions: factionsOf(story), settings: runSettingsOf(story.content.settings), matters: (item) => matter.has(item) || !story.mayLose(this.game, item), ...(options.scripts ? { scripts: options.scripts } : {}), ...(options.nights ? { nights: options.nights } : {}) }
    const tale = this
    this.ready = new Readying({
      deps: this.deps, get game() { return tale.game }, get roaming() { return tale.roaming }, halt: () => this.#halt(), say: (text) => this.#mention(text), changed: () => this.#o.changed(), goOn: () => void this.#go(),
      put: (world, events) => { this.game = { ...this.game, world }; this.session.put(world.game, events) }, play: (steps) => this.#playOut(steps),
    })
    session.around = (state) => this.#around(state)
    session.live = () => (this.fighting ? { world: this.game.world, deps: this.deps } : null)
    if (saved) {
      this.game = load(saved.story)
      this.fighting = saved.fighting && session.real.state.encounter !== null
      if (saved.calm) this.#calm = load(saved.calm.story)
      if (this.fighting && saved.entry) this.#entry = { ...saved.entry, game: load(saved.entry.story) }
    } else if (arrived) {
      this.game = arrived.game
      this.#remarks = (arrived.unsaid ?? []).filter(({ who }) => this.isHere(who))
    }
    else this.game = story.start(namedWorld(sceneWorld(this.deps, { state: session.real.state, ids }), place), { seed: Math.floor((options.random ?? Math.random)() * 1e9) }).game
    this.game = { ...this.game, world: { ...this.game.world, begins: beginsAt(scene, content) } }
    // The state of a saved fight knows nothing of the story.
    if (this.fighting) session.adopt(sameAround(session.real.state, this.game.world.game))
    // Saved during a fight, but as it was before: then the fight has not begun.
    else if (saved && session.real.state.encounter) session.adopt(this.game.world.game)
    Object.assign(session.ids, this.game.world.ids)
    this.#told = this.#seen = this.game.story.log.at(-1)?.n ?? 0
    this.#leant = this.#leanings()
    this.#along = this.#company()
  }
  /** What the last answer of a conversation has moved. The window shows it, so nobody tells it again. */
  moved: Move[] = []
  /** Creature, or everyone → the face the conversation asks for. */
  #moods: Record<string, string> = {}
  /** Up to here in the log it has been told. */
  #told = 0
  #movesOf(game: Game<World>): Move[] {
    const all = this.story.moves(game, this.#told).filter((it) => wayShown(this.story, it.state, 'after-answer') !== null)
    // A commit in the middle of a conversation is older than what the last answer has shown.
    this.#told = Math.max(this.#told, game.story.log.at(-1)?.n ?? 0)
    return all
  }
  readonly #foreseen = new WeakMap<Talk<World>, Record<string, Foreseen[]>>()
  /** Who would mind which answer, as far as the player can know. */
  foreseen(talk: Talk<World>): Record<string, Foreseen[]> {
    const known = this.#foreseen.get(talk) ?? this.story.foreseen(talk)
    this.#foreseen.set(talk, known)
    return known
  }
  /** How everybody in the party leans, as it was last told. */
  #leant: Record<string, Record<string, Lean>>
  /** Who belonged to the party when the player was last told something. */
  #along: ReadonlySet<string>
  #leanings(): Record<string, Record<string, Lean>> {
    const { party, creatures } = this.game.world.game
    return Object.fromEntries(party.flatMap(({ creature }) => (creatures[creature] ? [[creature, Object.fromEntries(this.#o.content.leanings.map((l) => [l.id, leanOf(creatures[creature]!, l)]))]] : [])))
  }
  /** Shows everybody, and goes on with what the story is in the middle of. */
  async start(): Promise<void> {
    this.#o.screen.setStates(statesShown(this.now.world, this.scene))
    if (this.fighting) {
      this.#o.changed()
      // Saved after the last blow, but before the story went on.
      return this.follow()
    }
    this.session.put(this.game.world.game)
    this.#show(true)
    this.#o.changed()
    const { arrived } = this.#o
    if (arrived) return this.#report([{ type: 'travelled', to: this.game.world.scene ?? '', ...(arrived.from === null ? {} : { from: arrived.from }) }])
    // A scene that is one fight begins with it. After a save it is over already.
    const foes = this.scene.begins === 'fight' && !this.#o.saved && this.scene.story === undefined ? this.people.filter((id) => isFoe(this.game.world, this.deps, id)) : []
    if (foes.length > 0 && this.leader) {
      this.#calm = this.game
      return this.#fight(foes)
    }
    await this.#go()
  }
  /** Brings the game under other settings: those of another level. Whatever happens right now comes to its end first. */
  settle(settings: RunSettings): void {
    this.deps.settings = settings
    if (this.#closed || this.talk || this.asking || this.busy || this.showing) return
    if (this.fighting) {
      const { state, busy, question } = this.session.real
      if (!busy && !question && !state.pending && !isUnder(state, settings)) this.session.adopt(underSettings(state, settings, this.#o.content))
    } else if (this.roaming && !isUnder(this.game.world.game, settings)) {
      this.game = { ...this.game, world: { ...this.game.world, game: underSettings(this.game.world.game, settings, this.#o.content) } }
      this.session.put(this.game.world.game)
      this.#show(true)
    }
  }
  /** Remarks that nobody has begun with yet. */
  get unsaid(): Line[] { return [...this.#remarks] }
  /** Whether somebody can still say something here. The narrator always can. */
  isHere(who: string | null): boolean { return who === null || (this.game.world.game.creatures[who] !== undefined && !this.isAway(who)) }
  /** `moving`: the party goes on to another scene, and whoever makes a remark finishes it on the way. */
  close(moving = false): void {
    this.#closed = true
    this.#showing?.run.close()
    if (!moving) this.#o.bark?.([])
    this.#o.tell?.([])
    this.#arrive(false)
  }

  // ---- who is where ----

  /** The story as it stands on the screen: within a conversation the working copy counts. */
  get now(): Game<World> { return this.talk?.draft ?? this.game }
  /** How the things of the place look by now: whether a door is open. */
  get parts(): Record<string, string> { return partsNow(this.scene, (state) => this.story.value(this.now, state)) }
  get places(): Places { return this.now.world.places }
  /** Changes the world of whatever counts right now. */
  #change(change: (world: World) => World): void {
    const { talk } = this
    // After a roll that went wrong, the next one goes on from what it has left behind.
    const tried = talk?.tried && { ...talk.tried, outcome: { ...talk.tried.outcome, world: change(talk.tried.outcome.world) } }
    if (talk) this.talk = { ...talk, ...(tried ? { tried } : {}), draft: { ...talk.draft, world: change(talk.draft.world) } }
    this.game = { ...this.game, world: change(this.game.world) }
  }
  /** The story has the camera. The player can only skip. */
  get showing(): boolean { return this.#showing !== null }
  /** People walk around, and nobody talks or fights. */
  get roaming(): boolean { return !this.showing && !this.fighting && !this.talk && !this.asking && !this.busy && !this.goods && !this.#spoils && !this.map && !this.company && !this.ready.open && !this.night && !this.leaving && !this.meeting }
  /** The squares nobody looks through, for the camera. */
  get walls(): ReadonlySet<string> { return new Set(cutSquares(this.deps.ground, { objects: this.now.world.objects }).map.walls) }
  get walking(): boolean { return this.#journey !== null }
  #read<T>(read: Parameters<typeof look<T>>[2]): T { return look(this.now.world.game, this.#o.content, read) }
  get people(): string[] { return visible(this.now.world, this.now.story.fates).filter((id) => this.places[id] && !isHidden(this.now.world, this.deps, id)) }
  /** Who of the party is up. Asked in every picture, while the game changes ten times a second at most. */
  #active(): string[] {
    const { world } = this.now
    const { game, left } = world
    if (this.#up?.of !== game || this.#up.left !== left) this.#up = { of: game, left, ids: this.#read((w) => game.party.filter((m) => m.as !== 'reserve' && w.isUp(m.creature) && !isElsewhere(world, m.creature)).map((m) => m.creature)) }
    return this.#up.ids
  }
  #up: { of: World['game']; left: World['left']; ids: string[] } | null = null
  /** Who walks in front. */
  get leader(): string | null {
    const active = this.#active()
    const wanted = this.#o.leader()
    return wanted !== null && active.includes(wanted) ? wanted : (active[0] ?? null)
  }
  /** Who does the talking: whoever goes first, or always the main character if the game wants it so. If they cannot, somebody has to. */
  get talker(): string | null {
    const { leader } = this
    if (this.story.content.settings['who-talks'] !== 'main') return leader
    const main = this.creatureOf(this.story.host.party(this.now.world).main)
    return main !== null && this.#active().includes(main) ? main : leader
  }
  /** Whom one sees in the place of somebody who talks: with the party split up they may be far off, and then it is whoever has gone there. */
  inFront(speaker: string | null): string | null {
    const [at, there] = [speaker, this.leader].map((id) => this.places[id ?? ''])
    return at && there && Math.hypot(at.x - there.x, at.y - there.y) > FAR_OFF ? this.leader : speaker
  }
  /** Why nobody can begin a conversation: the one who does the talking waits in another scene. */
  #nobodyTalks(): string | null {
    if (this.story.content.settings['who-talks'] !== 'main') return null
    const { world } = this.game
    const main = world.game.party.find((m) => !world.game.creatures[m.creature]?.dead)
    return main && main.as !== 'reserve' && isElsewhere(world, main.creature) ? `${this.nameOf(main.creature)} does the talking, and is not here` : null
  }
  nameOf(id: string): string { return this.now.world.game.creatures[id]?.name ?? id }
  creatureOf(character: string): string | null {
    const { creatures, game } = this.now.world
    return creatures[character] ?? (game.creatures[character] ? character : null)
  }
  #views(ids: string[]): ActorView[] {
    return this.#read((w) => ids.map((id) => {
      const view = { ...actorOf(w, id, { x: 0, y: 0 }), facing: this.places[id]!.facing, ...this.#seat(id) }
      if (view.posture === 'standing' && restsHere(this.now.world, this.scene, id)) view.posture = 'sitting'
      const stays = this.fighting && this.session.real.state.encounter?.positions[id] ? null : movementKept(this.now.world, id)
      if (view.posture === 'standing' && stays) view.stays = stays
      const { x, y, height } = this.places[id]!
      Object.assign(view, remainsOf(w, id, [`${Math.floor(x)},${Math.floor(y)}`]))
      view.at = { x: x - view.space / 2, y: y - view.space / 2, height }
      // Bars over everybody's head belong to fights. Between them only wounds count.
      const { health: _, ...calm } = view
      const stance = this.fighting ? null : stanceOf(this.now.world, this.deps, id)
      if (stance !== null && !this.now.world.game.party.some((m) => m.creature === id)) calm.color = view.color = stance === 'ally' ? SIDE_COLORS.friends : stance === 'neutral' ? SIDE_COLORS.bystanders : SIDE_COLORS.monsters
      return (stance === 'neutral' || view.health === 1) ? calm : view
    }))
  }
  /** Those who only watch a fight. */
  watchers(): ActorView[] {
    if (!this.fighting) return []
    const fighters = this.session.real.state.encounter?.positions ?? {}
    return this.#views(this.people.filter((id) => !fighters[id]))
  }
  /** The screen has been made anew and knows nobody. */
  redraw(): void {
    this.#o.screen.setStates(statesShown(this.now.world, this.scene))
    if (this.fighting) this.session.redraw()
    else this.#o.screen.setActors(this.#views(this.#seenPeople))
  }
  /** Gives places to those who came, and lets the others go. */
  #show(atOnce = false): void {
    const { screen } = this.#o
    this.#change((world) => arrivals(world, this.deps, world.ids))
    screen.setStates(statesShown(this.now.world, this.scene))
    const now = this.#seenPeople
    const [came, left] = [now.filter((id) => !this.#shown.includes(id)), this.#shown.filter((id) => !now.includes(id))]
    this.#shown = now
    this.#before = this.places
    if (atOnce || came.length + left.length === 0) return screen.setActors(this.#views(now))
    screen.setActors(this.#views([...now.filter((id) => !came.includes(id)), ...left.filter((id) => this.places[id])]))
    const step: Cue[] = [...left.map((who): Cue => ({ type: 'vanish', who })), ...this.#views(came).map((actor): Cue => ({ type: 'appear', actor }))]
    void screen.play([step])
  }

  // ---- pointing ----

  middleOf(id: string): Point2 | null {
    const at = this.places[id]
    return at && this.now.world.game.creatures[id] ? { x: at.x, y: at.y, height: at.height } : null
  }
  /** What stands on a place on the ground. Whoever is on their feet comes before the fallen. */
  hitAt(point: Point2): Hit {
    const [width, height] = this.scene.size
    const far = (id: string) => { const m = this.middleOf(id)!; return Math.hypot(m.x - point.x, m.y - point.y) }
    const there = this.people.filter((id) => far(id) <= sideOf(this.now.world.game, this.#o.content, id) * 0.55 && Math.abs(this.places[id]!.height - (point.height ?? 0)) < 4)
    const up = this.#read((w) => there.sort((a, b) => Number(w.isUp(b)) - Number(w.isUp(a)) || far(a) - far(b)))
    const [x, y] = [Math.floor(point.x), Math.floor(point.y)]
    return { point, square: x >= 0 && y >= 0 && x < width && y < height ? { x, y } : null, actor: up[0] ?? null, thing: null }
  }
  /** Places that mean something right now. */
  get spots(): Scene['spots'] {
    const { game } = this
    if (this.#open?.game !== game) this.#open = { game, keys: new Set(this.scene.spots.filter((s) => this.#usable(s.opens)).map((s) => s.key)) }
    const { keys } = this.#open
    return this.scene.spots.filter((s) => keys.has(s.key))
  }
  #usable(opens: string): boolean {
    if (opens.startsWith('dialogue.')) return this.story.talk(this.game, { with: opens }).status !== 'rejected'
    const place = this.story.content.find('place', opens)
    return place !== undefined && this.story.preflight(this.game, { on: 'enter', with: opens }).verdict !== 'forbid'
  }
  spotMiddle({ at, height = 0 }: Scene['spots'][number]): Point2 { return { x: Math.floor(at[0]) + 0.5, y: Math.floor(at[1]) + 0.5, height } }
  objectMiddle(object: SceneObject): Point2 { const { at, height } = middleOf(object); return { x: at[0], y: at[1], height } }
  /** The thing one points at: by its picture, or close to it. */
  #objectAt({ thing, point }: Hit): SceneObject | null {
    const shown = (o: SceneObject) => objectShown(o, this.game.world)
    if (thing?.kind === 'object') { const it = this.scene.objects[thing.index]; return it && shown(it) ? it : null }
    if (!point) return null
    const near = this.scene.objects.filter(shown).map((o) => { const m = this.objectMiddle(o); return { o, far: Math.hypot(m.x - point.x, m.y - point.y) + Math.abs(m.height! - (point.height ?? 0)) / 3 } }).filter(({ far }) => far < 0.7)
    return near.sort((a, b) => a.far - b.far)[0]?.o ?? null
  }
  /** What a click there would do. */
  aim(hit: Hit | null): Aim | null {
    return hit && this.roaming ? this.#aimAt(hit) : null
  }
  #aimAt(hit: Hit): Aim | null {
    const { actor, point } = hit
    if (this.strike && !this.strike.blow) {
      const intent = this.strike.commander.intent(hit)
      return intent && { do: 'cast', hit, because: 'problem' in intent ? intent.problem : null }
    }
    if (this.deed) {
      if (!actor) return null
      const one = this.deed.whom.find((o) => o.id === actor)
      const because = one ? one.problem ?? (this.deed.chosen.includes(actor) ? 'already chosen' : null) : 'not one of the party'
      return because === null ? { do: 'aid', id: actor } : { do: 'nothing', id: actor, because }
    }
    const { ground } = this.deps
    const to = point && ground.locate(point.x, point.y, point.height ?? 0)
    const { game } = this.game.world
    if (actor && staysHome(game, actor)) {
      const id = game.party.some((m) => m.creature === actor) ? actor : game.creatures[actor]!.link!.to
      const character = characterOf(this.game.world, id)
      const talks = character !== id && this.story.talk(this.game, { with: character }).status !== 'rejected'
      return talks ? { do: 'talk', id, character } : { do: 'company', name: this.nameOf(id), to: this.places[id] ?? this.places[actor]! }
    }
    const wish = actor && !this.armed ? this.wishOf(actor) : null
    if (wish) return { do: 'talk', id: wish.id, character: wish.who }
    // Whoever comes along is talked to only if there is something to say.
    if (actor && !this.armed && this.hasSign(actor) && game.party.some((m) => m.creature === actor)) return { do: 'talk', id: actor, character: characterOf(this.game.world, actor) }
    const party = game.party.map((m) => m.creature)
    if (actor && !party.includes(actor) && this.game.world.game.creatures[actor]) {
      const link = this.game.world.game.creatures[actor].link?.to
      // Whoever belongs to somebody leaves the talking to them.
      const id = link && !party.includes(link) ? link : actor
      const character = characterOf(this.game.world, id)
      if (party.includes(link ?? '')) return to ? { do: 'walk', to } : null
      const fate = this.game.story.fates[character]?.is
      const pile = bodyOf(actor)
      if (this.game.world.piles[pile]) {
        const state = lootState(this.game.world, pile)
        // Nothing left to fetch: one walks over it like anywhere else.
        return state === 'full' ? { do: 'search', pile } : to && !this.armed ? { do: 'walk', to } : { do: 'nothing', id: actor, because: state }
      }
      if (fate) return to && !this.armed ? { do: 'walk', to } : { do: 'nothing', id: actor, because: fate === 'dead' ? 'dead' : fate }
      const known = character !== id
      if (!known && this.game.world.game.creatures[id]!.dead) return to ? { do: 'walk', to } : null
      const refusal = this.strike ? this.strike.commander.refusal(id) ?? (known ? null : this.#tooFar(this.strike.who, this.strike.ability, id)) : null
      if (refusal !== null) return { do: 'nothing', id, because: refusal }
      if (!known && (this.armed || isFoe(this.game.world, this.deps, id))) return { do: 'attack', id, character: null }
      if (this.armed) return { do: 'attack', id, character }
      if (!known) return { do: 'nothing', id: actor, because: 'has nothing to say' }
      // Somebody who only has remarks, like a voice behind a window, is no one to talk to.
      if (!this.#hasTalks(character)) return to ? { do: 'walk', to } : null
      const verdict = this.story.preflight(this.game, { on: 'talk', with: character })
      return verdict.verdict === 'forbid' ? { do: 'nothing', id: actor, because: verdict.because } : { do: 'talk', id, character }
    }
    const camp = point && !this.armed && this.camps.find((c) => Math.hypot(c.at.x - point.x, c.at.y - point.y) < 0.85 && Math.abs(c.at.height - (point.height ?? 0)) < 4)
    if (camp) return { do: 'company', name: camp.name, to: ground.locate(camp.at.x, camp.at.y, camp.at.height) ?? { x: camp.at.x, y: camp.at.y, layer: 0 } }
    const passage = point && !this.armed && this.passages.find((p) => Math.hypot(p.at.x - point.x, p.at.y - point.y) < 0.85 && Math.abs(p.at.height - (point.height ?? 0)) < 4)
    if (passage) return this.aimAtWay(passage.passage)
    const spot = point && this.spots.map((s) => ({ s, far: Math.hypot(this.spotMiddle(s).x - point.x, this.spotMiddle(s).y - point.y) })).filter(({ far }) => far < 0.85).sort((a, b) => a.far - b.far)[0]?.s
    if (spot && !this.armed) return { do: 'open', spot }
    const pile = point && !this.armed && this.piles.filter((p) => p.state === 'full').map((p) => ({ p, far: Math.hypot(p.at.x - point.x, p.at.y - point.y) + Math.abs(p.at.height - (point.height ?? 0)) / 3 })).filter(({ far }) => far < 0.7).sort((a, b) => a.far - b.far)[0]?.p
    if (pile) return { do: 'search', pile: pile.id }
    const object = this.#objectAt(hit)
    const uses = object ? this.#usesOf(object) : []
    if (this.armed) return object && uses.includes('smash') && (!this.strike || this.strike.ability.shortcut.kind === 'attack') ? { do: 'smash', object } : null
    const way = object && !uses.includes('put') ? this.#wayBehind(object) : null
    if (way) return { do: 'leave', passage: way }
    const trap = point && !object ? this.#trapAt(point, to) : null
    if (trap) return trap
    if (object && this.#isOfUse(object, uses)) return { do: 'use', object, uses }
    return to ? { do: 'walk', to } : null
  }
  /** What can be done with a thing. Nobody is asked to pick a lock that everybody who could has tried in vain. */
  #usesOf(object: SceneObject): Use[] {
    const uses = usesOf(this.game.world, this.scene, object.key)
    return uses.includes('pick') && this.triedWords(object).length > 0 && this.#picker(object) === null ? uses.filter((use) => use !== 'pick') : uses
  }
  /** Who is best with this lock and may still try it. */
  #picker = (object: SceneObject): Picker | null => bestPicker(this.game.world, this.deps, object.key, this.#withLeader())
  /** What a button says, and for a lock also who will try it. The chance is left out in games that do not show any. */
  wordsFor(object: SceneObject, use: Use): string {
    const by = use === 'pick' ? this.#picker(object) : null
    return by ? `${useWords(object, use)} (${this.disarmWords(by)})` : useWords(object, use)
  }
  /** Who has failed at a lock and may not try it now, in one line. */
  triedWords(object: SceneObject): string[] { return this.game.world.objects[object.key] === 'locked' ? this.#triedBy(triedLock(this.game.world, this.deps, object.key, this.#withLeader())) : [] }
  /** The same for the trap they are asked about. */
  get disarmTried(): string[] {
    const { world } = this.game
    return this.#triedBy([...new Set((this.hurdle?.perils ?? []).filter((p) => world.game.zones[p.zone]?.trap?.is === 'armed').flatMap((p) => triedTrap(world, this.deps, p.zone, this.#withLeader())))])
  }
  #triedBy(ids: string[]): string[] {
    return ids.length === 0 ? [] : [`${listed(ids.map((id) => this.nameOf(id)))} ${ids.length === 1 ? 'has' : 'have'} tried it already${this.game.world.game.tries === 'once' ? '' : ', and can again after the next level'}`]
  }
  #isOfUse(object: SceneObject, uses: Use[]): boolean { return uses.length > 0 || this.game.world.objects[object.key] === 'locked' || canBePut(this.game.world, object) }
  /** What a press on the sign of a way does. While its door is shut, the sign stands for the door: open it first, then go. */
  aimAtWay(passage: ScenePassage): Aim {
    const { world } = this.game
    const object = passageOpen(passage, world) ? undefined : this.scene.objects.find((o) => o.key === passage.through)
    const uses = object ? this.#usesOf(object) : []
    return object && objectShown(object, world) && this.#isOfUse(object, uses) ? { do: 'use', object, uses } : { do: 'leave', passage }
  }
  /** The way that leads through an open door or trapdoor, the closest one if there are several. */
  #wayBehind(object: SceneObject): ScenePassage | null {
    if (this.game.world.objects[object.key] !== 'open') return null
    const { x, y } = this.objectMiddle(object)
    const far = ({ at }: { at: Point2 }) => Math.hypot(at.x - x, at.y - y)
    return this.passages.filter((p) => p.passage.through === object.key).sort((a, b) => far(a) - far(b))[0]?.passage ?? null
  }
  /** Whether a conversation or a shop can ever come of talking to them. Not whether they have something to say right now. */
  #hasTalks(id: string): boolean {
    const character = this.story.content.find('character', id)
    return character !== undefined && (dialoguesWith(this.story.content, character).length > 0 || this.story.merchantOf(id) !== null)
  }
  /** What lies around, and whether there is still something in it. */
  get piles(): { id: string; name: string; state: 'full' | 'empty' | 'looted'; at: Point2 & { height: number } }[] {
    const { world } = this.now
    return Object.entries(world.piles).filter(([, p]) => p.of === null || this.places[p.of]).map(([id, p]) => ({ id, name: p.name, state: lootState(world, id), at: { x: p.x, y: p.y, height: p.height } }))
  }
  /** Camps, for the marks on the table. */
  get camps(): { key: string; name: string; at: Point2 & { height: number } }[] {
    const { ground } = this.deps
    return this.scene.camps.map(({ key, name, at: [x, y], height = 0 }) => { const at = ground.locate(x, y, height); return { key, name, at: { x, y, height: at ? ground.heightAt(at) : height } } })
  }
  /** Ways to other scenes, as far as the party knows of them. */
  get passages(): { key: string; name: string; at: Point2 & { height: number }; passage: ScenePassage }[] {
    const { ground } = this.deps
    return this.scene.passages.filter((p) => passageShown(p, this.now.world.game)).map((passage) => { const { key, name, at: [x, y], height = 0 } = passage; const at = ground.locate(x, y, height); return { key, name, at: { x, y, height: at ? ground.heightAt(at) : height }, passage } })
  }
  point(hit: Hit | null): void {
    const key = (h: Hit | null) => JSON.stringify(h && [h.actor, h.point && [Math.round(h.point.x * 5), Math.round(h.point.y * 5)], this.aim(h)?.do])
    if (this.strike) {
      // It says itself when something has changed.
      this.hit = hit
      return this.strike.commander.point(hit)
    }
    const same = key(hit) === key(this.hit)
    this.hit = hit
    if (!same) this.#o.changed()
  }
  aimsAtCorner(): boolean { return this.strike?.commander.aimsAtCorner() ?? false }
  hint(): Hint | null {
    if (this.meeting?.do === 'strike') return this.plan?.way ? this.plan.commander.hint() : null
    if (this.strike && !this.strike.blow && this.roaming) return this.#strikeHint(this.strike)
    const aim = this.aim(this.hit)
    if (this.deed && this.roaming) {
      const { ability, count, chosen } = this.deed
      const many = count > 1 ? [`${chosen.length} of ${count} chosen`] : []
      if (!aim || !('id' in aim)) return { title: ability.name, lines: ['For whom?', ...many], sums: [] }
      const buffs = this.ready.blessingsOf(this.deed.who, ability)
      const stays = buffs.length === 0 ? [] : [this.ready.areOn(buffs, aim.id) ? 'Is on. Switches it off.' : 'Switches it on. It stays on by itself.']
      return { title: `${ability.name}: ${this.nameOf(aim.id)}`, lines: [...many, ...stays], sums: [], ...(aim.do === 'nothing' ? { problem: aim.because } : {}) }
    }
    if (!aim || aim.do === 'walk' || aim.do === 'cast') return this.armed && this.roaming ? { title: this.strike ? `${this.strike.ability.name}: at whom?` : 'Attack whom?', lines: [], sums: [] } : null
    if (aim.do === 'nothing') return { title: this.nameOf(aim.id), lines: [], problem: aim.because, sums: [] }
    if (aim.do === 'smash') return { title: nameOfObject(aim.object), lines: [USE_WORDS.smash, ...this.risk(aim.object)], sums: [] }
    if (aim.do === 'trap') return { title: this.game.world.game.zones[aim.key]!.name, lines: [`Disarm: ${this.disarmWords(aim.by)}`, ...(this.story.content.settings['show-chance'] && aim.by.risk > 0 ? [`Goes off instead: ${aim.by.risk}%`] : [])], sums: [] }
    if (aim.do === 'use') return { title: nameOfObject(aim.object), lines: [...aim.uses.map((use) => this.wordsFor(aim.object, use)), ...(aim.uses.length === 0 ? [] : this.triedWords(aim.object)), ...this.#trapOn(aim.object)], sums: [], ...(aim.uses.length === 0 ? { problem: this.#lacks(aim.object) } : {}) }
    if (aim.do === 'open') return { title: aim.spot.name, lines: ['Have a look'], sums: [] }
    if (aim.do === 'leave') return { title: aim.passage.name, lines: ['Go there'], sums: [], ...(passageOpen(aim.passage, this.game.world) ? {} : { problem: this.#shut(aim.passage) }) }
    if (aim.do === 'search') return { title: this.game.world.piles[aim.pile]!.name, lines: ['Search'], sums: [] }
    if (aim.do === 'company') return { title: aim.name, lines: ['Rest, or see who comes along'], sums: [] }
    if (aim.do === 'talk' || aim.do === 'aid') return { title: this.nameOf(aim.id), lines: aim.do === 'talk' ? [this.hasSign(aim.id) ? 'Wants to talk to you' : 'Talk'] : [], sums: [] }
    const surprised = unawareOf(this.game.world, [aim.id]).length > 0
    if (this.strike) return this.#blowHint(this.strike, aim, surprised)
    return { title: this.nameOf(aim.id), lines: [`Attack. ${this.nameOf(this.leader ?? '')} strikes first.`, ...(surprised ? ['Surprise! It strikes before they can do anything. Each of you has one action, enough for one attack.', ...(this.leader ? [reachWords(this.game.world, this.deps, this.leader, aim.id)] : [])] : ['They are on their guard: the initiative decides.']), ...(aim.character === null ? [] : ['There is no way back.'])], sums: [] }
  }
  /** How the blow would go, and what comes of it. The fight begins first, so it may be too far away. */
  #blowHint({ who, ability, commander }: Strike, aim: Extract<Aim, { do: 'attack' }>, surprised: boolean): Hint {
    const { problem, warning: _, ...own }: Hint = commander.hint() ?? { title: `${ability.name}: ${this.nameOf(aim.id)}`, lines: [], sums: [] }
    const { shortcut, cost } = ability
    const plain = shortcut.kind === 'charge' || (shortcut.kind === 'attack' && shortcut.hand === 'main-hand' && !shortcut.thrown)
    const walks = own.lines.some((line) => /^(Walks|5-foot step)/.test(line))
    const whole = cost === 'full-round' && shortcut.kind !== 'charge'
    // A plain attack may still become a charge.
    const single = surprised && shortcut.kind === 'full-attack'
    const reach = surprised && (plain || single) ? reachWords(this.game.world, this.deps, who, aim.id) : null
    const far = problem !== undefined && (reach === null || (shortcut.kind === 'charge' && !reach.startsWith('Too far'))) ? `From here it does not work: ${problem}` : null
    const begins = !surprised ? 'They are on their guard: the initiative decides, and it is ready on the first turn.'
      : single ? 'They have noticed nothing, but this takes a whole turn: a single attack opens the fight, and it is ready after the round of surprise.'
      : whole ? 'They have noticed nothing, but this takes a whole turn: it is ready after the round of surprise.'
        : far !== null || (reach?.startsWith('Too far') ?? walks) ? 'They have noticed nothing: each of you has one action, enough for one attack.' : 'Surprise! It strikes before they can do anything. Each of you has one action, enough for one attack.'
    const lines = own.lines.filter((line) => !/^(Walks|5-foot step)/.test(line))
    return {
      ...own, lines: [...lines, begins, ...(reach !== null ? (far === null ? [reach] : []) : walks && !whole ? ['Too far for that one action.'] : []), ...(aim.character === null ? [] : ['There is no way back.'])],
      ...(far === null ? {} : { warning: far }),
    }
  }
  /** What the spell would do, and what would come of it. */
  #strikeHint(strike: Strike): Hint {
    const { ability, commander } = strike
    const hint = commander.hint()
    if (!hint) return { title: ability.name, lines: [commander.aiming()?.option.kind === 'creatures' ? 'At whom?' : 'Where?'], sums: [] }
    if (hint.problem) return hint
    const struck = strike.struck(this.hit)
    if (struck.length === 0) return hint
    const surprised = unawareOf(this.game.world, struck).length === struck.length
    return { ...hint, lines: [...hint.lines, `Begins a fight. ${surprised ? `They have noticed nothing: ${ability.cost === '1-round' ? `${this.nameOf(strike.who)} goes first, but this spell takes a whole turn.` : 'it strikes before they can do anything.'}` : 'They are on their guard: the initiative decides.'}`, ...(struck.some((id) => this.#isKnown(id)) ? ['There is no way back.'] : [])] }
  }
  /** Is it somebody of the story? */
  #isKnown(id: string): boolean { return characterOf(this.game.world, id) !== id }
  /** Webs and the like that lie on the ground. */
  #lying(): Pick<Overlays, 'raised' | 'ground'> & { zone: string[] } {
    const { views: ground, zones: zone } = groundsOf(this.now.world.game, this.deps.content, (key) => { const o = this.scene.objects.find((it) => it.key === key); const m = o && this.objectMiddle(o); return m ? [`${Math.floor(m.x)},${Math.floor(m.y)}`] : [] })
    const all = [...zone, ...ground.flatMap((it) => it.squares)]
    if (all.length === 0) return { zone }
    const { heights = {} } = squaresWith(this.deps.ground, this.now.world.objects).map
    return { zone, ground, raised: Object.fromEntries(all.filter((s) => heights[s]).map((s) => [s, heights[s]!])) }
  }
  overlays(): Overlays {
    const { meeting, plan } = this
    if (meeting?.do === 'strike') { const shown = plan?.way ? plan.commander.overlays() : { active: meeting.who }; return { ...shown, marked: [...new Set([...(shown.marked ?? []), meeting.at])] } }
    const aim = this.aim(this.hit)
    if (this.strike && this.roaming) {
      const shown = this.strike.commander.overlays()
      return this.strike.blow && aim?.do === 'attack' ? { ...shown, marked: [...new Set([...(shown.marked ?? []), aim.id])] } : shown
    }
    const { zone, ground, raised } = this.#lying()
    return {
      ...(ground ? { ground } : {}),
      active: this.talk || this.showing ? null : this.leader, marked: [...(this.deed?.chosen ?? []), ...(aim && 'id' in aim && aim.do !== 'nothing' ? [aim.id] : [])],
      squares: { ...this.#gaze(), ...(zone.length > 0 ? { zone } : {}), ...(aim?.do === 'trap' ? { area: this.game.world.game.zones[aim.key]!.trap!.area } : {}) }, ...(raised ? { raised } : {}), path: aim?.do === 'walk' && !this.hit?.actor ? [{ x: aim.to.x, y: aim.to.y, height: this.deps.ground.heightAt(aim.to) }] : [], grid: false,
    }
  }
  /** What sneaking is worth on each square around the hero. */
  #gaze(): Overlays['squares'] {
    const { world } = this.game
    const { leader } = this
    if (!this.roaming || leader === null || !world.sneaking.includes(leader)) return {}
    const at = Math.floor((world.game.clock * 60 + world.beat) / 5)
    if (this.#watched && this.#holds) return this.#watched.squares
    if (this.#watched?.at !== at || (world.rounds && this.#watched.world !== world)) this.#watched = { at, world, squares: sneakingSquares(world, this.deps, leader) }
    return this.#watched.squares
  }
  /** Everything one can turn to: people, places and things. */
  marks(): Hit[] {
    const people = this.targets().map((id): Hit => ({ actor: id, point: this.middleOf(id), square: null, thing: null }))
    if (this.armed || this.deed || this.strike) return people
    const things = this.scene.objects.map((o, index): Hit => ({ actor: null, point: this.objectMiddle(o), square: null, thing: { kind: 'object', index } })).filter((hit) => { const aim = this.aim(hit); return aim?.do === 'use' && aim.object === this.scene.objects[hit.thing!.index] })
    const piles = this.piles.filter((p) => p.state === 'full').map((p): Hit => ({ actor: null, point: p.at, square: null, thing: null }))
    const camps = this.camps.map((c): Hit => ({ actor: null, point: c.at, square: null, thing: null }))
    // A shut way is there once, as its door.
    const passages = this.passages.filter((p) => this.aimAtWay(p.passage).do === 'leave' || !things.some((t) => this.scene.objects[t.thing!.index]!.key === p.passage.through)).map((p): Hit => ({ actor: null, point: p.at, square: null, thing: null }))
    return [...people, ...camps, ...passages, ...piles, ...this.spots.map((s): Hit => ({ actor: null, point: this.spotMiddle(s), square: null, thing: null })), ...things]
  }
  /** Things that can be used and people one can talk to, with their names. Only where the party has been able to look: what is hidden stays hidden. */
  get around(): { id: string; name: string; note: string; hit: Hit }[] {
    if (!this.roaming || this.aims) return []
    const { explored } = this.now.world
    const [width, height] = this.scene.size
    const known = ({ x, y, height: up = 0 }: Point2) => {
      const layer = this.deps.ground.locate(x, y, up)?.layer ?? 0
      // Nobody stands on the square of a chest, so the squares beside it count as well.
      for (let j = Math.max(0, Math.floor(y) - 1); j <= Math.min(height - 1, Math.floor(y) + 1); j++) for (let i = Math.max(0, Math.floor(x) - 1); i <= Math.min(width - 1, Math.floor(x) + 1); i++) if (isExplored(explored, width, i, j, layer)) return true
      return false
    }
    return this.marks().flatMap((hit) => {
      const aim = known(hit.point!) ? this.aim(hit) : null
      if (aim?.do === 'talk') return [{ id: aim.id, name: this.nameOf(aim.id), note: this.hasSign(aim.id) ? 'Wants to talk' : 'Talk', hit }]
      if (aim?.do === 'use') return [{ id: aim.object.key, name: nameOfObject(aim.object), note: aim.uses[0] ? useWords(aim.object, aim.uses[0]) : 'Shut', hit }]
      return []
    })
  }
  /** What the leader has in front of them, or close beside them. */
  ahead(): Hit | null {
    const at = this.places[this.leader ?? '']
    if (!at) return null
    const [dx, dy] = [Math.sin((at.facing * Math.PI) / 180), Math.cos((at.facing * Math.PI) / 180)]
    const found = this.marks().flatMap((hit) => {
      const [x, y] = [hit.point!.x - at.x, hit.point!.y - at.y]
      const far = Math.hypot(x, y)
      if (far > 2.6 || Math.abs((hit.point!.height ?? 0) - at.height) > 5) return []
      const front = far < 0.01 ? 1 : (x * dx + y * dy) / far
      return front < -0.2 && far > 1.3 ? [] : [{ hit, worth: far - front }]
    })
    return found.sort((a, b) => a.worth - b.worth)[0]?.hit ?? null
  }
  targets(): string[] {
    if (this.strike) {
      const { who, ability, blow, commander } = this.strike
      const all = commander.targets()
      const near = blow ? all.filter((id) => this.#tooFar(who, ability, id) === null) : all
      // If it reaches nobody, they are all shown: then one reads why.
      return near.length > 0 ? near : all
    }
    if (this.deed) {
      const { who, ability, whom, chosen } = this.deed
      const heals = ability.action !== null && this.#o.content.action(ability.action).heal !== undefined
      // Whoever needs it most comes first, and otherwise whoever does it.
      const worth = this.#read((w) => Object.fromEntries(whom.map(({ id }) => [id, heals ? w.hp(id) / Math.max(1, w.stat(id, 'hp').total) : Number(id !== who)])))
      return whom.filter((o) => o.problem === null && !chosen.includes(o.id)).map((o) => o.id).sort((a, b) => worth[a]! - worth[b]!)
    }
    return this.people.filter((id) => { const aim = this.aim({ actor: id, point: this.middleOf(id), square: null, thing: null }); return aim?.do === 'talk' || aim?.do === 'attack' || aim?.do === 'company' })
      .sort((a, b) => this.places[a]!.x - this.places[b]!.x || this.places[a]!.y - this.places[b]!.y)
  }
  // ---- enemies in sight ----

  /** Time stands still, and the player says what to do about the enemies ahead. */
  meeting: Meeting | null = null
  /** Why the fight has begun. It stays there afterwards, until the next one. */
  begun: Why | null = null
  /** What the player reads about it. */
  get meetingWords(): { title: string; lines: string[] } | null {
    const { meeting, game: { world } } = this
    return meeting && (meeting.do === 'sight' ? sightWords(world, this.deps, meeting, (id) => this.nameOf(id)) : strikeWords(world, this.deps, meeting, (id) => this.nameOf(id), this.plan && { waits: this.plan.waits, noCharge: this.plan.noCharge, closer: this.plan.way?.closer?.feet ?? null }))
  }
  /** What each of them could do to each of the others, as long as time stands still. */
  #plans: Plans | null = null
  #plansFor(foes: readonly string[]): Plans {
    const { world } = this.game
    const short = surprises(world, this.deps, foes)
    if (this.#plans?.world !== world || this.#plans.short !== short) this.#plans = { world, short, of: new Map() }
    return this.#plans
  }
  #planOf(foes: readonly string[], who: string, at: string): Plan | null {
    const { of, short, world } = this.#plansFor(foes)
    const key = `${who} ${at}`
    let plan = of.get(key)
    if (plan === undefined) of.set(key, plan = Plan.of(world, this.deps, who, at, short))
    return plan
  }
  /** Can they do anything to them, be it after a few steps? */
  #able(foes: readonly string[], who: string, at: string): boolean {
    const plan = this.#planOf(foes, who, at)
    return plan !== null && (plan.works || plan.comeCloser().works)
  }
  /** Whom somebody can strike, the closest first. */
  #struckBy(foes: readonly string[], who: string): string[] { return this.#strikable(foes, who).filter((at) => this.#able(foes, who, at)) }
  /** Everybody in sight. Whoever has been seen before can be struck as well. */
  #foesOf(meeting: Meeting): string[] { return [...new Set([...meeting.foes, ...foesInSight(this.game.world, this.deps)])] }
  /** Who would strike first, and at whom: the leader, if they can do anything to anybody, otherwise somebody else who can. */
  #firstStrike(meeting: Meeting): { who: string; at: string } | null {
    const { leader } = this
    const foes = this.#foesOf(meeting)
    const plans = this.#plansFor(foes)
    if (plans.best !== undefined) return plans.best
    const all = this.#strikers()
    for (const who of [...all.filter((id) => id === leader), ...all.filter((id) => id !== leader)]) {
      const strikable = this.#strikable(foes, who)
      // Whoever works from here goes before whoever is only reached after a few steps.
      const at = strikable.find((id) => this.#planOf(foes, who, id)?.works) ?? strikable.find((id) => this.#able(foes, who, id))
      if (at !== undefined) return (plans.best = { who, at })
    }
    return (plans.best = null)
  }
  /** Is there anybody who could strike first? */
  get canStrikeFirst(): boolean { return this.meeting?.do === 'sight' && this.#firstStrike(this.meeting) !== null }
  #chosen: { meeting: Meeting; plan: Plan | null } | null = null
  /** What the player has chosen on this plate. It stays with another hero or enemy, if it works there. */
  #wanted: string | null = null
  /** What whoever strikes first can do to the one who is meant, and which of it they will do. */
  get plan(): Plan | null {
    const { meeting } = this
    if (meeting?.do !== 'strike') return null
    if (this.#chosen?.meeting !== meeting) this.#chosen = { meeting, plan: this.#planOf(meeting.foes, meeting.who, meeting.at)?.comeCloser().begin(this.#wanted) ?? null }
    return this.#chosen!.plan
  }
  /** Who else could strike, and whom else: those the plate leads to. */
  get otherStrikers(): string[] { const { meeting } = this; return meeting?.do === 'strike' ? this.#strikers().filter((id) => id !== meeting.who && this.#struckBy(meeting.foes, id).length > 0) : [] }
  get otherStruck(): string[] { const { meeting } = this; return meeting?.do === 'strike' ? this.#struckBy(meeting.foes, meeting.who).filter((id) => id !== meeting.at) : [] }
  #strikers(): string[] { return this.#active().filter((id) => !this.game.world.game.creatures[id]?.link) }
  /** What they strike with: one of `plan.ways`, by its key. */
  chooseWay(key: string): void {
    const way = this.plan?.ways.find((it) => it.ability.key === key)
    if (!way) return
    this.#wanted = key
    this.plan!.choose(way)
    this.#o.changed()
  }
  /** So many places on in the list. A step to the side goes round, a step up or down stays in the list. */
  nextWay(by: number): void {
    const { ways, way } = this.plan ?? { ways: [], way: null }
    if (!way) return
    const at = ways.indexOf(way) + by
    const next = Math.abs(by) === 1 ? ways[(at + ways.length) % ways.length] : ways[at]
    if (next) this.chooseWay(next.ability.key)
  }
  /** On tiptoe from here. Nobody goes on where they were going: that way was not meant for tiptoes. */
  sneakUp(): void {
    if (!this.meeting) return
    if (this.sneaking) return this.goOnWalking()
    this.meeting = null
    this.#halt()
    this.sneak(true)
    this.#o.changed()
  }
  /** Who strikes first, and at whom? Only those who can, and whoever they can do something to. */
  planStrike(): void {
    const { meeting } = this
    if (meeting?.do !== 'sight') return
    const first = this.#firstStrike(meeting)
    if (!first) return this.#complain('Nobody can strike from here')
    this.#wanted = null
    this.meeting = { do: 'strike', foes: this.#foesOf(meeting), ...first }
    this.#o.changed()
  }
  #strikable(foes: readonly string[], who: string): string[] {
    const from = this.places[who]
    const far = (id: string) => { const at = this.places[id]!; return from ? Math.hypot(at.x - from.x, at.y - from.y) : 0 }
    return foes.filter((id) => this.places[id] && inTouch(this.game.world, this.deps, id)).sort((a, b) => far(a) - far(b))
  }
  /** Somebody else strikes. */
  nextStriker(by: 1 | -1 = 1): void {
    const { meeting } = this
    if (meeting?.do !== 'strike') return
    const others = this.otherStrikers
    const all = this.#strikers().filter((id) => id === meeting.who || others.includes(id))
    const who = all[(all.indexOf(meeting.who) + by + all.length) % all.length] ?? meeting.who
    const struck = this.#struckBy(meeting.foes, who)
    this.meeting = { ...meeting, who, at: struck.includes(meeting.at) ? meeting.at : struck[0] ?? meeting.at }
    this.#o.changed()
  }
  /** Somebody else is struck. */
  nextStruck(by: 1 | -1 = 1): void {
    const { meeting } = this
    if (meeting?.do !== 'strike') return
    const all = this.#struckBy(meeting.foes, meeting.who)
    this.meeting = { ...meeting, at: all[(all.indexOf(meeting.at) + by + all.length) % all.length] ?? meeting.at }
    this.#o.changed()
  }
  strikeNow(): void {
    const { meeting } = this
    if (meeting?.do !== 'strike') return
    const way = this.plan?.way ?? null
    this.meeting = null
    ;[this.#chosen, this.#plans] = [null, null]
    if (way?.closer) return void this.#comeCloser(meeting.who, meeting.at, way, way.closer)
    // A spell begins it the way it does on the road.
    if (way && !isBlow(way.ability, this.#o.content)) return void this.#cast(meeting.who, way.ability, way.command)
    this.#calm = this.game
    void this.#fight([meeting.at], { first: meeting.who, blow: meeting.at, ...(way ? { what: way.ability.shortcut } : {})})
  }
  /** Runs there while nobody looks, and charges. If it turns out otherwise, nothing has been promised to anybody. */
  async #comeCloser(who: string, at: string, { ability }: Way, { to, runs }: NonNullable<Way['closer']>): Promise<void> {
    this.#halt()
    this.#sync()
    const before = this.game.world
    const world = setOff(before, this.deps, who, to, runs)
    if (!world) return this.#complain('There is no way')
    this.game = { ...this.game, world }
    this.#rushes = true
    this.#o.changed()
    const arrived = await new Promise<boolean>((resolve) => { this.#journey = { who, done: resolve } })
    this.#rushes = false
    if (this.#closed) return
    this.game = { ...this.game, world: regroup(this.game.world, before) }
    if (!arrived || !this.roaming) return this.#o.changed()
    this.#calm = this.game
    void this.#fight([at], { first: who, blow: at, what: ability.shortcut })
  }
  #rushes = false
  /** One step back: from the blow to the choice, and from there on the way as before. */
  goOnWalking(): void {
    const { meeting } = this
    if (!meeting) return
    this.meeting = meeting.do === 'strike' ? { do: 'sight', foes: meeting.foes, who: meeting.who } : null
    this.#o.changed()
  }
  /** The eyes over the heads of enemies: how sure each of them is, 0 to 1. Those who know nothing have theirs closed, where the game gives them time to look. */
  get eyes(): readonly { id: string; full: number }[] {
    if (this.fighting || this.talk || this.showing) return []
    const { world } = this.game
    const key = Math.floor(world.beat / 5)
    if (this.#eyes?.of !== world.places || this.#eyes.key !== key || this.#eyes.eyes !== world.eyes || this.#eyes.notices !== world.notices) {
      const some = settingsOf(this.deps).sure > 0
      const seen = some || this.#eyes?.key !== key ? foesInSight(world, this.deps) : []
      const people = this.people
      const all = [...new Set([...seen, ...Object.keys(world.eyes), ...Object.keys(world.notices)])].filter((id) => people.includes(id)).map((id) => ({ id, full: eyeOf(world, id) })).filter((it) => some || it.full > 0)
      this.#eyes = { of: world.places, key, eyes: world.eyes, notices: world.notices, all }
    }
    return this.#eyes.all
  }
  #eyes: { of: Places; key: number; eyes: World['eyes']; notices: World['notices']; all: { id: string; full: number }[] } | null = null
  /** How the dice stand against each enemy in sight, as long as somebody sneaks. */
  get standings(): readonly (StandingWords & { id: string })[] {
    if (!this.roaming || this.meeting || this.game.world.sneaking.length === 0) return []
    const key = this.#glimpse()
    if (this.#stands?.key !== key && !(this.#stands && this.#holds)) this.#stands = { key, all: standings(this.game.world, this.deps).map((it) => ({ id: it.by, ...standingWords(it, (id) => this.nameOf(id)) })) }
    return this.#stands.all
  }
  #stands: { key: string; all: (StandingWords & { id: string })[] } | null = null
  /** How well the hero sneaks where the player points, or else where they stand. Null: nobody sneaks, or no enemy is near. */
  get footing(): (SpotWords & { there: boolean }) | null {
    const { leader } = this
    if (!this.roaming || this.meeting || leader === null || !this.sneaking) return null
    const aim = this.aims ? null : this.aim(this.hit)
    const to = aim?.do === 'walk' && !this.hit?.actor ? aim.to : null
    const key = `${this.#glimpse()} ${leader} ${to ? `${Math.floor(to.x)},${Math.floor(to.y)},${to.layer}` : ''}`
    if (this.#foot?.key !== key && !(this.#foot && this.#holds)) {
      const { world } = this.game
      const near = gazes(world, this.deps, [leader]).length > 0
      const spot = near ? spotsFor(world, this.deps, leader, [to ?? world.places[leader]!])[0]! : null
      this.#foot = { key, now: spot && { ...spotWords(spot, to !== null, (id) => this.nameOf(id)), there: to !== null } }
    }
    return this.#foot.now
  }
  #foot: { key: string; now: (SpotWords & { there: boolean }) | null } | null = null
  /** Changes as often as anybody looks around. */
  #glimpse(): string {
    const { game, beat, sneaking } = this.game.world
    return `${game.clock} ${Math.floor(beat / 5)} ${sneaking.join()}`
  }
  /** What has been rolled on tiptoe and has not been shown yet. */
  #crept: GameEvent[] = []
  #creeps = false
  /** Dice are falling, or about to. Until they lie, neither the ground nor the words say what has come of them. */
  get #holds(): boolean { return this.#creeps || this.#crept.length > 0 }
  /** Nobody waits for these dice. What falls a moment later comes after them, so that each of them can be read. `now`: a fight begins. */
  #showCrept(now = false): void {
    if (this.#crept.length === 0 || (this.#creeps && !now)) return
    const throws = creptThrows(this.#crept.splice(0), this.game.world.game)
    if (throws.length === 0) return
    this.#creeps = true
    void this.#o.screen.roll(throws).finally(() => {
      this.#creeps = false
      if (!this.#closed) this.#o.changed()
    })
  }
  arm(on = !this.armed): void {
    this.forgetDeed()
    this.armed = on && this.roaming
    const { leader } = this
    if (this.armed && leader) {
      this.#sync()
      const plain = kit(this.game.world.game, this.#o.content, leader).find((a) => a.shortcut.kind === 'attack' && !a.shortcut.thrown && a.problem === null)
      if (plain) this.#aimWith(leader, plain)
    }
    this.#o.changed()
  }

  // ---- what heroes can do on the road ----

  /** Why this hero cannot do it now, or null. */
  problemOf(who: string, ability: Ability): string | null {
    if (ability.problem !== null || ability.action === null) return ability.problem
    const { world } = this.game
    // Asked for every slot of the bar with every picture.
    return !world.rounds && world.places[who] && this.#active().includes(who) ? null : deedProblem(world, this.deps, who, ability)
  }
  /** It could be used, but reaches no enemy in sight from here, and why. */
  nobodyFor(who: string, ability: Ability): string | null {
    if (!isBlow(ability, this.#o.content) || isPlain(ability.shortcut) || !this.roaming || !this.places[who]) return null
    const { world } = this.game
    const at = this.#glance(who)
    if (this.#foes?.at !== at || this.#foes.who !== who || this.#foes.game !== world.game) this.#foes = { at, who, game: world.game, ids: this.#strikable(foesInSight(world, this.deps), who) }
    const { ids } = this.#foes
    if (ids.length === 0) return 'no enemy in sight'
    const whys = ids.map((id) => this.#tooFar(who, ability, id))
    return whys.includes(null) ? null : whys[0]!
  }
  #foes: { at: string; who: string; game: GameState; ids: string[] } | null = null
  /** Why a fight with them should not begin with this skill: the first thing the player would hear is that it does not work. A plain attack may always begin one. */
  #tooFar(who: string, ability: Ability, id: string): string | null {
    if (!isBlow(ability, this.#o.content) || isPlain(ability.shortcut)) return null
    const { world } = this.game
    const at = this.#glance(who)
    const old = this.#reach
    if (!old || old.reach.who !== who || old.at !== at || old.reach.game !== world.game) this.#reach = { at, reach: old?.reach.isOf(world, who) ? old.reach : new Reach(world, this.deps, who) }
    return this.#reach!.reach.refusal(ability, id, surprises(world, this.deps, [id]))
  }
  #reach: { at: string; reach: Reach } | null = null
  /** It takes a moment to find out, so this is asked anew once a second, and when somebody has come to a halt. */
  #glance(who: string): string { return `${Math.floor(this.game.world.beat / BEATS)} ${this.game.world.walks[who] !== undefined || this.#steering !== null}` }
  #glanced = ''
  /** A hero uses something from their bar. An attack and what is meant for somebody wait for a click; the same thing once more puts it away again. Says why not. */
  begin(who: string, ability: Ability): string | null {
    if (!this.roaming) return 'not now'
    this.#sync()
    const problem = this.problemOf(who, ability)
    if (problem !== null) return problem
    const old = this.strike ?? this.deed
    const again = old?.who === who && old.ability.key === ability.key
    this.armed = false
    this.forgetDeed()
    const blow = isBlow(ability, this.#o.content)
    if (blow || isStrike(ability, this.deps)) {
      const because = again ? null : this.#aimWith(who, ability)
      if (because !== null) return because
      this.armed = blow && !again
      return (this.#o.changed(), null)
    }
    const aim = again ? null : deedAim(this.game.world, this.deps, who, ability.shortcut)
    if (typeof aim === 'string') return aim
    if (aim?.whom) this.deed = { who, ability, whom: aim.whom, count: Math.min(aim.count, aim.whom.filter((o) => o.problem === null).length), chosen: [] }
    this.#o.changed()
    if (aim && !aim.whom) void this.#carryOut(who, ability, [])
    return null
  }
  /** From now on this is aimed. Says why not. */
  #aimWith(who: string, ability: Ability): string | null {
    const strike = Strike.begin(this.game.world, this.deps, who, ability, (command) => void this.#cast(who, ability, command))
    if (typeof strike === 'string') return strike
    this.strike = strike
    strike.commander.subscribe(() => { if (this.strike === strike) this.#o.changed() })
    return null
  }
  /** Is this what waits for a click? */
  isReady(ability: Ability): boolean { return this.strike ? this.strike.ability.key === ability.key : this.deed ? this.deed.ability.key === ability.key : this.armed && ability.shortcut.kind === 'attack' && ability.shortcut.hand === 'main-hand' && !ability.shortcut.thrown }
  get aims(): boolean { return this.strike !== null || this.deed !== null || this.armed }
  /** Hears what the party turns to, before it does. */
  turns: ((aim: Aim) => void) | null = null
  /** Hears what a hero has done from their bar. */
  did: ((who: string, what: Ability['shortcut']) => void) | null = null
  /** Another hero is meant from now on. */
  forgetDeed(): void {
    if (this.strike?.blow) this.armed = false
    ;[this.deed, this.strike] = [null, null]
  }
  /** How many are chosen already, for what can be meant for several. */
  get chosen(): number { return this.strike?.commander.chosen.length ?? this.deed?.chosen.length ?? 0 }
  /** Enough are chosen, although there could be more. */
  confirm(): void { if (this.strike) this.strike.commander.confirm(); else if (this.deed && this.deed.chosen.length > 0) void this.#carryOut(this.deed.who, this.deed.ability, this.deed.chosen); else if (this.deed) this.#blessAll(this.deed) }
  /** Little blessings for everybody, or no longer. */
  #blessAll({ who, ability }: { who: string; ability: Ability }): void {
    const buffs = this.ready.blessingsOf(who, ability)
    if (buffs.length === 0) return
    const on = !this.ready.areOn(buffs, null)
    this.forgetDeed()
    this.ready.switchBlessings(buffs, null, on)
    this.did?.(who, ability.shortcut)
    this.#mention(`${ability.name}: ${on ? 'on for everybody, all the time.' : 'off for everybody.'}`)
  }
  /** What the button does that needs no click on anybody. Null: there is none now. */
  get finish(): string | null {
    if (this.chosen > 0) return 'Do it'
    const buffs = this.deed ? this.ready.blessingsOf(this.deed.who, this.deed.ability) : []
    return buffs.length === 0 ? null : this.ready.areOn(buffs, null) ? 'Off for everybody' : 'For everybody'
  }
  /** What waits for somebody can be switched on for everybody now, and is not yet. */
  get offersAll(): boolean {
    const buffs = this.deed && this.deed.chosen.length === 0 ? this.ready.blessingsOf(this.deed.who, this.deed.ability) : []
    return buffs.length > 0 && !this.ready.areOn(buffs, null)
  }
  /** For whom the little blessing that is being given is on already, in words. Null: for nobody, or it is none. */
  get onFor(): string | null {
    const buffs = this.deed ? this.ready.blessingsOf(this.deed.who, this.deed.ability) : []
    if (buffs.length === 0) return null
    if (this.ready.areOn(buffs, null)) return 'On for everybody'
    const on = this.#active().filter((id) => buffs.some((b) => b.whom.includes(id)) && this.ready.areOn(buffs, id))
    return on.length === 0 ? null : `On for ${listed(on.map((id) => this.nameOf(id)))}`
  }
  /** Puts away what waits for a click: the last one chosen, then all of it. Says whether there was anything. */
  cancel(): boolean {
    if (this.strike) {
      if (this.strike.commander.chosen.length > 0) return this.strike.commander.cancel()
      this.forgetDeed()
      return (this.#o.changed(), true)
    }
    if (!this.deed && !this.armed) return false
    if (this.deed && this.deed.chosen.length > 0) this.deed = { ...this.deed, chosen: this.deed.chosen.slice(0, -1) }
    else [this.deed, this.armed] = [null, false]
    this.#o.changed()
    return true
  }
  async #carryOut(who: string, ability: Ability, targets: string[]): Promise<void> {
    this.forgetDeed()
    this.#arrive(false)
    this.#sync()
    const blessings = targets.length === 1 ? this.ready.blessingsOf(who, ability) : []
    const [target] = targets
    if (blessings.length > 0 && this.ready.areOn(blessings, target!)) {
      this.ready.switchBlessings(blessings, target!, false)
      this.did?.(who, ability.shortcut)
      return this.#mention(`${ability.name} for ${this.nameOf(target!)}: off.`)
    }
    // The first time it is seen, afterwards nobody has to look at it any more.
    const done = doDeed(this.game.world, this.deps, who, ability.shortcut, targets)
    if (!done.ok) return this.#complain(`${ability.name}: ${done.because}`)
    this.did?.(who, ability.shortcut)
    const kept = blessings.length > 0 ? { ...done.world, preparations: { ...done.world.preparations, plan: withKept(this.ready.plan, blessings, [target!], true) } } : done.world
    if (blessings.length > 0) this.#mention(`${ability.name} for ${this.nameOf(target!)}: on, all the time.`)
    const events = done.events.flatMap((e) => (e.type === 'rules' ? [e.event] : []))
    const other = targets.find((id) => id !== who)
    if (other) this.#face(who, this.places[other]!)
    await this.#tellDeed(events, { ...kept, places: this.game.world.places }, done.world.game)
  }
  /** Something that harms or needs a place. If it strikes somebody, it is the beginning of a fight. */
  async #cast(who: string, ability: Ability, command: AnyCommand): Promise<void> {
    this.forgetDeed()
    this.#arrive(false)
    this.#sync()
    const done = doStrike(this.game.world, this.deps, who, ability, command)
    if (!done.ok) return (this.#complain(`${ability.name}: ${done.because}`), this.#o.changed())
    if (done.against) return this.#provoke(done.against, who, { what: ability.shortcut, name: ability.name, command })
    this.did?.(who, ability.shortcut)
    const { at } = command as { at?: Point }
    if (at) this.#face(who, { x: at.x + 0.5, y: at.y + 0.5 })
    const events = done.events.flatMap((e) => (e.type === 'rules' ? [e.event] : []))
    const facing = this.places[who]!.facing
    await this.#tellDeed(events, { ...done.world, places: { ...done.world.places, [who]: { ...done.world.places[who]!, facing } } }, done.shown)
    if (this.#closed) return
    this.#show()
    this.#o.changed()
    if (done.hurt.length > 0) await this.#provoke(done.hurt, who)
  }
  /** Somebody has been struck, or is about to be. Characters of the story have a say in what comes of it. */
  async #provoke(ids: string[], by: string, cast?: Beginning['cast']): Promise<void> {
    this.#calm = this.game
    const { fates } = this.game.story
    const known = ids.filter((id) => this.#isKnown(id) && !fates[characterOf(this.game.world, id)])
    const also = ids.filter((id) => !known.includes(id))
    const opening: Beginning = { first: by, also, ...(cast ? { cast } : {}) }
    if (known.length === 0) return this.#fight([], opening)
    this.#opening = opening
    return this.#report(known.map((id) => ({ type: 'attacked' as const, character: characterOf(this.game.world, id), by: characterOf(this.game.world, by) })))
  }
  /** What was done on the road is told and shown: `shown` is the state its pictures are made of. */
  async #tellDeed(events: GameEvent[], world: World, shown: GameState): Promise<void> {
    const { screen, content, changed } = this.#o
    // The dice fall before anybody knows what came of it.
    const all = events.flatMap((e) => throwsOf(e, shown, content))
    const { throws, told } = fallTogether(all.filter((t) => !tells(t)), all.filter(tells))
    if (throws.length > 0) {
      this.busy = true
      changed()
      await screen.roll(throws)
      if (this.#closed) return
      this.busy = false
    }
    this.game = { ...this.game, world }
    this.session.put(world.game, events)
    screen.setStates(statesShown(world, this.scene))
    changed()
    screen.tell?.(told)
    await screen.play(cuesFor(events, shown, content))
    if (!this.#closed && !this.fighting) screen.setActors(this.#views(this.people))
  }

  /** A film in which nobody can do anything but skip it. */
  async #playOut(steps: Cue[][]): Promise<void> {
    this.busy = true
    this.#o.changed()
    await this.#o.screen.play(steps)
    this.busy = false
    if (!this.#closed) this.#o.screen.setActors(this.#views(this.people))
  }

  // ---- walking ----

  click(hit: Hit | null): Promise<void> {
    const aim = this.aim(hit)
    return aim ? this.turnTo(aim) : Promise.resolve()
  }
  async turnTo(aim: Aim): Promise<void> {
    if (!this.roaming) return
    this.turns?.(aim)
    if (aim.do === 'nothing') return this.#complain(aim.because)
    if (aim.do === 'cast') return aim.because === null ? this.strike?.commander.click(aim.hit) : this.#complain(aim.because)
    if (aim.do === 'aid') {
      if (!this.deed) return
      this.deed = { ...this.deed, chosen: [...this.deed.chosen, aim.id] }
      if (this.deed.chosen.length >= this.deed.count) return this.#carryOut(this.deed.who, this.deed.ability, this.deed.chosen)
      return this.#o.changed()
    }
    const { strike } = this
    if (aim.do === 'attack' && aim.character === null && strike?.blow) {
      // Somebody may have gone on since it was asked last.
      this.#reach = null
      const far = this.#tooFar(strike.who, strike.ability, aim.id)
      if (far !== null) return this.#complain(far)
    }
    const by = strike?.who ?? this.leader
    if (aim.do === 'attack' && this.armed && by) this.did?.(by, strike?.ability.shortcut ?? { kind: 'attack', hand: 'main-hand', thrown: false })
    this.forgetDeed()
    this.armed = false
    /** How the fight begins, if it comes to one. */
    const opening = (id: string): Beginning => (by ? { first: by, blow: id, ...(strike ? { what: strike.ability.shortcut } : {}) } : {})
    this.offer = null
    const { hurdle } = this
    if (hurdle?.aim && !hurdle.found && sameAim(hurdle.aim, aim)) {
      // The second half of a double click has read nothing yet.
      if (hurdle.for < READING) return
      this.#braves = { in: false }
    } else this.#braves = null
    this.hurdle = null
    this.#turned = aim
    const { ground } = this.deps
    const placeOf = (at: Point2) => ground.locate(at.x, at.y, at.height ?? 0) ?? { x: at.x, y: at.y, layer: 0 }
    if (aim.do === 'walk') return void (await this.#walk(aim.to))
    if (aim.do === 'smash') return this.#smash(aim.object)
    if (aim.do === 'trap') return this.disarm(aim.key)
    if (aim.do === 'use') {
      if (aim.uses.length === 0) this.#complain(this.#lacks(aim.object))
      // A lock is a task for whoever is good at it.
      const who = aim.uses.includes('pick') && !AT_ONCE.includes(aim.uses[0]) ? this.#picker(aim.object)?.who ?? this.leader : this.leader
      if (!(await this.#walk(placeOf(this.objectMiddle(aim.object)), true, who, aim.object)) || !who) return
      const uses = this.#usesOf(aim.object)
      // Nobody puts what is in it at risk without having been asked.
      if (uses.length === 1 && uses[0] !== 'smash' || aim.object.kind === 'chest' && uses[0] === 'look' || AT_ONCE.includes(uses[0])) return this.use(aim.object, uses[0]!, who)
      if (uses.length > 0) this.offer = { object: aim.object, uses }
      return this.#o.changed()
    }
    if (aim.do === 'company') {
      if (await this.#walk(aim.to, true)) this.showCompany(true)
      return
    }
    if (aim.do === 'leave') return this.#leave(aim.passage)
    if (aim.do === 'search') {
      const pile = this.game.world.piles[aim.pile]
      if (pile && (await this.#walk(pile, true)) && this.leader) { this.#face(this.leader, pile); this.#search(aim.pile) }
      return
    }
    if (aim.do === 'open') {
      const { opens } = aim.spot
      const talks = opens.startsWith('dialogue.')
      const nobody = talks ? this.#nobodyTalks() : null
      if (nobody) return void this.#complain(nobody)
      if (!(await this.#walk(placeOf(this.spotMiddle(aim.spot)), talks ? 'talk' : true, talks ? this.#visitor() : this.leader))) return
      if (opens.startsWith('dialogue.')) return void (await this.#talkWith(opens, this.spotMiddle(aim.spot)))
      return this.#report([{ type: 'entered', place: opens }])
    }
    if (aim.do === 'attack' && aim.character === null) {
      if (!inTouch(this.game.world, this.deps, aim.id)) return void this.#complain('No way leads to them yet')
      this.#calm = this.game
      return this.#fight([aim.id], opening(aim.id))
    }
    const nobody = aim.do === 'talk' ? this.#nobodyTalks() : null
    if (nobody) return void this.#complain(nobody)
    // Whoever walks along is here already.
    const near = aim.do === 'talk' && this.#active().includes(aim.id) && this.#withLeader().includes(aim.id)
    if (near) this.#halt()
    else if (!(await this.#walk(this.places[aim.id]!, aim.do === 'talk' ? 'talk' : true, aim.do === 'talk' ? this.#visitor() : this.leader))) return
    if (aim.do === 'talk') {
      const wish = this.wishOf(aim.id)
      return void (await (wish ? this.#hearOut(wish) : this.#talkWith(aim.character, undefined, { by: this.#listener([aim.character]) })))
    }
    this.#calm = this.game
    this.#opening = opening(aim.id)
    return this.#report([{ type: 'attacked', character: aim.character!, ...(by ? { by: characterOf(this.game.world, by) } : {}) }])
  }
  /** Why nothing can be done with a thing. */
  #lacks(object: SceneObject): string {
    return this.game.world.objects[object.key] === 'locked' ? ['It is locked', ...this.triedWords(object)].join('. ') : object['with-item']?.without ?? 'Something is missing here'
  }
  /** Why nobody gets through. */
  #shut({ through }: ScenePassage): string {
    const object = this.scene.objects.find((o) => o.key === through)
    return `${object ? nameOfObject(object) : 'The way'} is ${this.game.world.objects[through ?? ''] ?? 'shut'}`
  }
  /** The trap on this square, if somebody of the party can do something about it. */
  #trapAt(point: Point2, to: Location | null): Aim | null {
    if (!to) return null
    const { world } = this.game
    const armed = Object.values(world.game.zones).filter((zone) => zone.trap?.is === 'armed' && zone.squares.length > 0 && trapShown(world.game, zone))
    if (armed.length === 0) return null
    const square = squaresWith(this.deps.ground, world.objects).squareOf(to)
    const zone = square && armed.find((it) => it.squares.includes(space.keyOf(square)))
    const by = zone && bestDisarmer(world, this.deps, zone.id)
    return zone && by ? { do: 'trap', key: zone.id, by, to } : null
  }
  /** Who could make the trap harmless they are asked about. */
  get disarmable(): (Disarmer & { key: string }) | null {
    const key = this.hurdle?.perils.map((p) => p.zone).find((zone) => this.game.world.game.zones[zone]?.trap?.is === 'armed')
    const by = key === undefined ? null : bestDisarmer(this.game.world, this.deps, key)
    return by && { ...by, key: key! }
  }
  /** Whether going on means opening what a trap guards. */
  get guarded(): boolean { return this.hurdle?.perils.some((p) => typeof this.game.world.game.zones[p.zone]?.trap?.guards === 'string') ?? false }
  /** "Pell, 65%". The chance is left out in games that do not show any. */
  disarmWords({ who, chance }: Pick<Disarmer, 'who' | 'chance'>): string { return `${this.nameOf(who)}${this.story.content.settings['show-chance'] ? `, ${chance}%` : ''}` }
  /** Whoever is best at it goes there and tries. */
  async disarm(key: string): Promise<void> {
    if (!this.roaming) return
    this.hurdle = null
    this.offer = null
    this.#braves = null
    const by = bestDisarmer(this.game.world, this.deps, key, this.#withLeader())
    if (!by) return this.#complain('Nobody here can disarm it')
    const spot = trapSpot(this.game.world, this.deps, by.who, key)
    if (!spot) return this.#complain(`${this.nameOf(by.who)} does not get there`)
    // Whatever stops them on the way, this is what they go on with.
    this.#turned = { do: 'trap', key, by, to: spot }
    const at = this.places[by.who]!
    if (Math.hypot(at.x - spot.x, at.y - spot.y) > 0.05 && !(await this.#walk(spot, false, by.who))) return
    const zone = this.game.world.game.zones[key]
    const guarded = this.scene.objects.find((o) => o.key === zone?.trap?.guards)
    const square = zone?.squares[Math.floor((zone.squares.length - 1) / 2)]
    if (guarded) this.#face(by.who, this.objectMiddle(guarded))
    else if (square) { const { x, y } = space.fromKey(square); this.#face(by.who, { x: x + 0.5, y: y + 0.5 }) }
    if (this.#order({ do: 'disarm', who: by.who, trap: key }) && this.game.world.game.zones[key]?.trap?.is === 'armed') this.#mention(['It is still armed', ...this.#triedBy(triedTrap(this.game.world, this.deps, key, [by.who]))].join('. '))
    this.#o.changed()
  }
  async #leave(passage: ScenePassage): Promise<void> {
    if (!passageOpen(passage, this.game.world)) return this.#complain(this.#shut(passage))
    const { x, y, height } = this.passages.find((p) => p.key === passage.key)!.at
    if (!(await this.#walk(this.deps.ground.locate(x, y, height) ?? { x, y, layer: 0 }, true))) return
    if (!passageOpen(passage, this.game.world)) return this.#complain(this.#shut(passage))
    const go = async () => {
      this.game = { ...this.game, world: { ...this.game.world, journey: { to: passage.to, arrive: passage.arrive ?? null, through: passage.key } } }
      await this.#go()
    }
    const { leader } = this
    const others = leader === null ? [] : this.#active().filter((id) => !this.#withLeader().includes(id))
    if (leader === null || others.length === 0) return go()
    // Nobody is left behind by accident.
    this.#halt()
    this.lines = []
    const [names, all] = [listed(others.map((id) => this.nameOf(id))), this.#withLeader().filter((id) => this.#active().includes(id)).map((id) => this.nameOf(id))]
    this.asking = { talk: null, question: { id: 'step', text: `${names} would stay behind.`, options: [{ id: 'all', text: 'Everybody comes along' }, { id: 'yes', text: `Only ${listed(all)} ${all.length === 1 ? 'goes' : 'go'}` }, { id: 'no', text: 'Stay here' }] }, go: async (yes, choice) => {
      if (choice === 'all') this.#order({ do: 'join', who: leader })
      if (yes || choice === 'all') return go()
    } }
    this.#o.changed()
  }
  /** Before a journey: the story may keep them here, and the player may think again. True: nobody minds. */
  async #letGo(journey: Journey): Promise<boolean> {
    if (journey.anyway) return true
    const { world } = this.game
    const stay = () => { this.game = { ...this.game, world: { ...this.game.world, journey: null } } }
    const verdict = this.story.preflight(this.game, { on: 'travel', with: journey.through ?? journey.to, to: journey.to, ...this.#speaker() })
    if (verdict.verdict === 'forbid' || verdict.verdict === 'redirect') {
      stay()
      if (verdict.verdict === 'redirect') await this.#talkWith(verdict.dialogue)
      else this.#complain(verdict.because)
      return false
    }
    const ahead: Report<World> = { world: { ...world, scene: journey.to, journey: null }, events: [{ type: 'travelled', to: journey.to, ...(world.scene === null ? {} : { from: world.scene }) }] }
    return !this.#ask(verdict, ahead, async (yes) => {
      if (yes && (await this.#travel(journey))) return
      stay()
      await this.#go()
    })
  }
  /** One question for everything there is to say before a step: what the story asks, and which quests it would break. False: there is nothing to say. */
  #ask(verdict: Verdict, ahead: Report<World>, go: (yes: boolean) => void | Promise<void>): boolean {
    const ask = verdict.verdict === 'ask' ? verdict.ask : null
    const broken = this.story.content.settings['warn-of-failing'] ? this.story.foresee(this.game, ahead) : []
    if (!ask && broken.length === 0) return false
    this.#halt()
    this.lines = []
    const text = [...(ask ? [ask.text] : []), ...broken.map((it) => it.warning ?? `“${it.name}” will fail.`)].join('\n\n')
    this.asking = { talk: null, question: { id: 'step', text, options: [{ id: 'yes', text: ask?.yes ?? 'Go on' }, { id: 'no', text: ask?.no ?? 'Turn back' }] }, go }
    this.#o.changed()
    return true
  }
  /** On to another scene. False: they stay here after all. */
  async #travel(journey: Journey): Promise<boolean> {
    this.#halt()
    // Where the story sends them, all of them go. Only through a passage somebody can choose to go alone.
    if (journey.through === undefined && this.isSplit) this.#change((world) => ({ ...world, march: { ...world.march, alone: [] } }))
    this.leaving = true
    this.#o.changed()
    const because = this.#o.travel ? await this.#o.travel(journey) : 'Nobody knows the way'
    if (this.#closed) return true
    this.leaving = false
    this.game = { ...this.game, world: { ...this.game.world, journey: null } }
    this.#complain(because ?? 'Nobody knows the way')
    return false
  }
  #trapOn({ key }: SceneObject): string[] {
    const { world } = this.game
    const zone = guardOf(world, key)
    return zone && trapShown(world.game, zone) ? [`On it: ${zone.name}`] : []
  }
  /** What the player should know before they strike. */
  risk(object: SceneObject): string[] {
    if (object.kind !== 'chest' || !this.story.content.settings['show-chance']) return []
    const chance = Math.round(breakageOf(object, this.deps.settings) * 100)
    return [chance > 0 ? `If it is smashed, each thing in it may break: ${chance}%` : 'What is in it survives a blow']
  }
  /** Whoever strikes hardest goes there and does it. */
  async #smash(object: SceneObject): Promise<void> {
    const who = strongest(this.game.world, this.deps, this.#withLeader())
    const { x, y, height = 0 } = this.objectMiddle(object)
    if (!who || !(await this.#walk(this.deps.ground.locate(x, y, height) ?? { x, y, layer: 0 }, true, who, object))) return
    this.#face(who, { x, y })
    this.#order({ do: 'use', who, object: object.key, how: 'smash', through: this.#braves !== null })
    this.#o.changed()
  }
  /** Whoever is best with locks goes there and tries. */
  async #pickLock(object: SceneObject, who: string): Promise<void> {
    const { x, y, height = 0 } = this.objectMiddle(object)
    if (!inReach(this.game.world, who, object) && !(await this.#walk(this.deps.ground.locate(x, y, height) ?? { x, y, layer: 0 }, true, who, object))) return
    this.#face(who, { x, y })
    if (this.#order({ do: 'use', who, object: object.key, how: 'pick', through: this.#braves !== null }) && this.game.world.objects[object.key] === 'locked' && this.complaint === null) this.#complain(['The lock holds', ...this.triedWords(object)].join('. '))
    this.#o.changed()
  }
  /** Does something with a thing one stands at. */
  use(object: SceneObject, how: Use, who = this.leader): void {
    this.offer = null
    if (!who) return
    if (how === 'smash') return void this.#smash(object)
    if (how === 'pick') return void this.#pickLock(object, this.#picker(object)?.who ?? who)
    // Under it lies no floor of this scene, but another scene.
    const way = how === 'jump' ? this.#wayBehind(object) : null
    if (way) return void this.#leave(way)
    const near = inReach(this.game.world, who, object) ? who : this.#active().find((id) => inReach(this.game.world, id, object))
    const { at } = middleOf(object)
    if (near && how !== 'jump') this.#face(near, { x: at[0], y: at[1] })
    this.#order({ do: 'use', who: near ?? who, object: object.key, how, through: this.#braves !== null })
    this.#o.changed()
  }
  /** Opens everything that lies close together. */
  #search(pile: string): void {
    const ids = pilesWith(this.game.world, this.deps.ground, pile, this.story.content.settings.loot.together)
    const { name } = this.game.world.piles[pile]!
    this.#lookThrough(ids, ids.length > 1 ? `${name} and what lies around` : name)
  }
  /** While the player looks back at a fight, what the beaten have left is there already, so that it can be shown and taken. */
  spread(): void { if (this.#spoils?.some((id) => this.game.world.piles[id] && lootState(this.game.world, id) === 'full')) this.#openSpoils() }
  /** The fight is won and everybody has read it: what the beaten have left, all of it at once. */
  #openSpoils(): void {
    const { piles } = this.game.world
    const ids = (this.#spoils ?? []).filter((id) => piles[id] && lootState(this.game.world, id) === 'full')
    this.#spoils = null
    if (ids.length > 0) return this.#lookThrough(ids, ids.length > 1 ? 'What they left behind' : piles[ids[0]!]!.name)
    this.#o.changed()
    void this.#go()
  }
  /** Somebody is beaten without a fight, and the party finds what they had as after one. */
  #findLeft(character: string): void {
    const pile = bodyOf(this.creatureOf(character) ?? character)
    const { world } = this.game
    if (!world.piles[pile] || lootState(world, pile) !== 'full') return
    if (this.story.content.settings.loot['opens-after-a-fight']) this.#spoils = [...new Set([...(this.#spoils ?? []), pile])]
    else this.#tellLeft(stacksOf(this.goodsDeps, itemsIn(world.game, pile)), moneyIn(world, pile))
  }
  #tellLeft(stacks: Stack[], money: number): void {
    if (stacks.length > 0 || money > 0) this.#add('item', 'Left behind', firstInWords(stacks, this.deps.content, money), [...stacks.slice(0, 4).map((it) => pictureOfThing({ ...it.spec, base: it.spec.item }, this.deps.content)), ...(money > 0 ? [COINS] : [])])
  }
  #lookThrough(ids: string[], name: string): void {
    const { world, found } = searched(this.game.world, ids)
    this.#openGoods({ kind: 'containers', name, ids })
    if (found.length > 0) this.#hear(found.map((id) => ({ type: 'looted', who: characterOf(world, id) })), world)
  }
  /** The things of a chest or of somebody fallen, if they can all be taken without a look inside. */
  canTakeAll(hit: Hit | null, aim = this.aim(hit)): boolean {
    if (!this.roaming || this.aims) return false
    if (aim?.do === 'search') return true
    if (aim?.do !== 'use' || aim.object.kind !== 'chest' || aim.object.stash || !['open', 'look'].includes(aim.uses[0] ?? '')) return false
    const { world } = this.game
    const id = containerOf(aim.object)
    // Nobody knows what is in a chest that is still shut.
    return aim.uses[0] === 'open' || moneyIn(world, id) > 0 || itemsIn(world.game, id).length > 0
  }
  /** Goes there and takes everything, money too. The window only opens if something does not fit. */
  async takeAll(hit: Hit | null, aim = this.aim(hit)): Promise<void> {
    if (!this.canTakeAll(hit, aim)) return
    await this.turnTo(aim!)
    if (!this.goods || this.goods.trades) return
    if (this.goods.canTakeAll) this.goods.takeAll()
    else {
      this.#mention('There is nothing in it')
      this.goods.close()
    }
  }
  /** What is for sale in the bag, by the keys of the stacks: what the player has marked, and trade goods. */
  get sale(): readonly string[] {
    const { game } = this
    if (this.#sale?.game !== game) this.#sale = { game, keys: stacksOf(this.goodsDeps, itemsIn(game.world.game, BAG)).filter((s) => isForSale(game.world, this.goodsDeps, s)).map((s) => s.key) }
    return this.#sale.keys
  }
  #sale: { game: Game<StoryWorld>; keys: string[] } | null = null
  get goodsDeps(): GoodsDeps { return goodsDepsOf(this.story, this.deps.content, this.game) }
  /** Marks things for the next merchant, or takes the marks away if all of them have one. Says what is in the way. */
  forSale(keys: readonly string[], on = !keys.every((key) => this.sale.includes(key))): string | null {
    const deps = this.goodsDeps
    const stacks = stacksOf(deps, itemsIn(this.game.world.game, BAG)).filter((s) => keys.includes(s.key))
    const can = stacks.filter((s) => !on || unsellable(deps, s.spec) === null)
    if (can.length === 0) return stacks[0] ? unsellable(deps, stacks[0].spec) : 'nothing to sell'
    this.game = { ...this.game, world: forSale(this.game.world, deps, can.map((s) => s.key), on) }
    this.#mention(on ? `For the next merchant: ${inWords(can, this.deps.content)}` : `Not for sale any more: ${inWords(can, this.deps.content)}`)
    return null
  }
  /** What the party has in its purse and its bag. */
  get purse(): { money: string; now: number; most: number | null } { return { money: coins(moneyIn(this.game.world, BAG), this.deps.content), ...load(this.game.world, this.goodsDeps) } }
  /** Why something may not be put down, or null. */
  keeps(base: string): string | null { return this.fighting ? 'not in a fight' : this.story.mayLose(this.game, base) ? null : 'this may still be needed' }
  /** Lays things from the bag on the ground, where whoever goes first stands. */
  putDown(items: readonly string[]): string | null {
    const { leader } = this
    if (leader === null || this.fighting) return 'not now'
    const deps = { ...this.goodsDeps, ground: this.deps.ground }
    const done = dropItems(this.game.world, deps, leader, items)
    if (!done.ok) return done.because
    this.#hear([], done.world)
    return null
  }
  #openGoods(beside: Beside): void {
    this.#halt()
    const tale = this
    this.goods = new Counter({
      story: this.story, deps: this.deps, get game() { return tale.game }, get leader() { return tale.leader },
      tell: (events, world) => this.#hear(events, world), put: (game) => { this.#goBack(game); this.#settle() },
      complain: (because) => this.#complain(because), say: (text, whole) => this.#mention(text, whole), forSale: (keys, on) => this.forSale(keys, on), changed: () => this.#o.changed(), closed: (it) => void this.#closeGoods(it),
    }, beside)
    this.#o.changed()
  }
  /** Everybody stands still, because a window opens. */
  #halt(): void {
    this.#arrive(false)
    this.#steering = null
    this.offer = null
    this.armed = false
    this.forgetDeed()
    this.journalOpen = false
    this.#sync()
  }
  /** The story hears of it at once. What it makes of it waits until the window closes. */
  #hear(events: Parameters<Story<World>['report']>[1]['events'], world: World): void {
    const done = this.story.report(this.game, { world, events })
    this.game = done.game
    this.#leaveNeedless(done.events)
    this.#tell(this.goods ? done.events.filter((e) => (e.type !== 'gained' && e.type !== 'lost') || this.#isNote(String(e['item']))) : done.events)
    this.#settle()
  }
  async #closeGoods(beside: Beside): Promise<void> {
    this.goods = null
    if (beside.kind === 'shop' && beside.waited) return this.#report([{ type: 'action', action: 'trade', outcome: 'done' }])
    this.#o.changed()
    await this.#go()
  }

  // ---- nights, and who comes along ----

  /** `turning`: only to another page of the book. */
  showCompany(on = !this.company, turning = false): void {
    if (on === this.company || (on && !this.roaming)) return
    if (on) this.#halt()
    this.company = on
    this.#fed = null
    this.#o.changed()
    // What the story has made of it waits until the book is closed.
    if (!on && !turning) void this.#go()
  }
  /** The book is closed, and nothing keeps the story waiting any more. */
  bookClosed(): void { if (this.roaming) void this.#go() }
  /** There is something to read about people: the story shows it, and they are there. */
  get hasCompanions(): boolean { return knownTo(this).length > 0 }
  get roster(): Companion[] { return roster(this.game.world, this.deps) }
  /** Why nobody can change places here, or null. */
  get swapProblem(): string | null { return whyNoSwap(this.game.world, this.deps) }
  /** Why nobody can lie down here, or null. */
  /** What a night would do now for everybody who comes along. Nothing happens yet. */
  get tonight(): Morning[] {
    const { world } = this.game
    const { supper } = this
    return nightBetween(world.game, sleepThrough(world, this.#o.content, this.story.host, supper, { here: this.nightHere }).game, this.#o.content, hungryAt(supper))
  }
  /** What this place does to a night: the risk, what there is to eat, and what it gives. */
  get nightHere(): NightHere { return nightHere(this.game.world, this.deps) }
  /** Whether somebody can come at night in this game at all. */
  get hasRaids(): boolean { return hasRaids(this.deps) }
  /** What there is to eat tonight, and who gets it. Null: nobody has to eat in this game. */
  get supper(): Supper | null { return supperOf(this.game.world, this.deps, this.story.host, this.#fed) }
  /** Whom the player wants to have a ration. Null: whoever needs it most. */
  #fed: readonly string[] | null = null
  /** On the page Camp: somebody gets a ration, or goes without. */
  feed(id: string): void {
    const { supper } = this
    if (!this.company || !supper) return
    if (supper.have === 0) return this.#complain('there is nothing to eat')
    this.#fed = feed(supper, id)
    this.#o.changed()
  }
  /** Somebody would have a good reason to sleep: badly hurt, or without a point of an ability. Not without anything to eat. */
  get tired(): boolean { return this.restProblem === null && this.supper?.have !== 0 && look(this.game.world.game, this.#o.content, (w) => activeParty(w.state).some((id) => !w.creature(id).dead && (healthOf(w, id) <= 0.5 || Object.keys(w.creature(id).abilityDamage).length > 0))) }
  get restProblem(): string | null { return whyNoRest(this.game.world, this.deps) }
  /** Whether there is a camp to go to for the night. */
  get mayVisit(): boolean { return whyNoVisit(this.game.world, this.deps) === null }
  /** The party has gone to a camp and can go back to where it was. */
  get visiting(): boolean { return this.game.world.visit !== null }
  /** Somebody goes home, or comes along. */
  swap(id: string): void {
    const one = this.company ? this.roster.find((c) => c.id === id) : undefined
    if (!one) return
    if (one.because !== null) return this.#complain(one.because)
    const who = characterOf(this.game.world, id)
    const verdict = this.story.preflight(this.game, { on: 'swap', with: who, ...this.#speaker() })
    if (verdict.verdict === 'forbid') return this.#complain(verdict.because)
    if (verdict.verdict === 'redirect') { this.company = false; return void this.#talkWith(verdict.dialogue) }
    const step = { world: swap(this.game.world, this.deps, id), events: [{ type: one.as === 'reserve' ? 'comes-along' : 'stays-home', who }] }
    // The page makes room for the question, and comes back after it.
    if (this.#ask(verdict, step, (yes) => { if (yes) this.#hear(step.events, step.world); this.showCompany(true) })) this.company = false
    else this.#hear(step.events, step.world)
  }
  #speaker(): { by?: string } { return this.leader ? { by: characterOf(this.game.world, this.leader) } : {} }
  /** To the camp for the night, or back from it. */
  visit(on: boolean): void {
    if (!this.company) return
    const world = on ? visitCamp(this.game.world, this.deps) : leaveCamp(this.game.world, this.deps)
    if (world === this.game.world) return
    this.game = { ...this.game, world }
    this.#settle()
    if (!on) this.showCompany(false)
  }
  /** Everybody who has something to say and is there, the most urgent first. */
  get wanting(): readonly Wish[] {
    const { now, leader } = this
    // Asked for every picture, and only another state of the story has another answer.
    if (this.#wishes?.of !== now || this.#wishes.leader !== leader) this.#wishes = { of: now, leader, all: this.story.wanting(now).flatMap((w): Wish[] => {
      const id = this.creatureOf(w.who)
      const people = w.people.map((c) => this.creatureOf(c))
      return id === null || this.#listener(w.people) === null ? [] : [{ ...w, id, beside: people.every((c) => c !== null && isBeside(now.world, this.deps, c)) }]
    }) }
    return this.#wishes.all
  }
  #wishes: { of: Game<World>; leader: string | null; all: Wish[] } | null = null
  /** What somebody wants to talk about here and now, away from any rest. */
  wishOf(id: string): Wish | null { return this.wanting.find((w) => w.id === id && !w.onlyAtRest) ?? null }
  /** Everybody the player should talk to right now, once each: whoever wants to talk, and whoever has a speech bubble. */
  get signs(): readonly { id: string; character: string }[] {
    const { now } = this
    if (this.#signs?.of !== now || this.#signs.wishes !== this.wanting) {
      const all = [...this.wanting.filter((w) => !w.onlyAtRest).map((w) => ({ id: w.id, character: w.who })), ...this.story.bubbles(now).flatMap(({ who }) => { const id = this.creatureOf(who); return id === null || this.#listener([who]) === null ? [] : [{ id, character: who }] })]
      this.#signs = { of: now, wishes: this.wanting, all: all.filter((it, i) => all.findIndex((other) => other.id === it.id) === i) }
    }
    return this.#signs.all
  }
  #signs: { of: Game<World>; wishes: readonly Wish[]; all: { id: string; character: string }[] } | null = null
  /** Whether there is a sign over their head. */
  hasSign(id: string): boolean { return this.signs.some((it) => it.id === id) }
  /** Those who speak up by themselves at the next rest, as things stand. */
  get speakUp(): readonly Wish[] {
    const beside = this.wanting.filter((w) => w.beside)
    return [...beside.filter((w) => w.at === 'evening'), ...beside.filter((w) => w.at === 'morning')].slice(0, this.story.content.settings['scenes-at-rest'])
  }
  /** Who walks up to somebody to talk: the one who does the talking, if they are along. */
  #visitor(): string | null { return this.#withLeader().includes(this.talker ?? '') ? this.talker : this.leader }
  /** Who of the party listens to them: whoever does the talking, unless they are the ones who talk. */
  #listener(people: readonly string[]): string | null {
    const { world } = this.now
    const others = this.#active().filter((id) => !people.includes(characterOf(world, id)))
    const main = this.creatureOf(this.story.host.party(world).main)
    return [this.talker, this.leader, main].find((id) => id !== null && others.includes(id)) ?? others[0] ?? null
  }
  /** Somebody gets to say what they want to talk about. */
  #hearOut(wish: Wanting): Promise<boolean> { return this.#talkWith(wish.dialogue, undefined, { by: this.#listener(wish.people), other: this.creatureOf(wish.who) }) }
  /** The player sits down with somebody, from the page about the camp. */
  hearOut(dialogue: string): void {
    if (!this.company && !this.roaming) return
    const wish = this.wanting.find((w) => w.dialogue === dialogue && w.beside)
    if (!wish) return
    if (this.roaming) this.#halt()
    this.company = false
    void this.#hearOut(wish)
  }
  /** Eight hours of sleep. Before them, and after them, the story and those who want to talk have their say. */
  rest(): void {
    if (!this.company && !this.roaming) return
    if (this.roaming) this.#halt()
    const because = this.restProblem
    if (because !== null) return this.#complain(because)
    const camp = campOf(this.game.world, this.deps)?.key
    const verdict = this.story.preflight(this.game, { on: 'rest', with: camp ?? 'nowhere', ...this.#speaker() })
    if (verdict.verdict === 'forbid') return this.#complain(verdict.because)
    this.company = false
    if (verdict.verdict === 'redirect') return void this.#talkWith(verdict.dialogue)
    const { supper } = this
    const fed = this.#fed === null ? {} : { fed: this.#fed }
    const lieDown = () => {
      this.#hear([{ type: 'rest-begins', kind: 'night', ...(camp === undefined ? {} : { camp }) }], { ...this.game.world, resting: { kind: 'night', phase: 'evening', since: this.game.story.log.at(-1)?.n ?? 0, ...fed } })
      void this.#go()
    }
    const slept = { world: sleepThrough(this.game.world, this.#o.content, this.story.host, supper, { here: this.nightHere }), events: [{ type: 'rested', kind: 'night', ...(camp === undefined ? {} : { camp }) }] }
    if (!this.#ask(verdict, slept, (yes) => { if (yes) lieDown() })) lieDown()
  }
  /** Nothing of the story is left to do, and the party is at rest: somebody speaks up, or everybody sleeps, or it is over. */
  async #restOn(resting: NonNullable<World['resting']>): Promise<void> {
    // The night is still on the screen.
    if (this.night) return
    if (resting.phase === 'raid') {
      const by = (resting.by ?? []).filter((id) => this.game.world.game.creatures[id]?.dead === false)
      if (by.length > 0) return this.#fight(by)
      this.game = { ...this.game, world: { ...this.game.world, resting: null } }
      return
    }
    const { content } = this.story
    const heard = this.game.story.log.filter((e) => e.n > resting.since && e.type === 'talk' && content.find('dialogue', String(e['dialogue']))?.['wants-to-talk'] !== undefined).length
    const wish = heard < content.settings['scenes-at-rest'] ? this.wanting.find((w) => w.at === resting.phase && w.beside) : undefined
    // Once somebody has begun, the rest goes on from there.
    if (wish && (await this.#hearOut(wish))) return
    if (resting.phase === 'evening') return this.#sleep()
    this.game = { ...this.game, world: { ...this.game.world, resting: null } }
  }
  /** What the story makes of the night comes when somebody gets up. */
  async #sleep(): Promise<void> {
    const because = this.restProblem
    if (because !== null) {
      this.game = { ...this.game, world: { ...this.game.world, resting: null } }
      return this.#complain(because)
    }
    // Nothing changes before it is dark.
    if (this.#o.dream) {
      this.busy = true
      await this.#o.dream()
      this.busy = false
      if (this.#closed) return
    }
    const before = this.game.world
    const camp = campOf(before, this.deps)?.key
    // The evening may have changed who is there and what is in the bag.
    const supper = supperOf(before, this.deps, this.story.host, before.resting?.fed ?? null)
    const here = nightHere(before, this.deps)
    const { world: dark, raid, problems } = raidTonight(before, this.deps)
    this.#toldBuilder(problems)
    const world = sleepThrough(dark, this.#o.content, this.story.host, supper, { here, ...(raid ? { hours: raid.hours } : {}) })
    this.night = nightBetween(before.game, world.game, this.#o.content, hungryAt(supper))
    this.#watched = null
    if (raid) {
      this.raid = { hours: raid.hours }
      return this.#hear([{ type: 'raided', hours: raid.hours, ...(camp === undefined ? {} : { camp }) }], { ...world, resting: { ...before.resting!, phase: 'raid', by: raid.by } })
    }
    this.#hear([{ type: 'rested', kind: 'night', ...(camp === undefined ? {} : { camp }) }], { ...world, resting: before.resting && { ...before.resting, phase: 'morning' } })
  }
  /** Something for whoever builds the game, once each: it is in the log. */
  #toldBuilder(problems: readonly string[]): void {
    const fresh = problems.filter((text) => !this.#warned.has(text))
    for (const text of fresh) this.#warned.add(text)
    this.session.narrate(fresh.map((text) => ({ who: null, text })))
  }
  readonly #warned = new Set<string>()
  /** The night is over. */
  async wake(): Promise<void> {
    if (!this.night) return
    const { raid } = this
    ;[this.night, this.raid] = [null, null]
    this.#o.changed()
    if (!raid) await this.ready.morning()
    await this.#go()
  }

  /** Opens a shop, if its merchant lets anybody in. */
  #shop(merchant: string, waited: boolean): boolean {
    const by = this.leader && characterOf(this.game.world, this.leader)
    const visit = this.story.shop(this.game, merchant, by ?? undefined)
    if (!visit.open) { this.#complain(visit.because); return false }
    this.#openGoods({ kind: 'shop', merchant, by, waited })
    return true
  }
  decline(): void { this.offer = null; this.hurdle = null; this.#o.changed() }
  /** Through what hurts, after they have been asked. */
  async goThrough(): Promise<void> {
    const { hurdle } = this
    if (!hurdle || !this.roaming || hurdle.for < READING) return
    if (hurdle.aim) return this.turnTo(hurdle.aim)
    this.hurdle = null
    // What was only noticed lies ahead. The next step shows whether there is a way around.
    if (hurdle.found) return this.#o.changed()
    this.#braves = { in: false, stick: true }
    this.#o.changed()
  }
  /** Somebody goes on their own, or back to the others. */
  stay(who: string, on: boolean): void { if (this.roaming) { this.#order({ do: 'stay', who, on }); this.#o.changed() } }
  /** Everybody on their own, or all together again around the leader. */
  split(on = !this.isSplit): void {
    if (!this.roaming || this.leader === null) return
    this.#order(on ? { do: 'split' } : { do: 'join', who: this.leader })
    this.#o.changed()
  }
  /** Is anybody of the party on their own? */
  get isSplit(): boolean { return this.#active().some((id) => this.isAlone(id)) }
  /** The player has picked somebody else. While they are not all together, that changes who is meant by the party. */
  lead(who: string): void { if (this.roaming && this.isSplit && this.game.world.march.leader !== who) this.#order({ do: 'lead', who }) }
  /** The leader, and everybody who walks with them. */
  #withLeader(): string[] { return this.leader === null ? [] : groupOf(this.game.world, this.#o.content, this.leader) }
  /** They wait in another scene. */
  isAway(who: string): boolean { return isElsewhere(this.now.world, who) }
  isAlone(who: string): boolean { return this.game.world.march.alone.includes(who) }
  get formation(): string { return this.game.world.march.formation }
  /** The leader and whoever walks with them on tiptoe, or not any more. */
  get sneaking(): boolean { return this.leader !== null && this.game.world.sneaking.includes(this.leader) }
  sneak(on = !this.sneaking): void {
    if (!this.roaming) return
    this.#watched = null
    this.#order({ do: 'sneak', ...(this.leader === null ? {} : { who: this.leader, with: true }), on })
    // What it is worth before the dice fall. They may fall before the next picture.
    void [this.#gaze(), this.footing, this.standings]
    this.#o.changed()
  }
  /** Round by round without a fight. */
  /** For the bar: whether time is counted. */
  get rounds(): boolean { return this.inRounds }
  get inRounds(): boolean { return this.game.world.rounds !== null }
  setRounds(on = !this.inRounds): void {
    if (!this.roaming) return
    this.#arrive(false)
    this.#order({ do: 'rounds', on })
    this.halts = 0
    this.#o.changed()
  }
  endRound(): void {
    if (!this.roaming || !this.inRounds) return
    this.#arrive(false)
    this.#before = this.places
    this.#order({ do: 'end-round' })
    this.#o.changed()
  }
  /** So often somebody wanted to go on round by round and had no way left. It counts up, so that the screen can say so every time. */
  halts = 0
  /** This try has been counted. */
  #halted = false
  #countHalt(wanted: boolean): void {
    if (!wanted || this.#halted || !this.inRounds || !this.leader || this.leftOf(this.leader) > 0) return
    this.#halted = true
    this.halts++
    this.#o.changed()
  }
  /** Feet a hero has left in this round. */
  leftOf(who: string): number {
    const { world } = this.game
    return Math.max(0, Math.round((strideOf(world, this.#o.content, who) - (world.rounds?.gone[who] ?? 0)) * 5))
  }
  form(formation: string): void { this.#order({ do: 'form', formation }); this.#o.changed() }
  /** The shapes they can walk in, those of the player last. */
  get shapes(): ShapeNow[] { return shapesOf(this.game.world) }
  /** Puts somebody somewhere else in the shape that is on. One of the engine becomes a copy of the player's own by that. */
  putAt(who: string, back: number, side: number): void { this.#order({ do: 'stand', who, at: [back, side] }); this.#o.changed() }
  copyShape(): void { this.#order({ do: 'copy-shape' }); this.#o.changed() }
  dropShape(formation: string): void { this.#order({ do: 'drop-shape', formation }); this.#o.changed() }
  /** Walks by hand, in a direction on the ground, until told otherwise. */
  steer(direction: [number, number] | null): void {
    if (direction && !this.roaming) return
    if (direction && !this.#steering) {
      this.#arrive(false, this.leader)
      this.offer = null
      if (this.hurdle?.aim) this.hurdle = null
      if (!this.#braves?.stick) this.#braves = null
    }
    if (!direction || !this.#steering) this.#halted = false
    if (direction) this.#walks++
    this.#steering = direction
  }
  /** Says whether they arrived. Another order in between means they did not. */
  async #walk(to: Location, near: boolean | 'talk' = false, who = this.leader, object?: SceneObject): Promise<boolean> {
    this.#arrive(false, who)
    this.#steering = null
    this.#halted = false
    const walk = ++this.#walks
    if (!who) return false
    this.#sync()
    if (object && inReach(this.game.world, who, object)) return true
    const order = { do: 'go', who, to, near, through: this.#braves !== null } as const
    if (this.#isFar(order) && !(await this.#lookAhead(order, walk))) return false
    if (!this.#order(order) || this.hurdle) return false
    if (!this.game.world.walks[who]) return true
    this.#o.changed()
    return new Promise((resolve) => { this.#journey = { who, done: resolve } })
  }
  #isFar({ who, to }: { who: string; to: Location }): boolean {
    const from = this.places[who]
    return this.#o.ways !== undefined && from !== undefined && Math.hypot(from.x - to.x, from.y - to.y) >= FAR
  }
  /** Has a long way looked for elsewhere. If the world has changed meanwhile, the order finds its own. False: somebody wants something else by now. */
  async #lookAhead(order: Extract<Order, { do: 'go' }>, walk: number): Promise<boolean> {
    const query = wayAheadOf(this.game.world, order, this.deps)
    if (!query) return true
    const way = await this.#o.ways!(this.deps.ground, query)
    if (walk !== this.#walks || this.#closed || !this.roaming) return false
    rememberWay(this.deps.ground, query, way)
    return true
  }
  /** `next`: who has got another order. Whoever does not walk with them finishes the way, but does nothing at its end. */
  #arrive(arrived: boolean, next: string | null = null): void {
    const journey = this.#journey
    this.#journey = null
    if (!journey) return
    const goesOn = next !== null && !groupOf(this.game.world, this.#o.content, next).includes(journey.who)
    if (!arrived && !goesOn) this.#order(next === null ? { do: 'stop' } : { do: 'stop', who: journey.who })
    journey.done(arrived && !this.#closed)
    this.#o.changed()
  }
  /** One order to the world. What comes of it is shown and told to the story. */
  #order(order: Order): boolean {
    this.#sync()
    const done = act(this.game.world, order, this.deps)
    if (!done.ok) return this.#complain(done.because), false
    const { world, events } = done
    const before = this.game.world
    const news = world.game !== before.game
    // First of all, so that nobody who hears of the news shows what has come of the dice.
    this.#crept.push(...events.flatMap((e) => (e.type === 'rules' && e.event.type === 'crept' ? [e.event] : [])))
    this.game = { ...this.game, world }
    if (news) this.session.put(world.game)
    this.session.record(events.flatMap((e) => (e.type === 'rules' ? [e.event] : [])), world.game)
    if (events.length > 0) this.#happened(events, news, before)
    return true
  }
  #happened(events: RunEvent[], news: boolean, before: World): void {
    const { screen, content } = this.#o
    const { world } = this.game
    const rules = events.flatMap((e) => (e.type === 'rules' ? [e.event] : []))
    const finds = rules.flatMap((e) => findsOf(e, content))
    if (finds.length > 0) screen.tell?.(finds)
    this.#showCrept(events.some((e) => e.type === 'noticed'))
    // Slipping is not shown on the road, getting up is.
    if (rules.length > 0) void screen.play(cuesFor(rules, world.game, content).map((step) => step.filter((c) => c.type !== 'posture' || c.posture === 'standing')))
    const changed = events.filter((e) => e.type === 'object')
    if (changed.length > 0 || rules.some((e) => e.type === 'found')) screen.setStates(statesShown(world, this.scene))
    if (events.some((e) => e.type === 'fell')) { this.#before = world.places; screen.setActors(this.#views(this.people)) }
    for (const e of events) {
      if (e.type === 'suspects') this.#warn(e.sees ? `${this.nameOf(e.by)} has seen something, and comes to look` : `${this.nameOf(e.by)} has heard something`)
      if (e.type === 'calms' && this.people.includes(e.by)) this.#mention(`${this.nameOf(e.by)} has found nothing, and goes back`)
      if (e.type === 'spotted') { const posed = this.#posed(e.who); this.#warn(posed ? `${this.nameOf(e.by)} sees through it: the ${posed.toLowerCase()} is no ${posed.toLowerCase()}` : `${this.nameOf(e.by)} notices ${this.nameOf(e.who)} lying in wait`); this.#show() }
    }
    const smashed = events.find((e) => e.type === 'smashed')
    let note: string | undefined
    if (smashed) {
      const { x, y, height = 0 } = this.objectMiddle(this.scene.objects.find((o) => o.key === smashed.object)!)
      void screen.play([[{ type: 'cast', who: smashed.who, color: '#d8c7a0', at: { x, y } }], ...(smashed.broken ? [[{ type: 'burst' as const, squares: [`${Math.floor(x)},${Math.floor(y)}`], color: '#c9a36a', height }]] : [])])
      const gone = [...(smashed.lost.length > 0 ? [`Broken: ${smashed.lost.join(', ')}`] : []), ...(smashed.money > 0 ? [`${coins(smashed.money, this.deps.content)} scattered`] : [])]
      note = !smashed.broken ? 'It still holds' : gone.length > 0 ? gone.join('. ') : 'Nothing in it broke'
      this.#mention(note)
    }
    const noticed = events.find((e) => e.type === 'noticed')
    if (noticed && this.roaming) {
      if (!this.#o.opens) this.#warn(noticed.ambush ? 'An ambush!' : `${this.nameOf(noticed.by)} has noticed ${this.nameOf(noticed.who)}`)
      this.#calm = this.game
      const { by, who } = noticed
      // Whoever comes out of hiding is there when the moment stands still, and not only with the first move.
      if (noticed.ambush || this.#posed(by)) this.#show()
      return void this.#fight([by], { noticed: { by, who }, ...(noticed.ambush ? { first: by, unaware: this.#active() } : {}) })
    }
    const sighted = events.find((e) => e.type === 'sighted')
    if (sighted && this.roaming && this.#o.stops?.() !== false) {
      // The stick is let go of, but a way that was chosen goes on afterwards.
      this.#steering = null
      this.meeting = { do: 'sight', foes: sighted.foes, who: sighted.who }
      this.#o.changed()
    }
    const stopped = events.find((e) => e.type === 'stopped')
    if (stopped && (stopped.found !== undefined || this.#journey?.who === stopped.who || this.#withLeader().includes(stopped.who))) this.#stopBefore(stopped.who, stopped.perils, stopped.found !== undefined)
    const looks = events.find((e) => e.type === 'looks')
    if (looks) this.#openGoods({ kind: 'containers', name: this.#nameOfContainer(looks.container), ids: [looks.container], ...(note === undefined ? {} : { note }) })
    const { who } = this.#journey ?? {}
    if (who !== undefined && events.some((e) => e.type === 'arrived' && e.who === who)) this.#arrive(true)
    const passed = events.flatMap((e) => (e.type === 'passed' ? [e] : []))
    const heard = events.flatMap((e): OutsideEvent[] => (e.type === 'passed' ? [{ type: 'passed', trigger: e.trigger, who: characterOf(world, e.who), sneaking: e.sneaking }] : e.type === 'object' ? [{ type: 'object', object: e.object, state: e.state }] : e.type === 'used-item' ? [{ type: 'used-item', object: e.object, item: e.item, gone: e.gone }] : []))
    const spent = events.flatMap((e) => (e.type === 'needless' || (e.type === 'used-item' && e.gone) ? [e.item] : []))
    // The story counts what the party had before, so that it knows what is gone.
    if (heard.length > 0 || spent.length > 0) void this.#report(heard, world, { spent, before, ...(passed.length > 0 ? { by: characterOf(world, passed[0]!.who), says: passed.flatMap((e) => this.scene.triggers.find((it) => it.key === e.trigger)?.says ?? []) } : {}) })
    else if (news) this.#o.changed()
  }
  /** They have come up to something bad. Nobody has arrived, so nothing happens that waited for it. */
  #stopBefore(who: string, perils: Peril[], found = false): void {
    const aim = this.#steering ? null : this.#turned
    if (found) {
      // All of them stand still, also whoever was led by hand.
      this.#steering = null
      this.#braves = null
    }
    const asked = this.hurdle
    this.hurdle = { who, led: this.leader, perils, aim, for: asked && asked.aim === aim ? asked.for : 0, ...(found ? { found: true as const } : {}) }
    if (this.#journey && (found || this.#journey.who === who)) {
      const { done } = this.#journey
      this.#journey = null
      done(false)
    }
    if (!asked) this.#o.changed()
  }
  /** The question goes away with what it is about: the fire is out, or the stick leads elsewhere. */
  #mindHurdle(before: Place | undefined): void {
    const { hurdle, leader } = this
    if (this.#braves && this.#steering && leader) {
      const inside = standsInHarm(this.game.world, this.deps, leader)
      if (this.#braves.in && !inside) this.#braves = null
      else if (inside) this.#braves.in = true
    }
    if (!hurdle) return
    const now = leader && this.places[leader]
    const away = hurdle.aim === null && now && before && Math.hypot(now.x - before.x, now.y - before.y) > 0.05
    if (!away && this.leader === hurdle.led && hurdle.perils.some((p) => { const zone = this.game.world.game.zones[p.zone]; return zone && zone.trap?.is !== 'sprung' && zone.trap?.is !== 'disarmed' })) return
    this.hurdle = null
    this.#o.changed()
  }
  #nameOfContainer(id: string): string {
    const object = this.scene.objects.find((o) => o.kind === 'chest' && containerOf(o) === id)
    return object ? nameOfObject(object) : 'Chest'
  }
  /** Lets time go by, in seconds. While somebody talks or fights it stands still here. */
  tick(seconds: number): void {
    if (this.#closed) return
    if (!this.fighting && this.#o.holds?.()) return this.#pose(true)
    this.#freeFor = this.roaming ? this.#freeFor + seconds : 0
    if (this.#cutOff.length > 0 && this.#freeFor > SETTLES) {
      this.#remarks.unshift(...this.#cutOff.splice(0).filter(({ who }) => this.isHere(who)))
    }
    if (this.#remarks.length > 0 && !this.talk && !this.#showing) this.#o.bark?.(this.#remarks.splice(0))
    if (this.#lingering !== null && (this.#lingering -= seconds) <= 0) {
      this.#lingering = null
      void this.goOn()
    }
    if (this.fighting) return
    this.#showCrept()
    this.#noticeClothes()
    this.#noticeReading()
    if (this.#spoils && !this.talk && !this.asking && !this.#showing && !this.#o.cheers?.()) this.#openSpoils()
    this.#showing?.run.tick(seconds)
    this.#sinceLook += seconds
    if (this.#near) this.#near.for += seconds
    this.#atPin()
    if (this.hurdle) this.hurdle.for += seconds
    const speed = this.#o.speed?.() ?? 1
    if (this.roaming) {
      this.#spare += Math.min(0.25, seconds) * BEATS * (Number.isFinite(speed) ? speed : 20)
      while (this.#spare >= 1 && this.roaming) {
        this.#spare--
        this.#beat()
      }
      if (this.strike && this.game.world.beat % 5 === 0 && !this.strike.refresh(this.game.world)) { this.forgetDeed(); this.#o.changed() }
    }
    this.#pose()
  }
  #beat(): void {
    // The marks of what guards see move with them, and their eyes fill up.
    if (this.game.world.beat % 5 === 0 && (this.sneaking || this.#eyed())) this.#o.changed()
    // What reaches somebody from here lights up in the bar.
    const glance = this.leader === null ? '' : this.#glance(this.leader)
    if (glance !== this.#glanced) {
      this.#glanced = glance
      if (this.#foes?.ids.length || foesInSight(this.game.world, this.deps).length > 0) this.#o.changed()
    }
    this.#spoke = false
    const { leader } = this
    const haste = this.#hasten()
    this.#before = this.places
    const wanted = this.#steering !== null || (leader !== null && this.game.world.walks[leader] !== undefined)
    if (this.#steering && leader) this.#order({ do: 'steer', who: leader, direction: this.#steering, beats: 1, haste, through: this.#braves !== null })
    else this.#order({ do: 'pass', beats: 1, haste })
    this.#mindHurdle(leader ? this.#before[leader] : undefined)
    this.#countHalt(wanted)
  }
  /** Somebody has another eye than when it was asked last. */
  #eyed(): boolean {
    const now = this.eyes.map((it) => `${it.id} ${it.full.toFixed(2)}`).join()
    const other = now !== this.#eyesShown
    this.#eyesShown = now
    return other
  }
  #eyesShown = ''
  /** A conversation has just ended, and no time has gone by since. */
  #spoke = false
  /** Whoever walks gets faster little by little, and slows down at once when an enemy comes into sight, so that nobody runs into a fight. */
  #hasten(): number {
    if (this.#rushes) return RUN
    const most = this.#o.haste?.() ?? 1
    const walks = this.#steering !== null || Object.keys(this.game.world.walks).length > 0
    if (most <= 1 || !walks) return 1 + (this.#hurry = 0)
    this.#wary = nearDanger(this.game.world, this.deps) ? CALM : Math.max(0, this.#wary - 1)
    this.#hurry = Math.min(1, Math.max(0, this.#hurry + (this.#wary > 0 ? -BRAKE : RISE)))
    return 1 + (most - 1) * this.#hurry
  }
  /** `still`: everybody stops where they are, in the middle of a step. */
  #pose(still = false): void {
    const speed = this.#o.speed?.() ?? 1
    // Nobody talks to people on tiptoe.
    const low = this.talk || this.showing || this.night ? [] : this.game.world.sneaking
    const lights = this.#lights()
    this.#o.screen.pose(this.people.map((id): Pose => {
      const [now, old] = [this.places[id]!, this.#before[id] ?? this.places[id]!]
      const stroll = this.#strolls?.get(id)
      if (stroll) return { id, ...stroll, light: lights[id] ?? null }
      const far = Math.hypot(now.x - old.x, now.y - old.y, (now.height - old.height) / 5)
      return { id, ...this.#between(id), facing: now.facing, pace: !still && this.roaming && far > 0.01 && far < 1.5 ? far * BEATS * (Number.isFinite(speed) ? speed : 1) : 0, ...this.#seat(id), ...(low.includes(id) ? { sneaks: true } : {}), light: lights[id] ?? null }
    }))
  }
  /** Who carries a light. Asked in every picture, and worked out when the game has changed. */
  #lights(): Readonly<Record<string, CarriedLight>> {
    const { game } = this.now.world
    if (this.#lit?.of !== game) this.#lit = { of: game, lights: this.#read((w) => Object.fromEntries(this.people.flatMap((id) => { const light = lightCarriedBy(w, id); return light ? [[id, light]] : [] }))) }
    return this.#lit.lights
  }
  #lit: { of: World['game']; lights: Record<string, CarriedLight> } | null = null
  /** Where somebody is in the picture, between two beats. */
  #between(id: string): { x: number; y: number; height: number } {
    const share = this.roaming ? Math.min(1, this.#spare) : 1
    const [now, old] = [this.places[id]!, this.#before[id] ?? this.places[id]!]
    return { x: old.x + (now.x - old.x) * share, y: old.y + (now.y - old.y) * share, height: old.height + (now.height - old.height) * share }
  }
  #seat(id: string): Pick<ActorView, 'seat'> { const seat = this.fighting && this.session.real.state.encounter?.positions[id] ? null : seatOf(this.now.world, this.scene, this.deps.ground, id); return seat ? { seat } : {} }
  #face(id: string, to: { x: number; y: number }): void {
    this.#change((world) => { const at = world.places[id]; return at ? { ...world, places: { ...world.places, [id]: { ...at, facing: facingTo(at, to, at.facing) } as Place } } : world })
  }

  // ---- talking ----

  /** Whoever the conversation is with by now looks at the party, even if it began behind their back. Once, so that nobody is turned back in the middle of it. */
  #turnAround(voice: string | null): void {
    const id = voice === null || voice === this.#facing ? null : this.creatureOf(voice)
    this.#facing = voice ?? this.#facing
    const front = this.inFront(this.talker)
    const at = front && this.middleOf(front)
    if (id && at && id !== front && !this.#active().includes(id) && movementKept(this.game.world, id) === null) this.#face(id, at)
  }
  #facing: string | null = null

  /** False: it could not begin. */
  async #talkWith(id: string, at?: { x: number; y: number }, { by: speaker = this.talker, other = this.creatureOf(id) }: { by?: string | null; other?: string | null } = {}): Promise<boolean> {
    if (!speaker) return false
    const front = this.inFront(speaker)!
    this.forgetDeed()
    this.#sync()
    this.#calm = this.game
    const middle = this.middleOf(front)
    if (at || (other && other !== front)) this.#face(front, at ?? this.middleOf(other!) ?? middle!)
    if (other && other !== front && middle) this.#face(other, middle)
    const step = this.story.talk(this.game, { with: id, by: characterOf(this.game.world, speaker) })
    const merchant = this.story.merchantOf(id)
    // Whoever has a shop and nothing to say gets down to business.
    if (merchant && step.status === 'rejected' && step.reason.code === 'nothing-to-say') return this.#shop(merchant, false)
    this.lines = []
    this.thing = at ?? null
    this.#spoke = true
    this.#hands.clear()
    await this.#take(step)
    return step.status !== 'rejected'
  }
  /** Who rolls for an option: whom the player wants, otherwise whoever is best at it. */
  rollerOf(option: OptionView): string | undefined {
    if (!option.check?.choices) return undefined
    return this.#hands.get(option.id) ?? this.rollers(option.check)[0]!.roller
  }
  setRoller(option: OptionView, roller: string): void {
    this.#hands.set(option.id, roller)
    if (this.trial && !this.trial.failed) this.trial = { ...this.trial, roller, refused: null }
    this.#o.changed()
  }
  /** Picks an option. */
  async choose(option: OptionView, roller = this.rollerOf(option)): Promise<void> {
    const { talk } = this
    if (!talk || this.busy || this.asking) return
    if (option.state === 'locked') return this.#complain(option.because ?? 'Not possible now')
    if (this.trial) return
    // Only if there is something to decide. Otherwise the die falls at once.
    const view = option.check && this.helpFor(option, roller)
    if (view && view.chance !== 1 && (view.offers.length > 0 || (option.check!.choices?.length ?? 0) > 1)) {
      this.trial = { option: option.id, roller, with: [], kept: [], failed: null, refused: null }
      return this.#o.changed()
    }
    await this.#pick(option, roller)
  }
  /** What the player can say aloud, by option. */
  #answers: ReadonlyMap<string, string>
  /** The last answer is heard: what follows waits for it. */
  #answering = false
  async #pick(option: OptionView, roller: string | undefined, helps: readonly string[] = []): Promise<void> {
    const talk = this.talk!
    const plain = option.id === 'continue' || option.id === 'leave'
    const step = this.story.choose(talk, option.id, { ...(roller === undefined ? {} : { roller }), with: helps })
    if (this.#refuses(step)) return
    // A recording says what stands in the story. An option that a contribution has reworded says something else.
    this.#answering = !plain && this.#answers.get(option.id) === option.text && (this.#o.answer?.(this.#aloud(option.id, talk.speaker, option.text)) ?? false)
    this.#helps = helps
    this.trial = null
    if (option.check) this.#tried = { talk, game: this.game, lines: this.lines, thing: this.thing, seen: this.#seen }
    if (!plain) this.#say({ who: this.creatureOf(talk.speaker), name: this.nameOf(this.creatureOf(talk.speaker) ?? talk.speaker), text: option.text, kind: 'mine', ...(option.deed ? { deed: true as const } : {}) })
    await this.#take(step)
  }
  /** A help that cannot be given after all: nothing has happened, and the window says why. */
  #refuses(step: Step<World>): boolean {
    if (!this.trial || step.status !== 'rejected') return false
    this.trial = { ...this.trial, refused: step.because }
    this.#o.changed()
    return true
  }

  // ---- before a roll, and after one that went wrong ----

  trial: Trial | null = null
  /** What helps with the roll that is thrown now. */
  #helps: readonly string[] = []
  readonly #outlooks = new WeakMap<Talk<World>, Map<string, HelpView | null>>()
  /** What helps with the roll of an answer. Null: it has none, or the game has no help with rolls. */
  helpFor(option: OptionView, roller: string | undefined, helps: readonly string[] = []): HelpView | null {
    const { talk } = this
    if (!talk || !option.check || (!this.story.content.settings['help-with-rolls'] && !talk.tried)) return null
    const known = this.#outlooks.get(talk) ?? new Map<string, HelpView | null>()
    this.#outlooks.set(talk, known)
    const key = JSON.stringify([option.id, roller ?? null, helps])
    const view = known.has(key) ? known.get(key)! : this.story.help(talk, option.id, { roller, with: helps })
    known.set(key, view)
    return view
  }
  /** The roll that is decided about, with what is switched on. */
  get rolling(): { option: OptionView; view: HelpView } | null {
    const { trial, talk } = this
    const option = trial && talk?.view.options.find((o) => o.id === trial.option)
    const view = option && this.helpFor(option, trial.roller, trial.with)
    return view ? { option, view } : null
  }
  #switch(helps: readonly string[]): void {
    this.trial = { ...this.trial!, with: helps, refused: null }
    this.#o.changed()
  }
  /** One help on or off. What has helped with a roll before stays. */
  toggleHelp(id: string): void {
    const { rolling, trial } = this
    if (!rolling || this.busy || trial!.kept.includes(id)) return
    const on = rolling.view.with
    this.#switch(on.includes(id) ? on.filter((it) => it !== id) : [...on, id])
  }
  /** Everything that is worth it, or nothing if something is on. */
  bestHelp(): void {
    const { rolling, trial } = this
    if (!rolling || this.busy) return
    const { with: on, choice } = rolling.view
    this.#switch(on.length > trial!.kept.length ? trial!.kept : [...new Set([...trial!.kept, ...choice])])
  }
  /** The die falls, the first time or once more. */
  async throwDie(): Promise<void> {
    const { rolling, trial, talk } = this
    if (!rolling || !talk || this.busy) return
    const { with: helps } = rolling.view
    if (!trial!.failed) return this.#pick(rolling.option, trial!.roller, helps)
    const step = this.story.again(talk, { with: helps })
    if (this.#refuses(step)) return
    this.#helps = helps
    this.trial = null
    await this.#take(step)
  }
  /** Back to the answers. After a failure: it stands. */
  async holdDie(): Promise<void> {
    const { trial, talk } = this
    if (!trial || !talk || this.busy) return
    this.trial = null
    if (!trial.failed) return this.#o.changed()
    await this.#take(this.story.stand(talk), true)
  }
  async answer(choice: string): Promise<void> {
    const { asking } = this
    if (!asking || this.busy) return
    this.asking = null
    if (asking.talk) return this.#take(this.story.answer(asking.talk, choice))
    this.#o.changed()
    await asking.go(choice === 'yes', choice)
  }
  /** Before the last roll of a conversation. */
  #tried: { talk: Talk<World>; game: Game<World>; lines: Said[]; thing: Tale['thing']; seen: number } | null = null
  /** For whoever tries out a story: whether there was a roll to go back to. */
  get mayUnroll(): boolean { return this.#tried !== null }
  /** Back to the answers before the last roll, whatever came of it. Says why not. */
  unroll(): string | null {
    const tried = this.#tried
    if (!tried) return 'Nobody has rolled in a conversation yet.'
    if (this.#occupied()) return NOT_NOW
    const { arranged } = this.arrangedIn
    this.#halt()
    this.#tried = null
    this.trial = null
    ;[this.talk, this.game, this.lines, this.thing, this.#seen] = [tried.talk, tried.game, tried.lines, tried.thing, tried.seen]
    this.ready.open = false
    this.raid = null
    ;[this.fighting, this.outcome, this.goods, this.map, this.company, this.night, this.offer, this.deed, this.armed] = [false, null, null, null, false, null, null, null, false]
    this.strike = null
    ;[this.#entry, this.#lingering, this.#spoils] = [null, null, null]
    this.#change((world) => ({ ...world, game: withArranged(world.game, arranged) }))
    this.talk = { ...tried.talk, draft: this.now, base: this.game }
    this.#leant = this.#leanings()
    this.#handed = handedIn(this.talk)
    this.moved = []
    this.#moods = {}
    this.#told = this.now.story.log.at(-1)?.n ?? 0
    this.#o.tell?.([])
    this.session.put(this.game.world.game)
    this.#show(true)
    this.#o.changed()
    return null
  }
  /** What the next roll of the party shows, for whoever tries out a game. Null: the dice decide again. Says why not. */
  arrange(natural: number | null, keep = false): string | null {
    if (this.#occupied()) return NOT_NOW
    if (this.fighting) return this.session.arrange(natural, keep)
    this.#sync()
    this.#change((world) => ({ ...world, game: withArranged(world.game, natural === null ? undefined : { natural, side: 'heroes', keep }) }))
    // The answers before the roll are kept apart from the game.
    if (this.talk) this.talk = { ...this.talk, base: this.game }
    else this.session.adopt(this.game.world.game)
    this.#o.changed()
    return null
  }
  /** The rolls one can choose right now, each with what the sides of its die mean. */
  get rollsAhead(): { option: string; title: string; dc: number; faces: string }[] {
    if (this.busy || this.asking) return []
    return (this.talk?.view.options ?? []).filter((option) => !this.trial || option.id === this.trial.option).flatMap((option) => {
      const roller = option.check && option.state === 'open' ? this.trial?.roller ?? this.rollerOf(option) ?? option.check.roller : null
      const last = roller === null ? undefined : this.coatsOf(option, roller)?.at(-1)
      return last ? [{ option: option.id, title: this.skillName(option.check!.skill), dc: option.check!.dc ?? 0, faces: last.faces }] : []
    })
  }
  /** The state in which the wish for the next roll stands. */
  get arrangedIn(): GameState { return this.fighting ? this.session.real.state : (this.talk?.tried?.outcome.world ?? this.now.world).game }
  #occupied(): boolean { return this.busy || this.asking !== null || this.showing || this.leaving || (this.fighting && this.session.real.busy) }
  /** Walks away in the middle, or calls off a step that nobody has taken yet. */
  async leave(): Promise<void> {
    if (this.asking && !this.asking.talk) return this.answer('no')
    const { talk } = this
    if (!talk || this.busy || this.asking) return
    if (this.trial) return this.holdDie()
    const way = talk.view.options.find((o) => o.leave && o.state === 'open')
    if (way) return this.choose(way)
    await this.#take(this.story.leave(talk))
  }
  /** The last line that has been on the screen. */
  #reached = 0
  /** The first line that has not been on the screen yet; from now on all of them have. The window may be made anew meanwhile, as after a shop. */
  firstUnread(): Said | undefined {
    const first = this.lines.find((line) => line.id > this.#reached)
    this.#reached = this.#count
    return first
  }
  /** The fight that has just ended, until the player has read of it. */
  #closing: string | null = null
  #say(line: Omit<Said, 'id'>): void {
    const before = this.#closing === null ? [] : [{ who: null, name: '', text: this.#closing, kind: 'aside' as const, id: ++this.#count }]
    this.#closing = null
    this.lines = [...this.lines, ...before, { ...line, id: ++this.#count }]
  }
  /** `fallen`: everybody has seen the die already. */
  async #take(step: Step<World>, fallen = false): Promise<void> {
    const { screen, changed } = this.#o
    if (step.status === 'rejected') return this.#complain(step.because)
    if (step.status === 'question') {
      this.asking = { talk: step.talk, question: step.question }
      return changed()
    }
    // The die falls before anybody knows what came of it.
    const next = step.status === 'talking' || step.status === 'failed' ? step.talk.draft : step.commit.game
    const { log } = next.story
    const rolls = step.status === 'failed' ? [{ n: 0, at: 0, type: 'check', ...step.roll } as StoryEvent] : fallen ? [] : log.filter((e) => e.n > this.#seen && e.type === 'check')
    const rests = step.status === 'failed' ? [] : log.filter((e) => e.n > this.#seen && isRest(e))
    const healed = step.status === 'failed' ? undefined : log.findLast((e) => e.n > this.#seen && e.type === 'healed')
    const wounds = this.now.world.game
    this.#seen = Math.max(this.#seen, log.at(-1)?.n ?? 0)
    for (const event of rolls) {
      this.busy = true
      changed()
      const one = this.#throwOf(event)
      if (one) {
        await screen.roll([one])
        if (this.#closed) return
        this.#say({ who: one.who, name: this.nameOf(one.who), text: `${one.title}: ${one.natural} ${one.bonus < 0 ? '−' : '+'} ${Math.abs(one.bonus)} = ${one.natural + one.bonus} against ${one.goal}. ${one.word}.${helpedBy(event)}`, kind: 'roll', good: one.good })
        this.session.write(this.#lineOf(event, one))
      }
      this.busy = false
    }
    if (step.status === 'failed') {
      const { roll, talk } = step
      this.talk = talk
      this.trial = { option: roll.check, roller: roll.roller, with: this.#helps, kept: this.#helps, failed: roll, refused: null }
      return changed()
    }
    for (const event of rests) this.#tellRest(event)
    if (healed && rests.length === 0) this.#tellHealed(wounds, next.world.game)
    if (step.status === 'talking') {
      this.moved = this.#movesOf(step.talk.draft)
      const before = this.game
      this.game = step.talk.base
      this.talk = step.talk
      if (step.commit) this.#tellTalk(step.commit.events, before)
      this.#hand(step.talk)
      this.#turnAround(step.talk.view.voice)
      const { lines } = step.talk.view
      for (const line of lines) this.#feel(line.moods ?? {})
      this.#cutOff.push(...(this.#o.bark?.([]) ?? []))
      this.#o.tell?.(lines.map(({ id, voice, text, gestures }) => this.#aloud(id, voice, text, gestures)), this.#answering)
      for (const line of lines) {
        const id = line.voice ? this.creatureOf(line.voice) : null
        this.#say({ who: id, name: line.voice ? this.story.content.nameOf(line.voice) : '', text: line.text, kind: line.voice === null ? 'aside' : 'said' })
      }
      this.#show()
      return changed()
    }
    this.talk = null
    this.#facing = null
    this.moved = []
    this.#moods = {}
    this.#o.tell?.([], this.#answering)
    const before = this.game
    this.game = step.commit.game
    this.#tellTalk(step.commit.events, before)
    this.#settle()
    if (step.status === 'ended') this.lines = []
    await this.#go()
  }
  /** Whether this creature is the hero of the player. */
  isHero(id: string): boolean { return id === this.creatureOf(this.story.host.party(this.now.world).main) }
  /** The faces that the conversation asks for. What is said to everybody takes back what was said to one. */
  #feel(moods: Record<string, string>): void {
    if (moods[EVERYONE]) this.#moods = { [EVERYONE]: moods[EVERYONE] }
    for (const [who, mood] of Object.entries(moods)) { const id = who === EVERYONE ? null : this.creatureOf(who); if (id) this.#moods[id] = mood }
  }
  /** The face somebody makes at this moment of a conversation. Undefined: their own. */
  moodOf(id: string): string | undefined { const mood = this.#moods[id] ?? this.#moods[EVERYONE]; return mood === OWN ? undefined : mood }
  #aloud(id: string, voice: string | null, text: string, gestures?: Record<string, string>, pause = 0): Line {
    return { id, ...(pause > 0 ? { pause } : {}), who: voice ? this.creatureOf(voice) : null, text, ...(gestures ? { gestures: Object.fromEntries(Object.entries(gestures).flatMap(([who, movement]) => { const one = this.creatureOf(who); return one === null ? [] : [[one, movement]] })) } : {}) }
  }
  #remarkOf(event: StoryEvent): Line { return this.#aloud(String(event['line']), String(event['who']), String(event['text']), event['gestures'] as Record<string, string> | undefined, Number(event['pause'] ?? 0)) }
  #throwOf(event: StoryEvent): Throw | null {
    const who = this.creatureOf(String(event['roller']))
    if (!who || typeof event['natural'] !== 'number') return null
    const [natural, bonus, goal, good] = [event['natural'], Number(event['bonus']), Number(event['dc']), event['success'] === true]
    const word = good ? 'Success' : 'Failure'
    return { who, target: null, kind: 'check', what: 'Skill check', title: this.skillName(String(event['skill'])), natural, bonus, parts: this.#partsBehind(event, bonus), total: natural + bonus, goal, against: 'DC', faces: facesOf({ goal, bonus, ...extremes(this.#checkOf(String(event['check']))) }), good, word: event['critical'] ? `Critical ${word.toLowerCase()}` : word }
  }
  /** What the bonus of a roll is made of. */
  #partsBehind(event: StoryEvent, bonus: number): Total['parts'] {
    const home = this.#checkOf(String(event['check']))
    const known = home && this.#partsOf(home, String(event['roller']), this.#helps)
    // What has helped once is gone by now, so the parts are only told if they still come to the same.
    return known?.total === bonus ? known.parts.filter((p) => p.counts && p.value !== 0) : [{ label: 'bonuses', type: 'untyped' as const, value: bonus, source: '', counts: true }]
  }
  /** The same roll for the log, with all its bonuses. */
  #lineOf(event: StoryEvent, { who, title, natural, bonus, parts, good }: Throw): Omit<LogLine, 'seq'> {
    const goal = Number(event['dc'])
    const short = `${this.nameOf(who)}: ${title} ${good ? 'succeeds' : 'fails'}`
    return { tone: good ? 'good' : 'bad', short, text: `${short} (${natural} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)} = ${natural + bonus} vs ${goal}).`, roll: { natural, total: natural + bonus, goal, against: 'DC', good }, details: [{ title: `${title} ${bonus < 0 ? '−' : '+'}${Math.abs(bonus)}`, parts, die: natural, total: natural + bonus }] }
  }
  skillName(skill: string): string {
    const name = checkKind(this.#o.content, skill)?.name ?? skill
    return name.charAt(0).toUpperCase() + name.slice(1)
  }
  #checkOf(option: string): CheckDef | undefined {
    return this.story.content.option(option)?.option.check ?? this.talk?.extra.find((e) => e.option.id === option)?.option.check
  }
  /** The die before it is thrown, one bonus after the other. */
  coatsOf(option: OptionView, roller: string): Coat[] | null {
    const { talk } = this
    const home = this.#checkOf(option.id)
    if (!talk || !home || !option.check || option.check.bonus === undefined) return null
    const { total, parts } = this.#partsOf(home, roller, this.trial?.option === option.id ? this.rolling?.view.with ?? [] : [])
    return coats(parts, { goal: home.dc, bonus: total, ...extremes(home) })
  }
  /** What the bonus of a roll is made of, with everything that helps. */
  #partsOf(home: CheckDef, roller: string, helps: readonly string[]): Total {
    const { settings } = this.story.content
    const { world } = this.talk ? this.talk.draft : this.game
    const checks = [home.skill].flat().map((skill) => ({ skill, dc: home.dc, tags: home.tags, roller, against: this.talk?.view.voice ?? null }))
    const check = checks.length === 1 ? checks[0]! : checks.reduce((a, b) => (partsOfCheck(world, this.#o.content, b).total > partsOfCheck(world, this.#o.content, a).total ? b : a))
    return settings['help-with-rolls'] ? partsWithHelp(world, this.#o.content, { ...check, with: [...helps], notices: home.notices, ...(home.help === 'none' ? { help: 'none' as const } : {}) }, runSettingsOf(settings).prepare) : partsOfCheck(world, this.#o.content, check)
  }
  /** The bonus of the roll that is decided about, piece by piece. */
  get partsAhead(): Total['parts'] {
    const { rolling } = this
    const home = rolling && this.#checkOf(rolling.option.id)
    return home ? this.#partsOf(home, rolling.view.roller, rolling.view.with).parts : []
  }
  /** Who may roll, the best one first. */
  rollers(check: CheckView): { roller: string; chance?: number; bonus?: number; because?: string }[] {
    if (!check.choices) return [check]
    return [...check.choices].sort((a, b) => ('because' in b ? -1 : (b.chance ?? 0)) - ('because' in a ? -1 : (a.chance ?? 0)))
  }

  // ---- what the story starts ----

  /** Somebody puts something on or takes it off. Says why not, if it can't be done. */
  dress(command: AnyCommand): string | null {
    if (!this.roaming) return 'not now'
    this.#sync()
    const done = execute(this.game.world.game, command, this.#o.content)
    if (done.status !== 'done') return done.status === 'rejected' ? done.reason : 'not now'
    this.#wore ??= wornByParty(this.game.world.game)
    return this.restore(done.state, done.events)
  }
  /** What everybody had on before the player began to change it. */
  #wore: Record<string, string[]> | null = null
  /** The story hears what has become of it once the page is closed, so that people can speak of it. */
  #noticeClothes(): void {
    if (!this.#wore || !this.roaming || this.#o.reading?.()) return
    this.#sync()
    const changed = changedClothes(this.#wore, wornByParty(this.game.world.game))
    this.#wore = null
    if (changed.length > 0) void this.#report(changed.map(({ type, creature, item }) => ({ type, who: characterOf(this.game.world, creature), item })))
  }
  /** Puts the rules' part of the game in the place of what is there, such as before a change that is taken back. */
  restore(state: GameState, events: GameEvent[] = []): string | null {
    if (!this.roaming) return 'not now'
    // Whoever has come with a new level stands beside their master, and whoever has gone is gone.
    this.game = { ...this.game, world: arrivals({ ...this.game.world, game: state }, this.deps, this.game.world.ids) }
    this.session.put(state, events)
    this.#o.screen.setActors(this.#views(this.people))
    this.#o.changed()
    return null
  }
  /** What the player has changed by other means, such as who plays whom, belongs to the story too. */
  #sync(): void {
    const { state } = this.session.real
    if (this.fighting || state === this.game.world.game) return
    this.game = { ...this.game, world: { ...this.game.world, game: state } }
  }
  #settle(): void {
    this.session.put(this.game.world.game)
    this.#show()
    this.#o.changed()
  }
  /** Something outside of the story changes it, such as a panel of the game. Says why not. */
  change(effects: Effect[]): string | null {
    if (this.fighting || this.talk || this.asking || this.busy || this.showing || this.leaving) return NOT_NOW
    this.#sync()
    const calm = this.game
    try {
      const done = this.story.report(this.game, { world: this.game.world, events: [], effects })
      const fault = done.problems.find((p) => p.severity === 'error')
      if (fault) return fault.message
      this.#calm = calm
      this.game = done.game
      this.#tell(done.events)
    } catch (error) {
      return (error as Error).message
    }
    this.#settle()
    void this.#go()
    return null
  }
  async #report(events: Parameters<Story<World>['report']>[1]['events'], world = this.game.world, { spent = [], before, by, says = [] }: { spent?: string[]; before?: World; /** Who has brought it about. */ by?: string; /** Barks of the triggers. */ says?: string[] } = {}): Promise<void> {
    this.#learn(events, world, { spent, before, by, says })
    await this.#go()
  }
  /** The story hears of it, and does nothing about it yet. */
  #learn(events: Parameters<Story<World>['report']>[1]['events'], world = this.game.world, { spent = [], before, by, says = [] }: { spent?: string[] | undefined; before?: World | undefined; by?: string | undefined; says?: string[] | undefined } = {}): void {
    // A fight can come of it, and going back leads to right before it. After a deal or a fight it leads to before the word that began all of it.
    if (!this.fighting && !events.some((e) => e.type === 'action')) this.#calm = this.game
    const done = this.story.report(before && spent.length > 0 ? { ...this.game, world: before } : this.game, { world, events, spent, effects: says.map((say) => ({ say })), ...(by === undefined ? {} : { by }) })
    this.game = done.game
    this.#tell(done.events)
    this.#tellMoney(moneyIn(done.game.world, BAG) - moneyIn(world, BAG))
    this.#settle()
  }
  async #go(): Promise<void> {
    for (let i = 0; i < 100 && !this.#closed; i++) {
      // First what somebody has left behind. Closing it goes on here.
      if (this.#spoils) return this.#o.changed()
      const before = this.game
      // Somebody saved in the middle of a deal.
      const { running } = this.game.story
      if (running?.start === 'trade' && this.#shop(String(running.with['merchant']), true)) return
      if (running?.start === 'retrain') { await this.#again(running.with); continue }
      // A fight that was called for and never began, such as after a fault: nothing else of the story goes on before it.
      if (running?.start === 'fight' && !this.fighting) return this.#called(running.with)
      const on = this.story.resume(this.game)
      if (on) return this.#take(on)
      const { journey } = this.game.world
      if (journey) {
        if (!(await this.#letGo(journey))) return
        if (await this.#travel(journey)) return
      }
      const { action, game } = this.story.next(this.game)
      this.game = game
      if (!action) {
        this.lines = []
        // Whoever is still hostile does not wait for an invitation.
        const { hostile, fates } = game.story
        const foes = hostile.filter((c) => game.world.here.includes(c) && !fates[c])
        if (this.leader && (foes.length > 0 || this.#opening.also?.length)) return this.#fight(foes)
        this.#opening = {}
        const { resting } = game.world
        if (resting) await this.#restOn(resting)
        return this.#o.changed()
      }
      if (action.start.startsWith('dialogue.')) {
        if (await this.#talkWith(action.start)) return
        continue
      }
      if (action.start === 'fight') return this.#called(action.with)
      const sequence = this.#o.sequences?.[action.start]
      if (sequence) {
        await this.#perform(action.start, action.with, sequence, before)
        continue
      }
      if (action.start === 'trade' && this.#shop(String(action.with['merchant']), true)) return
      if (action.start === 'retrain') { await this.#again(action.with); continue }
      const [outcome] = this.story.host.vocabulary.actions[action.start]?.outcomes ?? []
      if (action.start !== 'trade') this.#complain(`The Studio cannot show "${action.start}" yet. The story goes on as if it had ended with "${outcome}".`)
      const done = this.story.report(this.game, { world: this.game.world, events: [{ type: 'action', action: action.start, outcome: outcome ?? 'done' }] })
      this.game = done.game
      this.#tell(done.events)
      this.#settle()
    }
  }
  /** The fight the story has called for, and with whoever is hostile anyway. */
  #called(asked: Record<string, Json>): Promise<void> {
    const { world, story } = this.game
    const against = [asked['against'] ?? []].flat().flatMap((id) => this.story.content.members(String(id)))
    return this.#fight([...new Set([...against, ...story.hostile])].filter((c) => world.here.includes(c) && !story.fates[c]))
  }
  /** Somebody learns everything anew, and the party pays for it only then. */
  async #again({ who, gold: price, everything, peoples, 'new-gear': gear }: Record<string, Json>): Promise<void> {
    const gold = Math.max(0, Number(price ?? 0))
    const id = who === undefined ? this.talker : this.creatureOf(String(who))
    const { content } = this.#o
    const purse = moneyIn(this.game.world, BAG) / 100
    const problem = id && isElsewhere(this.game.world, id) ? `${this.nameOf(id)} is not here.` : id ? againProblem(this.game.world.game, content, id, gold, purse) : 'Nobody is there who could learn anew.'
    if (problem) this.#complain(problem)
    this.#o.changed()
    const order = problem ? null : (await this.#o.again?.(id!, { gold, everything: everything === true && this.isHero(id!), peoples: [peoples ?? []].flat().map(String), ...(gear === true ? { newGear: true } : {}) })) ?? null
    if (this.#closed) return
    let { world } = this.game
    let outcome = 'left'
    const before = world.game.creatures[id ?? '']
    const events: OutsideEvent[] = []
    if (order) {
      const done = execute(world.game, order, content)
      if (done.status === 'done') {
        world = { ...world, game: done.state }
        if (gold > 0) world = this.story.host.apply(world, { do: 'pay', with: { gold } }, null)
        outcome = 'done'
        const after = world.game.creatures[id!]!
        if (before?.ancestry && after.ancestry && after.ancestry !== before.ancestry) events.push({ type: 'reborn', from: bareId(before.ancestry), to: bareId(after.ancestry), ...(before.pronoun ? { was: before.pronoun } : {}) })
      } else this.#complain(done.status === 'rejected' ? done.reason : 'Not now.')
    }
    const done = this.story.report(this.game, { world, events: [...events, { type: 'action', action: 'retrain', outcome }] })
    this.game = done.game
    this.#tell(done.events)
    this.#settle()
    this.#o.screen.setActors(this.#views(this.people))
  }
  /** The show may break off or be skipped, and the effects happen all the same. Only an effect that fails takes everything back. */
  async #perform(name: string, params: Record<string, Json>, sequence: Sequence, before: Game<World>): Promise<void> {
    const begun = this.game
    const left = [...(sequence.effects ?? [])]
    const events: StoryEvent[] = []
    let failed: { error: unknown } | null = null
    const next = () => {
      const effect = left.shift()
      if (!effect) throw new Error('It has no further effect.')
      try {
        const done = this.story.report(this.game, { world: this.game.world, events: [], effects: [effect] })
        const fault = done.problems.find((p) => p.severity === 'error')
        if (fault) throw new Error(fault.message)
        this.game = done.game
        events.push(...done.events)
      } catch (error) {
        failed = { error }
        throw error
      }
    }
    // Whatever else has the camera, such as a conversation, gives it back first.
    this.#o.changed()
    const whoIs = (key: string) => (key === 'speaker' ? this.leader : this.creatureOf(key))
    const move = (key: string, movement: string) => {
      const who = whoIs(key)
      if (who === null) throw new Error(`Nobody here is called "${key}".`)
      return this.#o.screen.gesture?.(who, movement) ?? null
    }
    const placeOf = (key: string): [number, number] | null => {
      const [who, spot, way, object] = [whoIs(key), this.scene.spots.find((s) => s.key === key), this.passages.find((p) => p.key === key), this.scene.objects.find((o) => o.key === key)]
      const at = who !== null && this.places[who] ? (strolls.get(who) ?? this.middleOf(who)) : spot ? this.spotMiddle(spot) : way ? way.at : object ? this.objectMiddle(object) : null
      return at && [at.x, at.y]
    }
    const strolls = new Map<string, Stroll>()
    this.#strolls = strolls
    const hidden = new Set<string>()
    this.#unseen = hidden
    const hide = (key: string, away: boolean) => {
      const who = whoIs(key)
      if (who === null && key !== 'party') throw new Error(`Nobody here is called "${key}".`)
      for (const one of who === null ? activeParty(this.game.world.game) : [who]) {
        if (away) hidden.add(one)
        else hidden.delete(one)
      }
      this.#show(true)
    }
    // Only for the eyes and ears: what the story would make of the bark is looked up and thrown away.
    const say = (bark: string, { on, height = 0 }: SequenceVoice) => {
      const { events: told, problems } = this.story.report(this.game, { world: this.game.world, events: [], effects: [{ say: bark }] })
      const fault = problems.find((p) => p.severity === 'error')
      if (fault) throw new Error(fault.message)
      const at = typeof on === 'string' ? placeOf(on) : on
      if (at === null) throw new Error(`Nobody and nothing here is called "${String(on)}".`)
      const lines = told.filter((e) => e.type === 'barked').map((e) => this.#remarkOf(e))
      return lines.length === 0 ? null : this.#o.says?.(lines, at ? { x: at[0], y: at[1], height: this.deps.ground.heightAt(standIn(this.deps.ground, { at })) + height } : null) ?? null
    }
    const walk = (key: string, { from, to, run }: SequenceWalk) => {
      const who = whoIs(key)
      if (who === null) throw new Error(`Nobody here is called "${key}".`)
      const stands = this.places[who]
      if (!stands || !this.people.includes(who)) return null
      const { ground, content } = this.deps
      const { world } = this.game
      const end = (it: SequenceWalk['to']) => {
        if (it === undefined) return stands
        const at = typeof it === 'string' ? placeOf(it) : it
        if (!at) throw new Error(`Nobody and nothing here is called "${String(it)}".`)
        return placeNear(ground, standIn(ground, { at }), { objects: world.objects }, walkerOf(world.game, content, who)) ?? standIn(ground, { at })
      }
      const way = findWay(ground, end(from), end(to), { objects: world.objects }, walkerOf(world.game, content, who, { opens: true }))
      const long = way?.points.reduce((sum, p, i) => sum + (i === 0 ? 0 : p.cost), 0) ?? 0
      if (!way || !(long > 0)) return null
      const pace = run ? RUNNING : STROLLING
      return {
        seconds: long / pace,
        step: (gone: number) => {
          const { at } = along(way, gone * pace)
          const old = strolls.get(who)
          const over = gone * pace >= long
          // Where they really stand they also look where they really look.
          if (over && to === undefined) return void strolls.delete(who)
          strolls.set(who, { x: at.x, y: at.y, height: ground.heightAt(at), facing: over ? old?.facing ?? stands.facing : facingTo(at, along(way, gone * pace + 0.3).at, old?.facing ?? stands.facing), pace: over ? 0 : pace })
        },
      }
    }
    const run = new Showing(sequence, { camera: this.#o.screen.camera?.() ?? null, with: params, placeOf, move, walk, say, hide, sound: (sound, how) => this.#o.screen.sound?.(sound, how), next: () => { next(); for (const [who, it] of strolls) if (it.pace === 0) strolls.delete(who); this.#settle() } })
    this.#showing = { run, before }
    this.#o.changed()
    const end = await run.ended
    this.#showing = null
    this.#strolls = null
    this.#unseen = new Set()
    if (end.how === 'closed') return
    if (end.how === 'broken' && !failed) {
      console.error(end.error)
      this.#complain(`The sequence "${name}" broke off. The story goes on. (${wordsOf(end.error)})`)
    }
    try {
      while (left.length > 0 && !failed) next()
    } catch { /* It is in "failed". */ }
    const { error } = (failed ?? {}) as { error?: unknown }
    if (failed) {
      console.error(error)
      this.#complain(`The sequence "${name}" went wrong, and nothing of it has happened. (${wordsOf(error)})`)
      this.game = this.story.giveUp(begun)
      return this.#settle()
    }
    const done = this.story.report(this.game, { world: this.game.world, events: [{ type: 'action', action: name, outcome: SEQUENCE_OUTCOME }] })
    this.game = done.game
    this.#tell([...events, ...done.events])
    this.#settle()
  }
  /** Before each turn: the world around the fight moves on, and what the scene has planned happens. */
  #around(state: GameState): AnyCommand[] {
    if (!this.fighting) return []
    this.session.narrate(this.session.table.troubles().map((text) => ({ who: null, text })))
    const { world, commands, events, said, effects } = aroundFight(this.game.world, state, this.deps)
    if (world === this.game.world) return []
    this.game = { ...this.game, world }
    this.session.narrate(said)
    this.#proclaim(said)
    if (events.some((e) => e.type === 'object')) this.#o.screen.setStates(statesShown(world, this.scene))
    if (effects.length > 0) this.#meanwhile(state, effects as Effect[])
    return commands
  }
  /** Words that are not only for the log. */
  #proclaim(said: readonly { who: string | null; text: string }[]): void {
    for (const { who, text } of said) this.session.messages.add('said', who === null ? '' : this.nameOf(who), text)
  }
  /** The story changes something while the fight goes on. The state of the fight is the one that counts. */
  #meanwhile(state: GameState, effects: Effect[]): void {
    const world = { ...this.game.world, game: state }
    try {
      const done = this.story.report({ ...this.game, world }, { world, events: [], effects })
      const fault = done.problems.find((p) => p.severity === 'error')
      if (fault) return this.#complain(fault.message)
      const after = done.game.world.game
      this.game = { ...done.game, world: { ...done.game.world, game: this.game.world.game } }
      this.#tell(done.events)
      if (after !== state) this.session.adopt(after)
    } catch (error) {
      this.#complain((error as Error).message)
    }
  }
  /** What the fight is about, if it is not about beating everybody. */
  get goals(): ReturnType<typeof goalsOf> { return this.fighting ? goalsOf(this.game.world, this.deps, this.session.snapshot.shown) : [] }
  /** How clearly they are shown. */
  get placesClear(): boolean { return placesHow(this.deps) === 'clear' }
  /** What a place is good for, in words. */
  meaningOf(place: Scene['places'][number]): string { return meaningWords(place, this.#o.content) }
  signOf(place: Scene['places'][number]): string { const id = meaningId(place.means[0]!); return this.#o.content.has(id) ? this.#o.content.meaning(id).sign : '◆' }
  squaresOf(place: Scene['places'][number]): string[] { return squaresOfPlace(this.deps.ground, this.now.world.objects, place) }
  /** The squares of all places the party sees, for the ground. */
  placeOverlay(): { squares: string[]; raised: Record<string, number> } | null {
    if (this.showing || this.talk) return null
    const seen = this.placesSeen
    const key = `${seen.map((p) => p.key).join()} ${JSON.stringify(this.now.world.objects)}`
    if (this.#shownPlaces?.key === key) return this.#shownPlaces.of
    const squares = seen.flatMap((p) => this.squaresOf(p))
    const { heights = {} } = squaresWith(this.deps.ground, this.now.world.objects).map
    const of = squares.length === 0 ? null : { squares, raised: Object.fromEntries(squares.filter((s) => heights[s]).map((s) => [s, heights[s]!])) }
    this.#shownPlaces = { key, of }
    return of
  }
  #shownPlaces: { key: string; of: { squares: string[]; raised: Record<string, number> } | null } | null = null
  /** What the heroes can read in the heads of the others. */
  get thoughts(): Record<string, Reading> {
    if (!this.fighting) return {}
    const { minds, table, snapshot: { shown } } = this.session
    if (this.#readings?.minds !== minds || this.#readings.shown !== shown) this.#readings = { minds, shown, all: minds ? readings(shown, minds, this.session.dropped, table, this.deps) : {} }
    return this.#readings.all
  }
  #readings: { minds: unknown; shown: unknown; all: Record<string, Reading> } | null = null
  /** Places that are good for something, as far as the party knows of them. */
  get placesSeen(): Scene['places'] { return placesHow(this.deps) === 'off' ? [] : this.scene.places.filter((p) => placeShown(p, this.fighting ? this.session.snapshot.shown : this.game.world.game)) }
  async #fight(against: string[], opening = this.#opening): Promise<void> {
    this.#opening = {}
    this.forgetDeed()
    const { changed } = this.#o
    this.#arrive(false)
    this.#steering = null
    this.offer = null
    const { world } = this.game
    const begun = beginFight({ ...world, resting: null }, [...against, ...(opening.also ?? [])], this.deps, opening)
    if (!begun.ok) {
      this.#complain(`The fight cannot begin: ${begun.reason}.`)
      return this.#report([{ type: 'action', action: 'fight', outcome: 'won' }])
    }
    const again = this.fighting
    this.#cutOff = []
    if (!again || !this.begun) this.begun = this.#whyNow(begun.state, opening)
    this.#entry = { game: this.game, against, opening }
    this.game = { ...this.game, world: begun.world }
    this.fighting = true
    this.outcome = null
    this.hit = null
    this.meeting = null
    const why = this.begun
    const from = this.#middleOfFight(why)
    // Whoever tries once more has seen it already.
    const moment = again || !from ? null : this.#o.opens?.(why, from) ?? null
    this.session.put(begun.state, begun.events)
    // The screen still shows how the last try has ended.
    if (again) this.redraw()
    const begin = () => {
      const { cast, first, blow, what } = opening
      if (cast && first) this.casts?.(first, cast.what, begun.state.encounter!.first === first ? cast.command : null)
      else if (blow && first && soonest(begun.state, this.#o.content).includes(first)) this.strikes?.(first, blow, what)
      // Somebody was faster. A plain attack is decided anew, a skill stays ready.
      else if (blow && first && what && what.kind !== 'attack') this.casts?.(first, what, null, blow)
      void this.session.start()
    }
    if (!moment) { changed(); return begin() }
    this.session.hold(true)
    changed()
    void this.#takeSquares(begun.state)
    void moment.then(() => {
      if (this.#closed || !this.fighting || this.session.real.state !== begun.state) return
      this.#o.screen.skip()
      this.session.redraw()
      this.session.hold(false)
      begin()
    })
  }
  /** Everybody takes the last half step onto their square. */
  #takeSquares(state: GameState): Promise<void> {
    const steps = actorsOf(state, this.#o.content).flatMap(({ id, at }): Cue[] => {
      const now = this.places[id]
      return now && Math.hypot(now.x - at.x, now.y - at.y) > 0.01 ? [{ type: 'move', who: id, to: at }] : []
    })
    return steps.length > 0 ? this.#o.screen.play([steps]) : Promise.resolve()
  }
  #middleOfFight(why: Why): Point2 | null { return this.middleOf(why.by ?? '') ?? this.middleOf(why.whom ?? '') ?? this.middleOf(this.leader ?? '') }
  #whyNow(fought: GameState, { first, noticed, cast, unaware }: Beginning): Why {
    const { world } = this.game
    const foes = Object.keys(fought.encounter!.positions).filter((id) => fought.creatures[id]!.side !== 'heroes' && isFoe(world, this.deps, id))
    const { leader } = this
    const closest = (id: string, all: readonly string[]) => [...all].sort((a, b) => this.#far(id, a) - this.#far(id, b))[0]
    const ours = first !== undefined && this.#active().includes(first)
    const what: Began = noticed ? { how: unaware ? 'ambush' : 'noticed', by: noticed.by, whom: noticed.who, foes, posed: this.#posed(noticed.by) }
      : ours ? { how: 'strike', by: first, whom: closest(first, foes), foes, ...(cast ? { with: cast.name } : {}) }
        : { how: this.#spoke ? 'talk' : 'story', by: leader ? closest(leader, foes) : undefined, whom: leader ?? undefined, foes }
    return whyWords(world, this.deps, fought, what, (id) => this.nameOf(id), this.#o.begins?.() ?? 'Combat')
  }
  /** The name of the thing somebody has posed as. */
  #posed(id: string): string | undefined {
    const key = this.scene.creatures.find((c) => this.game.world.ids[c.key] === id)?.['poses-as']
    const thing = this.scene.objects.find((o) => o.key === key)
    return thing && nameOfObject(thing)
  }
  #far(a: string, b: string): number { const [p, q] = [this.places[a], this.places[b]]; return p && q ? Math.hypot(p.x - q.x, p.y - q.y) : Infinity }
  /** Hears of a fight that has begun with a spell: who casts it, and the order itself if it goes off before anybody else can act. */
  casts: ((who: string, what: Ability['shortcut'], atOnce: AnyCommand | null, at?: string) => void) | null = null
  /** Hears of a fight that has begun with a blow, if nobody acts before whoever strikes it. */
  strikes: ((who: string, at: string, what?: Ability['shortcut']) => void) | null = null
  /** After every change of the fight: is it over? */
  follow(): void {
    this.#look()
    // Busy also while a score plays its last beat. But only what has really happened decides, never what a score hopes for.
    const { busy } = this.session.snapshot
    const { state } = this.session.real
    if (!this.fighting || this.outcome || busy || !state.encounter || state.encounter.winner === null) return
    const { winner, outcome } = state.encounter
    this.outcome = outcome === 'fled' || outcome === 'parted' ? outcome : winner === 'heroes' ? 'won' : 'lost'
    // Nobody has to confirm a victory. After a defeat there is something to decide.
    if (this.outcome !== 'lost' && this.#o.linger !== undefined) this.#lingering = this.#o.linger / 1000
  }
  /** Doors, levers and barrels look the way the picture has come to, not the way the rules are already. */
  #look(): void {
    if (!this.fighting) return
    const { encounter, secrets } = this.session.snapshot.shown
    const states = statesShown({ ...this.game.world, game: { ...this.game.world.game, secrets } }, this.scene)
    const things = Object.fromEntries(Object.entries(encounter?.fixtures ?? {}).map(([key, { state }]) => [key, state]))
    const key = JSON.stringify([states, things])
    if (key === this.#looked) return
    this.#looked = key
    this.#o.screen.setStates({ ...states, ...things })
  }
  #looked = ''
  /** Whether the story knows what comes after losing. */
  get mayLose(): boolean {
    const { party, creatures } = this.session.real.state
    const to = this.game.story.open?.waiting?.then['lost']
    return to !== undefined && to !== 'end' && party.some((m) => !creatures[m.creature]!.dead)
  }
  /** Goes on after the fight. */
  async goOn(): Promise<void> {
    if (!this.fighting || !this.outcome) return
    // What the last blow brings about: there was no next turn for it.
    const last = afterLastBlow(this.game.world, this.session.real.state, this.deps)
    this.game = { ...this.game, world: last.world }
    this.session.narrate(last.said)
    this.#proclaim(last.said)
    const ended = endFight(this.game.world, this.session.real.state, this.deps)
    const { world, events } = afterFight(this.game.world, ended.game, this.#o.content)
    const injured = (state: GameState) => look(state, this.#o.content, (w) => activeParty(state).filter((id) => w.has(id, INJURED)))
    const before = injured(this.session.real.state)
    const now = injured(ended.game).filter((id) => !before.includes(id))
    if (now.length > 0) this.#add('injury', 'Injured until the next rest', now.map((id) => this.nameOf(id)).join(', '))
    const { outcome } = this
    const words = outcome === 'lost' ? null : this.#o.ending?.(outcome, this.session.real.state.encounter?.round ?? 0) ?? null
    const text = words && [words.title, words.sub].filter(Boolean).join('. ')
    if (text) this.session.write({ tone: 'turn', kind: 'message', text, details: [] })
    let spoils: string[] = []
    if (outcome === 'won') {
      const { stacks, money, piles } = leftBehind(this.game.world, ended, this.goodsDeps)
      if (this.story.content.settings.loot['opens-after-a-fight']) spoils = piles
      else this.#tellLeft(stacks, money)
    }
    this.fighting = false
    this.outcome = null
    this.#entry = null
    this.#shown = this.#shown.filter((id) => ended.places[id])
    this.#closing = text && `${text}.`
    this.game = { ...this.game, world: { ...ended, game: world.game } }
    this.#bringAbout(last.effects as Effect[])
    const looksBack = outcome !== null && this.#o.looksBack?.(outcome) === true
    if (spoils.length > 0 || looksBack || (words && this.#o.cheers)) {
      // First the words, then the loot if there is any, and then what the story makes of it: nobody begins to talk before it.
      this.#closing = null
      this.#spoils = spoils
      this.#learn(events)
      if (words) this.#o.ended?.(outcome as Ending, words)
      return this.#o.changed()
    }
    await this.#report(events)
    // Somebody has begun to talk, and it stands in what was said.
    if (this.#closing === null || !words || this.#closed) return
    this.#closing = null
    if (!this.fighting && !this.talk && !this.asking) this.#o.ended?.(outcome as Ending, words)
  }
  /** The story does what the scene has planned for the end of a fight. A mistake in it is told, and the game goes on. */
  #bringAbout(effects: Effect[]): void {
    if (effects.length === 0) return
    try {
      const done = this.story.report(this.game, { world: this.game.world, events: [], effects })
      const fault = done.problems.find((p) => p.severity === 'error')
      if (fault) return this.#complain(fault.message)
      this.game = done.game
      this.#tell(done.events)
    } catch (error) {
      this.#complain((error as Error).message)
    }
  }
  /** The same fight with other dice. */
  async again(): Promise<void> {
    if (!this.fighting) return
    const game = this.#entry?.game ?? this.game
    const dice = seededDice(Math.floor((this.#o.random ?? Math.random)() * 1e9))
    this.#goBack({ ...game, world: { ...game.world, game: underSettings({ ...game.world.game, dice }, settingsOf(this.deps), this.#o.content) } })
    // What the story has said during the last try has not been said yet.
    this.#seen = this.#told = this.game.story.log.at(-1)?.n ?? 0
    this.#leant = this.#leanings()
    if (this.#entry) return this.#fight(this.#entry.against, this.#entry.opening)
    const { running, hostile } = game.story
    const against = [running?.with['against'] ?? hostile].flat().flatMap((id) => this.story.content.members(String(id)))
    await this.#fight([...new Set([...against, ...hostile])].filter((c) => game.world.here.includes(c) && !game.story.fates[c]))
  }
  /** Back to before the word or the blow that led to this fight. */
  async back(): Promise<void> {
    if (!this.fighting || !this.#calm) return
    this.#goBack(this.#calm)
    this.#seen = this.game.story.log.at(-1)?.n ?? 0
    this.fighting = false
    this.outcome = null
    this.lines = []
    this.#closing = null
    this.session.put(this.game.world.game)
    this.#show(true)
    this.#o.changed()
    await this.#go()
  }

  // ---- journal and news ----

  get journal(): JournalEntry[] { return this.story.journal(this.now) }
  /** What the party has found to read. */
  get notes(): ReturnType<typeof notesOf> { return notesOf(this.now.world, this.#o.content) }
  /** The same by acts of the story, the newest one first. */
  get library(): ReturnType<typeof libraryOf> { return libraryOf(this.now.world, this.#o.content, this.story.content.settings.acts) }
  /** How many of them nobody has read. */
  get unread(): number { return this.notes.filter((it) => !it.read).length }
  readNote(item: string): void {
    const world = readNote(this.game.world, item)
    if (world === this.game.world) return
    this.game = { ...this.game, world }
    this.#reads.push(item)
    this.#o.changed()
  }
  /** What the player has just read for the first time. The story hears of it once the page is closed. */
  #reads: string[] = []
  #noticeReading(): void {
    if (this.#reads.length === 0 || !this.roaming || this.#o.reading?.()) return
    void this.#report(this.#reads.splice(0).map((item) => ({ type: 'has-read', item })))
  }
  showJournal(on = !this.journalOpen): void {
    this.journalOpen = on
    this.#o.changed()
  }
  // ---- the map, and the way to the quest ----

  showMap(on = !this.map, quest: string | null = null, turning = false): void {
    if (on === (this.map !== null) || (on && !this.roaming)) return
    if (on) {
      this.#halt()
      const { world } = this.game
      const map = playerMap(world, this.deps)
      this.map = new Atlas(map, this.#marksOn(map), this.places[this.leader ?? ''] ?? { x: map.size[0] / 2, y: map.size[1] / 2 }, () => this.#o.changed())
      const wanted = quest ?? this.followedPin?.id ?? this.following?.quest
      if (wanted) this.showOnMap(wanted)
    } else this.map = null
    this.#o.changed()
    // What the story has made of it waits until the book is closed.
    if (!on && !turning) void this.#go()
  }
  #marksOn(map: PlayerMap) {
    const storeys = storeysOf(this.scene)
    return marksOf(map, this.questGoals, (at) => storeyAt(storeys, this.deps.ground.heightAt(at)), this.game.world.pins)
  }
  #near: { of: readonly unknown[]; around: Around; for: number } | null = null
  /** What lies around the party, for the small map in the corner. It is asked for in every picture and takes time to work out: only when something on it has changed, and once a second at most. */
  get landAround(): Around | null {
    const { leader } = this
    const at = leader === null ? undefined : this.places[leader]
    if (!at) return null
    const old = this.#near
    if (old && old.for < NEAR_AGAIN) return old.around
    const { world } = this.game
    // The states of doors and levers are written anew with every beat, also when they stay the same.
    const of = [world.explored, JSON.stringify(world.objects), world.piles, world.pins, world.following, world.here, world.creatures, world.game, leader, storeyAt(storeysOf(this.scene), at.height)]
    if (old && old.of.every((it, i) => it === of[i])) { old.for = 0; return old.around }
    const map = playerMap(world, this.deps)
    this.#near = { of, for: 0, around: { map, marks: this.#marksOn(map)[map.here]! } }
    return this.#near.around
  }
  /** Where somebody is in the picture right now, and which way they face: degrees, 0 toward greater y. */
  standing(id: string): { x: number; y: number; height: number; facing: number } | null {
    const at = this.places[id]
    return at ? { ...this.#between(id), facing: at.facing } : null
  }
  /** The waypoint the player follows, or null. */
  get followedPin(): Pin | null { return pinOf(this.now.world, this.now.world.following) }
  /** The waypoint at what is picked on the map, or null. */
  get pinHere(): Pin | null {
    const { map } = this
    const at = this.#pickedAt()
    return !map || !at ? null : map.chosen?.kind === 'pin' ? pinOf(this.game.world, map.chosen.key) : pinAt(this.game.world, at, 1)
  }
  /** Where the picked mark or place of the map is. */
  #pickedAt(): Location | null {
    const { map } = this
    const at: { x: number; y: number; layer?: number } | null = map?.chosen?.at ?? map?.place ?? null
    return map && at ? { x: at.x, y: at.y, layer: at.layer ?? map.map.floors[map.floor]!.squares.find((s) => s.x === Math.floor(at.x) && s.y === Math.floor(at.y))?.layer ?? 0 } : null
  }
  /** Sets a waypoint at what is picked on the map, and shows the way there. If there is one already, it goes. */
  togglePin(): void {
    const { map, pinHere: old } = this
    const at = this.#pickedAt()
    if (!map || !at) return
    this.#change((world) => (old ? dropPin(world, old.id) : setPin(world, at)))
    this.#guide = null
    map.renew(this.#marksOn(map.map), old ? undefined : this.game.world.pins.at(-1)!.id)
  }
  /** Shows on the open map where a quest goes on, or one of its parts. */
  showOnMap(quest: string): void {
    const { journal, questGoals } = this
    const entry = journal.find((q) => q.quest === quest)
    const goal = entry && withParts(entry, journal).find((q) => questGoals.some((g) => g.quest === q.quest))
    this.map?.show(goal?.quest ?? quest)
  }
  /** What there is to do at the mark that is picked on the map: somebody to talk to, or a spot of the story to look at. Null: one only walks there. */
  get mapDeed(): Aim | null {
    const chosen = this.map?.chosen
    if (!chosen) return null
    const { who, at, kind } = chosen
    if (who) {
      const aim = this.places[who] ? this.#aimAt({ actor: who, point: this.middleOf(who), square: null, thing: null }) : null
      return aim?.do === 'talk' ? aim : null
    }
    if (kind !== 'story' && kind !== 'goal') return null
    const height = this.deps.ground.heightAt(at)
    const spot = this.spots.find((s) => { const m = this.spotMiddle(s); return Math.hypot(m.x - at.x, m.y - at.y) < 0.85 && Math.abs((m.height ?? 0) - height) < 4 })
    return spot ? { do: 'open', spot } : null
  }
  /** Goes to what is picked on the map: beside something, or right there. Somebody is talked to and a spot of the story is looked at, as after a click on them. */
  async goOnMap(): Promise<void> {
    const { map } = this
    const at = this.#pickedAt()
    if (!map || !at) return
    const deed = this.mapDeed
    if (deed) {
      this.showMap(false)
      return this.turnTo(deed)
    }
    const { ground } = this.deps
    const from = this.places[this.leader ?? '']
    const to = from && placeNear(ground, at, { objects: this.game.world.objects }, WALKER, { from, within: 6 })
    this.showMap(false)
    if (!to) return this.#complain('No way leads there yet')
    await this.turnTo({ do: 'walk', to })
  }
  /** Follows the quest of the goal or the waypoint that is picked on the map, or lets go of it. */
  followMark(): void {
    const { chosen } = this.map ?? {}
    if (chosen?.kind === 'pin') {
      this.#change((world) => (world.following === chosen.key ? leavePin(world) : followPin(world, chosen.key)))
      this.#guide = null
      return this.#o.changed()
    }
    const quest = this.map?.chosen?.quest
    if (quest) this.followQuest(this.follows(quest) ? null : quest)
  }
  /** Is the player shown the way to this quest? A part counts if its whole is followed. */
  follows(quest: string): boolean {
    const { following } = this
    return following !== null && withParts(following, this.journal).some((q) => q.quest === quest)
  }
  /** The quest the player follows, or null if they want to find everything on their own. */
  get following(): JournalEntry | null { return followed(this.now.world, this.journal) }
  /** Follows a quest from now on. Null: none. */
  followQuest(quest: string | null): void {
    this.#change((world) => ({ ...world, following: quest ?? NO_QUEST }))
    this.#guide = null
    this.#o.changed()
  }
  /** Where the open quests go on. */
  get questGoals(): QuestGoal[] { return questGoals(this.now.world, this.deps, this.journal, this.#o.others) }
  /** The way to the quest, as it was last looked for. Looking for it takes time, so it is done once in a while and not in every picture. */
  #guide: { guide: Guide | null; leader: string; about: string } | null = null
  #sinceLook: number = 0
  #lookForWay(leader: string, at: Place): Guide | null {
    if (this.#guide === null || this.#guide.leader !== leader || this.#sinceLook >= LOOK_AGAIN) {
      this.#sinceLook = 0
      const quest = this.following
      const own = pinGoal(this.game.world)
      const goals = own ? [own] : quest ? questGoals(this.game.world, this.deps, withParts(quest, this.journal), this.#o.others) : []
      // Nobody needs a new way as long as they walk along the old one and it still leads there.
      const about = JSON.stringify(goals.map((g) => [g.objective, Math.round(g.at.x), Math.round(g.at.y), g.at.layer]))
      const { guide: old, leader: who, about: before } = this.#guide ?? {}
      if (who !== leader || before !== about || (old && bearing(old.way, at).off > STRAYED)) this.#guide = { guide: guideTo(this.game.world, this.deps, goals), leader, about }
    }
    return this.#guide!.guide
  }
  /** Whoever has come to the waypoint they follow needs no way there any more. The waypoint stays until the player takes it away. */
  #atPin(): void {
    const pin = this.followedPin
    const at = pin && this.places[this.leader ?? '']
    if (!at || at.layer !== pin.at.layer || Math.hypot(at.x - pin.at.x, at.y - pin.at.y) > AT_PIN) return
    this.#change(leavePin)
    this.#guide = null
    this.#o.changed()
  }
  /** The whole way to the quest, for the map. */
  get route(): Guide['way'] | null {
    const at = this.leader === null ? undefined : this.places[this.leader]
    return at ? (this.#lookForWay(this.leader!, at)?.way ?? null) : null
  }
  /** What is to be done next for this quest. Of several things it says the one that the arrow leads to. */
  nextStep(quest: JournalEntry): string | null {
    const at = this.leader === null ? undefined : this.places[this.leader]
    const near = at && this.following?.quest === quest.quest ? this.#lookForWay(this.leader!, at)?.goal : undefined
    const open = near && withParts(quest, this.journal).some((q) => q.objectives.some((o) => o.id === near.objective && o.status === 'open'))
    return open ? near.text : nextOf(quest, this.journal)
  }
  /** Which way the quest goes on. Null: nobody knows, or this is not the moment. */
  get pointer(): Pointer | null {
    const { leader } = this
    const at = leader === null ? undefined : this.places[leader]
    const guide = this.roaming && at ? this.#lookForWay(leader!, at) : null
    if (!guide) return null
    const from = this.#between(leader!)
    return { goal: guide.goal, who: leader!, from, ...onward(guide.way, from) }
  }
  #add(kind: MessageKind, title: string, text: string, pictures?: readonly ThingPicture[]): void { this.session.announce(kind, title, text, pictures) }
  /** What the party has learned since the last time, and who can go up a level now. */
  #counted(): void {
    const { game: state } = this.game.world
    if (this.fighting || this.#earned?.state === state) return
    const party = state.party.filter((m) => m.as !== 'reserve' && state.creatures[m.creature])
    const of = look(state, this.#o.content, (w) => Object.fromEntries(party.map(({ creature: id }) => { const { experience, ready } = progressOf(w, id); return [id, { experience, ready }] })))
    const before = this.#earned?.of
    this.#earned = { state, of }
    if (!before) return
    const known = party.map((m) => m.creature).filter((id) => before[id])
    const most = Math.max(0, ...known.map((id) => of[id]!.experience - before[id]!.experience))
    if (most > 0) this.#add('experience', 'Experience', `+${most.toLocaleString('en')}`)
    // Whoever joins can bring a level along that waits.
    const risen = party.map((m) => m.creature).filter((id) => of[id]!.ready > (before[id]?.ready ?? 0))
    if (risen.length === 0) return
    this.rises.add(risen)
    this.#add('level', 'A new level', risen.map((id) => this.nameOf(id)).join(', '))
  }
  #company(): ReadonlySet<string> { return new Set(this.game.world.game.party.map((m) => m.creature)) }
  /** What the open conversation has brought and taken so far, as the player has been told. */
  #handed: Handed = NOTHING_HANDED
  /** What becomes of things the conversation takes: somebody has them, or they are used up on a door or the like. */
  #gone = 'Gone'
  /** Whatever changes hands is told at once, although the story only counts it when it commits. */
  #hand(talk: Talk<World>): void {
    this.#gone = this.story.content.get('dialogue', talk.view.dialogue).thing ? 'Gone' : 'Given away'
    const now = handedIn(talk)
    for (const item of new Set([...now.items.keys(), ...this.#handed.items.keys()])) this.#tellItem(item, (now.items.get(item) ?? 0) - (this.#handed.items.get(item) ?? 0), this.#gone)
    this.#tellMoney(now.money - this.#handed.money)
    this.#handed = now
  }
  /** After a commit of a conversation. `before`: the game at the one before it. */
  #tellTalk(events: readonly StoryEvent[], before: Game<World>): void {
    const { items, money } = this.#handed
    this.#handed = NOTHING_HANDED
    this.#tell(events, new Map(items), this.#gone)
    this.#tellMoney(moneyIn(this.game.world, BAG) - moneyIn(before.world, BAG) - money)
  }
  #isNote(item: string): boolean { const { content } = this.#o; return content.has(item) && content.item(item).note }
  #tellItem(item: string, count: number, gone = 'Gone'): void {
    const many = Math.abs(count)
    // The bag has nothing to show for it, so it says where to look.
    if (count > 0 && this.#isNote(item)) return this.#add('item', 'New in the library', this.story.content.nameOf(item), [pictureOfThing({ base: item }, this.#o.content)])
    if (many > 0) this.#add('item', count > 0 ? 'Received' : gone, `${this.story.content.nameOf(item)}${many > 1 ? ` × ${many}` : ''}`, count > 0 ? [pictureOfThing({ base: item }, this.#o.content)] : [])
  }
  /** Those the player has been told of. A conversation tells of them before it commits. */
  readonly #rests = new WeakSet<StoryEvent>()
  /** The story has given the party what a night gives. Nights of the player show themselves. */
  #tellRest(event: StoryEvent): void {
    if (this.#rests.has(event)) return
    this.#rests.add(event)
    this.#add('rested', String(event['words'] ?? ''), 'The party is rested')
  }
  /** Who has got how many hit points back by the story. */
  #tellHealed(before: GameState, now: GameState): void {
    for (const { creature: id } of now.party) {
      const back = (before.creatures[id]?.damage ?? 0) - (now.creatures[id]?.damage ?? 0)
      if (back > 0) this.#add('healed', 'Healed', `${this.nameOf(id)} +${back}`)
    }
  }
  #tellMoney(money: number): void {
    if (money !== 0) this.#add('item', money > 0 ? 'Received' : 'Paid', coins(Math.abs(money), this.#o.content), money > 0 ? [COINS] : [])
  }
  /** Keys and the like that have come to the party, until somebody has asked whether they still open anything. */
  readonly #keys = new Set<string>()
  /** Nobody carries a key whose lock is open already. The story has heard that they had it, and the player reads what has become of it. Gives back what has gone. */
  #leaveNeedless(events: readonly StoryEvent[]): ReadonlySet<string> {
    const { content } = this.#o
    for (const event of events) {
      const item = String(event['item'])
      // Nothing that was paid for vanishes.
      if (event.type === 'gained' && !this.goods?.trades && content.has(item) && content.item(item).fits === 'one') this.#keys.add(item)
    }
    // A conversation may still talk about it, and in a fight nobody looks.
    if (this.#keys.size === 0 || this.talk || this.fighting) return new Set()
    const needless = new Set([...this.#keys].filter((item) => isNeedless(this.game.world, this.deps, item, this.#o.others)))
    this.#keys.clear()
    if (needless.size === 0) return needless
    const { game } = this.game.world
    const mine = Object.values(game.items).filter((item) => needless.has(item.base) && item.where.at === 'in' && item.where.container === BAG)
    const world = { ...this.game.world, game: change(game, content, (w) => { for (const { id } of mine) removeItem(w, id) }).state }
    const done = this.story.report(this.game, { world, events: [], spent: [...needless] })
    this.game = done.game
    for (const item of needless) this.#add('item', 'Found, but of no use any more', this.story.content.nameOf(item), [pictureOfThing({ base: item }, content)])
    this.#tell(done.events.filter((e) => e.type !== 'lost' || !needless.has(String(e['item']))))
    return needless
  }
  /** `told`: how many of an item the player knows about already, fewer than none if they are gone. */
  #tell(events: readonly StoryEvent[], told = new Map<string, number>(), gone = 'Gone'): void {
    const needless = this.#leaveNeedless(events)
    const { content } = this.story
    const add = this.#add.bind(this)
    const known = new Set(this.story.journal(this.game).map((e) => e.quest))
    const leant = this.#leant
    this.#leant = this.#leanings()
    for (const [who, all] of Object.entries(this.#leant)) for (const leaning of this.#o.content.leanings) {
      const [before, now] = [leant[who]?.[leaning.id], all[leaning.id]!]
      if (!leaningShown(leaning, 'after-answer') || !before || before.value === now.value) continue
      const step = leaning.steps.find((s) => now.steps.includes(s.id) && !before.steps.includes(s.id))
      add('leaning', step?.name ?? `Closer to ${(now.value > before.value ? leaning.high : leaning.low).name}`, this.game.world.game.creatures[who]!.name)
    }
    for (const { title, text } of this.#movesOf(this.game).flatMap((it) => toldOf(this, it))) add('leaning', title, text)
    const before = this.#along
    this.#along = this.#company()
    const { items, creatures } = this.game.world.game
    const joined = [...this.#along].filter((id) => !before.has(id) && creatures[id])
    for (const id of joined) add('done', 'Now with you', this.nameOf(id))
    // What somebody brings along is theirs, and no loot.
    const theirs = new Map<string, number>()
    for (const { base, where } of Object.values(items)) if ('creature' in where && joined.includes(where.creature)) theirs.set(base, (theirs.get(base) ?? 0) + 1)
    const used = new Set(events.filter((e) => e.type === 'used-item' && e['gone'] === true).map((e) => String(e['item'])))
    for (const event of events) {
      if (isRest(event)) this.#tellRest(event)
      if (event.type === 'barked') this.#remarks.push(this.#remarkOf(event))
      if (event.type === 'left-behind') this.#findLeft(String(event['character']))
      if (event.type === 'quest' && known.has(String(event['quest']))) {
        const { name, status, because, text } = this.story.journal(this.game).find((q) => q.quest === event['quest']) ?? { name: content.nameOf(String(event['quest'])), status: '', because: null, text: '' }
        // Whoever fails reads why.
        add('quest', QUEST_WORDS[String(event['is'])] ?? 'Quest', status === 'failed' && event['is'] === 'failed' ? [`${name}.`, because ?? text].join(' ').trim() : name)
      }
      if (event.type === 'renamed') add('quest', `${String(event['before'])} is now`, String(event['name']))
      const objective = event.type === 'objective' && event['is'] === 'done' ? content.objective(String(event['objective'])) : undefined
      if (objective && known.has(objective.quest.id)) add('done', 'Done', objective.objective.text)
      if (event.type === 'gained' || event.type === 'lost') {
        const item = String(event['item'])
        if (needless.has(item) && !told.has(item)) continue
        const count = event.type === 'gained' ? Math.max(0, Number(event['count']) - (theirs.get(item) ?? 0)) : -Number(event['count'])
        this.#tellItem(item, count - (told.get(item) ?? 0), used.has(item) ? 'Used up' : gone)
        told.delete(item)
      }
    }
    // Given and taken back before the commit: the story knows nothing of it, but the player has been told the first half.
    for (const [item, count] of told) this.#tellItem(item, -count, gone)
  }
  /** `whole`: for the log, if the screen only has room for less. */
  #mention(text: string, whole = text): void {
    this.said = text
    this.complaint = null
    if (this.session.messages.add('note', '', text)) this.session.write({ tone: 'plain', kind: 'message', text: whole, details: [] })
    this.#o.changed()
  }
  /** Why something does not work. It is not worth a line in the log. */
  #complain(text: string): void {
    this.said = null
    this.complaint = text.charAt(0).toUpperCase() + text.slice(1)
    this.session.messages.add('bad', '', this.complaint)
    this.#o.changed()
  }
  /** Something bad has happened, and the log remembers it. */
  #warn(text: string): void {
    this.said = null
    this.complaint = text
    this.#add('warn', '', text)
    this.#o.changed()
  }
  calm(): void {
    if (this.complaint === null && this.said === null) return
    this.complaint = null
    this.said = null
    this.#o.changed()
  }
  /** Ends the show: the die lies, whoever walks has arrived. */
  skip(): void {
    if (this.#showing) return this.#showing.run.skip()
    this.#o.screen.skip()
    for (let i = 0; i < 3000 && this.#journey && this.roaming; i++) this.#beat()
    this.#before = this.places
  }

  // ---- saving ----

  /** Of an open conversation or a sequence, its beginning is saved: it has not happened yet. */
  /** `before`: how it was before the fight that is going on, or null if there is none. */
  saveBefore(): SavedTale | null { return this.fighting && this.#calm ? { story: this.story.save(this.#calm), fighting: false, calm: null } : null }
  save(): SavedTale {
    if (this.#showing) return { story: this.story.save(this.#showing.before), fighting: false, calm: null }
    if (!this.talk) this.#sync()
    const [calm, entry] = this.fighting ? [this.#calm, this.#entry] : [null, null]
    return { story: this.story.save(this.game), fighting: this.fighting, calm: calm && { story: this.story.save(calm) }, ...(entry ? { entry: { story: this.story.save(entry.game), against: entry.against, opening: entry.opening } } : {}) }
  }
}
const isRest = (e: StoryEvent): boolean => e.type === 'renewed' || (e.type === 'rested' && e['kind'] === undefined)
/** How many of each item came, or went if it is less than none, and how much money. */
interface Handed { items: ReadonlyMap<string, number>; money: number }
const NOTHING_HANDED: Handed = { items: new Map(), money: 0 }
/** Since the last commit. What somebody wears who has joined or left meanwhile is theirs. */
function handedIn({ base, draft }: Talk<World>): Handed {
  const items = new Map<string, number>()
  const count = (of: World, other: World, by: number) => {
    const both = new Set(other.game.party.map((m) => m.creature))
    for (const item of Object.values(of.game.items)) if (belongsToParty(of.game, item) && !('creature' in item.where && !both.has(item.where.creature))) items.set(item.base, (items.get(item.base) ?? 0) + by)
  }
  if (draft.world.game.items !== base.world.game.items) {
    count(draft.world, base.world, 1)
    count(base.world, draft.world, -1)
  }
  return { items, money: moneyIn(draft.world, BAG) - moneyIn(base.world, BAG) }
}
const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error))
const QUEST_WORDS: Record<string, string> = { abandoned: 'Quest over', active: 'New in the journal', completed: 'Quest completed', failed: 'Quest failed', missed: 'Quest missed' }
