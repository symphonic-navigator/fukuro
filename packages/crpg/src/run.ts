// The world while nobody fights: who stands where, who walks, what is open. One order comes in, the next world comes out.
// Time runs in beats, ten to a second. No clock and no chance in here, so the same orders always give the same world.
import { space, addItem, BAG, change, container, COPPER, execute, itemsIn, look, noteFailure, removeItem, SETS, sizeOf, SPACE, tryProblem, type BattleMap, type Content, type CountedPart, type GameEvent, type GameState, type Point, type World } from '@fukuro/rules'
import { MONSTERS } from './sides.ts'
import { along, CELLS, cutWay, findWay, placeNear, sees, shutAt, steer, WALKER, type Ground, type Location, type Now, type ObjectStates, type Walker, type Way, type WayQuery } from '@fukuro/world'
import { BEATS_PER_ROUND, MOST_HASTE, PACE } from './beats.ts'
import { statesOf } from './ground.ts'
import { belongsToParty, containerOf } from './goods.ts'
import type { NightScript } from './comers.ts'
import type { FoundNote } from './notes.ts'
import { keepWatch, lookOut, looksNow, posesAs, touchPoser, watch } from './meet.ts'
import { disarm, isSceneTrap, putTrap, touchGuarded, trapNews, type TrapState } from './traps.ts'
import { countDiscoveries, earn } from './experience.ts'
import { lockName, PICKING } from './locks.ts'
import { passing } from './triggers.ts'
import type { NightRules } from './night-rules.ts'
import type { Faction, ObjectState, Scene, SceneObject, Stance, Whereabouts } from './scene.ts'
import { explore, type Explored } from './explore.ts'
import { smashChest } from './smash.ts'
import { groupOf, groupsOf, isApart, join, lead, setAlone, split, type Group } from './march.ts'
import type { FightScript } from './orders.ts'
import type { StoryWorld } from './story.ts'
import type { LeftPlace } from './elsewhere.ts'
import { copyShape, dropShape, FORMATIONS, ownShape, standAt, standing, type OwnShape, type Slot } from './formations.ts'
import type { Pin } from './pins.ts'
import type { Points } from './points.ts'
import type { Preparations } from './preparing.ts'
import { standUp } from './party.ts'
import { keepUp } from './upkeep.ts'
import { groundLies, groundRound, heldByGround, perilsOf, shutFor, standsInHarm, stepOnGround, type Peril } from './underfoot.ts'

/** How close one has to be to talk to somebody or to use something, in squares between the middles. */
export const REACH = 1.6
/** Over a counter one talks from a little further away. */
const ACROSS = 2.75

/** Where somebody stands. The height finds the right floor again when a scene has changed; facing counts degrees, 0 toward greater y. */
export interface Place extends Location { height: number; facing: number }
export type Places = Record<string, Place>
export interface Walk {
  way: Way
  spent: number
  /** Only to catch up with the leader. */
  follows?: true
  /** The player has said so: also through what hurts. */
  through?: true
  /** Squares per beat, if it is not the usual pace. */
  pace?: number
}
/** What somebody knows about somebody else who is against them. */
export interface Notice {
  level: 'suspicious' | 'aware'
  /** Where they were seen or heard last. */
  at: Location
  /** In beats since the beginning of the game. */
  since: number
}
/** Why somebody is not where they belong. */
export interface Errand {
  do: 'look' | 'search' | 'return'
  to: Location
  /** Where they go back to. */
  home: Place
  /** When they left. */
  left: number
  /** When they stop looking around. */
  until: number
}
/** A fight that goes on in this world. */
export interface Brawl {
  /** Who was attacked: the side, for those who come later. */
  attacked: string | null
  /** Where it began, and so where its noise comes from. */
  at: Location
  /** On their way to it. */
  coming: string[]
  /** Rounds in which nobody saw an enemy. */
  quiet: number
  /** Round of the encounter up to which the world has moved. */
  round: number
  /** The sides from before the fight, by creature. */
  sides: Record<string, string>
  /** What has happened of the plans of the scene for this fight, and since which round: "wall:event-1". */
  happened?: Record<string, number>
  /** How the traps were when the story last heard of them. */
  traps?: Record<string, TrapState>
  /** Who carries a light, and where, when the squares were last lit. */
  lit?: string
}
export interface March {
  /** Whom the player leads. */
  leader: string | null
  /** Who goes ahead of those who walk together, while the player leads somebody on their own. */
  ahead?: string
  /** Where the first of those who walk together came along. The latest place is the last one. */
  trail: Location[]
  /** One of FORMATIONS, or one of `shapes`. */
  formation: string
  /** Shapes the player has made. */
  shapes?: OwnShape[]
  /** Heroes on their own: they follow nobody, and nobody but their animals follows them. */
  alone: string[]
  /** Where heroes on their own came along, for their animals. */
  trails?: Record<string, Location[]>
  /** The leader has been sent through something that hurts, and the others follow. Until all of them are on the same side again. */
  through?: true
}
/** What of the running game belongs to walking. It lies in the world of the story and is saved with it. */
export interface RunState {
  places: Places
  /** What time of day it was when the game began, counted back from this scene. See beginsAt(). */
  begins?: number
  /** 0 to 59 within the round of the clock of the rules. */
  beat: number
  objects: Record<string, ObjectState>
  /** Things that are worn: how much is left of them. */
  worn: Record<string, { hp?: number; uses?: number }>
  walks: Record<string, Walk>
  march: March
  /** What lies around: fallen enemies, and things on the ground. The things themselves are in the container of the same name. */
  piles: Record<string, Pile>
  /** What merchants have sold: entry in the stock → how many, and since when. */
  sold: Record<string, { since: number; counts: Record<string, number> }>
  /** What the player wants to get rid of, by the keys of the stacks in the bag. The next merchant is shown it with one press. */
  sale: string[]
  /** Trade goods the player wants to keep, by the same keys. All others are for sale by themselves. */
  kept: string[]
  /** Items in the bag that the player has not looked at yet, by their IDs. */
  fresh: string[]
  /** What the party has found to read, the oldest first: notes.ts. */
  notes: FoundNote[]
  /** The act of the story that runs, by its id in the setting "acts". Null: still the first one. */
  act: string | null
  /** Entry of the scene → creature. */
  ids: Record<string, string>
  /** What the story has made of a faction. */
  stances: Record<string, Stance>
  /** Those who will not forget what the party has done to them. */
  grudges: string[]
  /** How many beats each patrol is behind its plan. */
  patrols: Record<string, number>
  /** When the patrols moved last, in beats since the beginning of the game. */
  watched: number
  /** Observer → whom they have noticed. */
  notices: Record<string, Record<string, Notice>>
  /** Dice are not thrown again as long as nothing has changed. */
  rolls: Record<string, { total: number; clock: number; /** What the total is made of. Saves from before it was shown have none. */ die?: { natural: number; bonus: number; parts: CountedPart[] } }>
  /** Observer → how sure they are that somebody is there whom they look at, 0 to 1. See `sure` in the settings. */
  eyes: Record<string, number>
  errands: Record<string, Errand>
  /** Heroes on tiptoe. */
  sneaking: string[]
  /** Hidden creatures the party has noticed. */
  spotted: string[]
  /** Enemies the party has been told of when they came in sight. */
  sighted: string[]
  /** Round by round, without a fight: how many squares each hero has gone in this round. Null: time runs freely. */
  rounds: { gone: Record<string, number> } | null
  brawl: Brawl | null
  /** What the party has had its experience for: "foe:goblin", "quest:quest.lost-key". */
  awarded: string[]
  /** The party has gone to a camp for the night, and this is where it goes back to. */
  visit: { camp: string; places: Places; trail: Location[] } | null
  /** The party is resting. `phase`: they sit together before they sleep, or have slept, or are torn from their sleep `by` somebody. `since`: where in the log of the story it began. `fed`: who gets a ration, if the player has chosen. Null: they are not. */
  resting: { kind: 'night'; phase: 'evening' | 'morning' | 'raid'; since: number; fed?: readonly string[]; by?: readonly string[] } | null
  /** Nights in which a camp with only so many supplies has fed the party: "scene/camp". */
  supplied: Record<string, number>
  /** Those who have come at night and are not beaten yet: the place, and what the party learns from it. Whoever is not in it counts like any other enemy. */
  raiders: Record<string, { place: string; experience: 'once-a-level' | 'never' }>
  /** What the party has seen of the scene, for the player's map. Null: they have not looked around yet. */
  explored: Explored | null
  /** The triggers of the scene somebody of the party is in. */
  inside: string[]
  /** The triggers that call only once, and have. */
  passed: string[]
  /** The player's own waypoints in this scene: pins.ts. */
  pins: Pin[]
  /** The quest whose way the player wants to see, or one of their waypoints. Null: the first one of the journal. "none": no way at all. */
  following: string | null
  /** The look of the interface that the story has chosen. Null: the one of the game. */
  skin: string | null
  /** What the party casts on itself with one press: preparing.ts. */
  preparations: Preparations
  /** What is left of the points for another roll: points.ts. */
  points: Points
  /** The scene the party is in, by the name of its file. Null: it has none. */
  scene: string | null
  /** Scenes the party has left, as they were then. */
  left: Record<string, LeftPlace>
  /** The party is about to go to another scene. */
  journey: Journey | null
  /** Creatures the story has sent across this scene. They stand there as soon as the scene has looked for a place. */
  sent?: Record<string, Sent>
  /** Creatures the story keeps in a movement, such as kneeling, until they walk, fight or are told to get up. */
  staying?: Record<string, Staying>
}
/** `to`: "party", "home", the key of a spot, an object or a passage, a character to stand beside, or a place in squares. */
export interface Sent { to: string | readonly [number, number]; /** Where they look, in degrees. */ facing?: number; /** Whom or what they look at, named as in `to`. */ toward?: string | readonly [number, number]; /** Whoever stands in the way makes room. */ exactly?: true; /** They go on their own feet as soon as time goes on. */ walks?: true }
/** Where they began with it: whoever is elsewhere has stopped. Not known before the scene has looked for a place. */
export interface Staying { movement: string; at?: { x: number; y: number } }
export interface Journey { to: string; /** Where they arrive: the key of a passage, a spot or a camp. Null: at the way back. */ arrive: string | null; /** The key of the passage they take. Without it the story sends them. */ through?: string; /** Nobody is asked, and nothing keeps them. */ anyway?: boolean }
export interface Pile extends Place {
  name: string
  /** The creature, if it is a body. Bodies stay, other piles are gone once they are empty. */
  of: string | null
  /** Somebody has been through it. */
  searched: boolean
}
export const newRun = (): RunState => ({ places: {}, beat: 0, objects: {}, worn: {}, walks: {}, march: { leader: null, trail: [], formation: 'wedge', alone: [] }, piles: {}, sold: {}, sale: [], kept: [], fresh: [], notes: [], act: null, ids: {}, stances: {}, grudges: [], patrols: {}, watched: 0, notices: {}, rolls: {}, eyes: {}, errands: {}, sneaking: [], spotted: [], sighted: [], rounds: null, brawl: null, awarded: [], visit: null, resting: null, supplied: {}, raiders: {}, explored: null, inside: [], passed: [], pins: [], following: null, skin: null, preparations: { open: null, plan: null, nights: true }, points: {}, scene: null, left: {}, journey: null })

/** Numbers a game can change. */
export interface RunSettings {
  /** How far one sees somebody who does not hide, in feet. */
  sight: number
  /** Outside of a fight a guard has a back: whoever is behind it is not seen. */
  backs: boolean
  /** Seconds an enemy far away has to look at somebody until they are sure. Half of it from 10 to 30 feet, and closer they know at once. 0: they always do. */
  sure: number
  /** Time stops when enemies come in sight who know nothing yet, once for each group: the event `sighted`. */
  sighting: boolean
  /** How far a fight, somebody who walks and somebody who sneaks can be heard, in feet along the ways. */
  fight: number
  steps: number
  sneaking: number
  /** From how far away those who lie in wait jump out. */
  ambush: number
  /** What becomes of heroes who lie on the ground when the others flee: carried off with an injury, captured, or dead. */
  leftBehind: 'carried' | 'captured' | 'dead'
  /** What becomes of those of the party who fall: up again after the fight, unhurt or injured, dead if they were injured already, or dead as in the rulebook. */
  falling: 'unhurt' | 'injured' | 'second-time' | 'dies'
  /** Heroes can go back to a turn they have ended, as long as only heroes have acted since. */
  goOn: boolean
  /** Enemies are dead at 0 hit points. False: they bleed to death, as in the rulebook. */
  foesDie: boolean
  /** Hidden things in passing: a roll with every 10 feet somebody gets nearer, or everybody once for each thing and level. */
  noticing: 'every-10-feet' | 'once-a-level'
  /** How often everybody may try the same lock or trap: as in the rulebook again and again, once at each level, or once. */
  tries: 'rulebook' | 'once-a-level' | 'once'
  /** Hidden things are noticed in passing from one house into another, too, and through its door from outside. */
  throughDoors: boolean
  /** The action with which everybody can help the dying in a fight. Null: there is none. */
  aid: string | null
  /** Factor on what is clever in enemies. */
  cleverness: number
  /** Whether enemies use what is tagged "nasty". */
  tricks: boolean
  /** What bends the numbers of the rulebook in a fight: see setOdds(). */
  odds: { rolls: number; toughness: number; damage: number; criticals: 'none' | 'half' | 'full' }
  /** Whether those come too whom a scene has marked as reinforcement. */
  reinforcements: boolean
  /** Dice that soften streaks of bad luck. */
  karmic: boolean
  /** Sleep, paralysis and whatever else holds somebody of the party: ends with the fight, or runs on until its time is over. What takes away their will always ends with it. */
  held: 'end' | 'run-on'
  /** People go around ground that would hurt them, and stop in front of it if there is no way around. */
  careful: boolean
  /** Where the party can rest, and where the player chooses who comes along. A scene can say otherwise. */
  rest: Whereabouts
  swap: Whereabouts
  /** The item everybody who comes along eats in a night. Null: nobody has to. */
  rations: string | null
  /** What the nights are like in the whole game. A scene, a part of it and a camp can say otherwise. */
  nights: NightRules
  /** Nobody lies down while an enemy is this close, in feet. */
  calm: number
  /** How much every hero sees of what goes on in the heads of enemies. */
  reading: number
  /** How clearly the party sees places that are good for something. */
  places: 'clear' | 'faint' | 'off'
  /** How many sets for the hands everybody has. */
  sets: number
  /** Simple creatures of one kind roll initiative once, and act one after another. */
  together: boolean
  /** How likely something in a chest breaks if the chest is smashed, 0 to 1. A chest, and a thing in it, can say otherwise. */
  breakage: number
  /** How many can come along, those who belong to them not counted. Null: as many as they like. */
  party: number | null
  /** Casting the lasting spells of the party with one press. `open`: the player has it from the beginning. `time`: the rounds it takes go by. `nights`: it may be done by itself after a night. `long`: what somebody casts on the road and lasts for minutes a level holds until the next night. `always`: what costs nothing can be kept up all the time, see upkeep.ts. */
  prepare: { open: boolean; always: boolean; time: boolean; nights: boolean; long: boolean; /** What is in the plan before the player has changed it. */ first: readonly string[] | 'suggestion' }
}
export const SETTINGS: RunSettings = { sets: SETS, sight: 60, backs: true, sure: 0, sighting: false, fight: 120, steps: 15, sneaking: 30, ambush: 25, leftBehind: 'carried', falling: 'dies', goOn: false, foesDie: false, noticing: 'every-10-feet', tries: 'rulebook', throughDoors: true, aid: 'action.first-aid', cleverness: 1, tricks: true, odds: { rolls: 0, toughness: 1, damage: 1, criticals: 'full' }, reinforcements: false, karmic: false, held: 'run-on', careful: true, rest: 'anywhere', swap: 'camps', rations: null, nights: {}, calm: 60, reading: 0, places: 'faint', together: false, breakage: 0.35, party: 6, prepare: { open: false, always: true, time: true, nights: true, long: false, first: [] } }
export interface RunDeps { /** Scripts of the game that have a say in what enemies do. */ scripts?: readonly FightScript[]; /** Those that say who comes at night. */ nights?: readonly NightScript[]; scene: Scene; ground: Ground; content: Content; /** Factions of the story. */ factions?: Readonly<Record<string, Faction>>; settings?: Partial<RunSettings>; /** Items the story cannot do without. Whoever flees leaves them behind. */ matters?: (item: string) => boolean }
export type Order =
  /** Time goes by. `unseen`: whom the camera does not show, so that the slow ones may catch up. `haste`: how much faster than usual the party walks, 1 to 3. On tiptoe and round by round it does not count. */
  | { do: 'pass'; beats: number; unseen?: readonly string[]; haste?: number }
  /** `near`: it is enough to come close to somebody or something there; to talk, also across a counter. `drop`: also over an edge. `through`: also through what hurts, if there is no way around. */
  | { do: 'go'; who: string; to: Location; near?: boolean | 'talk'; drop?: boolean; through?: boolean }
  /** By hand, for as long as time passes in `beats`. */
  | { do: 'steer'; who: string; direction: readonly [number, number]; beats: number; unseen?: readonly string[]; haste?: number; through?: boolean }
  | { do: 'stop'; who?: string }
  /** `through`: although a trap is known to be on it. */
  | { do: 'use'; who: string; object: string; how: Use; through?: boolean }
  /** Somebody beside a trap they know of tries to make it harmless. */
  | { do: 'disarm'; who: string; trap: string }
  /** Somebody goes on their own, or back to the others. */
  | { do: 'stay'; who: string; on: boolean }
  /** Everybody goes on their own. */
  | { do: 'split' }
  /** All together again, around `who`. */
  | { do: 'join'; who: string }
  /** The player leads this one from now on. Nobody takes a step for it. */
  | { do: 'lead'; who: string }
  /** They walk in another shape from now on. */
  | { do: 'form'; formation: string }
  /** Somebody gets another place in the shape: formations.ts. */
  | { do: 'stand'; who: string; at: Slot }
  /** A copy of the shape that is on, for the player to change. */
  | { do: 'copy-shape' }
  | { do: 'drop-shape'; formation: string }
  /** On tiptoe, at half the pace. Without `who`: the whole party. `with`: and everybody who walks with them. */
  | { do: 'sneak'; who?: string; with?: true; on: boolean }
  /** Round by round without a fight: the heroes go one after the other, and then the world has its six seconds. */
  | { do: 'rounds'; on: boolean }
  | { do: 'end-round' }
export type RunEvent =
  | { type: 'arrived'; who: string }
  /** There is no way around these: they go as far as they can. The same order with `through` leads through. */
  | { type: 'stopped'; who: string; perils: Peril[]; /** They have just noticed this trap, and nobody has gone as far as they could. */ found?: string }
  | { type: 'object'; object: string; state: ObjectState; by: string | null }
  /** Somebody of the party uses an item on the thing it belongs to. `gone`: it was used up by that. */
  | { type: 'used-item'; who: string; object: string; item: string; gone: boolean }
  /** Its lock is open already: the party does not carry it any further. */
  | { type: 'needless'; object: string; item: string }
  /** Somebody has struck a chest, so many times. `lost`: what broke with it, by name; `money`: coins that are gone, in copper pieces. */
  | { type: 'smashed'; who: string; object: string; blows: number; broken: boolean; lost: string[]; money: number }
  /** Somebody looks into a container. */
  | { type: 'looks'; container: string; who: string }
  /** The party has come into one of the marked areas. */
  | { type: 'passed'; trigger: string; who: string; /** Nobody of those who go together walks upright. */ sneaking: boolean }
  | { type: 'fell'; who: string; feet: number }
  | { type: 'climbs'; who: string }
  /** An enemy grows suspicious. `sees`: by looking, not by hearing. */
  | { type: 'suspects'; by: string; who: string; sees?: true }
  /** They have found nothing, and go back to what they did. */
  | { type: 'calms'; by: string }
  /** Enemies the party has not seen before, and who have noticed nothing for certain. `who`: whoever is closest to them. */
  | { type: 'sighted'; foes: string[]; who: string }
  /** An enemy knows that a hero is there. That is where a fight begins. `ambush`: they have lain in wait. */
  | { type: 'noticed'; by: string; who: string; ambush: boolean }
  /** A hero notices somebody who hides. */
  | { type: 'spotted'; who: string; by: string }
  /** Nobody can go any further: the round is over for the heroes. */
  | { type: 'round-over' }
  /** Something the rules have done, such as a check or damage. */
  | { type: 'rules'; event: GameEvent }
export type Acted = { ok: true; world: StoryWorld; events: RunEvent[] } | { ok: false; because: string }

export const placeAt = (ground: Ground, at: Location, facing = 0): Place => ({ x: at.x, y: at.y, layer: at.layer, height: ground.heightAt(at), facing })
export const sideOf = (game: GameState, content: Content, id: string): number => look(game, content, (w) => SPACE[sizeOf(w, id)])
export function walkerOf(game: GameState, content: Content, id: string, more: Partial<Walker> = {}): Walker {
  const side = sideOf(game, content, id)
  return side <= 1 ? { ...WALKER, ...more } : { ...WALKER, wide: 2 * side, tight: side + 1, apart: 2 * side + 1, tall: 4 * side, ...more }
}
/** One of these that the party has, from the bag if there is one in it. */
const heldOf = (world: StoryWorld, base: string): string | undefined =>
  (itemsIn(world.game, BAG).find((i) => i.base === base) ?? Object.values(world.game.items).find((i) => i.base === base && belongsToParty(world.game, i)))?.id
/** Doors the party has the key for. */
export const keysOf = (world: StoryWorld, scene: Scene): string[] => scene.objects.filter((o) => o['key-item'] !== undefined && heldOf(world, o['key-item']) !== undefined).map((o) => o.key)

/** What the scene still has to do with an item: a lock it opens, or a thing it can be put to. */
export function waitsFor(world: Pick<StoryWorld, 'objects'>, object: SceneObject, item: string): boolean {
  const { 'key-item': key, 'with-item': put } = object
  return (key === item && world.objects[object.key] === 'locked') || (put?.item === item && canBePut(world, object))
}
/** Whether the item of `with-item` would still change something. */
export function canBePut(world: Pick<StoryWorld, 'objects'>, object: SceneObject): boolean {
  const put = object['with-item']
  return put !== undefined && world.objects[object.key] !== 'broken' && (put.does.length === 0 || put.does.some(({ set, to }) => world.objects[set] !== to))
}
/** Everybody who can be walked into: `without` are those who walk, and their own. Whoever is no enemy lets heroes through, so nobody ever locks the party in, and the helpless cannot stop anybody. Bodies on the ground are no obstacle. What would hurt one of `minded` is shut: normally of those who walk. */
export function nowOf(world: StoryWorld, deps: Pick<RunDeps, 'content' | 'settings' | 'scene' | 'ground'>, without: Iterable<string> = [], minded: readonly string[] = [...without]): Now {
  const { content } = deps
  const out = new Set(without)
  const peaceful = (id: string) => world.game.creatures[id]?.side !== MONSTERS
  const friends = out.size > 0 && [...out].every(peaceful)
  const effects = shutFor(world, deps, minded)
  return {
    objects: world.objects, ...(effects.length > 0 ? { effects } : {}),
    others: look(world.game, content, (w) => Object.entries(world.places).flatMap(([id, at]) => {
      const c = world.game.creatures[id]
      return !c || out.has(id) || space.isUnderfoot(w, id) ? [] : [{ at, radius: SPACE[sizeOf(w, id)] * 0.4, ...(w.isUp(id) && ((friends && peaceful(id)) || w.rule(id, 'helpless')) ? { yields: true } : {}) }]
    })),
  }
}
/** The same as if nothing on the ground did any harm. */
const harmless = ({ effects: _, ...now }: Now): Now => now
/** Whoever stands in it already is not held back by it. */
const nowAt = (ground: Ground, at: Location, now: Now): Now => (now.effects && shutAt(ground, at, now).length > 0 ? harmless(now) : now)
/** Active heroes on their feet, and the animals that go with them. The leader comes first. */
export function marching(world: StoryWorld, content: Content): string[] {
  const { party, creatures } = world.game
  const active = party.filter((m) => m.as !== 'reserve').map((m) => m.creature)
  const all = [...active, ...Object.values(creatures).filter((c) => c.link && active.includes(c.link.to) && !active.includes(c.id)).map((c) => c.id)]
  const up = look(world.game, content, (w) => all.filter((id) => world.places[id] && w.isUp(id)))
  const { leader } = world.march
  return leader !== null && up.includes(leader) ? [leader, ...up.filter((id) => id !== leader)] : up
}
/** The closest place nobody stands on. */
export function freePlace(world: StoryWorld, deps: RunDeps, id: string, at: Location, facing = 0): Place {
  const { ground, content } = deps
  const place = placeNear(ground, at, nowOf(world, deps, [id]), walkerOf(world.game, content, id))
  return placeAt(ground, place ?? at, facing)
}
/** After a save of a scene that has changed since: everybody goes to the closest place that still exists, on the same height. */
export function settlePlaces(world: StoryWorld, deps: RunDeps): StoryWorld {
  const states = statesOf(deps.scene) as Record<string, ObjectState>
  const next = { ...world, objects: Object.fromEntries(Object.entries(states).map(([key, state]) => [key, world.objects[key] ?? state])), places: { ...world.places }, walks: {} }
  for (const [id, old] of Object.entries(next.places)) {
    if (!world.game.creatures[id]) { delete next.places[id]; continue }
    if (posesAs(world, deps, id)) continue
    const at = deps.ground.locate(old.x, old.y, old.height)
    const surface = at ? deps.ground.surfaceAt(at) : -1
    const fine = at !== null && Math.abs(deps.ground.heights[surface]! - old.height) < 1.5 && deps.ground.open(surface, next.objects)
    next.places[id] = fine ? { ...placeAt(deps.ground, at, old.facing) } : freePlace(next, deps, id, at ?? { x: Math.max(0.5, Math.min(deps.scene.size[0] - 0.5, old.x)), y: Math.max(0.5, Math.min(deps.scene.size[1] - 0.5, old.y)), layer: 0 }, old.facing)
  }
  for (const [id, pile] of Object.entries(next.piles)) {
    const at = deps.ground.locate(pile.x, pile.y, pile.height)
    if (at) next.piles = { ...next.piles, [id]: { ...pile, ...placeAt(deps.ground, at, pile.facing) } }
  }
  return fillChests(next, deps)
}
/** Chests that this world has not seen yet get what the scene puts into them. */
export function fillChests(world: StoryWorld, { scene, content }: Pick<RunDeps, 'scene' | 'content'>): StoryWorld {
  const fresh = scene.objects.flatMap((o) => (o.kind === 'chest' && !world.game.containers[containerOf(o)] ? [o] : []))
  if (fresh.length === 0) return world
  return { ...world, game: change(world.game, content, (w) => {
    for (const chest of fresh) {
      container(w, containerOf(chest)).money = Math.round(chest.money * COPPER)
      for (const { slot: _, breakage: __, ...item } of chest.items) addItem(w, item, { at: 'in', container: containerOf(chest) })
    }
  }).state }
}

// ---- things ----

export const USES = ['open', 'close', 'unlock', 'put', 'pick', 'smash', 'pull', 'jump', 'look'] as const
export type Use = (typeof USES)[number]
/** False for a chest whose secret nobody has found yet, and for one that was a creature. */
export const objectShown = (object: SceneObject, { game, objects }: Pick<StoryWorld, 'game' | 'objects'>): boolean =>
  objects[object.key] !== 'gone' && (object.kind !== 'chest' || object.hidden === undefined || (game.secrets[object.hidden]?.found ?? null) !== null)
/** The states of all things, for a picture. What nobody has found yet is "unseen". */
export const statesShown = (world: StoryWorld, scene: Scene): Record<string, string> =>
  ({ ...world.objects, ...Object.fromEntries(scene.objects.filter((o) => !objectShown(o, world)).map((o) => [o.key, 'unseen'])) })
/** What can be done with an object in the state it is in, the obvious thing first. */
export function usesOf(world: StoryWorld, scene: Scene, key: string): Use[] {
  const object = scene.objects.find((o) => o.key === key)
  if (!object || !objectShown(object, world)) return []
  const own = ownUses(world, scene, object)
  if (!canBePut(world, object) || heldOf(world, object['with-item']!.item) === undefined) return own
  return own[0] === 'unlock' ? ['unlock', 'put', ...own.slice(1)] : ['put', ...own]
}
/** Nobody strikes a chest they have the key for, nor what the party has at home. */
const smashable = (world: StoryWorld, scene: Scene, chest: Extract<SceneObject, { kind: 'chest' }>): boolean => chest.breaks !== false && !chest.stash && !keysOf(world, scene).includes(chest.key)
function ownUses(world: StoryWorld, scene: Scene, object: SceneObject): Use[] {
  const { key } = object
  if (object.kind === 'lever') return ['pull']
  // These are for fights.
  if (object.kind === 'barrel' || object.kind === 'device') return []
  const state = world.objects[key]
  if (state === 'locked') return [...(keysOf(world, scene).includes(key) ? ['unlock' as const] : []), ...(object.dc !== undefined ? ['pick' as const] : []), ...(object.kind === 'chest' && smashable(world, scene, object) ? ['smash' as const] : [])]
  if (state === 'broken') return ['look']
  if (state === 'closed') return object.kind === 'trapdoor' && object.unnoticed ? [] : ['open']
  if (object.kind === 'chest') return ['look', 'close']
  return object.kind === 'trapdoor' ? ['jump', 'close'] : ['close']
}
/** What else changes when a lever comes into a position. Pulled back, it takes back what it did. */
export const pulled = (scene: Scene, lever: Extract<SceneObject, { kind: 'lever' }>, to: ObjectState): Record<string, ObjectState> =>
  Object.fromEntries(lever.does.map(({ set, to: state }) => [set, to === lever.state ? ((scene.objects.find((o) => o.key === set)?.state ?? scene.traps.find((t) => t.key === set)?.is ?? state) as ObjectState) : state]))
export const nameOfObject = (object: SceneObject): string => object.name ?? { door: 'Door', trapdoor: 'Trapdoor', lever: 'Lever', chest: 'Chest', barrel: 'Barrel', device: 'Device' }[object.kind]
/** The middle of a thing. */
export function middleOf(object: SceneObject): { at: [number, number]; height: number } {
  const at: [number, number] = object.kind === 'door' ? [(object.from[0] + object.to[0]) / 2, (object.from[1] + object.to[1]) / 2] : [object.at[0], object.at[1]]
  return { at, height: object.height ?? 0 }
}
export function inReach(world: StoryWorld, who: string, object: SceneObject): boolean {
  const place = world.places[who]
  const { at, height } = middleOf(object)
  return place !== undefined && Math.hypot(place.x - at[0], place.y - at[1]) <= REACH + (object.kind === 'trapdoor' ? Math.max(...object.size) / 2 : object.kind === 'chest' ? 0.4 : 0.2) && Math.abs(place.height - height) <= 5
}

/** One world being changed. Everything it holds is its own copy. */
export class Draft {
  world: StoryWorld
  events: RunEvent[] = []
  /** Where everybody was a beat ago. */
  before: Readonly<Places>
  /** How many events were there when the party looked around last. */
  looked = 0
  readonly deps: RunDeps
  constructor(world: StoryWorld, deps: RunDeps) {
    this.world = { ...world, places: { ...world.places }, walks: { ...world.walks }, objects: { ...world.objects }, march: { ...world.march, trail: [...world.march.trail] },
      patrols: { ...world.patrols }, notices: { ...world.notices }, rolls: { ...world.rolls }, eyes: { ...world.eyes }, errands: { ...world.errands }, sneaking: [...world.sneaking], spotted: [...world.spotted], sighted: [...world.sighted], ...(world.rounds ? { rounds: { gone: { ...world.rounds.gone } } } : {}) }
    this.before = world.places
    this.deps = deps
  }
  run(command: Parameters<typeof execute>[1]): void {
    const result = execute(this.world.game, command, this.deps.content)
    if (result.status !== 'done') return
    this.world.game = result.state
    for (const event of result.events) this.events.push({ type: 'rules', event })
  }
  setObject(key: string, state: ObjectState, by: string | null): void {
    const { world, deps: { scene } } = this
    if (isSceneTrap(scene, key)) return putTrap(this, key, state, by)
    const object = scene.objects.find((o) => o.key === key)
    if (!object || world.objects[key] === state) return
    const before = { ...world.objects }
    world.objects[key] = state
    // An item that is made for one thing is of no use any more once that is done, however it came about.
    if (by !== null && before[key] === 'locked') this.dropNeedless(object)
    this.events.push({ type: 'object', object: key, state, by })
    if (object.kind !== 'trapdoor' || state !== 'open' || before[key] === 'open') return
    this.dropWhoStandsOnNothing()
  }
  /** Whoever stands on a hatch that is open falls, whatever has opened it: a hand, a lever, the story. */
  dropWhoStandsOnNothing(): void {
    const { world, deps: { ground } } = this
    if (!this.deps.scene.objects.some((o) => o.kind === 'trapdoor' && world.objects[o.key] === 'open')) return
    for (const [id, place] of Object.entries(world.places)) {
      const surface = ground.surfaceAt(place)
      const walk = world.walks[id]
      // Whoever climbs through it holds on to the ladder.
      if (surface < 0 || ground.floorGate[surface] === 0 || ground.open(surface, world.objects) || (walk && along(walk.way, walk.spent).by)) continue
      delete world.walks[id]
      this.fallDown(id, place, false)
    }
  }
  /** An item does what it is there for. If it is used up by that, it is gone. */
  spend(key: string, item: string, who: string): void {
    const { deps: { content } } = this
    const id = heldOf(this.world, item)
    if (id === undefined) return
    const gone = content.item(item).fits !== 'many'
    if (gone) this.world.game = change(this.world.game, content, (w) => removeItem(w, id)).state
    this.events.push({ type: 'used-item', who, object: key, item, gone })
  }
  /** Whoever has got in without the key does not carry it any further, unless something else here still waits for it. */
  dropNeedless(object: SceneObject): void {
    const { deps: { scene, content } } = this
    for (const item of new Set([object['key-item'], object['with-item']?.item])) {
      if (item === undefined || !content.has(item) || content.item(item).fits !== 'one' || scene.objects.some((o) => waitsFor(this.world, o, item))) continue
      const id = heldOf(this.world, item)
      if (id === undefined) continue
      this.world.game = change(this.world.game, content, (w) => removeItem(w, id)).state
      this.events.push({ type: 'needless', object: object.key, item })
    }
  }
  /** With the key, if it is locked. */
  open(key: string, who: string): void {
    const { world, deps: { scene } } = this
    const item = scene.objects.find((o) => o.key === key)?.['key-item']
    if (world.objects[key] === 'locked' && item !== undefined) this.spend(key, item, who)
    this.setObject(key, 'open', who)
  }
  /** Down to the next floor that is there. Where there is none, because what lies below is another scene, one steps aside. */
  fallDown(id: string, from: Location, jumped: boolean): void {
    const { world, deps: { ground } } = this
    const height = world.places[id]!.height
    const cell = Math.floor(from.y * CELLS) * ground.width + Math.floor(from.x * CELLS)
    let landing = -1
    for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) if (ground.heights[s]! < height - 0.5 && ground.there(s, world.objects)) landing = s
    if (landing >= 0) return this.land(id, { x: from.x, y: from.y, layer: ground.layers[landing]! }, height, jumped)
    if (jumped) return
    const [now, walker] = [harmless(nowOf(world, this.deps, [id])), walkerOf(world.game, this.deps.content, id)]
    const edge = placeNear(ground, from, now, walker, { within: 4, height, suits: (at) => sees(ground, at, from, now) !== 'blocked' }) ?? placeNear(ground, from, now, walker, { height })
    if (edge) world.places[id] = placeAt(ground, edge, world.places[id]!.facing)
  }
  land(id: string, to: Location, height: number, jumped: boolean): void {
    const { world, deps: { ground, content } } = this
    const feet = Math.round(height - ground.heightAt(to))
    const spot = placeNear(ground, to, harmless(nowOf(world, this.deps, [id])), walkerOf(world.game, content, id), { within: 3 }) ?? to
    world.places[id] = placeAt(ground, spot, world.places[id]!.facing)
    this.events.push({ type: 'fell', who: id, feet })
    this.run({ type: 'fall', actor: id, feet, ...(jumped ? { skill: 'acrobatics' } : {}) })
    // Outside of a fight nobody stays on the ground without need.
    this.world.game = change(this.world.game, content, (w) => { if (w.isUp(id)) w.removeFeature(id, 'feature.prone', 'stood up') }).state
  }
  /** Doors that are in the way of somebody with hands open by themselves. Says whether the way is free. */
  openAhead(id: string, from: Location, to: Location, keys: readonly string[]): boolean {
    const { world, deps: { ground } } = this
    for (const gate of gatesBetween(ground, from, to)) {
      if (!ground.gateIs(gate, world.objects)) continue
      const { object, opens } = ground.gates[gate - 1]!
      // One key does not open two doors: whoever had it at the beginning of the way may have none left.
      if (!opens?.includes(world.objects[object] ?? '') && !(keys.includes(object) && keysOf(world, this.deps.scene).includes(object))) return false
      const told = world.walks[id]?.through === true || world.march.through === true
      const touched = touchGuarded(this, object, id, told)
      if (touched === 'stop') return false
      this.open(object, id)
      if (touched === 'off') return false
    }
    return true
  }
  /** Beats since the beginning of the game. */
  get time(): number { return this.world.game.clock * BEATS_PER_ROUND + this.world.beat }
  beat(): void {
    this.dropWhoStandsOnNothing()
    this.world.beat++
    if (this.world.beat < BEATS_PER_ROUND) return
    this.world.beat = 0
    const tick = (w: World) => {
      w.state.clock++
      w.countDown(1, () => true)
      w.removeWhere((ends) => ends.on === 'clock' && ends.at <= w.state.clock, 'over')
      standUp(w)
    }
    if (groundLies(this.world)) groundRound(this, tick)
    else {
      const { state, events } = change(this.world.game, this.deps.content, tick)
      this.world.game = state
      for (const event of events) this.events.push({ type: 'rules', event })
    }
    this.world.game = keepUp(this.world, this.deps).game
  }
  walkOn(id: string, pace: number, keys: readonly string[]): void {
    const { world, deps: { ground } } = this
    this.#lookOut(id)
    const walk = world.walks[id]
    const place = world.places[id]
    if (!walk || !place || heldByGround(world, id)) return
    const spent = walk.spent + pace
    if (!this.openAhead(id, place, along(walk.way, walk.spent + Math.max(0.9 + PACE, pace + 0.4)).at, keys)) { delete world.walks[id]; this.events.push({ type: 'arrived', who: id }); return }
    const on = along(walk.way, spent)
    if (on.by === 'drop') {
      const to = walk.way.points[on.next]!
      world.walks[id] = { ...walk, spent: walk.way.points.slice(1, on.next + 1).reduce((sum, p) => sum + p.cost, 0) }
      this.land(id, to, place.height, true)
      // One gets up where one has landed; the way goes on from there only if it is the same place.
      delete world.walks[id]
      this.events.push({ type: 'arrived', who: id })
      return
    }
    const moved = Math.hypot(on.at.x - place.x, on.at.y - place.y) > 1e-4
    const facing = moved ? facingTo(place, on.at) : place.facing
    if (on.by) {
      const [a, b] = [walk.way.points[on.next - 1]!, walk.way.points[on.next]!]
      const [low, high] = [ground.heightAt(a), ground.heightAt(b)]
      if (walk.spent <= 0 || !along(walk.way, walk.spent).by) this.events.push({ type: 'climbs', who: id })
      // On a ladder one belongs to the closer end.
      const end = on.share < 0.5 ? a : b
      world.places[id] = { x: a.x + (b.x - a.x) * on.share, y: a.y + (b.y - a.y) * on.share, layer: end.layer, height: low + (high - low) * on.share, facing: facingTo(a, b, facing) }
    } else world.places[id] = placeAt(ground, on.at, facing)
    if (on.done) { delete world.walks[id]; this.events.push({ type: 'arrived', who: id }) } else world.walks[id] = { ...walk, spent }
  }
  /** Who has to be thought of when this one walks: everybody who comes along. */
  together(id: string): string[] {
    return groupOf(this.world, this.deps.content, id)
  }
  /** Something bad has come up ahead: another way, or up to its edge. */
  #lookOut(id: string): void {
    const { world, deps } = this
    const { ground, content } = deps
    const walk = world.walks[id]
    const place = world.places[id]
    if (!walk || !place || walk.through || !groundLies(world)) return
    const ids = this.together(id)
    const now = nowOf(world, deps, ids)
    if (!now.effects || shutAt(ground, place, now).length > 0) return
    if (![0.35, 0.7, 1.05].some((far) => shutAt(ground, along(walk.way, walk.spent + far).at, now).length > 0)) return
    const { x, y, layer } = walk.way.points.at(-1)!
    const way = findWay(ground, place, { x, y, layer }, now, walkerOf(world.game, content, id, { keys: marching(world, content).includes(id) ? keysOf(world, deps.scene) : [] }))
    if (way && !way.through) { world.walks[id] = { ...walk, way, spent: 0 }; return }
    this.stopBefore(id, way, walk)
  }
  /** Goes on up to what is in the way, and says what that is. */
  stopBefore(id: string, way: Way | null, walk: Omit<Walk, 'way' | 'spent'>): void {
    const { world, deps } = this
    const spent = way?.through ? way.through.spent - 0.2 : 0
    if (way && spent > 0.3) world.walks[id] = { ...walk, way: cutWay(way, spent), spent: 0 }
    else { delete world.walks[id]; this.events.push({ type: 'arrived', who: id }) }
    const of = way?.through?.of
    if (!walk.follows) this.events.push({ type: 'stopped', who: id, perils: perilsOf(world, deps, this.together(id)).filter((p) => !of || of.includes(p.zone)) })
  }
  /** Nobody stays in the fire: whoever stands in something bad and has nothing else to do steps out of it. */
  stepOut(ids: readonly string[]): void {
    const { world, deps } = this
    const { ground, content } = deps
    if (!groundLies(world)) { delete world.march.through; return }
    if (world.march.through) return
    for (const id of ids) {
      if (world.walks[id] || !standsInHarm(world, deps, id)) continue
      const now = nowOf(world, deps, [id])
      const walker = walkerOf(world.game, content, id)
      const to = placeNear(ground, world.places[id]!, now, walker, { from: world.places[id]!, within: 12 })
      const way = to && findWay(ground, world.places[id]!, to, now, walker)
      if (way) world.walks[id] = { way, spent: 0, through: true }
    }
  }
  /** How much faster than usual the party walks. */
  haste = 1
  /** Squares per beat for one of the party. On tiptoe it is half of it for most, and nobody hurries. */
  paceOf(id: string): number { return this.world.sneaking.includes(id) ? PACE / slowOnTiptoe(this.world, this.deps.content, id) : PACE * this.haste }
  /** The others go where the first of them went. Whoever is on their own is followed by their animals only. */
  follow(keys: readonly string[], unseen: ReadonlySet<string>): void {
    const { world, deps: { content } } = this
    const { march } = world
    const { main, lone } = groupsOf(world, content)
    if (main) {
      if (march.ahead !== main.head) { if (march.ahead !== undefined) march.trail = []; march.ahead = main.head }
      this.#comeAfter(main, march.trail, keys, unseen, true)
    }
    const led = lone.filter((group) => group.members.length > 1)
    if (led.length === 0) return
    march.trails = Object.fromEntries(led.map(({ head }) => [head, [...(march.trails?.[head] ?? [])]]))
    for (const group of led) this.#comeAfter(group, march.trails[group.head]!, keys, unseen, false)
  }
  #comeAfter({ head: leader, members: ids }: Group, trail: Location[], keys: readonly string[], unseen: ReadonlySet<string>, main: boolean): void {
    const { world, deps: { ground, content } } = this
    const { march, places } = world
    const ahead = places[leader]!
    const last = trail.at(-1)
    if (!last || Math.hypot(last.x - ahead.x, last.y - ahead.y) >= 0.5 || (last.layer !== ahead.layer && Math.hypot(last.x - ahead.x, last.y - ahead.y) >= 0.2)) {
      trail.push({ x: ahead.x, y: ahead.y, layer: ahead.layer })
      if (trail.length > 48) trail.shift()
    }
    const others = ids.slice(1)
    const slots = standing(world, ids).slice(1)
    const now: Now = nowOf(world, this.deps, ids, others)
    const through = main && march.through === true
    // All on the same side again: from now on everybody keeps off it as before.
    if (through && world.beat % 15 === 0 && !world.walks[leader]?.through && now.effects && ids.every((id) => shutAt(ground, places[id]!, now).length === 0) && others.every((id) => !findWay(ground, places[id]!, ahead, now, walkerOf(world.game, content, id, { keys }))?.through)) delete march.through
    others.forEach((id, i) => {
      if (heldByGround(world, id)) return
      const place = places[id]!
      const walk = world.walks[id]
      if (walk && !walk.follows) return this.walkOn(id, this.paceOf(id), keys)
      const [back, side] = slots[i]!
      const goal = this.#behind(trail, ahead, back, side, now)
      if (!goal) return
      const far = Math.hypot(goal.x - place.x, goal.y - place.y) + (Math.abs(ground.heightAt(goal) - place.height) > 3 ? 100 : 0)
      if (far < 0.12) { delete world.walks[id]; return }
      const walker = walkerOf(world.game, content, id, { keys })
      // On tiptoe nobody hurries, and nobody is put anywhere.
      const tiptoe = world.sneaking.includes(id)
      const pace = tiptoe ? this.paceOf(id) * (far > 1.2 ? 1.1 : 1) : this.paceOf(id) * (far > 3 ? 1.6 : far > 1.2 ? 1.25 : 1)
      if (far > 8 && !tiptoe && unseen.has(id) && findWay(ground, place, goal, now, walker)?.through === undefined && findWay(ground, place, goal, now, walker)) {
        delete world.walks[id]
        places[id] = placeAt(ground, goal, ahead.facing)
        return
      }
      if (far <= 3) {
        const to = steer(ground, place, [goal.x - place.x, goal.y - place.y], Math.min(pace, far), nowAt(ground, place, now), walker)
        const gain = far - Math.hypot(goal.x - to.x, goal.y - to.y)
        if (gain > Math.min(pace, far) * 0.4) {
          delete world.walks[id]
          this.openAhead(id, place, to, keys)
          places[id] = placeAt(ground, to, far > 0.3 ? facingTo(place, to) : place.facing)
          return
        }
      }
      const end = walk?.way.points.at(-1)
      if (!walk || !end || Math.hypot(end.x - goal.x, end.y - goal.y) > 1 || end.layer !== goal.layer) {
        const way = findWay(ground, place, goal, now, walker)
        if (!way) { delete world.walks[id]; return }
        if (way.through && !(main && march.through)) {
          // On the other side of it they wait, as close as they can.
          if (way.through.spent > 0.5) world.walks[id] = { way: cutWay(way, way.through.spent - 0.2), spent: 0, follows: true }
          else { delete world.walks[id]; return }
        } else world.walks[id] = { way, spent: 0, follows: true, ...(way.through ? { through: true as const } : {}) }
      }
      this.walkOn(id, pace, keys)
    })
  }
  /** A place so far behind on the trail, and beside it as far as the ground allows. In a corridor that is single file. */
  #behind(trail: readonly Location[], ahead: Location, back: number, side: number, now: Now): Location | null {
    let [here, left] = [{ x: ahead.x, y: ahead.y, layer: ahead.layer }, back]
    for (let i = trail.length - 1; i >= 0; i--) {
      const next = trail[i]!
      const long = Math.hypot(next.x - here.x, next.y - here.y)
      if (long >= left && long > 0) {
        const share = left / long
        const at = { x: here.x + (next.x - here.x) * share, y: here.y + (next.y - here.y) * share, layer: share < 0.5 ? here.layer : next.layer }
        const [dx, dy] = [(here.x - next.x) / long, (here.y - next.y) / long]
        let spot: Location | null = this.deps.ground.surfaceAt(at) >= 0 ? at : next
        if (now.effects && shutAt(this.deps.ground, spot, now).length > 0) spot = placeNear(this.deps.ground, spot, now, WALKER, { within: 4, toward: ahead })
        return side === 0 || !spot ? spot : steer(this.deps.ground, spot, [-dy * side, dx * side], Math.abs(side), { objects: now.objects, ...(now.others ? { others: now.others } : {}), ...(now.effects ? { effects: now.effects } : {}) }, { ...WALKER, opens: false })
      }
      left -= long
      here = next
    }
    return null
  }
}
/** The doors a straight step touches, in order. */
function gatesBetween(ground: Ground, from: Location, to: Location): Set<number> {
  const found = new Set<number>()
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 12))
  const height = ground.heightAt(from)
  const cellAt = (share: number) => [Math.floor((from.x + (to.x - from.x) * share) * CELLS), Math.floor((from.y + (to.y - from.y) * share) * CELLS)] as const
  let [ox, oy] = cellAt(0)
  for (let i = 0; i <= steps; i++) {
    const [x, y] = cellAt(i / steps)
    // Over a corner, one touches the cells on both sides.
    for (const [cx, cy] of x !== ox && y !== oy ? [[ox, y], [x, oy], [x, y]] as const : [[x, y]] as const) {
      if (cx < 0 || cy < 0 || cx >= ground.width || cy >= ground.height) continue
      const cell = cy * ground.width + cx
      for (let s = ground.first[cell]!; s < ground.first[cell + 1]!; s++) if (ground.wallGate[s]! > 0 && Math.abs(ground.heights[s]! - height) < 5) found.add(ground.wallGate[s]!)
    }
    ;[ox, oy] = [x, y]
  }
  return found
}
export function facingTo(from: { x: number; y: number }, to: { x: number; y: number }, otherwise = 0): number {
  return Math.hypot(to.x - from.x, to.y - from.y) < 1e-6 ? otherwise : Math.round((Math.atan2(to.x - from.x, to.y - from.y) * 180) / Math.PI)
}

/** Where to go to stand beside somebody or something: close, in sight of it, and on this side of a counter if that is close enough. */
function beside(world: StoryWorld, deps: RunDeps, who: string, to: Location, now: Now, walker: Walker): Location | null {
  const from = world.places[who]!
  const near = placeNear(deps.ground, to, now, walker, { from, toward: from, within: 4, suits: (at) => Math.hypot(at.x - to.x, at.y - to.y) >= 0.9 && sees(deps.ground, at, to, now) !== 'blocked' })
  return near ?? placeNear(deps.ground, to, now, walker, { from, toward: from, within: 2 })
}

/** A way to this side of whatever stands between somebody and the one they want to talk to. */
function across(deps: RunDeps, from: Location, to: Location, now: Now, walker: Walker): Way | null {
  const far = Math.hypot(from.x - to.x, from.y - to.y)
  if (far < REACH) return null
  const aim = { ...to, x: to.x + ((from.x - to.x) / far) * 2, y: to.y + ((from.y - to.y) / far) * 2 }
  const spot = placeNear(deps.ground, aim, now, walker, { from, within: 1.5, suits: (at) => Math.hypot(at.x - to.x, at.y - to.y) <= ACROSS && sees(deps.ground, at, to, now) !== 'blocked' })
  const way = spot && findWay(deps.ground, from, spot, now, walker)
  return way?.through ? null : way
}

type Go = Extract<Order, { do: 'go' }>
/** Where somebody goes who is told to, and what there is to know on the way. */
function errandOf(world: StoryWorld, order: Go, deps: RunDeps, ids: string[]): Omit<WayQuery, 'to'> & { to: Location | null } {
  const { scene, ground, content } = deps
  const mine = ids.includes(order.who)
  const now = nowOf(world, deps, mine ? groupOf(world, content, order.who) : [order.who])
  const walker = walkerOf(world.game, content, order.who, { keys: mine ? keysOf(world, scene) : [], drops: order.drop ?? false })
  const from = world.places[order.who]!
  // To talk to somebody one stands beside the fire. Whoever points into it means it.
  const to = order.near ? beside(world, deps, order.who, order.to, now, walker) ?? (now.effects ? beside(world, deps, order.who, order.to, harmless(now), walker) : null) : placeNear(ground, order.to, harmless(now), walker, { ...(order.drop ? {} : { from }), within: 1.5, suits: (at) => Math.abs(ground.heightAt(at) - ground.heightAt(order.to)) < 5 })
  return { from, to, now, walker }
}
/** The way that such an order is about to ask for, so that somebody else can look for it: `findWay` and then `rememberWay`. */
export function wayAheadOf(world: StoryWorld, order: Go, deps: RunDeps): WayQuery | null {
  if (!world.places[order.who]) return null
  const { to, ...rest } = errandOf(world, order, deps, marching(world, deps.content))
  return to && { ...rest, to }
}

/** How many times slower somebody is on tiptoe. */
const slowOnTiptoe = (world: StoryWorld, content: Content, id: string): number => (look(world.game, content, (w) => w.rule(id, 'sneaks-at-full-speed')) ? 1 : 2)
/** How far a hero gets in one round, in squares: two moves. */
export const strideOf = (world: StoryWorld, content: Content, id: string): number =>
  (look(world.game, content, (w) => w.stat(id, 'speed').total) * 2) / 5 / (world.sneaking.includes(id) ? slowOnTiptoe(world, content, id) : 1)
/** Without a fight, but round by round: one hero walks, and everything else holds its breath. */
function walkInRounds(draft: Draft, order: Extract<Order, { do: 'pass' | 'steer' }>, keys: readonly string[]): Acted {
  const { world, deps } = draft
  const { ground, content } = deps
  const gone = world.rounds!.gone
  for (let i = 0; i < order.beats; i++) {
    draft.before = world.places
    world.places = { ...world.places }
    const ids = marching(world, content)
    for (const id of ids) {
      const left = strideOf(world, content, id) - (gone[id] ?? 0)
      const from = world.places[id]!
      const pace = Math.min(left, draft.paceOf(id))
      if (order.do === 'steer' && order.who === id) {
        delete world.walks[id]
        if (left > 1e-6) {
          const to = steer(ground, from, order.direction, pace * Math.min(1, Math.hypot(...order.direction)), order.through ? harmless(nowOf(world, deps, [id])) : nowAt(ground, from, nowOf(world, deps, [id])), walkerOf(world.game, content, id, { keys: [...keys] }))
          draft.openAhead(id, from, to, keys)
          world.places[id] = placeAt(ground, to, facingTo(from, to, from.facing))
        }
      } else if (world.walks[id]) {
        if (left > 1e-6) draft.walkOn(id, pace, keys)
        else { delete world.walks[id]; draft.events.push({ type: 'arrived', who: id }) }
      }
      const to = world.places[id]!
      gone[id] = (gone[id] ?? 0) + Math.hypot(to.x - from.x, to.y - from.y)
    }
    lookOut(draft)
    stepOnGround(draft, draft.before)
    explore(draft)
    if (ids.some((id) => world.places[id] !== draft.before[id]) && watch(draft, 1)) break
    pass(draft)
  }
  return { ok: true, world, events: draft.events }
}
/** Has the party come into a trigger? Not in the moment in which a fight begins: then after it. */
function pass({ world, deps: { scene, content }, events }: Draft): void {
  if (scene.triggers.length === 0) return
  const walkers = marching(world, content).map((id) => ({ id, ...world.places[id]! }))
  const { events: news, inside, done } = passing(scene.triggers, walkers, { inside: world.inside, done: world.passed })
  Object.assign(world, { inside, passed: done })
  // Who stays behind on their own does not give away the one who has gone ahead on tiptoe.
  for (const event of news) events.push({ type: 'passed', ...event, sneaking: groupOf(world, content, event.who).every((id) => world.sneaking.includes(id)) })
}
/** The world gets the time the heroes have used up. */
export function worldsTurn(draft: Draft, beats: number): void {
  for (let i = 0; i < beats; i++) {
    draft.before = draft.world.places
    draft.world.places = { ...draft.world.places }
    draft.beat()
    keepWatch(draft)
    stepOnGround(draft, draft.before)
    explore(draft)
    if (looksNow(draft) && watch(draft)) return
    pass(draft)
  }
}

export function act(world: StoryWorld, order: Order, deps: RunDeps): Acted {
  const acted = carryOut(world, order, deps)
  if (!acted.ok) return acted
  // Whatever was rolled for may have used up a little blessing. While time goes by, every round looks after them.
  const kept = order.do === 'use' || order.do === 'disarm' ? keepUp(acted.world, deps) : acted.world
  return { ...acted, world: countDiscoveries(kept, deps.content), events: trapNews(acted.events) }
}
function carryOut(world: StoryWorld, order: Order, deps: RunDeps): Acted {
  const { scene, ground, content } = deps
  const draft = new Draft(world, deps)
  const done = (): Acted => { explore(draft); return { ok: true, world: draft.world, events: draft.events } }
  const no = (because: string): Acted => ({ ok: false, because })
  if (world.game.encounter) return no('a fight is going on')
  if ('who' in order && order.who !== undefined && !world.places[order.who]) return no('nobody of that name is here')
  switch (order.do) {
    case 'pass':
    case 'steer': {
      const keys = keysOf(world, scene)
      const unseen = new Set(order.unseen ?? [])
      const steered = order.do === 'steer' ? order.who : null
      if (world.rounds) return walkInRounds(draft, order, keys)
      draft.haste = Math.min(MOST_HASTE, Math.max(1, order.haste ?? 1))
      for (let i = 0; i < order.beats; i++) {
        draft.before = draft.world.places
        draft.world.places = { ...draft.world.places }
        draft.beat()
        keepWatch(draft)
        if (order.do === 'steer' && order.through && groundLies(draft.world) && !isApart(draft.world, order.who)) draft.world.march.through = true
        if (order.do === 'steer' && !heldByGround(draft.world, order.who)) {
          delete draft.world.walks[order.who]
          lead(draft, order.who)
          const from = draft.world.places[order.who]!
          const walker = walkerOf(draft.world.game, content, order.who, { keys })
          const now = nowOf(draft.world, deps, draft.together(order.who))
          const strength = Math.min(1, Math.hypot(...order.direction))
          const to = steer(ground, from, order.direction, draft.paceOf(order.who) * strength, order.through ? harmless(now) : nowAt(ground, from, now), walker)
          const long = Math.hypot(...order.direction) || 1
          const ahead = { x: to.x + (order.direction[0] / long) * 0.7, y: to.y + (order.direction[1] / long) * 0.7, layer: to.layer }
          draft.openAhead(order.who, from, ahead, keys)
          const moved = Math.hypot(to.x - from.x, to.y - from.y)
          if (now.effects && !order.through && moved < draft.paceOf(order.who) * strength * 0.5 && shutAt(ground, from, now).length === 0) {
            const of = [0.3, 0.6].flatMap((far) => shutAt(ground, { ...to, x: to.x + (order.direction[0] / long) * far, y: to.y + (order.direction[1] / long) * far }, now))
            if (of.length > 0 && !draft.events.some((e) => e.type === 'stopped')) draft.events.push({ type: 'stopped', who: order.who, perils: perilsOf(draft.world, deps, draft.together(order.who)).filter((p) => of.includes(p.zone)) })
          }
          draft.world.places[order.who] = placeAt(ground, to, facingTo({ x: 0, y: 0 }, { x: order.direction[0], y: order.direction[1] }, from.facing))
          if (moved < 1e-6) draft.world.places[order.who]!.height = from.height
        }
        const ids = marching(draft.world, content)
        const { main, lone } = groupsOf(draft.world, content)
        const heads = new Set([main, ...lone].map((group) => group?.head))
        draft.stepOut(steered === null ? ids : ids.filter((id) => !draft.together(steered).includes(id)))
        for (const id of Object.keys(draft.world.walks).sort()) if (id !== steered && (heads.has(id) || !ids.includes(id)) && !draft.world.errands[id]) draft.walkOn(id, ids.includes(id) ? draft.paceOf(id) : PACE, keys)
        draft.follow(keys, unseen)
        lookOut(draft)
        stepOnGround(draft, draft.before)
        // Whatever happens after somebody was noticed belongs to the fight.
        explore(draft)
        if (looksNow(draft) && watch(draft)) break
        pass(draft)
      }
      return done()
    }
    case 'go': {
      const ids = marching(world, content)
      const mine = ids.includes(order.who)
      if (mine) lead(draft, order.who)
      const { from, to, now, walker } = errandOf(world, order, deps, ids)
      if (!to) return no('there is no way')
      if (order.near && Math.hypot(from.x - order.to.x, from.y - order.to.y) <= REACH && Math.abs(ground.heightAt(from) - ground.heightAt(order.to)) < 5 && sees(ground, from, order.to, now) !== 'blocked') {
        delete draft.world.walks[order.who]
        draft.events.push({ type: 'arrived', who: order.who })
        return done()
      }
      let way = findWay(ground, from, to, now, walker)
      const over = order.near === 'talk' ? across(deps, from, order.to, now, walker) : null
      if (over && over.cost + 3 < (way?.cost ?? Infinity)) way = over
      if (!way) return no('there is no way')
      if (way.through && !order.through) { draft.stopBefore(order.who, way, {}); return done() }
      if (way.through && mine && !isApart(world, order.who)) draft.world.march.through = true
      draft.world.walks[order.who] = { way, spent: 0, ...(way.through ? { through: true as const } : {}) }
      return done()
    }
    case 'sneak': {
      const who = order.who === undefined ? marching(world, content) : order.with ? draft.together(order.who) : [order.who]
      const others = world.sneaking.filter((id) => !who.includes(id))
      draft.world.sneaking = order.on ? [...others, ...who] : others
      return done()
    }
    case 'rounds': {
      if (order.on === (world.rounds !== null)) return done()
      if (order.on) { draft.world.rounds = { gone: {} }; draft.world.walks = {}; return done() }
      // What the heroes have used up, the world still has to get.
      const used = Math.max(0, ...Object.entries(world.rounds!.gone).map(([id, far]) => (world.places[id] ? far / strideOf(world, content, id) : 0)))
      draft.world.rounds = null
      worldsTurn(draft, Math.round(Math.min(1, used) * BEATS_PER_ROUND))
      return done()
    }
    case 'end-round':
      if (!world.rounds) return no('time runs freely')
      draft.world.walks = Object.fromEntries(Object.entries(draft.world.walks).filter(([id]) => draft.world.errands[id]))
      worldsTurn(draft, BEATS_PER_ROUND)
      draft.world.rounds = { gone: {} }
      return done()
    case 'stop':
      for (const id of Object.keys(draft.world.walks)) if (order.who === undefined || order.who === id) delete draft.world.walks[id]
      return done()
    case 'stay': setAlone(draft, order.who, order.on); return done()
    case 'split': split(draft); return done()
    case 'join': join(draft, order.who); return done()
    case 'lead': if (marching(world, content).includes(order.who)) lead(draft, order.who); return done()
    case 'form':
      if (!FORMATIONS[order.formation] && !ownShape(draft.world, order.formation)) return no('there is no such formation')
      draft.world.march.formation = order.formation
      return done()
    case 'stand': case 'copy-shape': case 'drop-shape': {
      const next = order.do === 'stand' ? standAt(draft.world, content, order.who, order.at) : order.do === 'copy-shape' ? copyShape(draft.world, content) : dropShape(draft.world, order.formation)
      if (typeof next === 'string') return no(next)
      draft.world.march = next.march
      return done()
    }
    case 'use': return use(draft, order, done, no)
    case 'disarm': {
      const because = disarm(draft, order.who, order.trap)
      return because === null ? done() : no(because)
    }
  }
}
function use(draft: Draft, { who, object: key, how, through = false }: Extract<Order, { do: 'use' }>, done: () => Acted, no: (because: string) => Acted): Acted {
  const { world, deps: { scene, ground } } = draft
  const object = scene.objects.find((o) => o.key === key)
  if (!object || !objectShown(object, world)) return no('there is no such thing')
  if (!inReach(world, who, object)) return no('too far away')
  if (!usesOf(world, scene, key).includes(how)) return no(world.objects[key] === 'locked' ? 'it is locked' : 'that does not work here')
  if (touchPoser(draft, key, who, how === 'smash')) return done()
  if ((how === 'open' || how === 'unlock' || how === 'smash') && touchGuarded(draft, key, who, through) === 'stop') return done()
  if (how === 'open' || how === 'unlock') {
    if (object.kind === 'trapdoor') {
      // Friends step aside before the hatch goes up. Others may fall.
      const after = { ...world, objects: { ...world.objects, [key]: 'open' as const } }
      for (const id of marching(world, draft.deps.content)) {
        const at = world.places[id]!
        const surface = ground.surfaceAt(at)
        if (surface < 0 || ground.open(surface, after.objects)) continue
        const aside = placeNear(ground, at, nowOf(after, draft.deps, [id]), walkerOf(world.game, draft.deps.content, id), { height: at.height, within: 3 })
        if (aside) { world.places[id] = placeAt(ground, aside, at.facing); delete world.walks[id] }
      }
    }
    draft.open(key, who)
  }
  if (object.kind === 'chest' && (how === 'open' || how === 'unlock' || how === 'look')) draft.events.push({ type: 'looks', container: containerOf(object), who })
  if (how === 'smash' && object.kind === 'chest') {
    const because = smashChest(draft, object, who)
    if (because !== null) return no(because)
  }
  if (how === 'close') {
    const inside = Object.values(world.places).some(({ x, y, layer }) => [...gatesBetween(ground, { x: x - 0.25, y, layer }, { x: x + 0.25, y, layer }), ...gatesBetween(ground, { x, y: y - 0.25, layer }, { x, y: y + 0.25, layer })].some((gate) => ground.gates[gate - 1]!.object === key))
    if (inside) return no('somebody stands in it')
    draft.setObject(key, 'closed', who)
  }
  if (how === 'pick') {
    const dc = object.dc!
    const lock = lockName(draft.world, key)
    const problem = look(draft.world.game, draft.deps.content, (w) => tryProblem(w, who, lock))
    if (problem !== null) return no(problem)
    draft.run({ type: 'check', actor: who, skill: PICKING, dc, tags: ['lock'] })
    const rolled = draft.events.findLast((e) => e.type === 'rules' && e.event.type === 'check')
    if (!rolled) return no(object['key-item'] === undefined ? 'it takes training to pick a lock' : 'it takes a key, or training to pick the lock')
    if (rolled.type === 'rules' && rolled.event.type === 'check' && rolled.event.success) {
      draft.setObject(key, 'closed', who)
      draft.world = earn(draft.world, draft.deps.content, lock, { reason: 'discovery', about: key, fights: draft.deps.content.experience.discoveries })
    } else draft.world.game = change(draft.world.game, draft.deps.content, (w) => noteFailure(w, who, lock)).state
  }
  const put = object['with-item']
  if (how === 'put' && put) {
    draft.spend(key, put.item, who)
    for (const { set, to } of put.does) draft.setObject(set, to, who)
  }
  if (how === 'pull' && object.kind === 'lever') {
    const to = world.objects[key] === 'up' ? 'down' : 'up'
    draft.setObject(key, to, who)
    for (const [set, state] of Object.entries(pulled(scene, object, to))) draft.setObject(set, state, who)
  }
  if (how === 'jump') {
    const { at, height } = middleOf(object)
    delete world.walks[who]
    world.places[who] = { ...world.places[who]!, height }
    draft.fallDown(who, { x: at[0], y: at[1], layer: world.places[who]!.layer }, true)
  }
  // A key that turns up when its chest is open already.
  draft.dropNeedless(object)
  return done()
}

// ---- fights ----

/** The middle of the squares somebody stands on in a fight. */
export function placeOfSquare(ground: Ground, map: BattleMap, at: Point, side: number, facing = 0): Place {
  const height = map.heights?.[at.layer === 0 ? `${at.x},${at.y}` : `${at.x},${at.y},${at.layer}`] ?? 0
  const middle = ground.locate(at.x + side / 2, at.y + side / 2, height) ?? { x: at.x + side / 2, y: at.y + side / 2, layer: at.layer }
  const surface = ground.surfaceAt(middle)
  if (surface >= 0 && ground.clear[surface]! >= WALKER.wide) return placeAt(ground, middle, facing)
  return placeAt(ground, placeNear(ground, middle, { objects: {} }, WALKER, { within: 1, height }) ?? middle, facing)
}
export type { ObjectStates }
