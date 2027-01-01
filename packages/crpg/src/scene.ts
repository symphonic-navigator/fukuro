// A scene as data: what stands where. Coordinates count squares, (0, 0) is the outer corner of the first one,
// heights count feet, and nothing has to sit on the grid. The ground and the squares of a fight are worked out from the shapes.
import { addHero, addItem, addMonster, BAG, change, container, COPPER, execute, hide, placeFor, removeItem, rest, HeroSpecSchema, ItemSpecSchema, newGame, PASSIVE, seededDice, takeBack, karmicDice, SETS, setAid, setFoesDie, setNoticing, setOdds, setTries, setWeaponSets, TRAP_STATES, withKarma, type Content, type GameEvent, type GameState, type HeroSpec, type Point, type Taken, type World } from '@fukuro/rules'
import { LikenessSchema } from '@fukuro/portraits'
import { CombatSchema } from '@fukuro/story'
import { z } from 'zod'
import { cutSquares, LIGHTS } from '@fukuro/world'
import { groundOf, layerSecrets, squareAt, statesOf, type FootprintOf, type LandOf } from './ground.ts'
import { MusicAreaSchema, SceneMusicSchema, ShapeSchema } from './music.ts'
import { SoundscapeSchema } from './soundscape.ts'
import { RoofSchema, WeatherSchema } from './weather.ts'
import { TriggerSchema } from './triggers.ts'
import { NightRules, NightRulesSchema } from './night-rules.ts'
import { ComersSchema, DangerSchema, TagSchema, TerritorySchema } from './territories.ts'
import { ParamValuesSchema } from './params.ts'
import { SceneShowSchema } from './shows.ts'
import { groundLaid } from './underfoot.ts'
import { layTraps } from './traps.ts'
import { freeAll, helpUp, joinParty, leaveParty, purseOf } from './party.ts'
import { SETTINGS, type RunSettings } from './run.ts'

const Where = z.tuple([z.number(), z.number()])
/** Feet above the ground. Whatever says nothing stands on the lowest floor. */
const Height = z.number().optional()
/** What a faction, a group or a creature thinks of the party, or of another faction. */
export const STANCES = ['ally', 'neutral', 'foe', 'extreme'] as const
export type Stance = (typeof STANCES)[number]
/** How somebody behaves in a fight. What the creature says counts more than what its group says, and that more than its stat block. */
const Manners = {
  /** Such as "kind.goblin". */
  kind: z.string().optional(),
  /** Such as "trait.coward". */
  traits: z.array(z.string()).optional(),
  /** Single dials, such as { courage: 0.8 }. `docs/authoring/reference.md` lists them. */
  values: z.record(z.string(), z.union([z.number(), z.boolean(), z.string(), z.array(z.string())])).optional(),
  /** Dials that no difficulty changes. */
  pinned: z.array(z.string()).optional(),
}
export const SceneCreatureSchema = z.strictObject({
  /** Name of this entry inside the scene. */
  key: z.string(),
  hero: HeroSpecSchema.optional(),
  /** The player makes this hero before the game begins. `hero` is who it is until then. A list allows only these ways to begin, such as ["fighter", "rogue"]. `peoples`: the peoples to choose from, such as ["human", "elf"]; without it that of `hero` is taken. `with`: what they carry whatever class they get; it goes into their hands first. */
  chosen: z.union([z.boolean(), z.array(z.string()).min(1), z.strictObject({ kinds: z.array(z.string()).min(1).optional(), peoples: z.array(z.string()).min(1).optional(), names: z.array(z.string()).min(1).optional(), with: z.array(ItemSpecSchema).optional() })]).optional(),
  monster: z.string().optional(),
  name: z.string().optional(),
  at: Where,
  height: Height,
  /** Sits on a thing until they are needed: on the prop with this "key", or on something of the landscape. Things with several seats count them from 1.
   *  "at" is the square of the seat; the Studio keeps it that way. Whoever goes along with the party, walks or fights gets up. */
  sits: z.strictObject({ on: z.string().min(1), seat: z.number().int().min(1).default(1) }).optional(),
  /** Sits on the ground until they are needed, such as a dog by the fire. The figure needs a pose "sit", or it is only drawn lower. */
  rests: z.boolean().optional(),
  /** Bystanders take no part in a fight. Whoever is a character of the story is one, if nothing else is said. */
  side: z.enum(['heroes', 'monsters', 'bystanders']).optional(),
  /** Who this is in the story of the scene, such as "character.innkeeper". */
  character: z.string().optional(),
  /** Only there if the difficulty brings more enemies: the setting "reinforcements". Nobody the story needs. */
  reinforcement: z.boolean().optional(),
  /** Not there at the beginning. The story lets them come with the effect "arrive". */
  away: z.boolean().optional(),
  controller: z.enum(['player', 'ai']).optional(),
  /** Replaces the usual equipment of a monster. */
  equipment: z.array(ItemSpecSchema).optional(),
  /** Things it has with it but does not use. Whoever beats it finds them. */
  loot: z.array(ItemSpecSchema).optional(),
  /** In gold pieces. */
  money: z.number().min(0).optional(),
  /** Key of the creature this one belongs to, as its pet. */
  belongsTo: z.string().optional(),
  /** What it thinks of the party, whatever its group and its faction say. */
  as: z.enum(STANCES).optional(),
  /** Lies in wait. The heroes can notice it; if they don't, it jumps out when they are close. */
  hides: z.boolean().optional(),
  /** Key of the chest that is really this creature. It stands there as an ordinary chest and does nothing, until somebody lays a hand on it. It stands where the chest does, whatever `at` says. */
  'poses-as': z.string().optional(),
  /** The key of a secret that gives it away: whoever finds that knows of the one who hides or poses here. */
  tell: z.string().optional(),
  /** The point it looks at. Without it, a creature looks at the middle of the scene. */
  looks: Where.optional(),
  /** Has eyes and ears only for what it does: steps, loud or soft, do not make it turn round. What is plainly in front of it, it sees. */
  absorbed: z.boolean().optional(),
  ...Manners,
  /** Stays at home at the beginning, in the reserve of the party. It stands where `at` says. */
  reserve: z.boolean().optional(),
  /** Does not know that a fight is coming. */
  unaware: z.boolean().optional(),
  /** A picture, or wishes for the one that the game takes of the figure: `{ expression, turn, zoom, back }`. The rules know nothing about it. Painted pictures lie beside the scene. */
  portrait: LikenessSchema.optional(),
})
export type SceneCreature = z.infer<typeof SceneCreatureSchema>

/** Something the heroes don't know of until they notice it in passing or search for it. */
export const SceneSecretSchema = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  /** What it is, for those who have found it. */
  text: z.string().default(''),
  at: Where,
  height: Height,
  /** How hard it is to find up close. Every 10 feet make it harder by 1. */
  dc: z.number().int().default(20),
  /** From how far away it can be noticed in passing, in feet. 0: only by searching. */
  range: z.number().min(0).default(30),
  skill: z.string().default('perception'),
  /** Do players see the rolls made in passing? Without it the skill decides. */
  passive: z.enum(PASSIVE).optional(),
})
export type SceneSecret = z.infer<typeof SceneSecretSchema>

/** A place that means something in the story. */
export const SceneSpotSchema = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  at: Where,
  height: Height,
  /** The dialogue that begins here, or the place of the story that is entered. */
  opens: z.string().regex(/^(dialogue|place)\./),
})
export type SceneSpot = z.infer<typeof SceneSpotSchema>

/** A way to another scene. The party walks up to it, the picture goes dark, and they arrive over there. */
export const ScenePassageSchema = z.strictObject({
  key: z.string().min(1),
  /** What players read, such as "Into the forest". */
  name: z.string().min(1),
  at: Where,
  height: Height,
  /** The file of the other scene, without ".yaml". */
  to: z.string().min(1),
  /** Where they arrive: the key of a passage, a spot or a camp over there. Without it, at the passage that leads back here. */
  arrive: z.string().min(1).optional(),
  /** The key of a door or trapdoor that has to be open. */
  through: z.string().optional(),
  /** The key of a secret. Nobody sees the way before the heroes have found that. */
  secret: z.string().optional(),
})
export type ScenePassage = z.infer<typeof ScenePassageSchema>

/** Something people find their way by, such as a chapel, a well or a crossroads. It has a name on the player's map, and nothing else. */
export const SceneLandmarkSchema = z.strictObject({
  key: z.string().min(1),
  name: z.string().min(1),
  at: Where,
  height: Height,
  /** The symbol on the map, by its name in "docs/cookbook/add-a-symbol.md", such as "bag" for a shop. Without it, a dot. */
  sign: z.string().optional(),
})
export type SceneLandmark = z.infer<typeof SceneLandmarkSchema>
/** What the player's map shows from the beginning: how the land lies, or only what they have seen. */
export const MAPS = ['known', 'explored'] as const

export const SceneGroundSchema = z.strictObject({
  /** Such as "ground.oil". */
  ground: z.string().regex(/^ground\./),
  /** The middle, and how wide and deep: every square whose middle lies in it. */
  at: Where.optional(),
  size: Where.optional(),
  turn: z.number().default(0),
  round: z.boolean().default(false),
  height: Height,
  /** Single squares, as "x,y", or "x,y,layer" on another floor. */
  squares: z.array(z.string().regex(/^\d+,\d+(,\d+)?$/)).default([]),
  /** It never runs out by itself, such as a fire that is fed from somewhere. */
  stays: z.boolean().default(false),
})
export type SceneGround = z.infer<typeof SceneGroundSchema>

const SquareKeys = z.array(z.string().regex(/^\d+,\d+(,\d+)?$/)).default([])
/** Something that goes off under whoever steps on it, or opens what it guards. */
export const SceneTrapSchema = z.strictObject({
  /** Its name, also for its secret: `show-secret` and `set-object` in stories, and `does` of levers, call it by this. */
  key: z.string().min(1),
  /** Such as "trap.pit". */
  trap: z.string().regex(/^trap\./),
  /** The squares that set it off: the middle, and how wide and deep, or one by one. */
  at: Where.optional(),
  size: Where.optional(),
  turn: z.number().default(0),
  round: z.boolean().default(false),
  height: Height,
  squares: SquareKeys,
  /** Where it hits, if that is not the same: the cone of a flame, the line of a blade. */
  area: z.strictObject({ at: Where.optional(), size: Where.optional(), turn: z.number().default(0), round: z.boolean().default(false), squares: SquareKeys }).optional(),
  /** The key of a chest or a door: whoever opens or breaks it sets it off. Then it needs no squares. */
  guards: z.string().optional(),
  /** How hard it is to find and to disarm, if not as the trap itself says. */
  notice: z.number().int().optional(),
  disarm: z.number().int().optional(),
  /** Everybody sees it from the beginning. */
  known: z.boolean().default(false),
  /** How it is when the party comes here for the first time. */
  is: z.enum(TRAP_STATES).default('armed'),
})
export type SceneTrap = z.infer<typeof SceneTrapSchema>

/** Where the party can rest or choose who comes along, if the scene asks for a camp. */
export const SceneCampSchema = z.strictObject({
  key: z.string(),
  name: z.string().min(1).default('Camp'),
  /** Its middle, such as the fire. */
  at: Where,
  height: Height,
  /** In feet: whoever is this close is at the camp. */
  radius: z.number().min(5).max(200).default(20),
  /** Here they stand who stay at home. Without any such camp it is the first one. */
  home: z.boolean().default(false),
  /** What a night is like here. The camp has the last word. Nobody comes to a camp if no level says so. */
  ...NightRules,
})
export type SceneCamp = z.infer<typeof SceneCampSchema>
/** What the nights are like in this scene, or in a part of it. */
export const SceneNightSchema = z.strictObject({
  /** Where this counts. Without shapes it is the whole scene. A part says only what is different there, and of two parts the later one has the last word. */
  shapes: z.array(ShapeSchema).default([]),
  ...NightRulesSchema.shape,
})
export type SceneNight = z.infer<typeof SceneNightSchema>
/** Where something is allowed. */
export const WHEREABOUTS = ['anywhere', 'camps', 'nowhere'] as const
export type Whereabouts = (typeof WHEREABOUTS)[number]

/** The open ground rises: a mound, a hillside, a cliff. Where several lie on each other, the highest counts. */
export const SceneHillSchema = z.strictObject({
  key: z.string().optional(), at: Where, /** All of it, with its slopes. */ size: Where, turn: z.number().default(0), round: z.boolean().default(false),
  /** Of the top, in feet above the lowest ground. */
  height: z.number().min(0.5).max(200),
  /** How many squares wide the slope is. 0 is a cliff. Four numbers: to the right, down, left and up on the map, before it is turned. */
  slope: z.union([z.number().min(0), z.tuple([z.number().min(0), z.number().min(0), z.number().min(0), z.number().min(0)])]).default(3),
})
export type SceneHill = z.infer<typeof SceneHillSchema>
/** A floor above the ground, or a bridge. `at` is its middle. */
export const SceneFloorSchema = z.strictObject({ key: z.string().optional(), /** What players read on their map. */ name: z.string().optional(), asset: z.string().default('deck.planks'), at: Where, size: Where, height: z.number(), turn: z.number().default(0), /** Of the slab, in feet. */ thickness: z.number().min(0.2).max(10).default(1) })
export type SceneFloor = z.infer<typeof SceneFloorSchema>
/** Stairs or a ramp, from the lower end to the upper end. A floor above gets the hole it needs. */
export const SceneStairsSchema = z.strictObject({ asset: z.string().default('stairs.stone'), from: Where, to: Where, width: z.number().min(0.5).max(20).default(2), bottom: z.number().default(0), top: z.number() })
export type SceneStairs = z.infer<typeof SceneStairsSchema>
const DOOR_STATES = ['open', 'closed', 'locked'] as const
const LEVER_STATES = ['up', 'down'] as const
/** Barrels and engines stand ready, until somebody breaks them. */
const THING_STATES = ['ready', 'broken'] as const
export const OBJECT_STATES = [...DOOR_STATES, ...LEVER_STATES, ...THING_STATES] as const
/** What a lever or a story can do to a thing, traps among them. */
export const SET_STATES = [...OBJECT_STATES, ...TRAP_STATES] as const
/** "gone": it was no thing at all, but somebody who posed as one. Nobody can set that. */
export type ObjectState = (typeof SET_STATES)[number] | 'gone'
const Sets = z.strictObject({ set: z.string(), to: z.enum(SET_STATES) })
const Thing = {
  key: z.string(), name: z.string().optional(), height: Height,
  /** The item that unlocks it. It is used up by that, unless the item says "fits: many". */
  'key-item': z.string().optional(),
  /** An item that can be put to it, such as a ruby into the eye of a statue. It is used up by that, unless the item says "fits: many". */
  'with-item': z.strictObject({
    item: z.string(),
    /** What players read, such as "Put the ruby in". */
    words: z.string().min(1).optional(),
    /** What players read as long as they don't have it, such as "An eye is missing". */
    without: z.string().min(1).optional(),
    /** What changes then. Once all of it is so, the item is not asked for any more. Without it, only the story hears of it, each time. */
    does: z.array(Sets).default([]),
  }).optional(),
  /** How hard the lock is to pick. Without it nobody can. */
  dc: z.number().int().optional(),
}
/** What a thing does in a fight, apart from its state. */
const InFight = {
  /** What it does, such as "action.falling-rocks". */
  action: z.string().optional(),
  /** Where it does that, as [x, y, height]. Without it whoever uses it aims, or it happens around the thing. */
  target: z.tuple([z.number(), z.number(), z.number()]).optional(),
  /** What it costs to use it in a fight. "1-round" takes the whole turn, and works before the next one. */
  cost: z.enum(['swift', 'move', 'standard', 'full-round', '1-round']).optional(),
  /** How often it can be used in all. */
  uses: z.number().int().min(1).optional(),
  /** What using it is worth to enemies, in hit points, where that cannot be worked out: a ritual, an alarm. */
  worth: z.number().optional(),
  /** Only the enemies know of it. With the key of a secret: until the heroes find that. */
  hidden: z.union([z.boolean(), z.string()]).optional(),
}
const Breaks = z.strictObject({
  ac: z.number().int().default(3), hp: z.number().positive(), hardness: z.number().min(0).default(0),
  /** Energy that does it full damage, not half. */
  weak: z.array(z.string()).default([]),
  /** What happens then, around it. */
  action: z.string().optional(),
})
const Share = z.number().min(0).max(1)
/** Something with a state: it can be used, and the state is saved with the game. */
export const SceneObjectSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('door'), ...Thing, asset: z.string().default('door.oak'), from: Where, to: Where, thickness: z.number().min(0.2).max(3).default(0.4), state: z.enum(DOOR_STATES).default('closed') }),
  z.strictObject({ kind: z.literal('trapdoor'), ...Thing, asset: z.string().default('door.hatch'), at: Where, size: Where.default([1, 1]), turn: z.number().default(0), state: z.enum(DOOR_STATES).default('closed'), /** Closed, it passes for the floor: nobody can open it by hand, and a press on it walks there. Only the story or a lever opens it. */ unnoticed: z.boolean().optional() }),
  z.strictObject({
    kind: z.literal('chest'), ...Thing, asset: z.string().default('prop.chest'), at: Where, turn: z.number().default(0), state: z.enum(DOOR_STATES).default('closed'),
    /** Opens what the party has at home: every such chest is the same one. */
    stash: z.boolean().default(false),
    /** What lies in it at the beginning. `breakage`: how likely this one breaks if the chest is smashed, 0 to 1. */
    items: z.array(ItemSpecSchema.extend({ breakage: Share.optional() })).default([]),
    /** The same for everything in it, coins included. Without it the settings of the story decide. */
    breakage: Share.optional(),
    /** What it stands if somebody strikes it while it is locked. The numbers of a wooden chest. false: nobody can. */
    breaks: z.union([z.literal(false), z.strictObject({ hp: z.number().positive().default(15), hardness: z.number().min(0).default(5) })]).default({ hp: 15, hardness: 5 }),
    /** In gold pieces. */
    money: z.number().min(0).default(0),
    /** The key of a secret. Nobody sees the chest before the heroes have found that. */
    hidden: z.string().optional(),
  }),
  z.strictObject({ kind: z.literal('lever'), ...Thing, asset: z.string().default('prop.lever'), at: Where, turn: z.number().default(0), state: z.enum(LEVER_STATES).default('up'), does: z.array(Sets).default([]), ...InFight }),
  // Whoever breaks it gets what is in it: oil, powder, bees.
  z.strictObject({ kind: z.literal('barrel'), ...Thing, asset: z.string().default('prop.barrel'), at: Where, turn: z.number().default(0), state: z.enum(THING_STATES).default('ready'), breaks: Breaks.prefault({ hp: 5 }), hidden: InFight.hidden }),
  // Something to work with in a fight: a catapult, an altar, a bell.
  z.strictObject({ kind: z.literal('device'), ...Thing, asset: z.string(), at: Where, turn: z.number().default(0), state: z.enum(THING_STATES).default('ready'), ...InFight, breaks: Breaks.optional() }),
])
export type SceneObject = z.infer<typeof SceneObjectSchema>
const Spot = z.tuple([z.number(), z.number(), z.number()])
/** Creatures who belong together. If one of them fights, all of them do, wherever they stand. */
export const SceneGroupSchema = z.strictObject({
  key: z.string(),
  /** A group of the story, such as "group.bandits", or a faction of this scene. */
  faction: z.string().optional(),
  as: z.enum(STANCES).optional(),
  members: z.array(z.string()).min(1),
  /** Says whom to strike. Without one it is whoever can do it best. */
  leader: z.string().optional(),
  /** "together", as without a word: all of them are in a fight from its first moment, and know where the enemy is. "by-ear": those further away come only if they hear or see it, and arrive later. */
  alarm: z.enum(['together', 'by-ear']).optional(),
  ...Manners,
})
export type SceneGroup = z.infer<typeof SceneGroupSchema>
/** For scenes without a story. A story describes the same things in its groups. */
export const FactionSchema = z.strictObject({ name: z.string().optional(), as: z.enum(STANCES).default('foe'), toward: z.record(z.string(), z.enum(STANCES)).default({}) })
export type Faction = z.infer<typeof FactionSchema>
/** People who walk their round while nothing happens. */
export const ScenePatrolSchema = z.strictObject({
  key: z.string(),
  /** Keys of creatures. The first one leads. */
  who: z.array(z.string()).min(1),
  route: z.enum(['there-and-back', 'circle']).default('there-and-back'),
  /** Feet per round. */
  pace: z.number().min(5).max(60).default(30),
  /** `wait` counts seconds. */
  points: z.array(z.strictObject({ at: Where, height: Height, wait: z.number().min(0).default(0), do: z.enum(['stand', 'look-around']).default('stand') })).min(2),
})
export type ScenePatrol = z.infer<typeof ScenePatrolSchema>
const Name = z.string().min(1)
/** A spot that is good for something. Whoever it suits uses it, nobody has to. */
export const ScenePlaceSchema = z.strictObject({
  key: Name,
  /** What it is good for, such as "shoot", "hide", "hold", "escape", "work", "sleep", or a meaning of your own. */
  means: z.array(Name).min(1),
  /** What players read. Without it the meaning says it. */
  name: z.string().optional(),
  at: Where, height: Height, size: Where.default([1, 1]), turn: z.number().default(0),
  /** How many fit there. */
  'room-for': z.number().int().min(1).default(1),
  /** Who may use it: keys of creatures or groups. Without it everybody. */
  who: z.array(Name).optional(),
  /** It belongs to this object, and is worth nothing once that is broken. */
  object: Name.optional(),
  /** Those whose task is here: keys of creatures or groups. They stay, whatever happens. */
  post: z.array(Name).default([]),
  /** How far they go from it, in feet. */
  reach: z.number().min(0).default(10),
  /** Whether players see it. "found": once the heroes have found the secret with the key `secret`. */
  shown: z.enum(['open', 'found', 'never']).default('open'),
  secret: Name.optional(),
})
export type ScenePlace = z.infer<typeof ScenePlaceSchema>
const Some = z.union([Name, z.array(Name)])
/** A question about a running fight. All that is said has to be true. */
export interface When {
  /** From this round on. */
  round?: number | undefined
  /** After so many whole rounds. */
  after?: number | undefined
  /** At or below this share of their hit points. */
  health?: { of: string; below: number } | undefined
  /** All of these are dead, down, or gone. With "count" so many of them. */
  fallen?: string | string[] | { of: string | string[]; count: number } | undefined
  /** Somebody of them stands at the place: "heroes", or keys. */
  enters?: { who: string | string[]; place: string } | undefined
  /** Has used a thing (the key of an object), or finished an action that takes rounds. */
  done?: { who?: string | undefined; what: string } | undefined
  /** Is at it right now. Only for what takes a round or more. */
  begun?: { who?: string | undefined; what: string } | undefined
  object?: { key: string; is: string } | undefined
  /** Nobody of the enemies is on their feet here. */
  cleared?: boolean | undefined
  /** This event, phase or goal of the fight has happened. */
  happened?: string | undefined
  any?: When[] | undefined
  not?: When | undefined
}
export const WhenSchema: z.ZodType<When> = z.lazy(() => z.strictObject({
  round: z.number().int().min(1).optional(), after: z.number().int().min(1).optional(), health: z.strictObject({ of: Name, below: z.number().min(0).max(1) }).optional(),
  fallen: z.union([Some, z.strictObject({ of: Some, count: z.number().int().min(1) })]).optional(), enters: z.strictObject({ who: Some, place: Name }).optional(),
  done: z.strictObject({ who: Name.optional(), what: Name }).optional(), begun: z.strictObject({ who: Name.optional(), what: Name }).optional(),
  object: z.strictObject({ key: Name, is: z.enum(OBJECT_STATES) }).optional(), cleared: z.boolean().optional(), happened: Name.optional(), any: z.array(WhenSchema).min(1).optional(), not: WhenSchema.optional(),
}).refine((w) => Object.values(w).some((v) => v !== undefined), 'It has to ask for something.'))
const DeedSchema = z.union([
  /** They come into the fight, at the place, or where the scene has put them. */
  z.strictObject({ enter: z.array(Name).min(1), at: Name.optional() }),
  z.strictObject({ say: z.string(), who: Name.optional() }),
  z.strictObject({ set: Name, to: z.enum(SET_STATES) }),
  z.strictObject({ end: z.enum(['won', 'lost', 'parted']) }),
  /** Effects of the story, exactly as in quests and dialogues. */
  z.strictObject({ effects: z.array(z.record(z.string(), z.json())).min(1) }),
])
export const SceneFightSchema = z.strictObject({
  key: Name,
  /** It counts if one of these fights. Without it always. Once all of them have fallen, nobody is waited for who comes by `round` or `after` alone. */
  with: z.array(Name).optional(),
  events: z.array(z.strictObject({ key: Name.optional(), when: WhenSchema, do: z.array(DeedSchema).min(1), /** As often as it becomes true, not only once. */ again: z.boolean().default(false) })).default([]),
  /** Somebody changes in the middle of it. It does not end before the fight does. */
  phases: z.array(z.strictObject({ key: Name, of: Name, when: WhenSchema, ...Manners, gains: z.array(z.string()).default([]), loses: z.array(z.string()).default([]), /** The share of all hit points it gets back. */ heals: z.number().min(0).max(1).default(0), says: z.string().optional() })).default([]),
  /** Other ways to win or lose than to beat everybody. */
  goals: z.array(z.strictObject({ key: Name.optional(), /** What players read. */ text: z.string().optional(), when: WhenSchema, then: z.enum(['won', 'lost', 'parted']) })).default([]),
  /** Scripts have a say in what somebody does. The last one counts most. */
  orders: z.array(z.strictObject({ who: Name, script: Name, with: ParamValuesSchema, when: WhenSchema.optional() })).default([]),
})
export type SceneFight = z.infer<typeof SceneFightSchema>
/** What the engine cannot find by itself. Places are [x, y, height]. */
export const SceneLinkSchema = z.strictObject({ kind: z.enum(['ladder', 'rope', 'climb', 'jump', 'teleport']), from: Spot, to: Spot, oneWay: z.boolean().optional(), /** The key of a trapdoor or door that has to be open. */ through: z.string().optional() })
export type SceneLink = z.infer<typeof SceneLinkSchema>

/** Squares on a side. Above 80 a scene should be built out of regions: nobody finds their way in such a file. */
const MOST = 240
export const SceneSchema = z.strictObject({
  name: z.string().min(1),
  /** Only for trying things out. The Studio has it, the finished game does not, and no passage leads there. */
  tryout: z.boolean().optional(),
  /** What Play begins with. Walking: until somebody attacks or notices the party. */
  begins: z.enum(['walking', 'fight']).default('walking'),
  /** The folder in "stories" that this scene tells. */
  story: z.string().optional(),
  size: z.tuple([z.number().int().min(4).max(MOST), z.number().int().min(4).max(MOST)]),
  /** Other scene files that lie in this one and are played with it as one, without a seam. `at` is their outer corner. See `joined`. */
  regions: z.array(z.strictObject({ scene: z.string().min(1), at: z.tuple([z.number().int().min(0), z.number().int().min(0)]) })).default([]),
  /** A whole landscape, such as a cave, in place of the floor. It brings its own size. */
  land: z.string().optional(),
  floor: z.string().default('floor.flagstones'),
  /** What players read on their map for the lowest floor. */
  'ground-name': z.string().optional(),
  /** The light, a definition "mood": cellar, night, dusk, day, cave, tavern, inferno, or one of the game. */
  mood: z.string().default('cellar'),
  /** From where the camera looks at first, in degrees. 45 is from the lower right, 315 from the lower left. */
  rotation: z.number().min(0).max(360).optional(),
  /** Things of the landscape that look different when the story says so, such as a door. The first rule that holds wins. */
  parts: z.record(z.string(), z.array(z.strictObject({ state: z.string(), is: z.union([z.boolean(), z.number(), z.string()]).default(true), shows: z.string() }))).optional(),
  /** Tracks, lists of tracks or scripts: while nobody fights, in a fight, and what the place itself sounds like. */
  music: SceneMusicSchema.optional(),
  /** What it sounds like: what never stops, what is heard now and then, and the room it sounds in, with equalizer and echo. */
  sound: SoundscapeSchema.optional(),
  /** Places inside the scene with music or a sound of their own. */
  'music-areas': z.array(MusicAreaSchema).default([]),
  /** What the weather sounds like, with lightning and thunder. The first one that holds counts. How rain looks is the business of the landscape. */
  weather: z.array(WeatherSchema).default([]),
  /** Where one is out of the rain: shapes like those of music areas. A landscape that knows its roofs needs none. */
  roofs: z.array(RoofSchema).default([]),
  /** Areas that call something when the party comes in: a script, a remark, whatever the story makes of it. */
  triggers: z.array(TriggerSchema).default([]),
  /** How dangerous all of it is, and what kind of country, wherever no territory says otherwise. See territories.ts. */
  danger: DangerSchema.optional(),
  tags: z.array(TagSchema).default([]),
  comers: ComersSchema.optional(),
  /** Parts of the country with a danger and tags of their own: who comes at night, and how strong. */
  territories: z.array(TerritorySchema).default([]),
  /** Shows of the game that run beside this scene. */
  shows: z.array(SceneShowSchema).default([]),
  /** What pops up when a fight begins and ends here, and the color around the edge meanwhile. Only what is different from the settings. */
  combat: CombatSchema.partial().optional(),
  /** A look for the whole picture, by its name. */
  look: z.string().optional(),
  /** What time it is when the game begins, 0 to 24. Without it the mood decides, and noon if it does not say either. */
  hour: z.number().min(0).max(24).optional(),
  /** How bright it is away from all lamps. Without it the mood decides. */
  light: z.enum(LIGHTS).optional(),
  walls: z.array(z.strictObject({ asset: z.string(), from: Where, to: Where, thickness: z.number().min(0.2).max(3).default(1), height: Height })).default([]),
  props: z.array(z.strictObject({ /** Only for things that something else in the scene names, such as a chair on which somebody sits. */ key: z.string().min(1).optional(), asset: z.string(), at: Where, height: Height, turn: z.number().default(0), scale: z.number().min(0.2).max(5).default(1), /** A color over its own, for things from model files. */ tint: z.string().regex(/^#[0-9a-f]{6}$/i).optional() })).default([]),
  /** What kind of land it is, such as forest or underground: some are at home there. docs/cookbook/say-what-land-it-is.md */
  terrain: z.array(z.string()).default([]),
  /** Rough ground, as "x,y". */
  difficult: z.array(z.string().regex(/^\d+,\d+$/)).default([]),
  /** What lies or hangs on the ground when the party comes here for the first time: `at` and `size` in squares, or `squares` as "x,y". */
  ground: z.array(SceneGroundSchema).default([]),
  /** Traps. Nobody of the party knows of them until somebody notices one. */
  traps: z.array(SceneTrapSchema).default([]),
  creatures: z.array(SceneCreatureSchema).default([]),
  secrets: z.array(SceneSecretSchema).default([]),
  spots: z.array(SceneSpotSchema).default([]),
  camps: z.array(SceneCampSchema).default([]),
  /** Names on the player's map. */
  landmarks: z.array(SceneLandmarkSchema).default([]),
  /**
   * known: the player's map shows from the beginning where one can walk, with landmarks, story spots, camps and ways out. What nobody has seen yet is dim,
   * and what lies behind a secret is left out. explored: only what the party has seen, for a maze or a dungeon.
   */
  map: z.enum(MAPS).default('known'),
  /** Ways to other scenes. */
  passages: z.array(ScenePassageSchema).default([]),
  /** Where the party can rest. With "camps" it can go to the camp from anywhere, and back. Without it the settings decide: anywhere. */
  rest: z.enum(WHEREABOUTS).optional(),
  /** What the nights are like: how likely somebody comes and who, what there is to eat, what they give. Over the setting "nights"; `camps` in it is for all resting places of the scene. */
  nights: z.array(SceneNightSchema).default([]),
  /** Where the player chooses who comes along. Without it the settings decide: at camps. */
  swap: z.enum(WHEREABOUTS).optional(),
  /** From how far away one hears a fight, steps and sneaking here, in feet along the ways. Only what is different from the settings: thick walls, wind, a waterfall. */
  noise: z.strictObject({ fight: z.number().min(0), steps: z.number().min(0), sneaking: z.number().min(0) }).partial().optional(),
  hills: z.array(SceneHillSchema).default([]),
  floors: z.array(SceneFloorSchema).default([]),
  stairs: z.array(SceneStairsSchema).default([]),
  objects: z.array(SceneObjectSchema).default([]),
  links: z.array(SceneLinkSchema).default([]),
  factions: z.record(z.string(), FactionSchema).default({}),
  groups: z.array(SceneGroupSchema).default([]),
  patrols: z.array(ScenePatrolSchema).default([]),
  places: z.array(ScenePlaceSchema).default([]),
  /** What happens in the middle of a fight. */
  fights: z.array(SceneFightSchema).default([]),
  /** How much the heroes see of what enemies are up to. 0 nothing, 1 what and against whom. Without it the settings of the story decide: 0. */
  'mind-reading': z.number().int().min(0).max(1).optional(),
  /** How clearly the party sees the places here. Without it the settings of the story decide: faint. */
  'show-places': z.enum(['clear', 'faint', 'off']).optional(),
  /** The look of the interface that belongs here. Where the settings say "told-interface: at-home", a look the story has put on shows only in such scenes, until a hero has a mythic tier. */
  'interface-at-home': z.string().optional(),
  /** Things designed for this scene, ready to be handed out. */
  items: z.array(ItemSpecSchema).default([]),
})
export type Scene = z.infer<typeof SceneSchema>

/** How the parts of the landscape look, by what the story knows. Parts without a rule that holds are left out. */
export function partsNow(scene: Scene, valueOf: (state: string) => unknown): Record<string, string> {
  return Object.fromEntries(Object.entries(scene.parts ?? {}).flatMap(([part, rules]) => {
    const rule = rules.find(({ state, is }) => valueOf(state) === is)
    return rule ? [[part, rule.shows]] : []
  }))
}

/** The game in the kind of land that the scene is. */
export function inLand(game: GameState, { terrain }: Pick<Scene, 'terrain'>): GameState {
  if (JSON.stringify(game.terrain ?? []) === JSON.stringify(terrain)) return game
  const { terrain: _, ...rest } = game
  return terrain.length === 0 ? rest : { ...rest, terrain: [...terrain] }
}

export interface Prepared {
  state: GameState
  /** Scene key → creature id. */
  ids: Record<string, string>
  /** Scene key → the items it was given, in the order of its equipment. */
  gear: Record<string, string[]>
}
/** Puts all creatures of a scene into a new game. The fight has not begun yet. */
export function prepare(scene: Scene, content: Content, options: { seed?: number; karmic?: boolean; /** Those of the game: they say who is there and how strong enemies are. Without them everybody the scene names is there. */ settings?: Partial<RunSettings> } = {}): Prepared {
  const seed = options.seed ?? 1
  const { settings } = options
  const start = newGame({ fingerprint: content.fingerprint, dice: options.karmic ?? settings?.karmic ? karmicDice(seed) : seededDice(seed) })
  const { state, result } = change(inLand(start, scene), content, (w) => {
    const all = place(w, scene, content, {}, settings ? { without: stayAway(scene, settings) } : {})
    if (settings) bendOdds(w, settings)
    return all
  })
  return { state, ...result }
}
/** Those of the scene who only come if the game brings more enemies. */
export const stayAway = (scene: Scene, settings: Partial<RunSettings> = {}): Set<string> => new Set(settings.reinforcements ? [] : scene.creatures.filter((c) => c.reinforcement).map((c) => c.key))
/** The numbers of the rulebook as the settings of the game bend them, in favour of the party or against it, and how many weapon sets there are. */
export function bendOdds(w: World, settings: Partial<RunSettings>): void {
  setOdds(w, settings.odds ? { side: 'heroes', ...settings.odds } : null)
  setWeaponSets(w, settings.sets ?? SETS)
  setAid(w, settings.aid === undefined ? SETTINGS.aid : settings.aid)
  setFoesDie(w, settings.foesDie ? 'heroes' : null)
  setNoticing(w, settings.noticing === 'once-a-level' ? 'once-a-level' : null)
  setTries(w, settings.tries === undefined || settings.tries === 'rulebook' ? null : settings.tries)
}
/** A running game under other settings: the numbers of enemies, the damage, and the dice. Everything else is asked for when it is needed. */
export const underSettings = (state: GameState, settings: Partial<RunSettings>, content: Content): GameState => change(withKarma(state, settings.karmic ?? false), content, (w) => {
  bendOdds(w, settings)
  if (w.state.encounter?.winner !== null) return
  if (settings.falling) w.state.encounter.partyCanDie = settings.falling === 'dies'
  if (settings.goOn !== undefined) w.state.encounter.goOn = settings.goOn
}).state
/** The side an entry is on when the scene begins by itself. */
const sideAtFirst = (entry: SceneCreature): string => entry.side ?? (entry.character ? 'bystanders' : entry.hero ? 'heroes' : 'monsters')
/** The party a scene brings along to be played by itself, with their pets. Whoever comes from elsewhere is a party already. */
export function ownParty(scene: Scene): Set<string> {
  const mine = new Set(scene.creatures.filter((c) => sideAtFirst(c) === 'heroes').map((c) => c.key))
  for (let grown = true; grown;) {
    const more = scene.creatures.filter((c) => !mine.has(c.key) && c.belongsTo !== undefined && mine.has(c.belongsTo))
    for (const c of more) mine.add(c.key)
    grown = more.length > 0
  }
  return mine
}
/** Adds everyone who isn't there yet. `without`: entries that stay out. `taken`: IDs that belong to somebody elsewhere. */
export function place(w: World, scene: Scene, content: Content, ids: Record<string, string>, { without, taken }: { without?: ReadonlySet<string>; taken?: Taken } = {}): Omit<Prepared, 'state'> {
  const gear: Prepared['gear'] = {}
  const nameOf = numberDuplicates(scene.creatures.map((entry) => entry.name ?? entry.hero?.name ?? (entry.monster ? content.creature(entry.monster).name : entry.key)))
  for (const [index, entry] of scene.creatures.entries()) {
    if (ids[entry.key] || without?.has(entry.key)) continue
    const name = { name: nameOf[index]! }
    const had = new Set(Object.keys(w.state.items))
    const side = entry.side ?? (entry.character ? 'bystanders' : undefined)
    const controller = entry.controller ?? (side === 'bystanders' ? 'ai' : undefined)
    if (entry.hero) {
      ids[entry.key] = addHero(w, { ...entry.hero, ...name, side: side ?? 'heroes', controller: controller ?? ((side ?? 'heroes') === 'heroes' ? 'player' : 'ai') } as HeroSpec, taken)
      if ((side ?? 'heroes') === 'heroes') joinParty(w, ids[entry.key]!, entry.reserve ? 'reserve' : 'active')
    } else if (entry.monster) {
      ids[entry.key] = addMonster(w, entry.monster, { ...name, side: side ?? 'monsters', controller: controller ?? 'ai', taken, ...(entry.equipment ? { equipment: entry.equipment } : {}) })
    }
    const id = ids[entry.key]
    if (id === undefined) continue
    gear[entry.key] = Object.keys(w.state.items).filter((item) => !had.has(item))
    for (const { slot: _, ...item } of entry.loot ?? []) addItem(w, item, placeFor(w, id))
    if (entry.money) container(w, w.state.party.some((m) => m.creature === id) ? BAG : purseOf(id)).money += Math.round(entry.money * COPPER)
  }
  for (const entry of scene.creatures) {
    const master = entry.belongsTo === undefined ? undefined : ids[entry.belongsTo]
    const id = ids[entry.key]
    if (master && id && master !== id) {
      w.creature(id).link = { to: master, as: 'pet' }
      w.creature(id).side = w.creature(master).side
    }
  }
  // What has been found stays found. For everything else there is a new chance.
  const before = w.state.secrets
  w.state.secrets = {}
  for (const { key, at, height: _, ...secret } of scene.secrets) {
    hide(w, { ...secret, id: key, at: { x: Math.floor(at[0]), y: Math.floor(at[1]), layer: 0 }, side: 'heroes' })
    w.state.secrets[key]!.found = before[key]?.found ?? null
  }
  for (const { key } of scene.traps) if (before[key]) w.state.secrets[key] = before[key]!
  return { ids, gear }
}
/**
 * The next fight in the same scene: the living heroes stay as they are, or rest first, and everyone else is new.
 * `ids` are those of the fight before.
 */
export function prepareNext(scene: Scene, before: GameState, ids: Record<string, string>, content: Content, options: { rest?: boolean; settings?: Partial<RunSettings> } = {}): Prepared {
  const { state, result } = change(before, content, (w) => {
    w.state.encounter = null
    w.state.pending = null
    w.state.zones = {}
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'zone') delete w.state.instances[instance.id]
    const staying = Object.fromEntries(scene.creatures.flatMap((entry) => {
      const id = ids[entry.key]
      return entry.hero && id && w.state.creatures[id]?.side === 'heroes' && !w.creature(id).dead ? [[entry.key, id]] : []
    }))
    const party = new Set(Object.values(staying))
    // Whatever lies around is picked up by those who are left.
    if (party.size > 0) for (const item of Object.values(w.state.items)) if (item.where.at === 'ground') item.where = { at: 'in', container: BAG }
    for (const id of party) takeBack(w, id)
    for (const id of Object.keys(w.state.creatures)) {
      if (party.has(id)) continue
      for (const item of Object.values(w.state.items)) if ((item.where.at === 'worn' || item.where.at === 'carried') && item.where.creature === id) removeItem(w, item.id)
      for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'creature' && instance.bearer.id === id) delete w.state.instances[instance.id]
      delete w.state.creatures[id]
      delete w.state.containers[purseOf(id)]
      leaveParty(w, id)
    }
    w.touch()
    helpUp(w, [...party], options.settings?.falling)
    freeAll(w, [...party])
    if (options.rest && party.size > 0) rest(w, [...party])
    return place(w, scene, content, staying, options.settings ? { without: stayAway(scene, options.settings) } : {})
  })
  return { state, ...result }
}
/** Two goblins become "Goblin 1" and "Goblin 2". */
function numberDuplicates(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    if (names.filter((other) => other === name).length < 2) return name
    seen.set(name, (seen.get(name) ?? 0) + 1)
    return `${name} ${seen.get(name)}`
  })
}
/** Starts the fight of a scene right away: everyone walks to the nearest free square and rolls initiative. */
export function begin(scene: Scene, prepared: Prepared, content: Content, footprintOf: FootprintOf, landOf?: LandOf, options: { partyCanDie?: boolean; goOn?: boolean } = {}): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  const ground = groundOf(scene, footprintOf, landOf)
  const { map, squareOf } = cutSquares(ground, { objects: statesOf(scene) })
  const positions: Record<string, Point> = {}
  const unaware: string[] = []
  for (const entry of scene.creatures) {
    const id = prepared.ids[entry.key]
    // A fight only ends when one side is left, so whoever takes none has to stay out of it.
    if (!id || prepared.state.creatures[id]!.side === 'bystanders') continue
    positions[id] = squareAt(ground, squareOf, entry)
    if (entry.unaware) unaware.push(id)
  }
  const objects = statesOf(scene) as Record<string, ObjectState>
  const laid = layTraps(scene.ground.length === 0 ? prepared.state : groundLaid(prepared.state, objects, { scene, ground, content }), objects, { scene, ground, content })
  const { state } = change(laid, content, (w) => layerSecrets(w, scene, ground, squareOf))
  const result = execute(state, { type: 'start-combat', map, positions, unaware, place: scene.name, ...options }, content)
  if (result.status === 'rejected') return { ok: false, reason: result.reason }
  return { ok: true, state: result.state, events: result.events }
}
