import type { CountedPart } from './bonus.ts'
import type { ControlKind } from './control.ts'
import type { ExperienceReason } from './experience.ts'
import type { Faces } from './faces.ts'
import type { DamageWork } from './moments.ts'
import type { Ability, Json } from './schema.ts'
import type { Point } from './state.ts'

/** falls, climbs: in and out of a pit. slips: back down from its wall. lifted: the pit has closed under them. jumps: away from one that opens. */
export type MoveKind = 'move' | 'step' | 'charge' | 'withdraw' | 'pushed' | 'placed' | 'falls' | 'climbs' | 'slips' | 'lifted' | 'jumps'
/** What dice other than a d20 are thrown for. */
export type RollUse = 'damage' | 'healing' | 'ability-damage' | 'duration' | 'chance' | 'other'
/** The second roll after a hit that may be critical. */
export interface Confirmation { natural: number; bonus: number; total: number; parts: CountedPart[] }

/** A d20 that is kept and compared with that of somebody else. */
export interface KeptRoll { natural: number; bonus: number; total: number; parts: CountedPart[] }

/** What makes a target hard to hit: how many percent of the blows that would land are lost, and why. */
export interface Veil {
  chance: number
  /** "blind": the attacker cannot see. "unseen": the target is invisible. "dark" and "dim": the light it stands in. Otherwise the id of the feature that hides it. */
  why: 'blind' | 'unseen' | 'dark' | 'dim' | (string & {})
}

/**
 * Everything that happens, in order. Log, animation and sound are all derived from these.
 * In a `check`, the field `check` is a word such as "trip" or the id of a skill.
 */
export type EventBody =
  | { type: 'roll'; roller: string; purpose: string; die: string; results: number[]; bonus: number; total: number; parts?: CountedPart[]; note?: string
      /** What it is thrown for. */
      use: RollUse
      /** Which ability it takes from. */
      ability?: Ability }
  | { type: 'attack'; attacker: string; target: string; weapon: string; label: string; ranged: boolean; touch: boolean; opportunity: boolean
      /** The blow at the end of a charge. */
      charge?: true
      natural: number; bonus: number; total: number; ac: number; outcome: 'hit' | 'critical' | 'miss' | 'concealed' | 'negated'
      confirm: Confirmation | null; parts: CountedPart[]; acParts: CountedPart[]
      /** It would have hit, but the target is hard to see: a d100 has to show more than `chance`. */
      veil?: Veil & { rolled: number }
      /** What every face of the die would have meant. */
      faces: Faces
      /** What the weapon does if it hits, such as "2d6". Nobody has rolled it when it misses. */
      dice?: string }
  | { type: 'damage'; target: string; source: string; amount: number; taken: number; hp: number; parts: { label: string; type: string; rolled: number; taken: number; note?: string; work?: DamageWork; plus?: CountedPart[] }[]; critical: boolean
      /** The difficulty has changed it: `from` is what the rulebook says. */
      eased?: { from: number; to: number } }
  | { type: 'heal'; target: string; source: string; amount: number; hp: number }
  | { type: 'ability-damage'; target: string; source: string; ability: string; amount: number }
  | { type: 'save'; saver: string; source: string; save: string; natural: number; bonus: number; total: number; dc: number; success: boolean; against: string; parts: CountedPart[]; faces: Faces
      /** What they save against is on them already, and a success ends it. */
      ends?: boolean }
  | { type: 'check'; actor: string; target?: string; check: string; natural: number; bonus: number; total: number; dc: number; success: boolean; parts: CountedPart[]; faces: Faces }
  | { type: 'found'; who: string; secret: string; name: string; at: Point
      /** The roll behind it; null if it was simply shown. */
      check: { skill: string; natural: number; bonus: number; total: number; dc: number; parts: CountedPart[] } | null
      /** Who has rolled for it at the same time, against the same number. */
      others?: { who: string; natural: number; bonus: number; total: number; success: boolean; parts: CountedPart[] }[] }
  /** A roll in passing that failed. It never says what there was to see, nor how hard it was. */
  | { type: 'noticed-nothing'; who: string; skill: string; natural: number; bonus: number; total: number; parts: CountedPart[] }
  /** Somebody on tiptoe against somebody who could notice them. Both dice are kept for a while. `thrown`: which of them are new; none if they have only come closer. */
  | { type: 'crept'; who: string; by: string; feet: number; stealth: KeptRoll; perception: KeptRoll
      /** What the distance takes from Perception. */
      far: number
      thrown: ('stealth' | 'perception')[]; outcome: 'unnoticed' | 'suspicious' | 'aware'
      /** Whether the party can see whoever listens there. */
      seen: boolean }
  /** What the party knows of a sort of creature, before and now. Without rolls: somebody has told them. */
  | { type: 'lore'; about: string; name: string; before: number; level: number; rolls: { who: string; skill: string; natural: number; bonus: number; total: number; dc: number; level: number; parts: CountedPart[] }[] }
  | { type: 'searched'; who: string; found: string[] }
  | { type: 'applied'; target: string; source: string; feature: string; instance: string }
  | { type: 'removed'; target: string; feature: string; reason: string }
  | { type: 'immune'; target: string; to: string }
  | { type: 'resisted'; target: string; caster: string; spell: string; total: number; resistance: number }
  | { type: 'dropped'; who: string; by: string }
  | { type: 'died'; who: string; by: string }
  | { type: 'moved'; who: string; from: Point; to: Point; kind: MoveKind }
  | { type: 'cast'; caster: string; spell: string; /** What its energy was turned into. */ energy?: string; at: Point | null; targets: string[]; squares: string[] }
  | { type: 'used'; actor: string; action: string; targets: string[]; squares: string[] }
  /** Somebody has used a thing. */
  | { type: 'operated'; who: string; thing: string; name: string; from: string; to: string }
  /** A blow against a thing. */
  | { type: 'smashed'; who: string; thing: string; name: string; label: string; ranged: boolean; natural: number; bonus: number; total: number; ac: number; hit: boolean; amount: number; left: number; broken: boolean; parts: CountedPart[]; faces: Faces
      /** What the weapon does if it hits. */
      dice?: string
      /** How the damage came to be, before the hardness of the thing. */
      work?: DamageWork }
  | { type: 'broken'; thing: string; name: string; from: string; by: string }
  /** Work that takes rounds: `left` of them are still to go. Lost: something has broken it, or it was let go of. */
  | { type: 'work'; who: string; action: string | null; thing: string | null; left: number; of: number; squares: string[]; change: 'begun' | 'goes-on' | 'done' | 'lost' }
  | { type: 'zone'; zone: string; name: string; squares: string[]; gone?: boolean }
  /** A trap has gone off, was disarmed, or is ready again. `who`: because of whom, or null. */
  | { type: 'trap'; zone: string; name: string; change: 'armed' | 'disarmed' | 'sprung'; who: string | null; squares: string[] }
  | { type: 'trap-attack'; zone: string; name: string; target: string; natural: number; bonus: number; total: number; ac: number; acParts: CountedPart[]; outcome: 'hit' | 'critical' | 'miss'; confirm: Confirmation | null }
  | { type: 'spent'; who: string; resource: string; left: number }
  | { type: 'item'; item: string; creature: string | null; change: 'equipped' | 'unequipped' | 'dropped' | 'picked-up' | 'used' | 'used-up' | 'silent'
      /** For things with charges: how many there are now. */
      left?: number
      /** What it was called, for things that are gone afterwards. */
      name?: string }
  | { type: 'joined'; who: string; by: string; at: Point | null }
  /** A companion that had died is with its master again. */
  | { type: 'returned'; who: string; to: string }
  | { type: 'left'; who: string; how?: 'escaped' | 'spared' | 'let-go' }
  /** A hero is lost for good and turns on the party. `main`: the first one of the party, to whom nothing happens by itself. */
  | { type: 'lost'; who: string; by: string; main: boolean }
  /** Somebody asks to be spared, for themselves and for these others. */
  | { type: 'begs'; who: string; for: string[]; to: string; granted: boolean }
  | { type: 'truce'; sides: [string, string]; change: 'made' | 'ending' | 'over' | 'broken'; by: string | null }
  | { type: 'initiative'; order: { creature: string; initiative: number }[]
      /** Who rolled what. Whoever acts together with others has rolled once for all. */
      rolls: { who: string; natural: number; bonus: number; total: number; parts: CountedPart[] }[] }
  | { type: 'round'; round: number; surprise: boolean }
  | { type: 'turn'; who: string; again?: boolean }
  /** At the start of a turn: they are not their own master in it. What they do, because of what, and through whom. */
  | { type: 'not-free'; who: string; kind: ControlKind; feature: string; by: string }
  | { type: 'combat-ended'; winner: string; outcome: 'victory' | 'fled' | 'parted' }
  /** Somebody has prepared their spells anew. `waits`: how many slots give nothing before the next night. */
  | { type: 'prepared'; who: string; book: string; waits: number }
  /** A spell from a scroll stands in a spellbook now. */
  | { type: 'copied'; who: string; book: string; spell: string; /** What holds the spells, if it is no book. */ into?: string }
  /** Somebody has made a thing out of a spell. `paid`: in copper pieces. */
  | { type: 'made'; who: string; item: string; base: string; name: string; spell: string; paid: number }
  | { type: 'rested'; who: string[]; /** If it was not eight. 0: a blessing. */ hours?: number }
  /** `reached`: with this, a new level is there for the taking. */
  | { type: 'experience'; who: string; amount: number; total: number; reason: ExperienceReason | 'joining'; about: string | null; reached: number | null }
  | { type: 'level'; who: string; level: number; into: string }
  | { type: 'leaning'; who: string; source: string; leaning: string; by: number; value: number; entered: string[]; left: string[]
      /** Only if it is another one now. */
      alignment: string | null }
  /** Somebody does something outside of their turn. */
  | { type: 'reacted'; who: string; reaction: string; name: string; cost: string }
  /** `spell`: null if it was never recognised by whoever countered it. */
  | { type: 'countered'; caster: string; by: string; spell: string | null; with: string }
  | { type: 'note'; who: string; feature: string; text: string; data: Record<string, Json> }

export type GameEvent = EventBody & { seq: number }
export type EventOf<T extends EventBody['type']> = Extract<EventBody, { type: T }>
