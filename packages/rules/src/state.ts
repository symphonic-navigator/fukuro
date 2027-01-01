// The whole game as plain JSON. Definitions are referenced by id, handlers never appear here.
import { z } from 'zod'
import { DiceState, seededDice } from './dice.ts'
import { ABILITIES, ALIGNMENTS, EndsSchema, FAVORS, PASSIVE, PRONOUNS, REACTION_MODES, SIZES, type Json } from './schema.ts'

export const FORMAT_VERSION = 5

const Data = z.record(z.string(), z.json())
/** What reactions are set to, by id. Only what differs from the usual. */
export const ReactionSettingsSchema = z.record(z.string(), z.strictObject({ mode: z.enum(REACTION_MODES).optional(), from: z.number().optional() }))
export const PointSchema = z.strictObject({ x: z.number().int(), y: z.number().int(), layer: z.number().int().min(0).default(0) })
/** A square on the grid; for large creatures the one with the lowest coordinates. Layers tell floors apart that lie above each other. */
export type Point = z.infer<typeof PlaceSchema>
/** Where somebody is. `down`: so many feet below the floor, in this pit. The square is the one they would stand on at the rim. */
export const PlaceSchema = PointSchema.extend({ down: z.strictObject({ feet: z.number().min(0), in: z.string() }).optional() })

export const SpellbookState = z.strictObject({
  known: z.array(z.string()),
  prepared: z.array(z.strictObject({ spell: z.string(), level: z.number().int(), used: z.boolean() })),
  /** Spontaneous casters: slots used per spell level. Prepared ones: empty slots that give nothing before the next night, because their spell was taken out. */
  spent: z.array(z.number().int()),
  /** Spells copied from scrolls. They count as known, and not for what the levels give. */
  copied: z.array(z.string()).default([]),
  /** After a night, until the first spell is cast: whatever is prepared anew is ready at once. */
  fresh: z.boolean().default(false),
})
export type SpellbookState = z.infer<typeof SpellbookState>

/** `by`: it came with a feature of its master, as this sort of companion. */
export const LinkSchema = z.strictObject({ to: z.string(), as: z.enum(['pet', 'summon', 'minion']), by: z.string().optional() })

/** What somebody holds together: the item in each slot. */
export const HandSetSchema = z.record(z.string(), z.string())
export type HandSet = z.infer<typeof HandSetSchema>
export const CreatureStateSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  /** Set for monsters. */
  definition: z.string().nullable(),
  ancestry: z.string().nullable(),
  type: z.string(),
  subtypes: z.array(z.string()),
  alignment: z.enum(ALIGNMENTS),
  size: z.enum(SIZES),
  scores: z.strictObject(Object.fromEntries(ABILITIES.map((a) => [a, z.number().nullable()])) as Record<(typeof ABILITIES)[number], z.ZodNullable<z.ZodNumber>>),
  progressions: z.array(z.strictObject({
    id: z.string(),
    level: z.number().int().min(1),
    archetypes: z.array(z.string()),
    choices: z.record(z.string(), z.array(z.string())),
  })),
  feats: z.array(z.string()),
  skills: z.record(z.string(), z.number()),
  /** What has been earned. Whoever begins at a higher level counts as having earned that level, see experienceOf(). */
  experience: z.number().min(0).default(0),
  /** Traits they have instead of the usual ones of their people. */
  traits: z.array(z.string()).optional(),
  /** What they did before. */
  background: z.string().optional(),
  /** Their favored classes, and what the levels in them have brought. Whoever has none, as in older saves, has nothing to choose there. */
  favored: z.record(z.string(), z.strictObject({ hp: z.number().int().min(0).default(0), skills: z.number().int().min(0).default(0), /** The one chosen last. Older saves do not know it. */ last: z.enum(FAVORS).optional() })).optional(),
  /** Ability scores raised by levels, in order. The scores above hold them already. */
  raised: z.array(z.enum(ABILITIES)).default([]),
  damage: z.number(),
  temporary: z.number(),
  abilityDamage: z.partialRecord(z.enum(ABILITIES), z.number()),
  negativeLevels: z.number().int(),
  dead: z.boolean(),
  stable: z.boolean(),
  /** Got first aid that spares them the injury after the fight, and no new wound since. */
  tended: z.literal(true).optional(),
  resources: z.record(z.string(), z.number()),
  spellbooks: z.record(z.string(), SpellbookState),
  side: z.string(),
  controller: z.enum(['player', 'ai']),
  /** Standing answers to questions of a kind that are no reactions. */
  policies: z.record(z.string(), z.string()),
  /** Their own settings, where they differ from those for everybody. */
  reactions: ReactionSettingsSchema.default({}),
  link: LinkSchema.nullable(),
  /** They were one of the party, and have turned against it for good. */
  lost: z.boolean().optional(),
  /** By leaning. Only what has been moved; everybody else stands at its start. Older saves have none. */
  leanings: z.record(z.string(), z.strictObject({ value: z.number(), steps: z.array(z.string()) })).default({}),
  /** What texts call them. Without it: they. */
  pronoun: z.enum(PRONOUNS).optional(),
  /** What they can take into their hands as a whole, and which of these sets is in use. Without it: only what they hold. */
  sets: z.strictObject({ list: z.array(HandSetSchema), active: z.number().int().min(0) }).optional(),
  /** What somebody made for them to look and sound like. Without it whoever draws them decides. */
  looks: z.record(z.string(), z.string()).optional(),
})
export type CreatureState = z.infer<typeof CreatureStateSchema>

export const ItemStateSchema = z.strictObject({
  id: z.string(),
  base: z.string(),
  name: z.string().nullable(),
  enhancement: z.number().int(),
  properties: z.array(z.string()),
  masterwork: z.boolean(),
  /** How often it can still be used. Without it: as often as a new one. */
  charges: z.number().int().optional(),
  /** What was used today of what it lends, such as `stubborn-belt` or `slots.1`. It goes along when somebody else puts it on. See owed.ts. */
  owed: z.record(z.string(), z.number()).optional(),
  /** What of that counts with whoever wears it now. */
  counted: z.record(z.string(), z.number()).optional(),
  where: z.discriminatedUnion('at', [
    z.strictObject({ at: z.literal('worn'), creature: z.string(), slot: z.string() }),
    z.strictObject({ at: z.literal('carried'), creature: z.string() }),
    z.strictObject({ at: z.literal('ground'), point: PointSchema.nullable() }),
    /** In a container, such as the bag of the party. */
    z.strictObject({ at: z.literal('in'), container: z.string() }),
  ]),
})
export type ItemState = z.infer<typeof ItemStateSchema>

/** Anything that things can lie in: the bag of the party, a chest, a heap on the ground. Its items say so themselves. */
export const ContainerSchema = z.strictObject({
  /** In copper pieces. */
  money: z.number().int().min(0),
})
export type ContainerState = z.infer<typeof ContainerSchema>
/** What the party shares. It is always there. */
export const BAG = 'bag'
/** What the party has found to read. It weighs nothing, and the library shows it. */
export const NOTES = 'notes'

export const InstanceSchema = z.strictObject({
  id: z.string(),
  feature: z.string(),
  bearer: z.strictObject({ kind: z.enum(['creature', 'item', 'zone']), id: z.string() }),
  /** "build" for everything that comes from class, species, feats and equipment; otherwise the creature that caused it. */
  source: z.string(),
  ends: z.array(EndsSchema),
  state: Data,
})
export type Instance = z.infer<typeof InstanceSchema>

/** Who has failed at a thing → their level then. */
const TriesSchema = z.record(z.string(), z.number())
export type Tries = z.infer<typeof TriesSchema>
export const TRAP_STATES = ['armed', 'disarmed', 'sprung'] as const
export const ZoneTrapSchema = z.strictObject({
  is: z.enum(TRAP_STATES),
  /** The squares it reaches. None: those of the zone, which set it off. */
  area: z.array(z.string()),
  /** How hard it is to disarm, if not as the trap itself says. */
  disarm: z.number().int().nullable(),
  /** The thing it guards. */
  guards: z.string().nullable(),
  /** Who has disarmed it. */
  by: z.string().nullable(),
  /** Rounds until it is ready again. */
  back: z.number().nullable(),
  /** Who has failed to disarm it, in games where nobody may try as often as they like. */
  tried: TriesSchema.optional(),
})
export type ZoneTrap = z.infer<typeof ZoneTrapSchema>
export const ZoneSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  source: z.string(),
  squares: z.array(z.string()),
  difficult: z.boolean(),
  /** Only for traps. Who does not know of it stands in the secret with the same id. */
  trap: ZoneTrapSchema.optional(),
})
export type Zone = z.infer<typeof ZoneSchema>

/** Something hidden: a door, a trap, a coin under a stone. */
export const SecretSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  text: z.string(),
  at: PointSchema,
  /** More squares it can be seen from as well as from there, if it is larger. */
  around: z.array(PointSchema).optional(),
  /** The side that does not know of it. */
  side: z.string(),
  /** The skill that finds it, such as "perception", and how hard that is up close. */
  skill: z.string(),
  dc: z.number().int(),
  /** From how far away it can be noticed in passing, in feet. 0: only by searching. */
  range: z.number(),
  /** Do players see the rolls for it? Otherwise the skill decides. */
  passive: z.enum(PASSIVE).optional(),
  /** Tags of the check that finds it, such as "trap". */
  tags: z.array(z.string()).optional(),
  /** Who found it. */
  found: z.string().nullable(),
  /** Creature → the nearest distance at which it has already looked, in tens of feet. */
  tried: z.record(z.string(), z.number()),
  /** Creature → its level when it last rolled, in games where everybody has one try at each level. Without it: nobody has. */
  rolled: z.record(z.string(), z.number()).optional(),
})
export type Secret = z.infer<typeof SecretSchema>

/**
 * `level`: how many steps of LORE_STEPS are known. `met`: in how many fights. `beaten`: how many of them have died. `last`: the higher, the later they were
 * met. `place`: where they were met first, if the fight had a name for it. Older saves have neither.
 */
export const LoreSchema = z.strictObject({ level: z.number().int().min(0), met: z.number().int().min(0), beaten: z.number().int().min(0), last: z.number().int().min(0).default(0), place: z.string().nullable().default(null) })

export const AttackSlotSchema = z.strictObject({
  /** An item id, "natural:<index>" or "unarmed". */
  weapon: z.string(),
  label: z.string(),
  penalty: z.number(),
  /** What parts of the penalty come from, such as Rapid Shot. The rest of it goes by `label`. */
  because: z.array(z.strictObject({ value: z.number(), label: z.string() })).optional(),
  offHand: z.boolean(),
})
export type AttackSlot = z.infer<typeof AttackSlotSchema>

export const TurnSchema = z.strictObject({
  standard: z.number(),
  move: z.number(),
  swift: z.number(),
  /** Feet already covered this round, and whether the 5-foot step is used. */
  moved: z.boolean(),
  stepped: z.boolean(),
  /** Right after a 5-foot step out of a square where nobody could have struck: the walk can go on, with the step as its first 5 feet. It says how many diagonals that were. */
  onward: z.union([z.literal(0), z.literal(1)]).optional(),
  /** What is left of a full attack. */
  attacks: z.array(AttackSlotSchema),
  /** Hits so far in the running full attack, for abilities like "both claws hit". */
  hits: z.array(z.strictObject({ weapon: z.string(), label: z.string(), target: z.string() })),
  started: z.boolean(),
  /** There is only one action in this turn, and that is already taken into account above. */
  single: z.literal(true).optional(),
  /** Whom it has attacked hand to hand since its turn began, in the turns of others too. */
  struck: z.array(z.string()).optional(),
  /** What was in the hands, and in the sets, before they were changed in this turn, as long as nothing else has happened since. Going back to it gives the action back.
   * `paid`: what it took. "over" ended a full attack, and nothing gives that back. */
  arranged: z.strictObject({ hands: HandSetSchema, sets: z.array(HandSetSchema), active: z.number().int(), paid: z.enum(['none', 'move', 'standard', 'over']) }).optional(),
})
export type Turn = z.infer<typeof TurnSchema>

export const BattleMapSchema = z.strictObject({
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  /** Squares as "x,y", or "x,y,layer" above layer 0. Walls stop movement and sight, obstacles only movement (and they give cover). */
  walls: z.array(z.string()),
  obstacles: z.array(z.string()),
  difficult: z.array(z.string()),
  /** The map is a window into something larger: its corner with the lowest numbers. Without it: 0, 0. */
  origin: z.tuple([z.number().int(), z.number().int()]).optional(),
  /** Heights in feet. A square above layer 0 only exists if it has one; on layer 0 everything else lies at 0. */
  heights: z.record(z.string(), z.number()).optional(),
  /** How high walls and obstacles reach, where it is not 10 feet above their ground. */
  tops: z.record(z.string(), z.number()).optional(),
  /** Hills: ground all the way down, so no look and no arrow passes below their height. */
  solid: z.array(z.string()).optional(),
  /** Slopes: every step up counts double. */
  steep: z.array(z.string()).optional(),
  /** No floor, but nothing that stops a look. */
  holes: z.array(z.string()).optional(),
  /** "3,4|4,4": a thin wall between two squares. */
  edges: z.array(z.string()).optional(),
  /** The same, but one can look across: a railing, the edge of a cliff. */
  ledges: z.array(z.string()).optional(),
  /** Only by squeezing: every step counts double, and -4 on attacks and AC. */
  tight: z.array(z.string()).optional(),
  /** Squares with little light, and with none. */
  dim: z.array(z.string()).optional(),
  dark: z.array(z.string()).optional(),
  /** Which house a square belongs to; without a number it lies outside. Hidden things are only noticed in passing from the same house. Without the list nobody asks. */
  houses: z.record(z.string(), z.number().int()).optional(),
  /** Steps between layers, ladders, jumps. The cost is in feet. */
  links: z.array(z.strictObject({ from: z.string(), to: z.string(), kind: z.string(), cost: z.number(), oneWay: z.boolean().optional() })).optional(),
})
export type BattleMap = z.infer<typeof BattleMapSchema>

export type Command = { type: string; actor?: string; [key: string]: Json | undefined }

/** Something in a fight that can be used, broken, or both. */
export const FixtureSchema = z.strictObject({
  name: z.string(),
  /** Where it stands, as "x,y" or "x,y,layer". Whoever uses it stands next to one of them. */
  squares: z.array(z.string()).min(1),
  /** A word of its own, such as "up". A broken one is "broken". */
  state: z.string().default('ready'),
  use: z.strictObject({
    cost: z.enum(['swift', 'move', 'standard', 'full-round', '1-round']).default('move'),
    /** Which state follows on which. A state without an entry is the last one. Without the list it stays as it is, and can be used again. */
    next: z.record(z.string(), z.string()).optional(),
    /** What it does, as an action. */
    action: z.string().optional(),
    /** Where it does so. Without it, whoever uses it aims. */
    at: PointSchema.optional(),
    /** The state in which one can get through. Who cannot reach anybody will think of it. */
    passage: z.string().optional(),
    /** How often it can still be used. */
    uses: z.number().int().optional(),
    /** By the state it comes into: squares whose floor is gone then, and how many feet it is down from there. */
    drops: z.record(z.string(), z.record(z.string(), z.number())).optional(),
  }).nullable().default(null),
  breaks: z.strictObject({
    ac: z.number().int(), hp: z.number(), hardness: z.number().default(0),
    /** Energy only does half to a thing, but not one of these. */
    weak: z.array(z.string()).default([]),
    /** What happens when it breaks, from where it stands. */
    action: z.string().optional(),
  }).nullable().default(null),
  /** The sides that know of it. Null: everybody. */
  sides: z.array(z.string()).nullable().default(null),
  /** What using it is worth to those who are not controlled by a player, by the side, where nobody can work it out. In hit points. */
  worth: z.record(z.string(), z.number()).default({}),
})
export type Fixture = z.infer<typeof FixtureSchema>

const Sides = z.tuple([z.string(), z.string()])
/** What two sides think of each other. 0: friends, 1: enemies, 2: they hate each other more than anybody else. */
export const EnmitySchema = z.strictObject({ sides: Sides, level: z.number().int().min(0).max(2) })
export const OUTCOMES = ['victory', 'fled', 'parted'] as const

export const EncounterSchema = z.strictObject({
  /** Nobody fights: everybody only has a square, for something that somebody does on the road. */
  calm: z.literal(true).optional(),
  map: BattleMapSchema,
  positions: z.record(z.string(), PlaceSchema),
  order: z.array(z.strictObject({ creature: z.string(), initiative: z.number() })),
  /** Index into order. */
  current: z.number().int(),
  round: z.number().int(),
  /** True while the surprise round runs. */
  surprise: z.boolean(),
  unaware: z.array(z.string()),
  /** Who has had a turn and is therefore no longer flat-footed. */
  acted: z.array(z.string()),
  turns: z.record(z.string(), TurnSchema),
  opportunities: z.record(z.string(), z.number()),
  ready: z.record(z.string(), z.strictObject({ trigger: z.string(), command: Data })),
  delaying: z.array(z.string()),
  /** Whose turn has begun this round and goes on later. Older saves have no such list. */
  waiting: z.array(z.string()).default([]),
  /** A turn the player has ended can be taken up again, as long as only friends have acted since. */
  goOn: z.boolean().default(false),
  /** Whose turn is ended and could still go on. What happens at the end of it comes when it is over for good. */
  ended: z.array(z.string()).default([]),
  /** Spells that take a round, by caster: they work just before the caster's next turn, unless something breaks them. */
  casting: z.record(z.string(), Data),
  /** Things that were used, and actions and spells that took rounds, once they were finished. */
  finished: z.array(z.strictObject({ who: z.string(), what: z.string(), round: z.number() })).default([]),
  /** Levers, barrels, catapults, by a name of their own. */
  fixtures: z.record(z.string(), FixtureSchema).default({}),
  /** Who is still to come. As long as somebody is, the fight goes on. */
  coming: z.array(z.string()).default([]),
  /** What sorts of enemies the party has already had a look at in this fight. */
  recognised: z.array(z.string()).default([]),
  /** What the place is called. What the party meets here is remembered with it. */
  place: z.string().nullable().default(null),
  /** The winning side once it is over, or "nobody". */
  winner: z.string().nullable(),
  /** How it ended. Fled: nobody of the party is left standing here, and somebody got away. Parted: without a winner. */
  outcome: z.enum(OUTCOMES).nullable().default(null),
  /** Only what is said about two sides. Without a word they are enemies. */
  enmity: z.array(EnmitySchema).default([]),
  /** Enemies who fight a third side together. A broken one stays broken in this fight. */
  truces: z.array(z.strictObject({ sides: Sides, state: z.enum(['holds', 'ending', 'broken']) })).default([]),
  /** Who has got away, and is out of it until it is over. */
  gone: z.array(z.string()).default([]),
  /** Who strikes first in the surprise round, whatever the dice say. */
  first: z.string().nullable().default(null),
  /** False: whoever is in the party, and their pets, only fall, however hard they are hit. Older saves have no such word. */
  partyCanDie: z.boolean().default(true),
})
export type Encounter = z.infer<typeof EncounterSchema>

const Settings = z.strictObject({ all: ReactionSettingsSchema, own: z.record(z.string(), z.strictObject({ controller: z.enum(['player', 'ai']), reactions: ReactionSettingsSchema })) })
/** `settings`: those of the reactions from this answer on, if they were changed while the question was open. */
export const AnswerSchema = z.strictObject({ question: z.string(), choice: z.string(), settings: Settings.optional() })
export type Answer = z.infer<typeof AnswerSchema>

/** What belongs to a mod that is missing, or to a definition that is gone. See aside.ts. */
export const AsideSchema = z.strictObject({
  creatures: z.record(z.string(), CreatureStateSchema).default({}),
  items: z.record(z.string(), ItemStateSchema).default({}),
  instances: z.record(z.string(), InstanceSchema).default({}),
  /** Feats, and spells in books, by the one who has them. */
  feats: z.array(z.strictObject({ creature: z.string(), feat: z.string(), /** Picked as a choice of a class. */ picked: z.strictObject({ class: z.string(), choice: z.string() }).optional() })).default([]),
  spells: z.array(z.strictObject({ creature: z.string(), class: z.string(), list: z.enum(['known', 'copied']), spell: z.string() })).default([]),
})
export type Aside = z.infer<typeof AsideSchema>

/** The numbers of the rulebook bent in favour of one side, or against it. What is not said is as in the rulebook. */
export const OddsSchema = z.strictObject({
  /** Whose odds these are. Everybody else counts as their enemy, whoever moves them right now. */
  side: z.string(),
  /** On attacks, armor class, saves and maneuvers of the others. */
  rolls: z.number().int().optional(),
  /** Factor on the hit points of the others. */
  toughness: z.number().positive().optional(),
  /** Factor on every damage this side takes, from wherever it comes. */
  damage: z.number().positive().optional(),
  /** Critical hits on this side: "none" is an ordinary hit, "half" half of what they add. */
  criticals: z.enum(['none', 'half', 'full']).optional(),
})
export type Odds = z.infer<typeof OddsSchema>
export const GameStateSchema = z.strictObject({
  formatVersion: z.literal(FORMAT_VERSION),
  contentFingerprint: z.string(),
  dice: DiceState,
  /** For whoever tries out a game: what the next d20 of a side shows. The dice themselves stay as they are. */
  arranged: z.strictObject({ natural: z.number().int().min(1).max(20), side: z.string(), /** For every roll, until it is taken away. */ keep: z.boolean() }).optional(),
  odds: OddsSchema.optional(),
  /** How many sets for the hands everybody has. Without it: 4. */
  weaponSets: z.number().int().min(1).max(8).optional(),
  /** The action everybody can help the dying with in a fight. Without it: none. */
  aid: z.string().optional(),
  /** The side whose enemies die with their last hit point instead of bleeding to death. Without it: none, as in the rulebook. */
  foesDie: z.string().optional(),
  /** How hidden things are noticed in passing. Without it: whoever sees the place rolls, and again with every 10 feet they get nearer. */
  noticing: z.enum(['once-a-level']).optional(),
  /** How often everybody may try the same lock or trap. Without it: as in the rulebook, again and again. */
  tries: z.enum(['once-a-level', 'once']).optional(),
  /** Who has failed at what, for things the rules know only by name, such as locks. Kept only with `tries`. */
  tried: z.record(z.string(), TriesSchema).optional(),
  /** Rounds of 6 seconds since the game began. */
  clock: z.number(),
  counter: z.number().int(),
  party: z.array(z.strictObject({ creature: z.string(), as: z.enum(['active', 'reserve', 'temporary']) })),
  creatures: z.record(z.string(), CreatureStateSchema),
  items: z.record(z.string(), ItemStateSchema),
  containers: z.record(z.string(), ContainerSchema),
  instances: z.record(z.string(), InstanceSchema),
  zones: z.record(z.string(), ZoneSchema),
  secrets: z.record(z.string(), SecretSchema),
  /** What the party knows about creatures, by definition, or by id for those of whom there is only one. Older saves know nothing yet. */
  lore: z.record(z.string(), LoreSchema).default({}),
  /** Kinds of ground the party has seen, in the order in which they met them. */
  groundsMet: z.array(z.string()).default([]),
  /** What kinds of land the party is in, such as forest. Without it: nobody has said. */
  terrain: z.array(z.string()).optional(),
  encounter: EncounterSchema.nullable(),
  /** `settings`: those the command began with, if they have been changed since. */
  pending: z.strictObject({ command: Data, answers: z.array(AnswerSchema), settings: Settings.optional() }).nullable(),
  /** What reactions are set to for the whole party. */
  reactions: ReactionSettingsSchema.default({}),
  aside: AsideSchema.optional(),
})
/** Where a state keeps what lies around the rules. No JSON, no copy and no save has it: see withOutside(). */
export const OUTSIDE: unique symbol = Symbol.for('fukuro.outside')
export type GameState = z.infer<typeof GameStateSchema> & { readonly [OUTSIDE]?: unknown }
/** The same state with something from outside of the rules, such as the story. It is plain data that never changes in place.
 * The rules hand it on from state to state and never look into it. Handlers may. */
export const withOutside = (state: GameState, outside: unknown): GameState => ({ ...state, [OUTSIDE]: outside })
export const outsideOf = (state: GameState): unknown => state[OUTSIDE]
/** Whoever changes a map in place hears of it at once, instead of finding ways through a wall that was there before. */
function still(map: BattleMap): BattleMap {
  if (!Object.isFrozen(map)) for (const part of [...Object.values(map), map]) Object.freeze(part)
  return map
}
/** A copy of plain JSON. Several times faster than structuredClone, and a state is copied with every command. */
function plainCopy<T>(value: T): T {
  if (Array.isArray(value)) return value.map(plainCopy) as T
  if (value === null || typeof value !== 'object') return value
  const out: Record<string, unknown> = {}
  for (const key in value) out[key] = plainCopy(value[key])
  return out as T
}
/** A copy that can be changed. What lies outside goes along. So does the map of a fight: nobody changes one, whoever opens
 * a door puts a new one there. It is by far the largest part, and what space.ts has worked out about it stays good. */
export function copyState(state: GameState): GameState {
  const { encounter } = state
  const copy: GameState = plainCopy(encounter ? { ...state, encounter: { ...encounter, map: null as never } } : state)
  if (encounter) copy.encounter!.map = still(encounter.map)
  return OUTSIDE in state ? Object.assign(copy, { [OUTSIDE]: state[OUTSIDE] }) : copy
}

export const newGame = (options: { seed?: number; dice?: DiceState; fingerprint?: string } = {}): GameState => ({
  formatVersion: FORMAT_VERSION,
  contentFingerprint: options.fingerprint ?? '',
  dice: options.dice ?? seededDice(options.seed ?? 1),
  clock: 0,
  counter: 0,
  party: [],
  creatures: {},
  items: {},
  containers: { [BAG]: { money: 0 } },
  instances: {},
  zones: {},
  secrets: {},
  lore: {},
  groundsMet: [],
  encounter: null,
  pending: null,
  reactions: {},
})
