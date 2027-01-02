// The shape of all content. The id prefix says what kind of definition it is.
import { z } from 'zod'
import { BONUS_TYPES } from './bonus.ts'
import { parseDice, parseExpr } from './expr.ts'

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json }

export const KINDS = ['feature', 'action', 'item', 'class', 'path', 'archetype', 'ancestry', 'background', 'creature', 'skill', 'leaning', 'kind', 'trait', 'meaning', 'term', 'slot', 'damage-type', 'school', 'coin', 'mood', 'hero', 'hero-kind', 'reaction', 'ground', 'trap', 'difficulty', 'difficulty-row'] as const
export type Kind = (typeof KINDS)[number]

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const
export type Ability = (typeof ABILITIES)[number]
export const SIZES = ['fine', 'diminutive', 'tiny', 'small', 'medium', 'large', 'huge', 'gargantuan', 'colossal'] as const
export type Size = (typeof SIZES)[number]
/** Where something is worn: the last part of the id of a slot, such as "off-hand". */
export type Slot = string
export const PRONOUNS = ['she', 'he', 'they'] as const
export const ALIGNMENTS = ['LG', 'NG', 'CG', 'LN', 'N', 'CN', 'LE', 'NE', 'CE'] as const

const idOf = (...kinds: Kind[]) =>
  z.string().regex(new RegExp(`^(${kinds.join('|')})\\.[a-z0-9][a-z0-9-]*$`), `must look like ${kinds.map((k) => `${k}.some-name`).join(' or ')}`)

/** A feature, optionally with what was chosen for it: "feature.weapon-focus:item.longsword". */
const chosenFeature = z.string().regex(/^feature\.[a-z0-9][a-z0-9-]*(:[a-z0-9.-]+)?$/, 'must look like feature.some-name or feature.some-name:choice')

const parses = (parse: (text: string) => unknown) => (value: unknown, ctx: z.RefinementCtx) => {
  if (typeof value !== 'string') return
  try {
    parse(value)
  } catch (error) {
    ctx.addIssue({ code: 'custom', message: (error as Error).message })
  }
}
export const ExprSchema = z.union([z.number(), z.string()]).superRefine(parses(parseExpr))
export const DiceText = z.string().superRefine(parses(parseDice))
const JsonSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(JsonSchema), z.record(z.string(), JsonSchema)]))
const JsonRecord = z.record(z.string(), JsonSchema)

/** The fixed list of conditions. Anything beyond it belongs in a handler. */
export interface When {
  all?: When[]
  any?: When[]
  not?: When
  /** this-item: the weapon (or shield) being used is the item that carries this feature. */
  using?: 'this-item'
  /**
   * At least one of these tags is on the current roll or attack, such as melee, ranged, charge, fire.
   * "$choice" stands for what was chosen when the feature was taken, for example the weapon of Weapon Focus.
   */
  tag?: string | string[]
  /** The bearer has this feature. */
  has?: string
  /** The other side has this feature. */
  'target-has'?: string
  /** The bearer flanks the other side together with somebody who has this feature. Only on melee attacks, and on what they do. */
  'partner-has'?: string
  /** The other side is an "enemy" or "ally", or of this creature type, subtype or alignment axis (undead, goblinoid, evil, chaotic), "$source" for whoever has caused this feature, or "$choice". */
  'target-is'?: string | string[]
  /** The bearer is of this type, subtype or alignment axis. */
  is?: string | string[]
  /** The bearer wears armor of one of these kinds. */
  wearing?: 'none' | 'light' | 'medium' | 'heavy' | 'shield' | ('none' | 'light' | 'medium' | 'heavy' | 'shield')[]
  /** The value is at least this much. Both sides are ordinary values. */
  'at-least'?: [string | number, string | number]
  /** The bearer has a living companion of this sort, such as "animal": the word after `as` in the `brings` of a feature. */
  companion?: string
  /** The bearer is itself a companion of this sort. */
  'is-companion'?: string
  /** The party is in this kind of land, such as forest, or "$choice". The scene says which: docs/cookbook/say-what-land-it-is.md. */
  terrain?: string | string[]
}
/** A sort of companion: "animal", "familiar". Nobody has two of one sort. */
const companionName = z.string().regex(/^[a-z][a-z0-9-]*$/)
const oneOrMany = <T extends z.ZodType>(item: T) => z.union([item, z.array(item).min(1)])
export const WhenSchema: z.ZodType<When> = z.lazy(() =>
  z.strictObject({
    all: z.array(WhenSchema).optional(),
    any: z.array(WhenSchema).optional(),
    not: WhenSchema.optional(),
    using: z.literal('this-item').optional(),
    tag: oneOrMany(z.string()).optional(),
    has: idOf('feature').optional(),
    'target-has': idOf('feature').optional(),
    'partner-has': idOf('feature').optional(),
    'target-is': oneOrMany(z.string()).optional(),
    is: oneOrMany(z.string()).optional(),
    wearing: oneOrMany(z.enum(['none', 'light', 'medium', 'heavy', 'shield'])).optional(),
    'at-least': z.tuple([ExprSchema, ExprSchema]).optional(),
    companion: companionName.optional(),
    'is-companion': companionName.optional(),
    terrain: oneOrMany(z.string()).optional(),
  })) as z.ZodType<When>

export const ModifierSchema = z.strictObject({
  stat: z.string(),
  value: ExprSchema,
  type: z.enum(BONUS_TYPES).default('untyped'),
  when: WhenSchema.optional(),
})
export const RuleChangeSchema = z.strictObject({
  rule: z.string(),
  set: z.union([z.boolean(), z.number(), z.string()]).optional(),
  add: ExprSchema.optional(),
  when: WhenSchema.optional(),
}).refine((change) => (change.set === undefined) !== (change.add === undefined), 'needs exactly one of set and add')

/** The order in which features answer a moment. early and normal can still change it. Then others react, such as with a parry. late and final are for what follows from it: they are left out if it was negated, prevented or countered. */
export const BANDS = ['early', 'normal', 'late', 'final'] as const
export const ListenerSchema = z.strictObject({
  handler: z.string(),
  /** Which role of the moment the bearer plays. Default: the first role. "anyone" hears everything. */
  as: z.string().optional(),
  params: JsonRecord.default({}),
  when: WhenSchema.optional(),
  band: z.enum(BANDS).default('normal'),
})
export const EndsSchema = z.discriminatedUnion('on', [
  /** Counted at the start of the turn of `creature` (normally the one who caused it). */
  z.strictObject({ on: z.literal('rounds'), left: z.number(), creature: z.string() }),
  z.strictObject({ on: z.literal('clock'), at: z.number() }),
  z.strictObject({ on: z.literal('combat-end') }),
  z.strictObject({ on: z.literal('concentration'), creature: z.string() }),
  z.strictObject({ on: z.literal('rest') }),
])
export type Ends = z.infer<typeof EndsSchema>

export const FEATURE_KINDS = [
  'feat', 'class-feature', 'racial-trait', 'background', 'item-property', 'condition', 'spell-effect', 'mythic-ability', 'monster-ability', 'stance', 'choice',
] as const

const PrerequisiteSchema = z.union([
  /** `same`: chosen for the same thing, such as the same weapon. */
  z.strictObject({ feature: idOf('feature'), same: z.literal(true).optional() }),
  z.strictObject({ value: ExprSchema, min: z.number() }),
  /** Only for somebody of this type, subtype or alignment axis, or of one of several. */
  z.strictObject({ is: oneOrMany(z.string()) }),
  /** For anybody but those. */
  z.strictObject({ not: oneOrMany(z.string()) }),
])
export type Prerequisite = z.infer<typeof PrerequisiteSchema>

const Named = { name: z.string().min(1), text: z.string().optional(), tags: z.array(z.string()).default([]) }
/** What it looks like, for whoever draws it: docs/cookbook/say-what-things-look-like.md. The rules carry it along and never read it. */
const Look = { look: JsonRecord.optional() }
/** The symbol it has in the interface. */
const Sign = { glyph: z.string().optional() }
/** Where it stands in lists that somebody chooses from: the first word is its group, and each of them is a tag to search by. The rules carry it along and never read it. */
const Shelf = { shelf: z.array(z.string().min(1)).min(1).optional() }

/** The last part of its id, such as "fire". The check knows which there are. */
export type DamageType = string

const NaturalAttackSchema = z.strictObject({
  name: z.string(),
  damage: DiceText,
  types: z.array(z.string()).min(1),
  count: z.number().int().min(1).default(1),
  crit: z.tuple([z.number(), z.number()]).default([20, 2]),
  secondary: z.boolean().default(false),
  /** Multiplies the strength bonus, 1.5 for a creature with only one natural attack. */
  strength: z.number().optional(),
  /** Uses touch AC and deals no strength damage. */
  touch: z.boolean().default(false),
  features: z.array(chosenFeature).default([]),
  /** Only against creatures of one of these types, subtypes or alignments, and there in the place of the nearest attack above it that has no `against`. */
  against: z.union([z.string(), z.array(z.string()).min(1)]).optional(),
  ...Look,
})
export type NaturalAttack = z.infer<typeof NaturalAttackSchema>

export const FeatureSchema = z.strictObject({
  id: idOf('feature'),
  ...Named, ...Sign, ...Look, ...Shelf,
  kind: z.enum(FEATURE_KINDS),
  /** Blinks, so that nobody misses it. Without this, conditions that take away control, sight or the chance to act do. The rules carry it along and never read it. */
  serious: z.boolean().optional(),
  /** The whole feature only works while this holds. */
  when: WhenSchema.optional(),
  modifiers: z.array(ModifierSchema).default([]),
  rules: z.array(RuleChangeSchema).default([]),
  /** Damage reduction: what gets through is listed in `bypass`; an empty list means nothing does. */
  reductions: z.array(z.strictObject({ amount: ExprSchema, bypass: z.array(z.string()).default([]) })).default([]),
  actions: z.array(idOf('action')).default([]),
  /**
   * While this is active, a single attack with the main weapon is done as this action, against everybody it does all it is made for: `refuses` and `lacks` of its handler say whom it does not.
   * Against the others it stays a plain attack. Full attacks, charges and attacks of opportunity always do.
   */
  attacksAs: idOf('action').optional(),
  features: z.array(idOf('feature')).default([]),
  /** Natural attacks the bearer gains, such as the claws of a transformed creature. "using: this-item" means these attacks. Their dice are those of somebody of medium size. */
  attacks: z.array(NaturalAttackSchema).default([]),
  /** Uses. The maximum is also the stat resource.<name>, so other features can raise it. */
  resources: z.record(z.string(), z.strictObject({
    max: ExprSchema,
    per: z.enum(['rest', 'combat', 'round']),
    /** Begins with 0 and is filled during play, for example by the handler "gain". `per` says when it is empty again. */
    empty: z.boolean().default(false),
  })).default({}),
  /** The feature's own memory. It is saved, may grow, and is readable in values as state.<name>. */
  state: JsonRecord.default({}),
  on: z.record(z.string(), oneOrMany(ListenerSchema)).default({}),
  /** What the bearer may do when something happens to them or to others. The player is asked first. */
  reactions: z.array(idOf('reaction')).default([]),
  prerequisites: z.array(PrerequisiteSchema).default([]),
  /**
   * Whoever takes it says what it is for, one of these: by its id, a name and what it means to `target-is: $choice`: all of `is` have to fit, and none of `not`.
   * `text` stands on the card when somebody chooses. Without it, the one of the feature does.
   * `features` come along with that choice and with no other, and `look` is how whoever has chosen it looks.
   * For weapons, schools and skills the tags needs-weapon, needs-school and needs-skill do the same without a list.
   */
  asks: z.record(z.string().regex(/^[a-z0-9][a-z0-9-]*$/), z.strictObject({ name: z.string().min(1), text: z.string().optional(), is: z.array(z.string()).min(1).optional(), not: z.array(z.string()).min(1).optional(), features: z.array(idOf('feature')).default([]), ...Look })).optional(),
  /** For properties of items: counts for the price like so much enhancement. */
  worth: z.number().min(0).default(0),
  /** What happens if it is applied while already active. strongest: the higher numbers and the longer duration of both count. */
  stacking: z.enum(['refresh', 'strongest', 'stack', 'ignore']).default('refresh'),
  /** While this is active, the named feature also holds for others. Its values are calculated for the source. */
  aura: z.strictObject({
    feature: idOf('feature'),
    affects: z.enum(['allies', 'enemies', 'everyone', 'linked']),
    radius: ExprSchema.optional(),
    self: z.boolean().default(false),
    when: WhenSchema.optional(),
  }).optional(),
  /** A companion that comes with the feature, grows with its master and goes when the feature goes. See docs/cookbook/give-somebody-a-companion.md. */
  brings: z.strictObject({
    /** What sort of companion it is. Its level is the stat `companion.<as>`, if `level` says so, and `companion: <as>` is true while it is there and alive. */
    as: companionName,
    creature: idOf('creature'),
    /** What it grows by: a class with `companion: true`. */
    class: idOf('class'),
    /** Worked out for the master. Below 1 there is no companion. */
    level: ExprSchema,
    /** Whether one that has died is back after the next night. */
    returns: z.enum(['rest', 'never']).default('rest'),
    /** There is only one of it in the world. If another feature brings the same creature to the same master, that one counts, and this one brings nobody. */
    unique: z.boolean().default(false),
  }).optional(),
})
export type Feature = z.infer<typeof FeatureSchema>
export type Listener = z.infer<typeof ListenerSchema>

export const DurationSchema = z.union([
  z.strictObject({ rounds: ExprSchema }),
  z.strictObject({ minutes: ExprSchema }),
  z.strictObject({ hours: ExprSchema }),
  z.enum(['combat', 'rest', 'permanent', 'concentration']),
])
export type Duration = z.infer<typeof DurationSchema>
const ApplySchema = z.strictObject({
  feature: idOf('feature'),
  duration: DurationSchema.default('permanent'),
  /** Applied only when the save failed (default), only when it succeeded, or always. */
  save: z.enum(['failed', 'succeeded', 'always']).default('failed'),
  state: z.record(z.string(), ExprSchema).default({}),
  to: z.enum(['target', 'self']).default('target'),
  /** Only on those who do not have it yet. */
  fresh: z.boolean().default(false),
})

/** "1-round": takes the whole turn and works just before the next one. */
export const COSTS = ['free', 'swift', 'immediate', 'move', 'standard', 'full-round', '1-round'] as const
export type Cost = (typeof COSTS)[number]

export const ActionSchema = z.strictObject({
  id: idOf('action'),
  ...Named, ...Sign, ...Shelf,
  /** Everything it does not say itself is as in that one, such as a spell that somebody can do without being a caster. It is no spell itself, so it says its own `save.dc`. */
  like: idOf('action').optional(),
  cost: z.enum(COSTS).default('standard'),
  /** With the cost "1-round": how many whole turns it takes. It works just before the turn after them. Damage can break it, unless it has the tag "steady". */
  rounds: z.number().int().min(1).default(1),
  /** Doing this in someone's reach allows an attack of opportunity. */
  provokes: z.boolean().default(false),
  target: z.strictObject({
    kind: z.enum(['self', 'creature', 'creatures', 'burst', 'cone', 'line', 'square']),
    who: z.enum(['anyone', 'allies', 'enemies']).default('anyone'),
    /** False: never whoever does it, such as somebody who stands in the middle of the harm they send out. */
    self: z.boolean().default(true),
    /** In feet. "touch" is the natural reach of the actor, "weapon" whatever the weapon in hand can hit. */
    range: z.union([z.literal('touch'), z.literal('weapon'), ExprSchema]).default(0),
    /** Radius of a burst, length of a cone or line, in feet. A burst with range 0 is centered on the actor. */
    size: ExprSchema.optional(),
    /** For creatures: how many. */
    count: ExprSchema.optional(),
    /** Only creatures of these types can be affected. */
    only: z.array(z.string()).default([]),
    /** Creatures of these types cannot be affected. */
    except: z.array(z.string()).default([]),
    /** Creatures with more hit dice cannot be affected. */
    maxHitDice: ExprSchema.optional(),
  }),
  attack: z.enum(['melee-touch', 'ranged-touch']).optional(),
  /** How many rays or missiles; each has its own attack roll and may have its own target. */
  shots: ExprSchema.optional(),
  save: z.strictObject({
    type: z.enum(['fort', 'ref', 'will']),
    /** Spells work out their own DC. */
    dc: ExprSchema.optional(),
    effect: z.enum(['negates', 'half', 'partial']),
    /** A willing target does not roll. */
    harmless: z.boolean().default(false),
    /** A bonus for whoever fights against the one who uses it, as with a charm. */
    wary: z.number().int().optional(),
  }).optional(),
  damage: z.array(z.strictObject({
    dice: DiceText.optional(),
    /** How many times the dice are rolled, for example "min(caster.level, 10)". */
    times: ExprSchema.optional(),
    bonus: ExprSchema.optional(),
    type: z.string(),
    /** This part only hurts creatures of these types, or all but these. */
    only: z.array(z.string()).default([]),
    except: z.array(z.string()).default([]),
  })).default([]),
  heal: z.strictObject({ dice: DiceText, times: ExprSchema.optional(), bonus: ExprSchema.optional() }).optional(),
  /** First aid: a skill check that keeps a dying creature from bleeding to death. */
  aid: z.strictObject({
    skill: idOf('skill'),
    dc: ExprSchema,
    /** Conditions with these tags end with it, such as bleed. */
    ends: z.array(z.string()).default([]),
    /** An item with this tag helps. "spent": each try uses up one charge. */
    tools: z.strictObject({ tag: z.string(), bonus: ExprSchema, spent: z.boolean().default(false) }).optional(),
    /** A rule of the house: whoever got it gets up after the fight without the injury. It can then also be given to somebody who lies there and bleeds no more. New wounds undo it. */
    spares: z.boolean().default(false),
  }).optional(),
  apply: z.array(ApplySchema).default([]),
  /** Creates an area that stays on the map and carries a feature. */
  zone: z.strictObject({ feature: idOf('feature'), duration: DurationSchema, difficult: z.boolean().default(false) }).optional(),
  /** Puts ground down where it is aimed at, such as ground.water. Without a duration it lasts as long as that ground does. */
  pours: z.union([idOf('ground'), z.strictObject({ ground: idOf('ground'), duration: DurationSchema })]).optional(),
  /** Only while this is so. Otherwise the button says why not. */
  needs: z.strictObject({ when: WhenSchema, else: z.string().min(1) }).optional(),
  /** Runs after the building blocks above, for everything they cannot express. */
  handler: z.string().optional(),
  params: JsonRecord.default({}),
  /** Name of a resource that one use costs. */
  uses: z.string().optional(),
  /** What one use brings, in hit points gained or saved. For whoever has to choose, where the rest of the entry does not say it, such as with a handler of its own. */
  worth: ExprSchema.optional(),
  /** What is rolled when it is used, in few words, such as "Will negates". Only where a handler or the ground does it: a touch attack, a save and damage that never misses say it by themselves. */
  roll: z.string().min(1).max(40).optional(),
  /** Free action that switches a stance on and off. */
  toggle: idOf('feature').optional(),
  spell: z.strictObject({
    lists: z.record(z.string(), z.number().int().min(0).max(10)),
    school: z.string(),
    descriptors: z.array(z.string()).default([]),
    resistance: z.boolean().default(false),
    components: z.string().default('VS'),
  }).optional(),
})
export type Action = z.infer<typeof ActionSchema>

const WeaponSchema = z.strictObject({
  /** For a weapon with a name of its own: the weapon it is in the rules, such as item.heavy-mace for a bell clapper. Training and feats for that weapon count for it, and players read it below the name. */
  kind: idOf('item').optional(),
  training: z.enum(['simple', 'martial', 'exotic', 'natural']),
  hands: z.enum(['light', 'one', 'two']),
  melee: z.boolean().default(true),
  /** Range increment in feet, for ranged and thrown weapons. */
  range: z.number().optional(),
  /** For a medium wielder. */
  damage: DiceText,
  types: z.array(z.string()).min(1),
  /** Lowest natural roll that threatens, and the multiplier. */
  crit: z.tuple([z.number().int().min(2).max(20), z.number().int().min(2)]),
  /** Reach weapons threaten at twice the normal reach but not next to the wielder. */
  reach: z.boolean().default(false),
  finesse: z.boolean().default(false),
  /** Rounds of loading, as an action. */
  load: z.enum(['none', 'move', 'full-round']).default('none'),
  trip: z.boolean().default(false),
  disarm: z.boolean().default(false),
  /** Adds the strength bonus to damage. Default: melee and thrown weapons do. */
  strength: z.boolean().optional(),
  /** Counts as these for damage reduction. */
  material: z.array(z.string()).default([]),
  /** Made for work, not for fighting, such as an oar. Whoever begins the game with it in their hands has their weapons ready in the next sets, and takes them up for nothing when a fight begins. */
  tool: z.boolean().default(false),
})
export type Weapon = z.infer<typeof WeaponSchema>

export const ItemSchema = z.strictObject({
  id: idOf('item'),
  ...Named, ...Look,
  /** What a slot has to take: weapon, armor, shield, head, ring and so on, or one of your own. "none": it is not worn. */
  slot: z.string(),
  weapon: WeaponSchema.optional(),
  armor: z.strictObject({
    kind: z.enum(['light', 'medium', 'heavy', 'shield']),
    bonus: z.number(),
    maxDex: z.number().optional(),
    checkPenalty: z.number().max(0).default(0),
    spellFailure: z.number().default(0),
    slows: z.boolean().default(false),
  }).optional(),
  features: z.array(idOf('feature')).default([]),
  /** Drinking, reading or activating the item uses it up. */
  use: idOf('action').optional(),
  /** The caster level it works with. */
  useLevel: z.number().optional(),
  /** Whoever uses it chooses whom or what it is meant for, as with the action itself. Without it they use it on themselves, like a potion. */
  aims: z.boolean().default(false),
  /** Allows attacks of opportunity, as drinking and reading do. */
  provokes: z.boolean().default(true),
  /** How often it can be used, if it is more than once. It costs its price when it is full. */
  charges: z.number().int().min(2).optional(),
  /** Only those can use it who have its spell on a list of theirs, whether they know it or not. */
  reader: z.strictObject({
    /** With this skill others can try too. */
    skill: idOf('skill').optional(),
    dc: z.number().int().default(20),
    /** Whoever has a lower caster level than the item needs a check with it, against the level of the item + 1. */
    level: z.boolean().default(false),
  }).optional(),
  /** Its spell can be copied into a written spellbook. That uses it up. */
  teaches: z.boolean().default(false),
  /** Whoever has this feature makes it out of the spell in `use`: that takes the spell for the day and half the price. */
  madeWith: idOf('feature').optional(),
  /** In gold pieces, without magic. What has no price cannot be sold. */
  price: z.number().min(0).optional(),
  /** It belongs to something in the world, such as a key. "one": to one thing, which uses it up. "many": it stays, for the next lock. No merchant buys either of them. */
  fits: z.enum(['one', 'many']).optional(),
  /** It is only there to be sold, such as a pound of saffron. In the bag it lies with the goods, for sale by itself, and merchants pay all it is worth. It needs a price. */
  goods: z.boolean().default(false),
  /** A quest needs it. In the bag it lies with the quest items, with a mark of its own, and it does not leave the party: nobody can sell it, put it down or smash it. "may-go": it is marked as well, but the player may part with it. */
  quest: z.union([z.boolean(), z.literal('may-go')]).default(false),
  /** Something to read, such as a letter: its text is what stands on it. The party finds it in the library and not in the bag, and it weighs nothing there. */
  note: z.boolean().default(false),
  /** In pounds. */
  weight: z.number().min(0).default(0),
  /** So many pounds more fit into the bag of the party as long as this lies in it. For what is worn, change the stat carry. */
  room: z.number().min(0).default(0),
})
export type Item = z.infer<typeof ItemSchema>

/** One item for each spell there is, such as a scroll. "{spell}" in the name and the text stands for the name of the spell. An item with the same id that somebody has written by hand comes first. */
export const PatternSchema = ItemSchema.omit({ use: true, useLevel: true, price: true, reader: true }).extend({
  each: z.literal('spell'),
  /** The highest spell level there is one for. */
  upTo: z.number().int().default(9),
  /** Spells there is none for. */
  except: z.array(idOf('action')).default([]),
  /** In gold pieces. spell.level (a cantrip counts as 0.5) and caster.level are known here. */
  price: ExprSchema.optional(),
  reader: z.strictObject({ skill: idOf('skill').optional(), /** Both levels are known here too. */ dc: ExprSchema.default(20), level: z.boolean().default(false) }).optional(),
})
export type Pattern = z.infer<typeof PatternSchema>

const ChoiceSchema = z.strictObject({
  /** What one of them is called, such as "Combat feat". Without it: the name of the choice. */
  name: z.string().min(1).optional(),
  text: z.string().optional(),
  /** At which levels one more pick is gained. */
  at: z.array(z.number().int()),
  /** Offers features with this tag, or exactly these. */
  tag: z.string().optional(),
  from: z.array(idOf('feature')).optional(),
  /** What counts as long as nobody has picked anything: the first of these whose prerequisites are met. Heroes from before there was this choice lose nothing, and nobody is reminded of it. */
  usual: z.array(idOf('feature')).min(1).optional(),
  /** Never the same one twice, not even for something else: two bloodlines are two different ones. */
  different: z.boolean().optional(),
}).refine((c) => (c.tag === undefined) !== (c.from === undefined), 'needs exactly one of tag and from')
export type Choice = z.infer<typeof ChoiceSchema>

export const CastingSchema = z.strictObject({
  list: z.string(),
  ability: z.enum(ABILITIES),
  kind: z.enum(['prepared', 'spontaneous']),
  /** Class level → slots per spell level, starting with level 0. Any number there above 0 means: all cantrips of the list, as often as one likes. */
  slots: z.record(z.string().regex(/^\d+$/), z.array(z.number())),
  /** Spontaneous casters: class level → spells known per spell level, starting with level 0. Cantrips are never counted. */
  known: z.record(z.string().regex(/^\d+$/), z.array(z.number())).optional(),
  /** Those who know only some: on which class levels they may give up one known spell for another of the same level. It has to be `below` the highest level they can cast by so many. */
  swaps: z.strictObject({ at: z.array(z.number().int().min(1)).min(1), below: z.number().int().min(0).default(0) }).optional(),
  /** Those who prepare from a book of their own and not from the whole list: how many spells it begins with, besides the bonus of the ability, and how many each further level adds. Scrolls can add more. */
  written: z.strictObject({ first: z.number().int().min(0), each: z.number().int().min(0), /** What holds them, as the player reads it: a witch has no book, but a familiar that keeps it all in mind. */ in: z.string().min(1).default('spellbook') }).optional(),
  /** The caster level is so many levels behind the class level, as with those who learn magic late. */
  behind: z.number().int().min(0).default(0),
  /** Arcane casters in armor risk losing the spell. */
  arcane: z.boolean(),
})
export type Casting = z.infer<typeof CastingSchema>

/**
 * What a level brings that is written nowhere else: a feature that grows on its own, or something the game cannot do yet. Only for those who look ahead at all levels of a class.
 * It never changes a hero. What a game can play belongs into the table and the choices.
 */
export const AheadSchema = z.strictObject({
  at: z.array(z.number().int().min(1)).min(1),
  /** {n} is a number that grows by 1 each time: "Bravery +{n}". */
  name: z.string().min(1),
  text: z.string().min(1),
  /** The number at the first of these levels. */
  from: z.number().int().default(1),
  /** Something to choose, not something given. */
  choice: z.boolean().default(false),
  /** The feature or choice it is a part of. Without that one it goes, too. */
  of: z.string().optional(),
  /** The game can already play it. */
  plays: z.boolean().default(false),
  /** Only for archetypes: names of what the class would have there, as they are written. */
  instead: z.array(z.string()).default([]),
})
export type Ahead = z.infer<typeof AheadSchema>

/** What a class can set, see `bases`. `ranks`: those in every skill. */
export const BASES = ['hp', 'bab', 'save.fort', 'save.ref', 'save.will', 'natural-armor', 'ranks', ...ABILITIES.map((a) => `score.${a}` as const)] as const
export type BaseName = (typeof BASES)[number]
/** A class or a mythic path: a table of levels (or tiers). */
export const ProgressionSchema = z.strictObject({
  id: idOf('class', 'path'),
  ...Named, ...Sign, ...Look,
  hitDie: z.number().int().default(0),
  hitPoints: z.number().int().default(0),
  bab: z.enum(['full', 'three-quarters', 'half', 'none']).default('none'),
  goodSaves: z.array(z.enum(['fort', 'ref', 'will'])).default([]),
  skills: z.array(z.string()).default([]),
  /** Skill points per level, before Intelligence. */
  skillPoints: z.number().int().min(0).default(2),
  /** Level or tier → features gained. */
  table: z.record(z.string().regex(/^\d+$/), z.array(idOf('feature'))),
  choices: z.record(z.string(), ChoiceSchema).default({}),
  casting: CastingSchema.optional(),
  /** Only for companions: nobody else can choose it. */
  companion: z.literal(true).optional(),
  /** Hit dice at level 1, 2, 3 and so on, if they are not as many as the levels. Hit points, base attack, saves, feats and skills go by them. */
  dice: z.array(z.number().int().min(1)).min(1).optional(),
  /** Numbers that are set instead of added up. `own` is what it would be without this, `level` the level in this class, and `master.` in front of a value asks the master of a companion. */
  bases: z.partialRecord(z.enum(BASES), ExprSchema).optional(),
  ahead: z.array(AheadSchema).default([]),
})
export type Progression = z.infer<typeof ProgressionSchema>

/** Changes a progression. Several fit together if they don't touch the same feature. */
export const ArchetypeSchema = z.strictObject({
  id: idOf('archetype'),
  ...Named,
  of: idOf('class', 'path'),
  removes: z.array(idOf('feature')).default([]),
  /** Choices of the class that this one does not have, such as favored-enemy. Whoever only changes one writes it anew under `choices`. */
  without: z.array(z.string()).default([]),
  /** Level → features gained. */
  adds: z.record(z.string().regex(/^\d+$/), z.array(idOf('feature'))).default({}),
  choices: z.record(z.string(), ChoiceSchema).default({}),
  /** Extra picks from an existing choice, for example two bloodlines instead of one. */
  extraPicks: z.record(z.string(), z.number().int()).default({}),
  /** Replaces parts of the casting; null removes it. Null for a part, such as `written: null`: there is none. */
  casting: CastingSchema.partial().extend({ known: CastingSchema.shape.known.nullable(), swaps: CastingSchema.shape.swaps.nullable(), written: CastingSchema.shape.written.nullable() }).nullable().optional(),
  ahead: z.array(AheadSchema).default([]),
})
export type Archetype = z.infer<typeof ArchetypeSchema>

const Scores = z.strictObject(Object.fromEntries(ABILITIES.map((a) => [a, z.number().int().nullable()])) as Record<Ability, z.ZodNullable<z.ZodNumber>>)
export type Scores = z.infer<typeof Scores>

/** What a people has that is no feature, by the name under which a trait can take its place. */
export const BIRTH_GIFTS = ['free-score', 'bonus-feats', 'bonus-skills'] as const
/** A trait somebody can have instead of others. */
export const TradeSchema = z.strictObject({
  feature: idOf('feature'),
  /** What is given up for it: features of the people, or free-score, bonus-feats, bonus-skills. */
  instead: z.array(z.union([z.enum(BIRTH_GIFTS), idOf('feature')])).min(1),
  /** It raises so many scores of the player's choice by 2. */
  freeScores: z.number().int().min(0).max(2).default(0),
  /** So many feats more at the beginning. */
  bonusFeats: z.number().int().min(0).default(0),
})
export type Trade = z.infer<typeof TradeSchema>
export const AncestrySchema = z.strictObject({
  id: idOf('ancestry'),
  ...Named, ...Look,
  /** The species this one is a subspecies of, as a name on screen: "Marshfolk". Those with the same one unfold below it where a hero is made. */
  kin: z.string().min(1).optional(),
  size: z.enum(SIZES),
  speed: z.number(),
  type: z.string().default('humanoid'),
  subtypes: z.array(z.string()).default([]),
  scores: z.partialRecord(z.enum(ABILITIES), z.number()).default({}),
  /** +2 to one score of the player's choice. */
  freeScore: z.boolean().default(false),
  bonusFeats: z.number().int().default(0),
  /** Extra skill points per level. */
  bonusSkills: z.number().int().default(0),
  /** One with `asks` lets each of them say what it is for. */
  features: z.array(idOf('feature')).default([]),
  /** Traits somebody of this people can have instead of the usual ones. */
  alternates: z.array(TradeSchema).default([]),
  /** In how many classes a level brings another hit point or skill point. 0: a game without favored classes. */
  favoredClasses: z.number().int().min(0).default(1),
})
export type Ancestry = z.infer<typeof AncestrySchema>

/** What somebody did before the game began. */
export const BackgroundSchema = z.strictObject({
  id: idOf('background'),
  ...Named, ...Sign,
  /** One sentence in their own words: "I grew up in a boat." */
  line: z.string().min(1),
  /** Those of one group stand together. */
  group: z.string().default(''),
  /** Lower numbers come first. */
  order: z.number().default(10),
  features: z.array(idOf('feature')).default([]),
})
export type Background = z.infer<typeof BackgroundSchema>

/** How somebody behaves, for whoever thinks for them. The rules carry it along and never read it. */
const Manners = { traits: z.array(idOf('trait')).default([]), values: JsonRecord.default({}), /** Values that no difficulty changes. */ pinned: z.array(z.string()).default([]) }

/** How well known a creature is: common 5, usual 10, rare 15, and its challenge rating on top. That is what a skill has to reach to know something about it. */
export const FAMES = ['common', 'usual', 'rare'] as const
export type Fame = (typeof FAMES)[number]
/** A monster's stat block. Numbers are the bases before abilities, size and equipment. */
export const CreatureSchema = z.strictObject({
  id: idOf('creature'),
  ...Named, ...Look,
  /**
   * Another creature of which this one is a version: older, larger, stronger. What is not written here is taken from there.
   * Features come on top of the other's, `without` leaves some of them out. Whoever knows one of the kin knows what all of them share.
   */
  under: idOf('creature').optional(),
  without: z.array(chosenFeature).default([]),
  fame: z.enum(FAMES).default('usual'),
  /** Its fall is a moment of its own: slowly, with its name in large words. The rules carry it along and never read it. */
  boss: z.boolean().optional(),
  /** The kinds of country it roams, such as forest or hell, by the tags of territories. "any": everywhere that nobody else calls their own. Whoever roams nowhere never comes by itself. */
  roams: z.array(z.string().regex(/^[a-z0-9-]+$/)).default([]),
  /** How many of them go about together, at least and at most. */
  band: z.tuple([z.number().int().min(1), z.number().int().min(1)]).refine(([least, most]) => least <= most, 'the smaller number comes first').default([1, 1]),
  cr: z.number(),
  type: z.string(),
  subtypes: z.array(z.string()).default([]),
  alignment: z.enum(ALIGNMENTS),
  size: z.enum(SIZES),
  reach: z.number().optional(),
  speed: z.number(),
  scores: Scores,
  hitDice: z.number().int(),
  hitDie: z.number().int(),
  bab: z.number().int(),
  saves: z.strictObject({ fort: z.number(), ref: z.number(), will: z.number() }),
  naturalArmor: z.number().default(0),
  attacks: z.array(NaturalAttackSchema).default([]),
  features: z.array(chosenFeature).default([]),
  skills: z.record(z.string(), z.number()).default({}),
  /** Whose manners it has. Without it those of its type. */
  kind: idOf('kind').optional(),
  ...Manners,
  equipment: z.array(z.strictObject({
    item: idOf('item'), slot: z.string().optional(), name: z.string().optional(), enhancement: z.number().int().optional(),
    masterwork: z.boolean().optional(), properties: z.array(chosenFeature).optional(),
  })).default([]),
  /** What it picks by itself as it grows as a companion, the first things first: feats, skills that share its ranks, and scores that go up. */
  wishes: z.strictObject({ feats: z.array(chosenFeature).default([]), skills: z.array(z.string()).default([]), raise: z.array(z.enum(ABILITIES)).default([]) }).optional(),
})
export type CreatureDef = z.infer<typeof CreatureSchema>

/** Creatures that behave alike. What a kind does not say comes from the kind it is `under`. */
export const KindSchema = z.strictObject({ id: idOf('kind'), ...Named, under: idOf('kind').optional(), ...Manners })
export type KindDef = z.infer<typeof KindSchema>
/** Some manners with a name, to be put on any kind or creature. */
export const TraitSchema = z.strictObject({ id: idOf('trait'), ...Named, values: JsonRecord.default({}), pinned: z.array(z.string()).default([]) })
export type TraitDef = z.infer<typeof TraitSchema>
/** Whom a place can be good for: whoever shoots, casts, strikes; whoever is badly hurt; whoever runs away; everybody. */
export const ROLES = ['shoot', 'cast', 'strike', 'hurt', 'flee', 'any'] as const
export type Role = (typeof ROLES)[number]
/** What a place in a scene is good for. */
export const MeaningSchema = z.strictObject({
  id: idOf('meaning'), ...Named,
  /** How much better it is to stand there, by the role. 1 is as good as everything one does in a usual round. */
  worth: z.partialRecord(z.enum(ROLES), z.number()).default({}),
  /** One or two characters for the map. */
  sign: z.string().min(1).max(2).default('◆'),
})
export type MeaningDef = z.infer<typeof MeaningSchema>

/** A word of the rules that players may not know. Wherever a text of the game says it, the interface can explain it: docs/cookbook/explain-a-word.md. */
export const TermSchema = z.strictObject({
  id: idOf('term'), ...Named,
  /** The condition, skill or anything else that this word is about. Its text is the explanation then. */
  of: z.string().regex(/^[a-z-]+\.[a-z0-9][a-z0-9-]*$/).optional(),
  /** Other spellings, exactly as they stand in texts: "saving throw", "saves". The name counts by itself. */
  also: z.array(z.string().min(1)).default([]),
}).refine((it) => (it.text === undefined) !== (it.of === undefined), 'needs either a text, or "of" with whatever explains it')
export type TermDef = z.infer<typeof TermSchema>

/** Something a creature can be good at. Everywhere else a skill goes by the last part of its id: "climb" for skill.climb. */
/** Whether a roll made in passing is told to the players. */
export const PASSIVE = ['shown', 'hidden'] as const
export const SkillSchema = z.strictObject({
  id: idOf('skill'),
  ...Named, ...Sign, ...Shelf,
  /** Added to every check. A skill can also do without one. */
  ability: z.enum(ABILITIES).optional(),
  /** Worn armor gets in the way. */
  armor: z.boolean().default(false),
  /** Can someone without ranks try? A number: only up to this DC. */
  untrained: z.union([z.boolean(), z.number().int()]).default(true),
  /** Do players see the rolls that are made in passing, failures included? One hidden thing can decide otherwise. */
  passive: z.enum(PASSIVE).default('shown'),
  /**
   * Takes the place of these skills. Their ranks, class skills and modifiers count for this one from now on,
   * and a check with one of them becomes a check with this one.
   */
  replaces: z.array(idOf('skill')).default([]),
  /** Types and subtypes of creatures that this skill knows about. A skill that replaces others knows what they knew. */
  studies: z.array(z.string()).default([]),
  /** Code of its own, at the moments check.before and check.after of every check with this skill. */
  on: z.partialRecord(z.enum(['check.before', 'check.after']), oneOrMany(ListenerSchema)).default({}),
})
export type Skill = z.infer<typeof SkillSchema>

/** From more than until: a step towards max, reached at `from` and kept down to `until`. From less than until: towards min. */
const Reach = { from: z.number(), until: z.number() }
const LeaningStepSchema = z.strictObject({
  /** Counts like a type of creature: "is: bound-by-word" in a condition. */
  id: z.string().regex(/^[a-z][a-z0-9-]*$/, 'must be lower case with hyphens'),
  name: z.string().min(1),
  text: z.string().optional(),
  ...Reach,
  /** The look of the portrait on this step: one that every game has, such as "older", or a name of your own. */
  look: z.string().optional(),
  /** What a painter is told to change for a look of your own. Without it, players cannot have it painted. */
  paint: z.string().min(1).optional(),
  /** What grows on photos and drawn faces, and makes the eyes glow. */
  grows: z.enum(['halo', 'horns']).optional(),
  /** What everybody on this step has, for as long as they stand on it. */
  features: z.array(idOf('feature')).default([]),
})
export type LeaningStep = z.infer<typeof LeaningStepSchema>
const LeaningEnd = z.strictObject({ name: z.string().min(1), /** For the interface, such as "#ffd76a". */ color: z.string().regex(/^#[0-9a-f]{6}$/i).optional() })
/** A number that every creature has, moved by what it decides and does. */
export const LeaningSchema = z.strictObject({
  id: idOf('leaning'),
  ...Named,
  min: z.number().default(-100),
  max: z.number().default(100),
  start: z.number().default(0),
  /** What lies at min, and at max. */
  low: LeaningEnd,
  high: LeaningEnd,
  /** Do players see the number? A list says where: `after-answer` tells of it once it has moved, `sheet` is the page of a hero. */
  shown: z.union([z.boolean(), z.array(z.enum(['after-answer', 'sheet']))]).default(true),
  steps: z.array(LeaningStepSchema).default([]),
  /**
   * What becomes of the letters of the alignment. Without it they stay as they are. `at` is where somebody begins who has
   * the letter already. Only one leaning decides about good and evil, and one about law and chaos.
   */
  alignment: z.array(z.strictObject({ letter: z.enum(['G', 'E', 'L', 'C']), ...Reach, at: z.number().optional() })).default([]),
  /** An interface with two sides has its seam where the hero stands here. One leaning of a game. */
  seam: z.boolean().default(false),
  /** Code of its own, at any moment in which something happens. It works for everybody, as if each had it as a feature. */
  on: z.record(z.string(), oneOrMany(ListenerSchema)).default({}),
})
export type Leaning = z.infer<typeof LeaningSchema>

const Color = z.string().regex(/^#[0-9a-f]{6}$/i, 'must be a color such as "#ff8c1a"')
/** The symbol and the color it has in the interface. */
const Shown = { glyph: z.string().optional(), color: Color.optional() }
/** A place on the body for one thing. The rules know "main-hand" and "off-hand"; the others are what a game makes of them. */
export const SlotSchema = z.strictObject({
  id: idOf('slot'), ...Named, ...Look,
  /** What goes into it: the "slot" of items. Without it: its own name. */
  takes: z.array(z.string()).min(1).optional(),
  /** Can be changed in a fight, as a move action. */
  quick: z.boolean().default(false),
  /** Where it stands beside the figure, and in which order. */
  side: z.enum(['left', 'right', 'below']).default('right'),
  order: z.number().default(10),
  ...Shown,
})
export type SlotDef = z.infer<typeof SlotSchema>
export const DamageTypeSchema = z.strictObject({
  id: idOf('damage-type'), ...Named,
  /** Like a blow: damage reduction works against it, and energy resistance does not. Things take it in full. */
  physical: z.boolean().default(false),
  /** One of the energies that magic is made of: whoever can change the energy of a spell changes these. */
  energy: z.boolean().default(false),
  ...Shown,
})
export type DamageTypeDef = z.infer<typeof DamageTypeSchema>
export const SchoolSchema = z.strictObject({ id: idOf('school'), ...Named, /** Can be chosen for a feat or a specialist. */ special: z.boolean().default(true), ...Shown })
export type SchoolDef = z.infer<typeof SchoolSchema>
/** Prices count in units of 100. A coin that is worth 100 is what a price of 1 stands for. */
export const CoinSchema = z.strictObject({ id: idOf('coin'), ...Named, /** Behind the number. */ short: z.string().min(1), worth: z.number().int().min(1) })
export type CoinDef = z.infer<typeof CoinSchema>
const Brightness = z.enum(['bright', 'normal', 'dim', 'dark'])
/** The light of a scene: what people can see by, and what the picture looks like. */
export const MoodSchema = z.strictObject({
  id: idOf('mood'), ...Named,
  /** How bright it is away from all lamps, under the sky and with something overhead. */
  light: z.strictObject({ open: Brightness.default('normal'), roofed: Brightness.default('normal') }).default({ open: 'normal', roofed: 'normal' }),
  /** What time it is when a scene begins that does not say so itself. */
  hour: z.number().min(0).max(24).optional(),
  /** Light from above, light from the ground, and how much of both there is. */
  sky: Color, ground: Color, ambient: z.number().min(0),
  /** The one light that throws shadows, how strong it is, and where it comes from: right, up, towards us. */
  sun: Color, sunLevel: z.number().min(0), sunFrom: z.tuple([z.number(), z.number(), z.number()]),
  /** What lies behind everything, and swallows what is far away. */
  fog: Color,
  /** How bright lamps are. */
  lamps: z.number().min(0).default(1),
  exposure: z.number().min(0.1).default(1.15),
})
export type MoodDef = z.infer<typeof MoodSchema>

/** What a level in a favored class brings: one hit point, or one skill point. */
export const FAVORS = ['hp', 'skill'] as const
export type Favor = (typeof FAVORS)[number]
const PlainScores = z.strictObject(Object.fromEntries(ABILITIES.map((a) => [a, z.number().int()])) as Record<Ability, z.ZodNumber>)
const CarriedSchema = z.strictObject({
  item: idOf('item'), slot: z.string().optional(), name: z.string().optional(), enhancement: z.number().int().optional(), masterwork: z.boolean().optional(),
  charges: z.number().int().min(1).optional(), properties: z.array(chosenFeature).optional(),
})
/** What comes with a level: everything up to the level somebody has counts. */
const byLevel = <T extends z.ZodType>(of: T) => z.record(z.string().regex(/^\d+$/, 'must be a level'), z.array(of))
/** Somebody ready-made, for every level. A scene names them: `hero: fighter 3`. */
export const HeroSchema = z.strictObject({
  id: idOf('hero'), ...Named,
  ancestry: idOf('ancestry'),
  alignment: z.enum(ALIGNMENTS).optional(),
  pronoun: z.enum(PRONOUNS).optional(),
  /** Before the changes of the ancestry. */
  scores: PlainScores,
  freeScore: z.enum(ABILITIES).optional(),
  /** Only for a trait that raises two. */
  otherScore: z.enum(ABILITIES).optional(),
  /** Traits they have instead of the usual ones of their people. */
  traits: z.array(chosenFeature).optional(),
  background: idOf('background').optional(),
  /** Their class is their favored one, and this is what each of its levels brings. Without it they have none. */
  favored: z.enum(FAVORS).optional(),
  class: idOf('class'),
  archetypes: z.array(idOf('archetype')).default([]),
  /** Choice of the class → what is picked, by level. */
  choices: z.record(z.string(), byLevel(chosenFeature)).default({}),
  feats: byLevel(chosenFeature).default({}),
  raised: byLevel(z.enum(ABILITIES)).default({}),
  /** One rank for every level in each of them. */
  skills: z.array(z.string()).default([]),
  spells: z.strictObject({
    /** For those who write a book or know only a few. */
    known: byLevel(idOf('action')).optional(),
    /** By spell level, in the order of the wishes. With more slots than wishes it begins again. The first list, for cantrips, stays empty: they are always there. */
    prepared: z.array(z.array(idOf('action'))).default([]),
    /** Level → how many are prepared, by spell level. Beyond the last level that one counts. */
    slots: z.record(z.string().regex(/^\d+$/), z.array(z.number().int().min(0))).default({}),
  }).optional(),
  equipment: z.array(CarriedSchema.extend({ /** The first and the last level at which they carry it. */ from: z.number().int().optional(), until: z.number().int().optional() })).default([]),
  /** As in a scene: `looks` of a hero. Whoever has their name looks like this. */
  looks: z.record(z.string(), z.string()).optional(),
})
export type ReadyHero = z.infer<typeof HeroSchema>
/** A way to begin, for whoever makes a hero of their own. Every list is in the order of the wishes: what does not fit is left out, and the next one moves up. */
export const HeroKindSchema = z.strictObject({
  id: idOf('hero-kind'), ...Named, ...Look,
  /** One sentence for somebody who has never played. */
  text: z.string().min(1),
  /** What they are good at, in a few words each. */
  can: z.array(z.string()).default([]),
  /** Lower numbers come first. */
  order: z.number().default(10),
  class: idOf('class'),
  scores: PlainScores,
  /** The score a flexible ancestry raises. */
  freeScore: z.enum(ABILITIES),
  feats: z.array(chosenFeature).default([]),
  /** Choice of the class → features. */
  choices: z.record(z.string(), z.array(chosenFeature)).default({}),
  skills: z.array(z.string()).default([]),
  /** By spell level. The first list, for cantrips, stays empty: they are always there. */
  spells: z.array(z.array(idOf('action'))).default([]),
  equipment: z.array(CarriedSchema).default([]),
})
export type HeroKind = z.infer<typeof HeroKindSchema>

export const REACTION_MODES = ['never', 'ask', 'always'] as const
export type ReactionMode = (typeof REACTION_MODES)[number]
/** immediate: the next swift action. opportunity: one of the attacks of opportunity of this round. readied: whoever wants it has waited for it with the command "ready". */
export const REACTION_COSTS = ['immediate', 'opportunity', 'readied', 'free'] as const
/** Something that is done outside of one's own turn, and only if one wants to: a counterspell, a parry, an attack of opportunity. */
export const ReactionSchema = z.strictObject({
  id: idOf('reaction'), ...Named, ...Sign,
  /** When it is possible, in one sentence for the player: "A blow hits you". */
  cue: z.string().min(1),
  /** What the button says, such as "Raise the shield". Without it: the name. */
  verb: z.string().optional(),
  /** What it takes beside the cost and the uses, for the player: "The spell you spend". */
  price: z.string().optional(),
  /** The moment it answers. */
  on: z.string(),
  /** Who may: a role of the moment such as "target", "ally of target", "enemy of caster", or "anyone". Default: the first role. */
  as: z.string().optional(),
  /** Everybody has it. Otherwise features give it with `reactions`. */
  everyone: z.boolean().default(false),
  when: WhenSchema.optional(),
  cost: z.enum(REACTION_COSTS).default('immediate'),
  /** Name of a resource that one use costs. */
  uses: z.string().optional(),
  /** What it is set to until the player says otherwise. */
  start: z.enum(REACTION_MODES).default('ask'),
  /** From when on it is worth it, for the player to choose: a number the handler works out, such as the chance, and the steps there are. */
  limit: z.strictObject({ name: z.string(), start: z.number(), steps: z.array(z.strictObject({ from: z.number(), name: z.string() })).min(2) }).optional(),
  handler: z.string(),
  params: JsonRecord.default({}),
})
export type Reaction = z.infer<typeof ReactionSchema>

/** What something does to a ground that is touched by it. */
const TouchedSchema = z.strictObject({
  /** What is there afterwards. "nothing": bare floor. */
  becomes: z.union([idOf('ground'), z.literal('nothing')]).optional(),
  /** All of it that hangs together answers, not only where it was touched. */
  runs: z.boolean().default(false),
  /** Whoever stands on it is hurt: "half" of what touched it, or dice. */
  hurts: z.union([z.literal('half'), DiceText]).optional(),
})
/** A pit. The values can ask for what a spell leaves behind, such as state.casterLevel and state.dc. */
const DeepSchema = z.strictObject({
  /** How deep it is, in whole steps of 5 feet, and never less than 10. */
  feet: ExprSchema,
  /** Each move action of climbing takes this check. 5 or more below it, and they fall back. */
  climb: z.strictObject({ skill: idOf('skill').default('skill.climb'), dc: ExprSchema }),
  /** The DC of the Reflex save of whoever stands there when it opens: they jump to the edge. 0: there is no save. */
  save: ExprSchema.default(0),
  /** Its edges slope: whoever ends a turn beside it saves as well, with a bonus of this much, or falls in. */
  edge: z.number().int().optional(),
  /** The bottom gives way, such as water: the fall counts as 10 feet less. */
  soft: z.boolean().default(false),
})
/** What lies on the floor or hangs in the air over some squares: water, fire, a web. docs/cookbook/add-a-ground.md */
export const GroundSchema = z.strictObject({
  id: idOf('ground'), ...Named, ...Look, ...Sign,
  /** Everything it does not say itself is as in that one. */
  like: idOf('ground').optional(),
  /** A word of the game, such as "frosted": this is that version of the one it is like. What becomes of it is of the same version, if there is one. */
  variant: z.string().regex(/^[a-z][a-z0-9-]*$/).optional(),
  /** A square has one floor and one air. Whoever flies feels only the air. */
  in: z.enum(['floor', 'air']).default('floor'),
  /** How many rounds, and what is there afterwards. Without it, it stays. */
  lasts: z.number().int().min(1).optional(),
  then: idOf('ground').optional(),
  /** Every step costs twice as much. */
  difficult: z.boolean().default(false),
  /** Steps on it cost nothing. */
  free: z.boolean().default(false),
  /** With what it touches other ground: a kind of damage such as "fire", or a word of its own such as "water". */
  touches: z.string().optional(),
  /** Once a round it reaches for what lies beside it and would take on the same. */
  spreads: z.boolean().default(false),
  /** What becomes of it, by what touches it. The one that is touched decides. */
  touched: z.record(z.string(), TouchedSchema).default({}),
  /** What whoever stands on it has, for as long as they do. */
  gives: idOf('feature').optional(),
  /** It is a pit: whoever comes over it falls in, and stays there until they climb out or it closes. docs/cookbook/dig-a-pit.md */
  deep: DeepSchema.optional(),
  /** Whether people keep off it. Without it the engine decides by what it does. */
  avoid: z.boolean().optional(),
  /** Its memory, and the one it has of each who has been on it. Both are saved, and go with it. */
  state: JsonRecord.default({}),
  each: JsonRecord.default({}),
  /** As in a feature, for whoever stands on it. */
  on: z.record(z.string(), oneOrMany(ListenerSchema)).default({}),
})
export type Ground = z.infer<typeof GroundSchema>

/** Something that goes off when somebody steps onto it or opens what it guards. docs/cookbook/add-a-trap.md */
export const TrapSchema = z.strictObject({
  id: idOf('trap'), ...Named, ...Look, ...Sign,
  /** Whoever flies sets off only what hangs in the air. */
  in: z.enum(['floor', 'air']).default('floor'),
  /** How it is found, up close. Every 10 feet make it harder by 1. */
  notice: z.strictObject({ skill: z.string().default('perception'), dc: z.number().int(), range: z.number().min(0).default(30), passive: z.enum(PASSIVE).optional() }),
  /** How it is made harmless, and what that costs in a fight. Without it nobody can. */
  disarm: z.strictObject({ skill: z.string().default('disable-device'), dc: z.number().int(), cost: z.enum(COSTS).default('full-round') }).optional(),
  /** Then disarming it takes the rule "disarms-magic-traps". */
  magic: z.boolean().default(false),
  /** How dangerous it is. Whoever disarms it gets the experience of such a creature. */
  cr: z.number().min(0).default(1),
  /** Whom it hits: only whoever has set it off, or everybody in its area. */
  hits: z.enum(['whoever', 'everybody']).default('whoever'),
  /** Rounds until it is ready again. Without it, it goes off once. */
  resets: z.number().int().min(1).optional(),
  /** False: people walk over it although they know of it. */
  avoid: z.boolean().default(true),
  /** Its memory. */
  state: JsonRecord.default({}),
  /** What happens, at trap.sprung. Also trap.triggered and trap.disarmed. */
  on: z.record(z.string(), oneOrMany(ListenerSchema)).default({}),
})
export type Trap = z.infer<typeof TrapSchema>

/** A level of difficulty. Its settings lie above those of a game and its stories, so it says only what is different from the game as it was written. */
export const DifficultySchema = z.strictObject({
  id: idOf('difficulty'), ...Named,
  /** From the easiest to the hardest. */
  order: z.number(),
  /** Any settings of a game, such as { cleverness: 0.6 }: docs/authoring/story.md. */
  settings: JsonRecord.default({}),
})
export type DifficultyDef = z.infer<typeof DifficultySchema>
/** One line on the page of the levels: a setting of the game, and what a player can choose for it. */
export const DifficultyRowSchema = z.strictObject({
  id: idOf('difficulty-row'), ...Named,
  /** The heading it stands under. */
  group: z.string().min(1),
  order: z.number(),
  /** Which setting it is, such as "enemy-rolls". */
  setting: z.string().min(1),
  /** What it is to go beyond the game as it was written: the enemies are cleverer, the rules stricter, or the numbers bigger. */
  beyond: z.enum(['cleverer', 'stricter', 'bigger']),
  /** From the easiest to the hardest. */
  options: z.array(z.strictObject({ value: z.union([z.string(), z.number(), z.boolean()]), name: z.string().min(1), text: z.string().default('') })).min(2),
})
export type DifficultyRow = z.infer<typeof DifficultyRowSchema>

export type Definition = DifficultyDef | DifficultyRow | Ground | Trap | Reaction | Feature | Action | Item | Progression | Archetype | Ancestry | Background | CreatureDef | Skill | Leaning | KindDef | TraitDef | MeaningDef | TermDef | SlotDef | DamageTypeDef | SchoolDef | CoinDef | MoodDef | ReadyHero | HeroKind
export const SCHEMAS: Record<Kind, z.ZodType> = {
  feature: FeatureSchema, action: ActionSchema, item: ItemSchema, class: ProgressionSchema, path: ProgressionSchema,
  archetype: ArchetypeSchema, ancestry: AncestrySchema, background: BackgroundSchema, creature: CreatureSchema, skill: SkillSchema, leaning: LeaningSchema, kind: KindSchema, trait: TraitSchema, meaning: MeaningSchema, term: TermSchema,
  slot: SlotSchema, 'damage-type': DamageTypeSchema, school: SchoolSchema, coin: CoinSchema, mood: MoodSchema, hero: HeroSchema, 'hero-kind': HeroKindSchema, reaction: ReactionSchema, ground: GroundSchema,
  trap: TrapSchema, difficulty: DifficultySchema, 'difficulty-row': DifficultyRowSchema,
}
/** "slot.off-hand" → "off-hand". */
export const bareId = (id: string): string => id.slice(id.indexOf('.') + 1)
export const kindOf = (id: string): Kind | undefined => KINDS.find((kind) => id.startsWith(`${kind}.`))
