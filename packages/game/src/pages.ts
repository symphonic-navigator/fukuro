// What each page of the book gets: data ready to be shown, and orders. Ours get exactly the same as those of a game.
// Games are built on this: fields may be added, but not changed or removed. How a page is handed over: docs/cookbook/hand-a-page-over.md
import type { Press } from '@fukuro/ui'
import type { PointerEvent } from 'react'
import type { Person } from './contract.ts'

/** What stands for something a hero can do. `<Sign of={it} />` draws all of it. */
export interface SkillSign {
  /** The name of a symbol, and its color. */
  glyph: string
  color: string
  /** How strong it is among those that do the same, 1 for the weakest. Null: there is only one of it. */
  rank?: number | null
  /** The picture of the thing it comes from, in place of the symbol, such as a potion. */
  art?: string | null
}
/** Something that lies on somebody: a condition, a spell, a stance. */
export interface Effected { name: string; harms: boolean; /** So bad that it blinks. */ serious?: boolean; /** The name of a symbol, and its color. */ glyph: string; color: string
  /** How long it lasts, in a few words, such as "9 more rounds". */ left?: string
  /** The same in the fewest signs, such as "9r", "5m" or "24h". Null: there is no number to tell. */ brief?: string | null
  /** Rounds until it ends by itself. Null: nobody counts them. */ rounds?: number | null
  /** The numbers it changes right now, such as "armor class +2". */ gives?: readonly string[]
  /** All of it in one line. */ words?: string }
/** One of the player's own, for the pages of the book. */
export interface Hero extends Person {
  /** "Fighter 3, Rogue 1" */
  classes: string
  kin: string
  dead: boolean
  /** False: stays at home, or waits in the camp. */
  along: boolean
  /** Whom this one belongs to: animal companions, familiars and other pets. Null for everybody who is their own. */
  goesWith: { id: string; name: string } | null
  effects: readonly Effected[]
}

/** One number of a hero, and what it is made of. */
export interface Figure {
  id: string
  name: string
  value: string
  /** What it is good for. */
  text: string
  /** Small beside it: the modifier of a score. */
  note: string | null
  /** Cannot be used: needs training. */
  dim: boolean
  /** `kind`: "armor". `counts`: false if something better of its kind is there already. */
  parts: readonly { name: string; kind: string | null; value: string; counts: boolean }[]
}
/** A level of difficulty. `own`: the one the player puts together. */
export interface LevelOnPage { id: string; name: string; /** "You play this now", or empty. */ note: string; on: boolean; own: boolean; /** Why it cannot be taken now, or null. */ problem: string | null }
/** A setting of a level, and what it is set to. */
export interface LevelLine {
  id: string
  name: string
  value: string
  text: string
  /** How it differs from the game as it was written, or null: not at all. */
  tag: 'easier' | 'cleverer' | 'stricter' | 'bigger' | null
  /** What the level says that the player's own began with, if that is something else. */
  was: string | null
  /** There is nothing easier, or nothing harder, that may be chosen. */
  least: boolean
  most: boolean
  /** The game leaves no choice here. */
  settled: boolean
}
/** A setting of the picture, and what it is set to. */
export interface QualityLine {
  id: string
  name: string
  value: string
  text: string
  /** Whether it spends less or more than the level the player's own began with, or null: the same. */
  tag: 'less' | 'more' | null
  /** What that level says, if it is something else. */
  was: string | null
  /** There is nothing cheaper, or nothing dearer. */
  least: boolean
  most: boolean
}
/** One enemy against one hero, by the numbers of the level. `usual`: by those of the game as it was written. */
export interface LevelExample { hero: { id: string; name: string }; /** For <Creature of={foe.key} />. */ foe: { key: string; name: string }; rows: readonly { name: string; value: string; usual: string }[] }
/** How far it is to the next level, for <Progress of={it}>. */
export interface LevelProgress {
  level: number
  /** "1,200 of 2,000" */
  words: string
  /** 0 to 1. */
  share: number
  /** So many levels are ready to be taken. */
  ready: number
}
/** Where a hero stands between two ends, such as good and evil. For <Leaning of={it}>. */
export interface HeroLeaning {
  id: string
  name: string
  text: string | null
  value: number
  min: number
  max: number
  low: { name: string; color: string | null }
  high: { name: string; color: string | null }
  /** What happens on the way. `on`: the hero is there. */
  steps: readonly { name: string; from: number; on: boolean }[]
  /** The word for it in the alignment, or null. */
  alignment: string | null
}
/** Good or bad for the player. Null: neither. */
export type Good = boolean | null
/** A number of the story, such as how much somebody likes somebody, as far as the game shows it. For <Scale>. */
export interface Regard {
  /** The ID of the state. */
  id: string
  name: string
  /** Null: players only read the step. */
  value: number | null
  min: number
  max: number
  /** The step it stands on, or what lies between them. Null: it has no name. */
  step: string | null
  good: Good
  /** From the lowest up. Empty if players do not see the number. */
  steps: readonly { name: string; at: number; good: Good; on: boolean }[]
}
/** Somebody on the page about people. */
export interface Acquaintance {
  /** Who it is, in the words of the story. */
  key: string
  /** For <Face>. Null: they are not here, and there is no picture of them. */
  id: string | null
  name: string
  /** Small below the name. Empty: nothing is known. */
  line: string
  /** Belongs to the party, even if they wait at home. */
  mine: boolean
  /** "Dead" or "Gone". Null: neither. */
  gone: string | null
  /** What they think of somebody, or what they are. `value`: one of `values`. `toward`: the key of somebody on this page. Null: the player, or nobody. */
  regards: readonly { value: string; toward: string | null; now: Regard }[]
  /** What the player has seen them mind. */
  learned: readonly { value: string; name: string; good: Good }[]
  /** What has moved them, the latest first. `by`: "+6", null if the game shows no number. */
  memories: readonly { value: string; toward: string | null; by: string | null; good: Good; text: string; deeds: readonly { name: string; good: Good }[] }[]
}
/** What an answer has done to somebody. */
export interface Reaction {
  /** For <Face>. Null: it is about nobody, or nobody has seen them yet. */
  id: string | null
  name: string
  lines: readonly {
    /** What moved, such as "Liking" or "Liking for Odo", or a whole phrase such as "likes that". */
    text: string
    /** "+6". Null: the game shows no number. */
    by: string | null
    good: Good
    /** Where it stands now, and where it was. Null: the game does not say. */
    now: Regard | null
    was: number | null
  }[]
  /** For what, in the words of the game. */
  deeds: readonly { name: string; good: Good }[]
}
/** Something has taken hold of somebody: they do not do what the player wants. */
export interface PersonPlight { kind: 'flees' | 'comes' | 'berserk' | 'serves' | 'befriended' | 'confused'; name: string; text: string; /** How long still. */ left: string; /** All of it in one line. */ words: string; glyph: string; color: string }
/** One action of a turn. */
export interface TurnAction { cost: 'standard' | 'move' | 'swift'; name: string; spent: boolean }
/** One of the party, as they stand on the screen all the time. */
export interface PartyFace extends Hero {
  selected: boolean
  /** Goes first, on the road. */
  leads: boolean
  /** Is somewhere else, and waits there. */
  waits: boolean
  /** Is on their own: walks alone, and does not go along with the others. */
  alone: boolean
  /** Is doing something right now. */
  acting: boolean
  /** Can act now, together with whoever is acting. */
  ready: boolean
  /** Has ended their turn, but can still go on with what is left of it, until somebody else than the party acts. `ready` is true as well. */
  ended: boolean
  /** A press aims at them. */
  aimed: boolean
  /** Has something to say and waits for the player to listen. In a fight never. */
  wants: boolean
  /** What a press does or where they are, or null. */
  note: string | null
  /** What is left of their turn, or null. */
  left: readonly TurnAction[] | null
  plight: PersonPlight | null
  /** "a level is ready", "something is still to be chosen", or null. A companion whose level waits for that of its master has the sign too. An empty slot for a spell is not meant. */
  growth: string | null
  /** A level waits, and not only something that is left of one. */
  rises: boolean
  /** The player hears of that level right now, for a few seconds. */
  risen: boolean
}
/** What one deed on the score does for another. */
export interface ScoreRope {
  /** The notes at its ends: who helps, and who has something from it. */
  from: number; to: number
  /** "+20%", "+3", "possible", "in the way". */
  worth: string
  /** Sides of the twenty-sided die that it adds or takes. 5 percent each. */
  sides: number
  /** More or less damage. */
  harm: number
  helps: boolean
  /** Not known yet, it holds, or the deed it begins at has failed. */
  state: 'open' | 'holds' | 'broken'
}
/** A deed on the score. */
export interface ScoreNote extends SkillSign {
  id: number
  /** The hero it belongs to. */
  who: string
  title: string
  /** Whom it is meant for, by name. Null: nobody else. */
  target: string | null
  /** Deeds on the same beat happen together. Counts from 0. */
  beat: number
  /** Whose die decides it: that of the hero, or that of whoever resists. Null: neither. */
  die: 'own' | 'theirs' | null
  /** A skill against somebody that always works: 100%. */
  sure: boolean
  /** Sides of that die that are good. */
  good: number
  harm: number
  heal: number
  /** Why it is not possible as it is written. */
  problem: string | null
  /** It would win the fight. */
  wins: boolean
  /** Spared: not played, because the enemy it was meant for has fallen before. */
  fate: 'open' | 'now' | 'well' | 'badly' | 'spared'
}
/** Somebody who could help with a deed. */
export interface ScoreOffer extends SkillSign { who: string; name: string; title: string; /** "works 65% of the time" */ works: string; /** What it adds, as on a rope. */ worth: string; /** "+3 damage", if it adds both. */ more: string | null }
/** Somebody in the order of turns. */
export interface TurnFace { id: string; name: string; hp: number; maxHp: number; /** 0 to 1. */ health: number; up: boolean; dead: boolean; /** One of the heroes' side. */ mine: boolean; color: string; /** It is their turn. */ current: boolean; /** They have ended their turn, and can still go on with it. */ ended: boolean; /** A press aims at them. */ aimed: boolean; /** While the fight begins: what they have rolled for it. Otherwise null. */ initiative: number | null; /** They have not noticed the fight yet, and wait for the first round. */ unaware: boolean; plight: PersonPlight | null }
/** A skill in the action bar. */
export interface BarThing extends SkillSign {
  /** For the orders. */
  id: string
  name: string
  /** Uses left, or null: nobody counts. */
  left: number | null
  /** Why not now, or null. */
  problem: string | null
  /** It can be chosen, but there is nobody for it from here, and why. Or null. */
  nobody: string | null
  /** A stance that is on. */
  on: boolean
  /** It is being aimed. */
  aimed: boolean
  /** The light of the keys or the controller is on it. */
  lit: boolean
}
/** A place of the action bar. In a group the one in front, and all of them in `group`. */
export interface BarPart extends BarThing {
  group: readonly BarThing[] | null
  open: boolean
  /** The name of a group: what fills it, or what its place is for. Null: the player has made it. */
  title: string | null
  /** The name of what the player chose, while it is used up and this one stands in for it. */
  wanted: string | null
}
/** A quest the player knows of. */
export interface Quest {
  id: string
  name: string
  main: boolean
  status: 'active' | 'completed' | 'failed' | 'missed' | 'abandoned'
  /** The quest it is a part of, if the player knows of that one. The parts come right behind it. */
  partOf: string | null
  /** What it was called before, or null. */
  before: string | null
  /** What the journal says about it now. */
  text: string
  /** Why it ended, or null. */
  because: string | null
  objectives: readonly { id: string; text: string; status: 'open' | 'done' | 'passed'; /** One can do without it. */ optional: boolean }[]
  /** What is to be done next, or null. */
  next: string | null
  /** Somebody knows where it goes on. */
  placed: boolean
}
/** Something to read that the party has found, such as a letter. */
export interface FoundNote {
  /** The ID of the item. */
  id: string
  name: string
  /** What stands on it. */
  text: string
  /** Where and when it was found. Null: nobody knows any more. */
  place: string | null
  day: number | null
  /** The player has read it. */
  read: boolean
  /** The party still has it. */
  held: boolean
}
/** Something on the map. */
export interface MapMark {
  id: string
  kind: 'goal' | 'hero' | 'person' | 'object' | 'camp' | 'place' | 'secret' | 'pile' | 'story' | 'passage' | 'landmark' | 'pin'
  name: string
  /** What it is, or what there is to do. May be empty. */
  words: string
  /** The name of a symbol, or null: a dot is enough. */
  glyph: string | null
  /** In squares, from the upper left corner. */
  at: { x: number; y: number }
  /** The hero who stands there, or null. */
  hero: string | null
  /** The hero goes first. */
  leads: boolean
  /** The quest that goes on there, or null. */
  quest: { id: string; name: string; followed: boolean } | null
  /** A waypoint of the player whose way shows. */
  followed: boolean
}
/** Something a creature can do or is, in words. */
export interface Told { id: string; name: string; text: string }
export interface BeastPart {
  id: 'defence' | 'nature' | 'attack' | 'gifts'
  /** The party knows it from this very creature, or from others of its kin. Null: not yet, and then the creature has null for it. */
  how: 'own' | 'kin' | null
  /** Names of the kin. */
  from: readonly string[]
  /** What the party knows of it although the whole is not known yet. */
  some: readonly Told[]
  /** Who may find it out at the next meeting, in a sentence. `who`: the hero who can, or null. Null: it is known already. */
  finder: { who: string | null; words: string } | null
}
/** A creature, as far as the party knows it. What it does not know is null, so no page can give it away. */
export interface Beast {
  key: string
  name: string
  text: string
  /** "Medium undead" */
  kind: string
  /** "1/2" */
  challenge: string
  met: number
  beaten: number
  /** Where the party first met it, or null. */
  place: string | null
  /** There is something the player has not read yet. */
  fresh: boolean
  /** Always all four, in the same order. */
  parts: readonly BeastPart[]
  defence: { hp: number; ac: number; touch: number; /** Armor class before it has noticed anybody. */ flat: number; fort: number; ref: number; will: number; /** What a maneuver has to reach. */ cmd: number } | null
  nature: {
    /** "Cold iron", "Fire", "Good weapons" */
    hurts: readonly string[]
    /** What is taken off each hit. `but`: words for what gets through, or nothing at all. */
    reductions: readonly { but: readonly string[]; amount: number }[]
    resists: readonly { what: string; amount: number }[]
    immune: readonly string[]
    /** 0: none. */
    spellResistance: number
    /** Hit points each round. */
    heals: number
  } | null
  attack: {
    /** `crit`: "19–20 ×3", or empty if it is as with everybody. */
    attacks: readonly { name: string; count: number; bonus: number; dice: string; damage: number; crit: string }[]
    /** Feet for each move. */
    speed: number
    initiative: number
    /** By their short names: str, dex, con, int, wis, cha. Null: it has none. */
    scores: Readonly<Record<string, number | null>>
  } | null
  gifts: readonly Told[] | null
  /** Its skills, or null: not known. */
  trained: readonly { name: string; bonus: number }[] | null
}
/** Everything about a skill or a spell, for <Facts>. */
export interface FactSheet extends SkillSign {
  name: string
  /** Below the name: "Level 1, Standard action" */
  line: string
  text: string
  /** What it costs: free, swift, immediate, move, standard, full. */
  cost?: string
  facts: readonly { name: string; value: string }[]
  /** Why it cannot be used now, or null. */
  problem: string | null
}
/** How often somebody can still cast something, once the whole plan is cast after a night. */
export interface PrepSupply {
  /** "prepared": so many of this very spell. "shared": so many of its level, whichever they are. "uses": an ability with uses of its own. */
  kind: 'cantrip' | 'prepared' | 'shared' | 'uses'
  who: string
  name: string
  /** Null for abilities. */
  level: number | null
  left: number
  of: number
  /** So many the plan wants and nobody has. */
  lacks: number
  /** The same for lines that take from each other. */
  pool: string
}
/** One spell of the plan, or one ability. */
export interface PrepRow extends SkillSign {
  id: string
  name: string
  /** "self": only for whoever casts it. "all": for everybody at once, so it has a single cell. */
  aim: 'one' | 'several' | 'all' | 'self'
  /** Only so many can have it at once, and choosing one more takes it from another. Null: there is no such limit. */
  most: number | null
  /** "50 minutes" */
  lasts: string
  /** It is on somebody by this plan. */
  planned: boolean
  /** Of whoever would cast it. */
  supply: PrepSupply
  /** In the order of the people; only one if it is for all. */
  cells: readonly {
    who: string
    /** It can be on them at all. */
    can: boolean
    on: boolean
    /** Something of the plan does as much or more. */
    vain: boolean
    /** Planned, and there is no spell left for it. */
    short: boolean
    /** It works already: this share of its time is left. */
    left: number | null
    words: string
  }[]
}
/** What the light of the plan is on. */
export interface PrepAbout extends SkillSign {
  id: string
  name: string
  text: string
  /** Null: it is for all. */
  who: string | null
  whose: string
  /** "Armor class +4, against evil". */
  effect: string
  good: boolean
  /** Null: whoever is best. */
  by: string | null
  byWords: string
  /** There is more than one who could cast it. */
  canTurnCaster: boolean
  /** It can go into another part. */
  canTurnPart: boolean
  when: string
  supplies: readonly PrepSupply[]
  /** Where the spells go, in a sentence, and why something is missing. */
  spells: string
  problem: string | null
  /** The numbers of this hero, without and with this part of the plan. */
  sums: readonly { name: string; from: number; to: number }[]
}
/** Something that was not possible. */
export interface PrepMissing { name: string; whom: string; why: string }
/** Something a hero can do. */
export interface Skill extends SkillSign {
  key: string
  name: string
  /** The ID of its kind: attack, ability, stance, maneuver, tactic, potion, device, spell. */
  kind: string
  /** Of a spell. Null: it is none. */
  level: number | null
  /** How many are left, or null: nobody counts. */
  left: number | null
  /** "Standard action" */
  cost: string
  /** By what one finds it: where it comes from, and what it is good for. */
  tags: readonly string[]
  /** Why it cannot be done now, or null. */
  because: string | null
  /** A group that fills itself: the names of what is in it now. */
  members?: readonly string[] | undefined
  /** It lies in the bar. */
  inBar: boolean
  /** The player has marked it, to make a group. */
  marked: boolean
}
/** A spell somebody can prepare. */
export interface Spell extends SkillSign {
  id: string
  name: string
  level: number
  /** So many lie in the slots. */
  count: number
  /** So many of them can be cast today. */
  ready: number
  /** The level of the slot one more would go into, or null: there is no room. */
  goes: number | null
  /** One more could be cast today. */
  atOnce: boolean
  /** How many slots one of them takes. More than 1: the hero has turned away from its school. */
  takes: number
  /** Why no more of it fits, or null. */
  full: string | null
}
/** What everybody prepares, under a name. */
export interface SpellPlan {
  name: string
  /** What it would change. Nobody: they are not with you. */
  people: readonly { id: string; name: string; changes: readonly { id: string; name: string; glyph: string; color: string; /** Below 0: so many less. */ by: number }[] }[]
}
/** How a thing looks: the name of its picture, a glow, the sign of the spell in it, and how good it is (plain, fine, magic, great, broken). */
export interface ThingPicture {
  art: string
  aura: string | null
  sign: string | null
  quality: string
}
/** A thing, for a tile: <ItemTile of={it}>. */
export interface Thing {
  /** Its name on this page. */
  id: string
  /** What it is in the rulebook: "item.longsword". */
  base: string
  name: string
  /** weapons, armor, worn, usable, quest or other. */
  kind: string
  /** So many of it lie on top of each other. */
  count: number
  picture: ThingPicture
  /** In the corner: "+1", or how many charges are left. */
  corner: string | null
  /** What a press does, in words. */
  deed: string
  /** Why it cannot go anywhere, or null. */
  problem: string | null
  /** It goes along with others. */
  marked: boolean
  /** The next merchant is shown it: the player has said so, or it is only there to be sold. */
  forSale: boolean
  /** It has come into the bag, and the player has not looked at it yet: its edge glows. Looking at it is enough to end that. */
  isNew: boolean
  /** A quest item: it has a mark. */
  quest: boolean
  /** Of another kind than the one that shows. */
  out: boolean
  /** Whose weapon sets need it, for <SetTag of={it.ready}>. It does not leave the bag then. Null: nobody's. */
  ready: ThingReady | null
  /** Whether it suits the hero this page is about, for a sign on the tile. Null: there is nothing to say, or the game does not say it. */
  fit: ThingFit | null
}
/** good: better than what they have, or made for what they can do. idle: does no harm and no good. unfit: harms them, or does not work. has: theirs already. `mixed`: better at what it is for, worse at something else. */
export interface ThingFit { level: 'good' | 'idle' | 'unfit' | 'has'; mixed: boolean }
export interface ThingReady {
  who: string
  name: string
  /** The hero this page is about. */
  mine: boolean
  /** "II" for each set it is in. `held`: that one is in use. */
  sets: readonly { name: string; held: boolean }[]
}
/** One set for the hands. */
export interface WeaponSet {
  name: string
  held: boolean
  /** What is in it, in words. */
  words: string
  /** Attack and damage with it. Null: bare hands. */
  numbers: { attack: string; damage: string } | null
  /** What taking it would cost right now. */
  note: string
  /** Why it cannot be taken right now, or null. */
  problem: string | null
  /** The places in it, in the order of the game. `both`: the weapon in the other hand needs this one too. `lost`: it lies somewhere else and keeps its place. */
  places: readonly { id: string; name: string; glyph: string; thing: Thing | null; both: boolean; lost: boolean; wanted: boolean }[]
}
/** Everything about a thing, for <ItemCard of={it}>. */
export interface ThingSheet {
  name: string
  line: string
  text: string
  picture: ThingPicture
  facts: readonly { name: string; value: string }[]
  /** What the magic in it does. */
  magic: readonly { name: string; text: string }[]
  /** Whoever of the party has feats for this kind of weapon, and which: "Weapon Focus: +1 to hit". */
  feats: readonly { id: string; name: string; feats: readonly string[] }[]
  /** What it would change for the hero. Null: it is nothing to wear. */
  changes: { title: string; all: readonly { name: string; was: string; now: string; better: boolean }[] } | null
  /** Whether it suits the hero, in words, and who else of the party gets something out of it. Null: there is nothing to say. */
  verdict: (ThingFit & { title: string; why: string; party: readonly (ThingFit & { id: string; name: string; on: boolean })[] }) | null
}
/** Which kinds of things show and in which order, for <Sieve of={it} orders={orders}>. */
export interface Sifting {
  /** `there`: something of it lies here. */
  kinds: readonly { id: string; name: string; glyph: string; there: boolean }[]
  /** What suits the hero: each is chosen like a kind, by its ID. What does not pass is not shown at all. `count`: how many kinds of things pass. `first`: it stands before "All". `letter`: its key. */
  filters: readonly { id: string; name: string; glyph: string; note: string; count: number; first: boolean; letter: string }[]
  /** With a filter: how many things it hides. */
  hidden: number
  /** Null: all. */
  kind: string | null
  /** The name of the order. */
  order: string
  turned: boolean
}
export interface SiftingOrders {
  /** Null: all. Otherwise the ID of a kind or of a filter. */
  sift(kind: string | null): void
  nextKind(way: 1 | -1): void
  nextOrder(way: 1 | -1): void
  turnAround(): void
}
/** Something that can be done with a thing. */
export interface ThingAct {
  id: string
  words: string
  /** One sentence more about it, or null. */
  note: string | null
  problem: string | null
  /** It can be on or off. Null: it cannot. */
  on: boolean | null
}
/** Something that lies in a chest, on the shelf of a merchant, or in the bag beside it. */
export interface Ware extends Thing {
  /** What the button for marking does. Null: it marks. */
  also: string | null
  /** What it costs or brings, in words. Null: it is not for sale, or nobody trades here. */
  price: string | null
  /** How many can go at once. More than 1: one can ask how many. */
  most: number
  /** So many of it lie on the counter. */
  laid: number
  /** It is better for the hero than what they have: the same as `fit.level === 'good'`. */
  better: boolean
}
/** Who rolls, and against what. <Die of={id}> shows how good it looks. */
export interface Odds {
  /** Null: the player is not told. */
  goal: number | null
  /** The name of whoever rolls. */
  roller: string
  /** A 20 does something special, and so does a 1. */
  twenty: boolean
  one: boolean
}
/** Something the hero can say. */
export interface Answer {
  id: string
  text: string
  /** The skill it needs, or null. */
  skill: string | null
  /** What the author has put before it, or null. */
  label: string | null
  locked: boolean
  /** Why it is locked. Null: it is not, or the game does not say. */
  because: string | null
  /** Only "go on" or "leave". */
  plain: boolean
  /** The hero does it, and does not say it. */
  deed: boolean
  /** "65%", for whoever would roll now. */
  chance: string | null
  /** "80%", with everything that can help and is worth it. Null: nothing helps, or the game has no help with rolls. */
  best: string | null
  odds: Odds | null
  /** Who would roll now, and their bonus, such as "+4". The bonus is null if the player is not told. Null: no roll. */
  by: { name: string; bonus: string | null } | null
  /** Who would mind it, as far as the player can know. Empty unless the game shows it. */
  minded: readonly { id: string; name: string; what: string; good: Good }[]
  /** Everybody who could roll, the best first. Empty: there is nothing to choose. `who`: for <Face>. */
  rollers: readonly { id: string; who: string; name: string; chance: string | null; because: string | null; chosen: boolean }[]
}
/** Something the party can do for a roll. */
export interface RollHelp {
  id: string
  name: string
  text: string
  /** Who does it, for <Face>. Null: it lies in the bag. */
  who: string | null
  /** The name of whoever does it, or "From the bag". */
  by: string
  /** "+4" on the roll. */
  gain: string
  /** "for 5 minutes". Empty: it does not say. */
  lasts: string
  /** "Level 2 spell". Empty: it costs nothing. */
  price: string
  /** `rest`: a night brings it back. `used`: it is gone for good. */
  cost: 'free' | 'rest' | 'used'
  /** So many are left. Null: as often as one likes. */
  left: number | null
  on: boolean
  /** It has helped with the roll before, and still does. */
  spent: boolean
  /** "+20%". Null: the player is not told. */
  worth: string | null
  /** It changes nothing with what is on by now. */
  idle: boolean
  /** The other side would notice. */
  noticed: boolean
  /** It does something bad as well. */
  drawback: boolean
  /** Who could do just as well. */
  same: readonly string[]
  /** What is weaker and of the same kind, so it would not count. */
  weaker: readonly string[]
}
/** What a roll looks like before it falls, with everything that can help. After a failure, if another roll can be had, it is there again. <Die of={answer}> shows the die. */
export interface RollAhead {
  /** The id of the answer. */
  answer: string
  text: string
  skill: string
  /** What has fallen, if it went wrong: "9 + 5 = 14 against 21". Null: nothing has fallen yet. */
  failed: { word: string; sum: string } | null
  /** Who rolls: `who` for <Face>. */
  roller: { id: string; who: string | null; name: string }
  rollers: Answer['rollers']
  /** Null: the player is not told. */
  goal: number | null
  bonus: string | null
  chance: string | null
  /** For <FaceBand>. Null: the player is not told. */
  faces: string | null
  /** Who notices some of it, in words. */
  minds: string | null
  /** Why nothing helps, if the author says so. */
  because: string | null
  helps: readonly RollHelp[]
  /** What the bonus is made of. `free`: a help that costs nothing. */
  parts: readonly { name: string; value: string; counts: boolean; free: boolean }[]
  /** What another roll costs. Null: there is none. */
  points: { name: string; left: number; most: number } | null
  /** What `helpBest` does now: takes all that is worth it, or takes everything off again. Null: nothing. */
  quick: 'best' | 'none' | null
  /** Why it could not be done. */
  refused: string | null
}
/** Money before and after. `short`: there is not enough of it. */
export interface Sum { now: string; then: string; same: boolean; short: boolean }
/** Something somebody can do out of their turn. */
export interface ReactionRow {
  id: string
  name: string
  text: string
  glyph: string
  /** What has to happen: "An enemy casts a spell". */
  when: string
  /** What it takes. */
  costs: string
  /** What happens then: nothing, a question, or the deed itself. */
  mode: 'never' | 'ask' | 'always'
  /** Only from there on: "Against", "level 2 and up". Null: always. */
  limit: { name: string; value: string } | null
  /** The hero has something of their own here. */
  own: boolean
  /** What counts for everybody, in words: "Ask, against level 2 and up". */
  usual: string
  /** Heroes who have something of their own, and what. Only on the page of everybody. */
  apart: readonly { id: string; name: string; words: string }[]
}
/** What a page shows and what it can do, ready-made. A page that is not listed gets none of its own yet. */
/** One line of the log. */
export interface LogEntry {
  id: number
  /** Whether it is good news for the party. "quiet": hardly worth reading. */
  tone: 'turn' | 'good' | 'bad' | 'plain' | 'quiet'
  /** The whole sentence, with its numbers. */
  text: string
  /** The same without the numbers, if there is a roll. */
  short?: string
  /** The die, what it came to, and what it had to reach. `against` is "AC", "touch AC" or "DC". */
  roll?: { natural: number; total: number; goal: number; against: string; good: boolean }
  /** What the moment itself gave or took, such as "flanking +2". */
  because?: readonly string[]
  /** It begins a round, or the player was told this on the screen. */
  kind?: 'round' | 'message'
  /** Every number, taken apart. `die` lies before the parts, `total` is what they come to. A part that does not count has lost to a better one of its type. */
  details: readonly { title: string; parts: readonly { label: string; type: string; value: number; counts: boolean }[]; note?: string; die?: number; total?: number }[]
}
/** Something the player is told in passing, after it has happened. */
export interface Notice {
  id: number
  kind: 'quest' | 'done' | 'item' | 'experience' | 'level' | 'leaning' | 'injury' | 'healed' | 'rested' | 'ended'
  title: string
  text: string
  /** Of what the party has gained by it, each kind once. Such a message goes before all others: nobody shall miss it. Empty for everything else. */
  pictures: readonly ThingPicture[]
  /** It has been read. It is still here for almost a second, time enough to burst or fade. */
  going: boolean
}
/** What happens at this moment. */
export interface MomentNow {
  id: number
  /** "found": somebody has noticed something hidden, "danger": a trap. Both are large. The others are plain words: "warn" is a danger, "said" was called out in a fight, "note" answers what the player has done, "bad" says why something does not work, "slain" that an enemy has fallen, "lost" that one of the party is dying or dead. */
  kind: 'found' | 'danger' | 'warn' | 'said' | 'note' | 'bad' | 'slain' | 'lost'
  /** Who has noticed it, or who calls. May be empty. */
  title: string
  text: string
  /** What there is to see, for a find. May be empty. */
  sub: string
  /** It has been read. It is still here for almost a second, time enough to fade. */
  going: boolean
}
/** A feat, or something that class, species or background bring. `from` says which of them, such as "Ranger, level 2: Combat Style". */
export interface Learned { id: string; name: string; text: string; glyph: string; from: string; /** What it comes to for this hero, if it depends on them: "+2 attacks of opportunity per round, from Dexterity bonus +2". */ comesTo?: string }
export interface Pages {
  /** What one knows of quests. `chosen` is the quest that is read. */
  journal: {
    data: {
      /** Open ones first, and of those the main ones first. */
      quests: readonly Quest[]
      /** What the party has found to read, by place, the newest first. Our journal does not show it any more: it has a page of its own, `library`. */
      notes: readonly FoundNote[]
      /** The ID of the quest the player follows, or null. */
      following: string | null
      /** The map can be opened now. */
      canShow: boolean
    }
    orders: {
      /** The way to this quest shows from now on. Null: to none. */
      follow(quest: string | null): void
      /** Opens the map where it goes on. */
      show(quest: string): void
      /** This note has been read from now on. */
      read(note: string): void
    }
  }
  /** The land from above. <Land> draws it, and moves it with mouse, fingers and controller. */
  map: {
    data: {
      /** The name of the scene. */
      name: string
      floors: readonly string[]
      /** Which of them shows. */
      floor: number
      /** In squares. */
      size: readonly [number, number]
      /** What is on this floor. */
      marks: readonly MapMark[]
      picked: MapMark | null
      /** A place without a name that is picked, if nothing else is. */
      spot: { x: number; y: number } | null
      /** Feet from whoever goes first to what is picked, or null. */
      feet: number | null
      /** What `walk` does at the end of the way: talk to whoever is there, look at what is there, or nothing. */
      then: 'talk' | 'look' | null
      /** There is a waypoint of the player at what is picked, so `pin` takes it away. */
      pinned: boolean
      /** The journal, if there is room for it beside the map. Then it has no page of its own. Null: it has one. Only for a page with `beside: 'journal'`. */
      journal: Pages['journal']['data'] | null
    }
    orders: {
      /** Null: nothing. */
      pick(mark: string | null): void
      /** Picks a place on the land, in squares. */
      point(x: number, y: number): void
      turnTo(floor: number): void
      /** The party goes to what is picked, does what there is to do, and the book closes. */
      walk(): void
      /** Follows the quest or the waypoint that is picked, or no longer. */
      follow(): void
      /** Sets a waypoint at what is picked, and the way there shows. If there is one already, it goes. */
      pin(): void
      /** What the journal beside the map can do. `show` moves the map to where the quest goes on. */
      journal: Pages['journal']['orders']
    }
  }
  /** What the party has found to read: letters, notes, diaries. `chosen` is the ID of the document that is read. */
  library: {
    data: {
      /** The acts of the story in which something was found, the newest first. `id` and `name` are null if the game has no acts: then it is one list. */
      acts: readonly { id: string | null; name: string | null; /** By place, the newest first. */ documents: readonly FoundNote[] }[]
    }
    orders: {
      /** This document has been read from now on. */
      read(document: string): void
    }
  }
  /** The selected hero in numbers. The pages for levels and portraits lie behind it and belong to the program. `chosen` is the ID of a figure. */
  hero: {
    data: {
      hero: Hero
      acting: boolean
      /** Hit points, armor, attack, saves. */
      main: readonly Figure[]
      scores: readonly Figure[]
      skills: readonly Figure[]
      /** The one that is looked at. */
      about: Figure
      /** Null: goes up no levels. */
      progress: LevelProgress | null
      effects: readonly (Effected & { text: string | null })[]
      /** What the hero can do that is no number. */
      abilities: readonly { id: string; name: string; text: string }[]
      leanings: readonly HeroLeaning[]
      /** Numbers of the story that the game shows here. */
      regards: readonly Regard[]
      /** The computer decides what this hero does in a fight. */
      computer: boolean
      /** For companions, who can be given a name: how long it can be. Null for everybody else. */
      naming: { longest: number } | null
      /** "something is still to be chosen" for a companion, whose levels come with those of its master. `openLevels` leads there. Null: nothing, or it is no companion. */
      choosing: string | null
      /** A level waits for its master, and this companion goes up with them. `openLevels` leads there. Null: no level, or it is no companion. */
      goesUpWith: { id: string; name: string } | null
      /** For a companion that goes up with its master: at which level there is something to choose for it the next time, or null if never. Null for everybody else. */
      grows: { next: number | null } | null
      /** Who belongs to this hero. `what`: "Animal Companion 3, animal". */
      companions: readonly { id: string; name: string; what: string }[]
    }
    orders: {
      /** Only a companion can be named. */
      name(name: string): void
      leaveToComputer(on: boolean): void
      openLevels(): void
      /** When this hero reacts by themselves, asks, or lets it be. */
      openReactions(): void
      openPortrait(): void
      /** The same page for a companion of this hero, or for the one it belongs to. */
      show(id: string): void
    }
  }
  /** What the hero wears, and what lies in the bag. What is pointed at is tried on: <Figure> wears it, and the numbers move. */
  /** What the hero has learned that is no number. `chosen` is the id of one of them. */
  feats: {
    data: {
      /** Feats first, then what class, species and background bring. */
      chapters: readonly { title: string; feats: readonly Learned[] }[]
      /** The one that is looked at. */
      about: Learned | null
    }
    orders: Record<string, never>
  }
  /** What the hero can use up on themselves, just like that: potions, and later whatever else needs no aim. */
  potions: {
    data: {
      /** Potions first, then the rest. `deed` is what a press does, `problem` why it cannot be done now. */
      chapters: readonly { title: string; things: readonly Thing[] }[]
      /** The one that is looked at. */
      now: string | null
      about: ThingSheet | null
      /** What it costs in a fight, and who may strike first, as sentences. Empty on the road. */
      costs: readonly string[]
    }
    orders: {
      /** The hero drinks it. On the road the page stays open for the next one. */
      use(id: string): void
    }
  }
  gear: {
    data: {
      /** Where something can be worn, in the order of the game. `both`: the weapon in the other hand needs this one too. `wanted`: what is being dragged could go there. */
      places: readonly { id: string; name: string; glyph: string; side: 'left' | 'right' | 'below'; thing: Thing | null; both: boolean; wanted: boolean; /** What is held here is part of the weapon sets below. */ hand: boolean }[]
      /** The weapon sets of the hero. Null: this game has none, or the hero cannot have any. What a press puts away or takes goes into the one that is held. */
      sets: {
        all: readonly WeaponSet[]
        /** In a fight: whether what has been changed has cost the action. Null: no fight. */
        turn: { spent: boolean; words: string } | null
        /** What going back to the start does, in words. Null: nothing has been changed. */
        reset: string | null
        /** What a thing could take the place of, in words, for a press that is held. Null: nothing. */
        everywhere: string | null
      } | null
      /** A question about the sets, for <Choose>. */
      setsAsk: { title: string; note: string; rows: readonly { id: string; words: string }[] } | null
      bag: readonly Thing[]
      /** On the ground, within reach. */
      near: readonly Thing[]
      /** What is being dragged could go into the bag. */
      bagWanted: boolean
      /** What is being dragged, or null. */
      dragged: string | null
      sifting: Sifting
      /** The most important numbers, and what they would become. */
      numbers: readonly { id: string; name: string; now: string; then: string; change: 'up' | 'down' | null }[]
      /** What is looked at: a thing, or the ID of an empty place. */
      now: string | null
      about: ThingSheet | null
      /** Where that thing is, as a sentence. */
      lies: string | null
      /** What can be done with it. "use" puts it on, takes it off or picks it up. */
      acts: readonly ThingAct[]
      /** What that would cost in a fight, as a sentence. */
      costs: string | null
      /** An empty place that is looked at, and what in the bag would fit. `takes`: things that could go there. */
      empty: { name: string; fits: readonly string[]; takes: readonly string[] } | null
      /** So many are marked. */
      marked: number
      /** What can be done with everything that is marked, or else with what is looked at. Null: nothing. */
      together: { title: string; words: string; acts: readonly ThingAct[] } | null
      /** The player has asked for these. */
      open: boolean
      /** How many of it? */
      asking: { name: string; n: number; most: number } | null
      /** Null: no money and no weight here. */
      purse: { money: string; weight: string; most: string | null } | null
    }
    orders: SiftingOrders & {
      /** Looks at it, or uses it: that depends on how somebody presses. For onPress of an <ItemTile>. */
      press(id: string, how: Press): void
      /** The mouse comes and goes. */
      point(id: string, on: boolean): void
      /** Begins to drag it. Things land on elements with `place`: "bag" or "worn:" and the ID of a place. */
      drag(id: string, from: string, event: PointerEvent): void
      mark(id: string, on?: boolean): void
      unmark(): void
      /** Does one of `acts`, or of `together`. */
      act(id: string): void
      actTogether(id: string): void
      openTogether(on: boolean): void
      /** Changes how many. */
      turn(by: number): void
      settle(yes: boolean): void
      /** Takes a set in hand, counted from 0. */
      takeSet(index: number): void
      nextSet(): void
      /** A press on a place in a set: takes the piece out, or takes the set. */
      pressSet(index: number, place: string, how: Press): void
      /** Back to the sets as they were at first. */
      resetSets(): void
      /** Asks whose place the thing shall take in all sets at once. */
      everywhere(id: string): void
      /** Answers `setsAsk`. Null: never mind. */
      answerSets(id: string | null): void
    }
  }
  /** The bag beside something else: a chest, somebody who has fallen, a merchant. It is no page of the book. */
  goods: {
    data: {
      name: string
      /** With a merchant. Things lie on the counter first then. */
      trades: boolean
      /** What has just become of the things, or null. */
      note: string | null
      /** The merchant, for <Face>. */
      keeper: string | null
      there: readonly Ware[]
      bag: readonly Ware[]
      /** Money in the chest. It is taken like everything else. */
      money: { id: string; words: string; marked: boolean } | null
      /** On a small screen only one side shows. */
      side: 'there' | 'bag'
      sifting: Sifting
      purse: string
      weight: { now: string; most: string | null; tooMuch: boolean }
      /** What is looked at: a thing, or the money. */
      now: string | null
      about: ThingSheet | null
      /** Something can be asked about what is looked at. */
      canAsk: boolean
      /** So many are marked, all on one side. */
      marked: { side: 'there' | 'bag'; count: number }
      canTakeAll: boolean
      /** So many kinds of things are for sale and do not lie on the counter yet. */
      waiting: number
      /** Null: nobody trades here. */
      counter: { get: string; give: string; there: readonly Ware[]; bag: readonly Ware[]; /** Who pays, and how much. */ pays: { you: boolean; words: string }; purse: Sum; empty: boolean; /** Why no hands are shaken, or null. */ problem: string | null } | null
      canUndo: boolean
      asking: { name: string; n: number; least: number; most: number; side: 'there' | 'bag'; /** What so many would cost. */ cost: { each: string; all: string; purse: Sum } | null } | null
      /** The player wants to go while something lies on the counter. */
      leaving: boolean
      /** This was left behind after a fight that one can look back at. */
      canLookBack: boolean
    }
    orders: SiftingOrders & {
      face(side: 'there' | 'bag'): void
      /** At the fight: who has done what, and its best moments. */
      lookBack(): void
      /** Takes it, puts it in, or lays one on the counter. */
      press(id: string): void
      /** This one as well. On the counter: all of it. */
      mark(id: string, on?: boolean): void
      ask(id: string): void
      turn(by: number): void
      settle(yes: boolean): void
      /** So many of it on the counter. */
      lay(id: string, n: number): void
      /** All of it together: what is marked, everything there is, or the handshake. */
      together(): void
      forSale(id: string): void
      /** Everything that is for sale onto the counter. */
      layOut(): void
      undo(): void
      /** One step back: drops the marks, asks about a full counter, or closes. */
      leave(): void
      stay(): void
    }
  }
  /** A conversation. It is no page of the book. `chosen` is the answer that is pointed at; a controller chooses whatever has its id in `data-option`. */
  talk: {
    data: {
      /** Another one as soon as something else can be answered. For the `key` of <Answers>. */
      moment: string
      /** Who is in the picture, for <Face>. `speaks`: the last word was theirs. */
      speaker: { id: string; name: string; speaks: boolean; /** What the game shows about them here. */ regards: readonly Regard[] } | null
      /** What the last answer has done to people, if the game shows it. */
      reactions: readonly Reaction[]
      /** What was said, one entry for each time somebody takes the word. Nobody says an "aside", so it has no name. `good`: how a roll went. */
      turns: readonly { id: number; name: string | null; kind: 'said' | 'mine' | 'roll' | 'aside'; good: boolean | null; lines: readonly { id: number; text: string; /** Nobody says it: the hero does it. */ deed?: true }[] }[]
      /** So many lines were said, for <Reading>. */
      count: number
      /** Something is asked in between, and there are no `answers` until it is settled. */
      question: { text: string; options: readonly { id: string; text: string }[] } | null
      answers: readonly Answer[]
      /** A die rolls, or somebody moves. Nothing can be said now. */
      busy: boolean
      /** The player decides what shall help with a roll, or whether to roll again. It stands in the place of the answers. Null as long as the game has no `help-with-rolls` and no `rerolls`. */
      roll: RollAhead | null
    }
    orders: {
      say(id: string): void
      /** For `question`. */
      answer(id: string): void
      /** Somebody else rolls for this answer. */
      hand(id: string, roller: string): void
      /** For `roll`: one help on or off. */
      help(id: string): void
      /** All that is worth it, or nothing if something is on. */
      helpBest(): void
      /** The die falls. */
      throw(): void
      /** Back to the answers, or the failure stands. */
      back(): void
      /** The first line nobody has read, or null. From now on all of them are read. <Reading> asks for it. */
      unread(): number | null
      /** What Space and A do as long as there is more to read. <Reading> says so. */
      readOn(run: (() => void) | null): void
    }
  }
  /** What the hero can do, above the bar that takes it. The bar itself belongs to the program. `chosen` is the skill that is looked at. */
  skills: {
    data: {
      /** All that have the tags which are on, as they belong together. */
      chapters: readonly { title: string; skills: readonly Skill[] }[]
      /** The tags there are, with how many skills each would leave. Several that are on mean all of them. */
      tags: readonly { tag: string; on: boolean; left: number }[]
      /** Those of what is looked at. */
      words: readonly string[]
      /** What is looked at: in the hand, in the bar or in the list. */
      about: FactSheet | null
      /** A group that is looked at, one that fills itself. */
      group: { name: string; members: readonly string[] } | null
      /** The skill where the light begins. */
      first: string | null
      /** Something is in the hand. */
      carrying: boolean
      /** The light is on the bar, and the page rests. */
      onBar: boolean
      /** The bar is not as it was in the beginning. */
      changed: boolean
      /** Null: casts no spells. */
      defensive: boolean | null
      dead: boolean
    }
    orders: {
      /** Puts a tag on or takes it off. */
      tag(tag: string): void
      clearTags(): void
      /** Takes it in the hand, together with everything that is marked. Lays down what was there. */
      take(key: string): void
      /** Begins to drag it. For onPointerDown. */
      drag(key: string, event: PointerEvent): void
      mark(key: string, on?: boolean): void
      /** The groups as in the beginning, with everything learned since. */
      reset(): void
      done(): void
      castDefensively(on: boolean): void
    }
  }
  /** The slots of the day, and what can go into them. `chosen` is the ID of a spell or a scroll. */
  spells: {
    data: {
      /** Null: the hero prepares nothing, and everything else but `known` is empty. */
      book: { id: string; name: string } | null
      books: readonly { id: string; name: string }[]
      /** They write down what they know. Otherwise the whole list is there. */
      written: boolean
      /** What holds them then: `spellbook`, or whatever the class says, such as `familiar`. */
      holder: string
      /** No spell was cast today: every change counts at once. */
      fresh: boolean
      /** Why nothing can be changed now, or null. */
      problem: string | null
      /** The highest level first, here and in `levels`. `ready`: can be cast today, or if it is empty, filled today. `more`: it belongs to the spell in the slot before it. `only`: it is empty, and kept for these spells, such as "Evocation". */
      slots: readonly { level: number; slots: readonly { spell: Pick<Spell, 'id' | 'name' | keyof SkillSign> | null; ready: boolean; more: boolean; only: string | null }[] }[]
      levels: readonly { level: number; spells: readonly Spell[] }[]
      /** Scrolls that can be copied into the book. */
      scrolls: readonly ({ id: string; name: string; level: number } & SkillSign)[]
      /** Names of spells that are not in the book yet. */
      missing: readonly string[]
      /** Names of the cantrips: nobody prepares them, they are always there. */
      always: readonly string[]
      /** Those who prepare nothing: what they know, the highest level first, and how many spells of a level are left today, out of how many. Empty for those who prepare, and for those who cast nothing. */
      known: readonly { id: string; name: string; levels: readonly { level: number; left: number; of: number; spells: readonly Pick<Spell, 'id' | 'name' | keyof SkillSign>[] }[]; always: readonly string[] }[]
      /** What is looked at: `chosen`, or the first one. */
      now: string | null
      about: FactSheet | null
      /** What can be made out of the spell that is looked at, such as a scroll, and the price in words. `because`: why not now, or null. */
      makes: readonly { id: string; name: string; price: string; because: string | null }[]
      canUndo: boolean
      /** What came of the last press. `key` tells two of the same apart. */
      said: { text: string; key: number } | null
      /** Everybody in the party who prepares spells, by name. */
      people: readonly string[]
      /** Null: the window with the lists is closed. */
      plans: readonly SpellPlan[] | null
      /** This list gets another name. */
      naming: { plan: number; name: string; longest: number } | null
    }
    orders: {
      openBook(id: string): void
      /** One more of a spell; a scroll into the book. */
      press(id: string): void
      more(spell: string): void
      /** `level`: out of a slot of this level. */
      less(spell: string, level?: number): void
      /** Makes one of `makes`. */
      make(id: string): void
      undo(): void
      openPlans(on: boolean): void
      /** Lays out the spells of everybody. */
      take(plan: number): void
      /** Remembers what lies in the slots now: in the place of a list, or as a new one. */
      keep(plan?: number): void
      /** Asks for another name. */
      name(plan: number): void
      /** Null: as before. */
      rename(name: string | null): void
      remove(plan: number): void
    }
  }
  /** How the others follow whoever goes first. */
  formation: {
    data: {
      /** `own`: the player has made it, and can delete it. */
      shapes: readonly { id: string; name: string; on: boolean; own: boolean }[]
      /** Who stands where in the shape that is on, whoever leads first. In squares from the leader: `back` behind them, `side` to the right. */
      people: readonly { id: string; name: string; leads: boolean; /** On their own now: they follow nobody. */ alone: boolean; back: number; side: number }[]
      /** So far back, and so far to each side, somebody can be put. */
      reach: { back: number; side: number }
      /** So many shapes of their own the player can still make. */
      room: number
    }
    orders: {
      walkAs(shape: string): void
      /** Another place for somebody, in whole squares from whoever goes first. Whoever stands there changes places with them. A shape of the game stays as it is: a copy becomes the player's own, and is on. */
      put(who: string, back: number, side: number): void
      /** A copy of the shape that is on, as one of the player's own. */
      copy(): void
      /** Deletes one of the player's own. */
      drop(shape: string): void
      /** Everything about this hero, one step deeper. */
      show(who: string): void
    }
  }
  /** What the party casts on itself, planned once. `chosen` is "<spell> <hero>", "<spell> *" for what reaches all, or "nights". */
  preparations: {
    data: {
      /** Those along, in the order of the columns. `from` and `to`: armor class without and with the part the light is in. */
      people: readonly { id: string; name: string; from: number; to: number }[]
      parts: readonly { id: string; name: string; rows: readonly PrepRow[]; /** So many spells or abilities it takes, and the same in words: "10 spells". */ casts: number; counted: string; /** So many lines lack one. */ short: number; /** For so many fights a day it is enough, or null. */ fights: string | null }[]
      /** The part the light is in. */
      part: string
      /** The part "always": what costs nothing and is kept up by itself. `on`: all of it for everybody. Null: there is nothing of that kind. */
      always: { on: boolean } | null
      /** The player has the plan. Without it the page is only about "always". */
      planned: boolean
      /** The part for the day is done by itself after a night. Null: this game does not do that. */
      nights: boolean | null
      /** What is looked at: `chosen`, or the first cell. */
      now: string | null
      about: PrepAbout | null
      /** This is just what "Suggest" would make of it. */
      suggested: boolean
      canUndo: boolean
      said: { text: string; key: number } | null
    }
    orders: {
      /** For this hero, or no longer. */
      toggle(spell: string, who: string): void
      /** For everybody it helps, or for nobody. */
      toggleAll(spell: string): void
      turnCaster(spell: string, by: 1 | -1): void
      /** Into another part. */
      turnPart(spell: string, by: 1 | -1): void
      /** All little blessings for everybody, or none at all. */
      toggleKept(): void
      setNights(on: boolean): void
      suggest(): void
      undo(): void
      /** Does what is missing of this part and those before it, and closes the book. */
      prepare(part: string): void
    }
  }
  /** The small card that gets the party ready. The time stands still behind it. `chosen` is the ID of a part. */
  ready: {
    data: {
      parts: readonly { id: string; name: string; /** How it stands with it. */ words: string; whole: boolean; casts: number; /** "10 spells" */ counted: string; /** "4 rounds", or null: it takes no time. */ takes: string | null }[]
      /** The ID of the part that is looked at. */
      now: string
      /** Armor class now and afterwards. */
      people: readonly { id: string; name: string; from: number; to: number }[]
      /** Who will cast what. */
      casters: readonly { id: string; name: string; spells: readonly ({ id: string; name: string; count: number } & SkillSign)[] }[]
      missing: readonly PrepMissing[]
      canTakeBack: boolean
    }
    orders: {
      prepare(part: string): void
      /** To the plan. */
      plan(): void
      takeBack(): void
      close(): void
    }
  }
  /** Whom the party has met. */
  bestiary: {
    data: {
      /** As the player has them sorted. One creature may stand in several groups. */
      groups: readonly { title: string; beasts: readonly { id: string; name: string; beaten: number; /** The strongest first. */ versions: readonly Beast[] }[] }[]
      /** What is read, or null: nobody fits. `key` is that of the version. */
      now: { id: string; key: string } | null
      /** The key of the one that stays beside it, or null. */
      beside: string | null
      /** The same, to be shown. Null as well if it is the one that is read. */
      other: Beast | null
      /** How many the party has met at all. */
      met: number
      /** How they are sorted. `direction`: "A to Z" */
      group: string
      order: string
      direction: string
      show: string
    }
    orders: {
      choose(id: string): void
      /** Another version of the same creature. 1: the next weaker one. */
      version(key: string): void
      turnVersion(by: 1 | -1): void
      turnGroup(by: 1 | -1): void
      turnOrder(by: 1 | -1): void
      turnShow(by: 1 | -1): void
      /** Puts this version beside, or away again. */
      pin(key: string): void
      /** The player has read it: it is no longer new. */
      read(key: string): void
    }
  }
  /** Whether the heroes react by themselves, ask, or let it be. It lies behind the page of the hero. `chosen` is the reaction that is looked at. */
  reactions: {
    data: {
      /** The ID of the hero, or null: everybody. */
      who: string | null
      name: string
      reactions: readonly ReactionRow[]
      /** What is looked at, or null: there is none. */
      now: ReactionRow | null
    }
    orders: {
      /** Turns to a hero, or with null to everybody. */
      about(who: string | null): void
      /** The next one of these. */
      turnWho(by: 1 | -1): void
      set(reaction: string, mode: 'never' | 'ask' | 'always'): void
      turnMode(reaction: string, by: 1 | -1): void
      turnLimit(reaction: string, by: 1 | -1): void
      /** Like everybody again. */
      reset(reaction: string): void
    }
  }
  /** The levels of difficulty: before a new game begins, or in the middle of one. Nobody plays yet in the first case, so `party` is empty then. */
  difficulty: {
    data: {
      /** A game is running already: then it is changed, not begun. */
      running: boolean
      /** From the easiest to the hardest, the player's own at the end. */
      levels: readonly LevelOnPage[]
      /** What the author says about the one that is looked at. May be empty. */
      text: string
      /** What is different from the game as it was written, in one sentence. */
      summary: string
      /** The game is played with this one right now. */
      current: boolean
      /** Why it cannot be taken now, or null. */
      problem: string | null
      /** For the player's own: the name of the level it began with. */
      from: string | null
      /** The names of the settings with bigger numbers. */
      bigger: readonly string[]
      groups: readonly { name: string; rows: readonly LevelLine[] }[]
      /** What an enemy makes of it, or null: there is nobody to show it with. */
      example: LevelExample | null
    }
    orders: {
      /** Looks at a level. Nothing is taken yet. */
      look(level: string): void
      /** One option harder or easier. That makes it the player's own level. */
      turn(setting: string, by: 1 | -1): void
      /** Puts one line back to the level it began with, or all of them. */
      undo(setting: string): void
      undoAll(): void
      /** Begins with this level, or goes on with it. */
      take(): void
      leave(): void
    }
  }
  /** The quality of the picture. It also opens while nobody plays, so `party` may be empty. */
  quality: {
    data: {
      /** The automatic one, then from the dearest to the cheapest, the player's own at the end. */
      qualities: readonly { id: string; name: string; /** "In use", what it is for, or empty. */ note: string; on: boolean; own: boolean }[]
      /** About the one that is looked at. Empty for the player's own. */
      text: string
      /** The picture is drawn with this one. */
      current: boolean
      /** For the player's own: the name of the level it began with. */
      from: string | null
      /** The last group counts at every level: turning its lines makes no quality of one's own. */
      groups: readonly { name: string; rows: readonly QualityLine[] }[]
      /** What comes of it right now, or null: nothing is drawn. `pace`: pictures a second, null right after a change. `effort`: milliseconds of the program for each. */
      now: { pace: number | null; pixels: string; effort: number; backend: string } | null
    }
    orders: {
      /** Looks at one. The picture stays as it is. */
      look(quality: string): void
      /** One option cheaper or dearer. It counts at once, and makes it the player's own. */
      turn(line: string, by: 1 | -1): void
      /** Puts one line back to the level it began with, or all of them. */
      undo(line: string): void
      undoAll(): void
      /** Draws with the one that is looked at. The page stays open. */
      take(): void
      leave(): void
    }
  }
  /** What people think of the player and of each other, as far as the game shows it. */
  companions: {
    data: {
      /** The main character. */
      you: { id: string; name: string }
      /** Which numbers there are about people, such as "Liking". */
      values: readonly { id: string; name: string }[]
      /** Numbers that belong to the whole party, such as what a town thinks of it. */
      shared: readonly Regard[]
      /** Those who travel along first, then whoever the player has moved last. */
      people: readonly Acquaintance[]
    }
    orders: Record<string, never>
  }
  /** Who comes along, and the night. */
  camp: {
    data: {
      /** Those along first. `because`: why they cannot change places, or null. */
      people: readonly (Hero & { because: string | null })[]
      /**
       * Who has something to say, one entry for each person, the most urgent first. `key`: for the order `talk`. `near`: false if they
       * wait somewhere else and the player cannot talk to them now. `plays`: they speak up by themselves at the next rest, before the sleep or after it. Null: they wait.
       */
      wanting: readonly { key: string; id: string; name: string; near: boolean; plays: 'evening' | 'morning' | null }[]
      /** Why nobody can change places here and now, or null. */
      noSwap: string | null
      /** Why nobody can sleep here and now, or null. */
      noRest: string | null
      /** What a night would bring, for everybody who comes along and gets something from it. Empty while nobody can sleep. */
      tonight: readonly { id: string; name: string; words: string }[]
      /** What the game makes everybody eat in a night: its name, how many are left, who gets one, and what the night would do for them. Null: nobody has to eat in this game. No people while nobody can sleep. */
      rations: { name: string; have: number; people: readonly { id: string; name: string; eats: boolean; words: string }[] } | null
      /**
       * What this place does to a night. `camp`: the name of the camp they are at, or null. `risk`: how likely somebody comes, 0 to 1; null: in this
       * game nobody ever does. `supplies`: there is food for everybody, "always" or for so many more nights, and `rations` is null meanwhile. `boon`: what a whole night here gives everybody.
       */
      place: { camp: string | null; risk: number | null; supplies: 'always' | number | null; boon: { name: string; text: string; hours: number } | null }
      /** There is a camp to go to. */
      canVisit: boolean
      /** The party is in the camp and can go back. */
      visiting: boolean
    }
    orders: {
      /** Brings somebody along, or sends them home. */
      swap(id: string): void
      rest(): void
      /** Gives somebody of `rations` one, or lets them go without. If none is left, somebody else gives theirs. */
      feed(id: string): void
      /** Closes the book and listens to somebody of `wanting`. */
      talk(key: string): void
      /** To the camp, or back from it. */
      visit(on: boolean): void
    }
  }
  /** Always on the screen: the faces of the party. */
  party: {
    data: {
      people: readonly PartyFace[]
      fight: boolean
    }
    orders: {
      /** Selects them. Looks at them if they are selected, and aims at them while something is being aimed. */
      press(id: string): void
      /** Their page in the book. */
      open(id: string): void
      /** On the road: they go on their own, or back to the others. */
      part(id: string): void
    }
  }
  /** Always on the screen in a fight: who comes next. */
  turns: {
    data: {
      round: number
      /** The round before the first one, for those who knew of the fight. */
      surprise: boolean
      /** Why there is a fight and who is surprised, while the first round lasts. Null: later, or if the game does not say. */
      why: { title: string; line: string } | null
      /** Those in one block can act in any order they like. */
      blocks: readonly (readonly TurnFace[])[]
    }
    orders: {
      /** Aims at them, or shows who they are. */
      press(id: string): void
      /** The mouse is on them, or on nobody: the picture shows whom it is about. */
      point(id: string | null): void
      /** Everything the party knows about them. */
      look(id: string): void
    }
  }
  /** The score, in the place of the order of turns: a turn that is written down before it is played. */
  score: {
    data: {
      /** Everybody who has a line, in the order of their turns. `writes`: orders are written for them now. */
      voices: readonly { id: string; name: string; writes: boolean }[]
      notes: readonly ScoreNote[]
      ropes: readonly ScoreRope[]
      /** Where a new turn begins, in front of a beat. `round` is null if it is still the same one. `idle`: names of those who end their turn before it without a deed. */
      lines: readonly { beat: number; round: number | null; idle: readonly string[] }[]
      /** The round in which the paper begins. */
      round: number
      /** Orders are written behind the last line. */
      later: boolean
      /** One can go on writing there, because no enemy acts before it. Null: not possible, or it is open already. */
      next: { who: string; name: string; round: number | null } | null
      /** So many beats are written. */
      beats: number
      /** How often everything that is left works, in percent. Null: nothing is left to chance. */
      chance: number | null
      playing: boolean
      /** The last order is still being tried out. The page follows in a moment. */
      trying: boolean
      /** The note that is looked at, or null. */
      picked: number | null
      /** The note that was written last. */
      fresh: number | null
      /** What the program has to say about the last order. */
      message: string | null
      /** Who could help with the note that is picked. Null: nobody has asked. */
      offers: readonly ScoreOffer[] | null
      /** A rope has broken, and somebody has to decide. */
      broken: string | null
      /** What happens when a rope breaks. */
      onBreak: 'ask' | 'play' | 'change'
      /** After everything is played, whoever took part ends their turn. */
      endTurns: boolean
      /** Heroes with enemies between their turns could wait for the last of them, `at`, and act together. All by name: `waits`, `first` acts before that, `late` has acted already. What is written is taken off for it. Null: it can't be done now. */
      gather: { at: string; waits: readonly string[]; first: readonly string[]; late: readonly string[] } | null
      /** Why nobody can gather now. Null: they can, or there is only one hero. */
      apart: string | null
      /** Somebody has asked for it, and has to say yes or no. */
      meeting: boolean
    }
    orders: {
      pick(note: number | null): void
      /** Not across a line. */
      move(note: number, beat: number): void
      remove(note: number): void
      /** Asks who could help with this note. */
      ask(note: number): void
      /** Takes one of the offers, by its place in the list. It is written in front of the note. */
      accept(offer: number): void
      /** Puts the offers away. */
      forget(): void
      /** Orders are written for this hero from now on. Once more: for their next turn, if they have one. */
      turnTo(who: string): void
      /** Goes on writing behind the next line. */
      goOn(): void
      /** Also: goes on although a rope has broken. */
      play(): void
      /** Changes the rest, after a rope has broken. */
      change(): void
      /** Asks whether to gather, or puts the question away. If it can't be done, `message` says why. */
      meet(asks: boolean): void
      /** Everybody who can waits. The sheet closes, and opens again when they are together. */
      gather(): void
      /** From now on: ask, play on, or change the rest. The player's choice is kept. */
      setOnBreak(to: 'ask' | 'play' | 'change'): void
      /** From now on: whoever took part ends their turn after the score, or not. The player's choice is kept. */
      setEndTurns(to: boolean): void
      close(): void
    }
  }
  /** Everything that has happened, with every roll and what it is made of. Beside the fight, and on the road. */
  log: {
    data: {
      /** The oldest first. The same line is always the same object, so memo() spares a lot of work. */
      lines: readonly LogEntry[]
    }
    orders: { close(): void }
  }
  /** After a fight, beside the hero who stands there: who has done what. The film of the best moments belongs to the program. */
  replay: {
    data: {
      /** "Victory", or what the game says instead. */
      title: string
      /** "Wick fell in round 4 of 6." */
      sub: string
      tab: 'records' | 'everybody'
      /** Who stands there. */
      hero: string | null
      party: readonly { id: string; name: string }[]
      /** Everybody of the party holds at least one. `watch`: the deed behind it can be seen again. */
      records: readonly { id: string; /** What it is for: "dealt", "taken", "crits", "felled", "healed", "openings", "way", "unhurt", "hits". */ kind: string; name: string; who: string; whose: string; value: string; note: string; watch: boolean }[]
      /** Those of the party first. */
      everybody: readonly { id: string; name: string; ours: boolean; dealt: number; taken: number; healed: number; attacks: number; hits: number; crits: number; felled: number }[]
      /** What was left behind, or null: nothing. `more`: so many kinds do not stand here. */
      loot: { things: readonly { id: string; name: string; count: number; quest: boolean; picture: ThingPicture }[]; money: string | null; more: number; /** All of it can be taken with one press. */ takes: boolean } | null
    }
    orders: {
      /** Plays the deed behind a record. */
      watch(record: string): void
      look(hero: string): void
      turn(tab: 'records' | 'everybody'): void
      /** The best moments again. */
      film(): void
      /** Every deed, from the beginning. */
      whole(): void
      /** Takes what lies there, and the game goes on. */
      take(): void
      /** The game goes on. What lies there is shown as after every fight. */
      leave(): void
    }
  }
  /** Large words across the picture: a fight begins, it is won, or a show has something to say. */
  banner: {
    data: {
      /** Null: nothing now. Another `id` is another one, even with the same words. */
      banner: { id: number; kind: 'begin' | 'won' | 'fled' | 'parted' | 'show' | /** One of the party goes down. */ 'fell' | /** A boss does. */ 'boss'; title: string; /** Small, below it. May be empty. */ sub: string; /** Who is surprised, at the beginning of a fight. May be missing. */ line?: string; /** How long it stays. */ seconds: number; /** It stays until the player goes on or the first one acts, however long that is. */ stays?: boolean } | null
    }
    orders: { /** Away with it before its time. Does nothing for one that `stays`. */ dismiss(id: number): void }
  }
  /** The way into sleep and out of it: what goes by in the dark. The program makes it dark and light again around it. */
  dream: {
    data: {
      /** Null: nobody sleeps. `closing`: it gets dark. `dreaming`: it is dark, for so many `seconds`, unless somebody skips it. `opening`: it gets light. Another `id` is another night. */
      dream: { id: number; phase: 'closing' | 'dreaming' | 'opening'; seconds: number; /** Three of them, such as "#7a4fd0". */ colors: readonly string[] } | null
    }
    orders: { skip(): void }
  }
  /** What happens at this moment, where the player looks. At most one find and two plain words. The program knows how long they stay. A mouse on them does not hold them: it often rests there. */
  moment: {
    data: { moments: readonly MomentNow[] }
    orders: {
      /** Lets one go before its time. */
      dismiss(id: number): void
    }
  }
  /** What has just happened. The program knows how long it takes to read a message. */
  news: {
    data: {
      /** The oldest first. What the party has gained goes first. At most three things that have happened and one that was gained, only one in a small window (more wait for their turn). */
      messages: readonly Notice[]
    }
    orders: {
      /** Lets one go before its time. */
      dismiss(id: number): void
      /** As long as somebody reads, nothing goes. */
      hold(on: boolean): void
    }
  }
  /** Always on the screen while the party walks around: the quest the player follows, or the most important one. */
  quest: {
    data: { quest: { id: string; name: string; main: boolean; /** What is to be done next, or null. */ next: string | null } | null; /** The player has chosen it. */ followed: boolean }
    orders: {
      /** The journal, at this quest. */
      open(): void
      /** How far it is, and in which direction on the screen: 0 is up, in radians. It changes with every step, so ask in `every`. Null: nobody knows. */
      way(): { feet: number; angle: number } | null
    }
  }
  /** Always on the screen on the road, unless the player has turned it off: the land around the party. <LandAround> draws it. */
  minimap: {
    data: { /** Of the scene. */ name: string; /** It turns with the view. Otherwise north is up. */ turns: boolean }
    orders: {
      /** The large map. */
      open(): void
      /** From one way to the other. It is kept for this player. */
      turn(): void
      /** All in radians, clockwise from the top of the small map: where north is (`turn`), which way whoever goes first faces, and which way the quest goes on. They change with every step, so ask in `every`. `way` is null if nobody knows, or if they are there. */
      bearings(): { turn: number; facing: number; way: number | null }
    }
  }
  /** Which kinds of ground the party has met. It is there as soon as they have met one. */
  grounds: {
    data: {
      grounds: readonly GroundEntry[]
      /** The ID of the one that is read. `choose` of the part reads another one. */
      now: string | null
    }
    orders: Readonly<Record<string, never>>
  }
  /** Always on the screen: the action bar of whoever is selected. */
  bar: {
    data: {
      hero: Hero
      fight: boolean
      /** They can act now. */
      mine: boolean
      /** Somebody else has the turn. The places then show the beginning of their next one, so draw them as something that cannot be pressed now. False while their own deed is still seen. */
      waits: boolean
      /** They lie on the ground. `places` holds what can be done from there, with standing up in the first one, and `own` and `pages` are empty until they are on their feet. */
      ground: boolean
      /** Twelve places, the same for everybody. Null: there is nothing in it. */
      places: readonly (BarPart | null)[]
      /** Twelve more above them: the open page of what the player has laid out. */
      own: readonly (BarPart | null)[]
      /** The pages of that row, and which one is open. `mark`: when it comes up by itself. */
      pages: readonly { name: string; open: boolean; mark: 'fight' | 'road' | null }[]
      /** What is switched on. */
      on: readonly BarThing[]
      /** What is being aimed, and whether it can be done already. */
      /** What is left of a full attack that has begun, whether anybody is in reach for it, and whether the end of the turn waits for a second yes. */
      attacks: { left: number; reach: boolean; asks: boolean } | null
      /** In a fight: a walk waits for a second press. `why`: all reasons, such as "Wolf may strike first". `danger`: something bad may come of it. `again`: what to do for a yes with a mouse or a finger, such as "Click again". `press`: the same on a controller. `deed`: what happens then, such as "to move". */
      asks: { why: string; danger: boolean; again: string; press: 'a' | 'y'; deed: string } | null
      aiming: { words: string; ready: boolean; /** What the button does then, such as "Do it". */ finish?: string; /** What presses it on a controller. With "a" the light is on it; with "y" A goes to whoever is pointed at, so it must not look chosen. Left out: "a". */ press?: 'a' | 'y'; /** For whom it is on already, such as "On for Ann and Ben". */ note?: string } | null
      /** What is left of the turn. Null: it is not theirs. */
      actions: readonly TurnAction[] | null
      /** Who acts instead, in words. Null: they do, or there is no fight. */
      turn: string | null
      plight: PersonPlight | null
      /** The computer plays them. */
      computer: boolean
      /** The weapon sets, once there is more than one to choose from. `pictures`: what is in the hands. */
      sets: readonly { name: string; held: boolean; words: string; pictures: readonly ThingPicture[]; note: string; problem: string | null }[] | null
    }
    orders: {
      /** What a press on the place does: uses it, opens the group, aims. */
      press(id: string): void
      /** Its page in the book. */
      explain(id: string): void
      /** The page where the bar is changed. */
      change(): void
      /** Opens a page of the upper row, counted from 0. */
      openPage(index: number): void
      /** Does what is being aimed. */
      confirm(): void
      /** Aims at nothing. */
      cancel(): void
      /** Takes a weapon set in hand, counted from 0. */
      takeSet(index: number): void
    }
  }
}
/** A kind of ground: water, fire, a web. */
export interface GroundEntry {
  id: string; name: string; text: string
  glyph: string
  /** Its color, and that of the sign over it if it has one, as a blessed one may have. */
  color: string | null; sign: string | null
  /** "Lasts": "3 rounds" */
  facts: readonly { name: string; words: string }[]
  /** What happens when something touches it. `to`: what it becomes, if the party has met that as well. */
  changes: readonly { by: string; words: string; to: string | null }[]
  /** What it can come from. */
  from: readonly { id: string; name: string; by: string }[]
}
type Unlisted = { data: Readonly<Record<string, never>>; orders: Readonly<Record<string, never>> }
export type PageOf<Id extends string> = Id extends keyof Pages ? Pages[Id] : Unlisted
