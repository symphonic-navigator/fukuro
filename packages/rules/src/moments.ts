// Every point in the flow of the rules where a feature can step in.
// The keys listed in `roles` hold creature ids. A listener says with `as` which role its bearer plays.
import type { DamageType, Cost, Choice, Casting } from './schema.ts'
import type { CountedPart } from './bonus.ts'
import type { AttackSlot, Point } from './state.ts'
import type { ExperienceReason } from './experience.ts'

export interface DamagePart {
  amount: number
  type: DamageType
  /** Further types of the same damage, such as piercing and slashing for a bite. */
  alsoTypes?: DamageType[]
  label: string
  /** Sneak attack and its kind: not multiplied, and some creatures are immune. */
  precision?: boolean
  /** On a critical hit: this much of the amount is what the critical hit adds, 0 to 1. */
  extra?: number
  /** How the amount came to be, for the log. */
  work?: DamageWork
  /** What was added to the amount after the roll, for the log. It is in the amount already. */
  plus?: CountedPart[]
}
export interface DamageWork {
  dice: string
  results: number[]
  /** On a critical hit the dice are rolled and the bonuses counted this many times. */
  times: number
  parts: CountedPart[]
}
/** Slots for spells with this tag (a school or a descriptor), or for these spells. */
export interface Reserved {
  /** What they are for, for the player. */
  name: string
  tag?: string | undefined
  spells?: string[] | undefined
  /** How many per spell level. */
  slots: number[]
}
export interface Book {
  id: string
  list: string
  casting: Casting
  /** Level in the class (or tier) that feeds this book. */
  level: number
  casterLevel: number
  /** Slots per spell level, bonus slots included. */
  slots: number[]
  /** Extra spells that count as known, with the level of the slot they need. */
  extra: { spell: string; level: number }[]
  /** Spells that any prepared spell of at least this level can be turned into, such as a cleric's cures. */
  conversions: { spell: string; level: number }[]
  /** Spells that cannot be prepared, learned or cast. */
  forbidden: string[]
  /** Slots among those above that only some spells may go into, such as the one of a specialist for their school. */
  reserved?: Reserved[]
  /** Spells that can be cast without a slot, for one use of a resource, such as from a ring that knows the whole book. `level`: of the spell. */
  lent?: { spell: string; level: number; uses: string }[]
  /** Spontaneous casters: how many spells may be known per level. */
  knows?: number[]
}
export interface Option {
  id: string
  label: string
}
export interface AttackFacts {
  attacker: string
  target: string
  weapon: string
  tags: string[]
}

export interface Moments {
  'roll.before': { roller: string; purpose: string; tags: string[]; count: number; keep: 'high' | 'low'; forced: number | null }
  'roll.after': { roller: string; purpose: string; tags: string[]; natural: number; countsAs: number; bonus: number }
  'attacks.assembling': { attacker: string; attacks: AttackSlot[]; style: string[] }
  'attack.declared': AttackFacts & { prevented: boolean }
  'attack.hit': AttackFacts & { natural: number; bonus: number; total: number; ac: number; critical: boolean; negated: boolean }
  'attack.missed': AttackFacts & { natural: number; bonus: number; total: number; ac: number }
  'crit.threatened': AttackFacts & { confirmed: boolean | null }
  'crit.confirmed': AttackFacts & { multiplier: number }
  'attacks.finished': { attacker: string; hits: { weapon: string; label: string; target: string }[] }
  'damage.building': { source: string; target: string; parts: DamagePart[]; tags: string[]; weapon: string | null; critical: boolean }
  'damage.reducing': { target: string; source: string; parts: DamagePart[]; tags: string[]; weapon: string | null; bypass: string[] }
  'damage.dealt': { target: string; source: string; amount: number; types: string[]; tags: string[]; weapon: string | null }
  'damage.taking': { target: string; source: string; amount: number; types: string[]; tags: string[]; weapon: string | null }
  'healing.applying': { target: string; source: string; amount: number }
  'ability-damage.applying': { target: string; source: string; ability: string; amount: number }
  'save.before': { saver: string; source: string; type: 'fort' | 'ref' | 'will'; dc: number; tags: string[]; automatic: boolean | null }
  'save.after': { saver: string; source: string; type: 'fort' | 'ref' | 'will'; dc: number; tags: string[]; total: number; success: boolean }
  'check.before': { actor: string; target: string | null; skill: string; dc: number; bonus: number; tags: string[]; automatic: boolean | null }
  'check.after': { actor: string; target: string | null; skill: string; dc: number; tags: string[]; natural: number; total: number; success: boolean }
  'secret.found': { who: string; secret: string }
  'maneuver.before': { actor: string; target: string; maneuver: string; bonus: number }
  'maneuver.after': { actor: string; target: string; maneuver: string; success: boolean; margin: number }
  'concentration.before': { caster: string; dc: number; reason: string; automatic: boolean | null }
  'concentration.after': { caster: string; dc: number; reason: string; success: boolean }
  'creature.dropping': { who: string; by: string; prevented: boolean; weapon: string | null }
  'creature.dropped': { who: string; by: string; weapon: string | null }
  'creature.dying': { who: string; by: string; prevented: boolean; weapon: string | null }
  'creature.died': { who: string; by: string; weapon: string | null }
  'corpse.used': { user: string; corpse: string }
  'combat.started': { who: string }
  'combat.ended': { who: string }
  'round.started': { who: string; round: number }
  'turn.started': { who: string }
  'turn.ended': { who: string }
  'rest.before': {
    who: string
    /** Hit points that come back. */
    hp: number
    /** Points of ability damage that heal, for each ability. */
    ability: number
    /** Negative levels that go. */
    levels: number
    /** Features that end tonight: conditions, and whatever lasts until a rest. */
    ends: string[]
    /** Do the spells and the daily uses come back? */
    spells: boolean
    uses: boolean
  }
  rest: { who: string }
  'movement.leaving-square': { mover: string; from: string; to: string; provokes: boolean }
  'movement.entered-square': { mover: string; from: string; to: string; stops: boolean }
  /** `zone`: which piece of ground, in the state. `ground`: what kind, such as "ground.fire". `source`: who has made it, or null. */
  'ground.felt': { who: string; source: string | null; zone: string; ground: string; how: 'walked' | 'laid' | 'began' }
  'ground.fallen': { who: string; source: string | null; zone: string; ground: string; feet: number }
  'ground.climbed': { who: string; source: string | null; zone: string; ground: string }
  'ground.left': { who: string; source: string | null; zone: string; ground: string }
  'ground.gone': { who: string; source: string | null; zone: string; ground: string; becomes: string | null }
  'ground.touched': { by: string | null; source: string | null; zone: string; ground: string; touch: string; squares: string[]; prevented: boolean }
  /** `zone`: which trap, in the state. `trap`: what kind, such as "trap.pit". */
  'trap.triggered': { who: string; zone: string; trap: string; prevented: boolean }
  'trap.sprung': { who: string; by: string; zone: string; trap: string }
  'trap.disarmed': { who: string; zone: string; trap: string }
  'spell.declared': { caster: string; book: string; spell: string; level: number; prevented: boolean; keepsSlot: boolean }
  'spell.countering': {
    caster: string; book: string; spell: string
    /** That of the spell, not of the slot. */
    level: number
    casterLevel: number
    dc: number
    /** Whom it would reach. */
    targets: string[]
    /** Who has tried to recognise it. A side on which nobody has succeeded must not be told what it is. */
    seen: { who: string; side: string; skill: string; natural: number; bonus: number; dc: number; success: boolean }[]
    countered: boolean
  }
  'opportunity.given': {
    provoker: string; reason: 'moving' | 'casting' | 'shooting' | 'maneuver' | 'standing-up' | 'item' | 'opening'
    squares: Point[]
    /** Who has had this chance already, or has it now. */
    already: string[]
    /** Only this one may strike. */
    only: string | null
  }
  'ready.triggered': { cause: string; trigger: string }
  'spell.resisted': { target: string; caster: string; spell: string }
  'spell.cast': { caster: string; book: string; spell: string; level: number; targets: string[]; tags: string[] }
  'feature.applying': { target: string; source: string; feature: string; tags: string[]; prevented: boolean }
  'feature.applied': { target: string; source: string; feature: string; instance: string }
  'feature.ending': { target: string; source: string; feature: string; reason: string }
  'actions.listing': { who: string; actions: string[] }
  'action.paying': { who: string; action: string; tags: string[]; cost: Cost }
  'resource.spending': { who: string; resource: string; amount: number }
  'leaning.changing': { who: string; source: string; leaning: string; by: number }
  'leaning.changed': { who: string; source: string; leaning: string; by: number; value: number; entered: string[]; left: string[] }
  'leaning.ended': { who: string; source: string; leaning: string; end: 'low' | 'high'; main: boolean }
  'hero.lost': { who: string; source: string; main: boolean }
  'spellbooks.assembling': { who: string; books: Book[] }
  'progression.assembling': { who: string; progression: string; level: number; table: Record<string, string[]>; choices: Record<string, Choice> }
  'choices.listing': { who: string; choice: string; options: string[] }
  'level.costing': { who: string; level: number; experience: number }
  'experience.gaining': { who: string; amount: number; reason: ExperienceReason; about: string | null }
  'level.gained': { who: string; level: number; into: string }
}
export type Moment = keyof Moments

export interface MomentInfo {
  roles: string[]
  doc: string
  /** Read-only moments run while something is being calculated or listed: no dice, no questions, no changes. */
  reads?: true
}

export const MOMENTS: { [M in Moment]: MomentInfo } = {
  'roll.before': { roles: ['roller'], doc: 'Before a d20 is rolled. Raise `count` to roll several and `keep` one, or set `forced`.' },
  'roll.after': { roles: ['roller'], doc: 'After a d20 is rolled. `natural` is the die, `countsAs` what it is treated as; `bonus` is added to the total.' },
  'attacks.assembling': { roles: ['attacker'], doc: 'The attacks of a full attack are put together. Add, remove or change entries.', reads: true },
  'attack.declared': { roles: ['attacker', 'target'], doc: 'An attack is about to be rolled. `prevented` stops it.' },
  'attack.hit': { roles: ['attacker', 'target'], doc: 'An attack hits, before damage. `total` beat `ac`; `critical` is known; `negated` turns it into no hit, and then neither damage nor attack.missed follows. For touch spells `weapon` is the id of the action.' },
  'attack.missed': { roles: ['attacker', 'target'], doc: 'An attack misses.' },
  'crit.threatened': { roles: ['attacker', 'target'], doc: 'A hit threatens a critical. Set `confirmed` to decide it without a roll.' },
  'crit.confirmed': { roles: ['attacker', 'target'], doc: 'A critical hit is confirmed. `multiplier` can still change.' },
  'attacks.finished': { roles: ['attacker'], doc: 'A full attack is over. `hits` lists what hit whom, for abilities such as rend.' },
  'damage.building': { roles: ['source', 'target'], doc: 'Damage is put together. Add parts here; they are not multiplied by a critical hit.' },
  'damage.reducing': { roles: ['target', 'source'], doc: 'Before immunities, resistances and damage reduction. Change `parts` or add to `bypass`.' },
  'damage.dealt': { roles: ['target', 'source'], doc: 'Damage has been taken.' },
  'damage.taking': { roles: ['target', 'source'], doc: 'Damage is about to be taken, with everything that stops some of it done. Change `amount`.' },
  'healing.applying': { roles: ['target', 'source'], doc: 'Healing is about to be received; change `amount`.' },
  'ability-damage.applying': { roles: ['target', 'source'], doc: 'Ability damage is about to be taken; change `amount`.' },
  'save.before': { roles: ['saver', 'source'], doc: 'Before a saving throw. Set `automatic` to decide it without a roll.' },
  'save.after': { roles: ['saver', 'source'], doc: 'After a saving throw. `success` can still be changed.' },
  'check.before': { roles: ['actor', 'target'], doc: 'Before a check with a skill or a bare ability. Change `dc`, add to `bonus`, or set `automatic` to decide it without a roll.' },
  'check.after': { roles: ['actor', 'target'], doc: 'After a check with a skill or a bare ability. `success` can still be changed.' },
  'secret.found': { roles: ['who'], doc: 'Something hidden has been found.' },
  'maneuver.before': { roles: ['actor', 'target'], doc: 'Before a combat maneuver check; add to `bonus`.' },
  'maneuver.after': { roles: ['actor', 'target'], doc: 'After a combat maneuver check, before its effect.' },
  'concentration.before': { roles: ['caster'], doc: 'Before a concentration check. Set `automatic` to decide it without a roll.' },
  'concentration.after': { roles: ['caster'], doc: 'After a concentration check. `success` can still be changed.' },
  'creature.dropping': { roles: ['who', 'by'], doc: 'A creature is about to fall unconscious or be destroyed. `prevented` keeps it up.' },
  'creature.dropped': { roles: ['who', 'by'], doc: 'A creature has fallen.' },
  'creature.dying': { roles: ['who', 'by'], doc: 'A creature is about to die. `prevented` keeps it alive.' },
  'creature.died': { roles: ['who', 'by'], doc: 'A creature has died.' },
  'corpse.used': { roles: ['user'], doc: 'A corpse is used up by an ability.' },
  'combat.started': { roles: ['who'], doc: 'Combat begins; runs for each creature in it.' },
  'combat.ended': { roles: ['who'], doc: 'Combat is over; runs for each creature in it.' },
  'round.started': { roles: ['who'], doc: 'A new round begins; runs for each creature in it.' },
  'turn.started': { roles: ['who'], doc: 'A creature begins its turn.' },
  'turn.ended': { roles: ['who'], doc: 'A creature ends its turn.' },
  'rest.before': { roles: ['who'], doc: 'A creature lies down for the night, before anything heals. Change what the night gives back: `hp`, `ability`, `levels`, `spells`, `uses`; `ends` lists the features that will be gone, so take one out to keep it.' },
  rest: { roles: ['who'], doc: 'A creature has rested for a whole night. Also reaches items it only carries.' },
  'movement.leaving-square': { roles: ['mover'], doc: 'A creature is about to leave a square. `provokes` can be switched off.' },
  'movement.entered-square': { roles: ['mover'], doc: 'A creature has entered a square. `stops` ends the walk here.' },
  'ground.felt': { roles: ['who', 'source'], doc: 'Once a round for whoever is on a ground: when they come onto it, when it comes under them, or when their turn begins on it. `how` says which: walked, laid or began. Outside of fights a round is six seconds.' },
  'ground.fallen': { roles: ['who', 'source'], doc: 'Somebody has fallen into a pit, `feet` deep, and lies at its bottom. The fall itself has hurt them already.' },
  'ground.climbed': { roles: ['who', 'source'], doc: 'Once a round for whoever touches the wall of a pit: when they climb, or when their turn begins and they hang there.' },
  'ground.left': { roles: ['who', 'source'], doc: 'Somebody has stepped off a ground, onto something else.' },
  'ground.gone': { roles: ['who', 'source'], doc: 'A ground is about to end under somebody, or to become something else: `becomes`, or null.' },
  'ground.touched': { roles: ['by', 'source'], doc: 'Something touches a ground: `touch` is a kind of damage or a word such as water. `prevented` keeps it as it is.' },
  'trap.triggered': { roles: ['who'], doc: 'Somebody is about to set off a trap. `prevented` stops it, and the trap stays armed.' },
  'trap.sprung': { roles: ['who', 'by'], doc: 'A trap has gone off. Runs for everybody it hits; `by` has set it off. This is where a trap says what it does.' },
  'trap.disarmed': { roles: ['who'], doc: 'Somebody has made a trap harmless.' },
  'spell.declared': { roles: ['caster'], doc: 'A spell is about to be cast. `prevented` stops it, `keepsSlot` saves the slot.' },
  'spell.countering': { roles: ['caster'], doc: 'In a fight a spell is cast and would work now; its slot is gone. `countered` cancels it. `targets` are those it would reach. Whoever finds out what it is stands in `seen`.' },
  'opportunity.given': { roles: ['provoker'], doc: 'Somebody lowers their guard, by moving, casting, shooting and the like. Whoever threatens `squares` may strike.' },
  'ready.triggered': { roles: ['cause'], doc: 'Something happens that somebody waits for: `trigger` is enemy-approaches, enemy-casts or enemy-attacks.' },
  'spell.resisted': { roles: ['target', 'caster'], doc: 'Spell resistance has stopped a spell for one target.' },
  'spell.cast': { roles: ['caster'], doc: 'A spell has been cast and its effects are done. Its `tags` are its id, its school and its descriptors, so `when: { tag: action.bless }` hears one spell.' },
  'feature.applying': { roles: ['target', 'source'], doc: 'A condition or effect is about to take hold. `prevented` stops it. Change `feature` to have another one take its place.' },
  'feature.applied': { roles: ['target', 'source'], doc: 'A condition or effect has taken hold.' },
  'feature.ending': { roles: ['target', 'source'], doc: 'A condition or effect is over. It still listens itself, so it can clean up.' },
  'actions.listing': { roles: ['who'], doc: 'The special actions of a creature are listed. Add or remove action ids.', reads: true },
  'action.paying': { roles: ['who'], doc: 'The cost of an action is determined; change `cost`.', reads: true },
  'resource.spending': { roles: ['who'], doc: 'A resource is about to be spent; change `amount`.' },
  'leaning.changing': { roles: ['who', 'source'], doc: 'Somebody is about to lean more to one side, such as towards evil. Change `by`; 0 stops it.' },
  'leaning.changed': { roles: ['who', 'source'], doc: 'Somebody leans differently now. `entered` and `left` are the steps.' },
  'leaning.ended': { roles: ['who', 'source'], doc: 'Somebody has just reached one end of a leaning and cannot go any further. `end` is low or high, `main` whether it is the main hero: the first one of the party. Nothing happens by itself.' },
  'hero.lost': { roles: ['who', 'source'], doc: 'A hero has turned on the party for good. `main`: it is the main hero, the first one of the party. Then nothing has happened, and what comes of it is up to whoever listens.' },
  'spellbooks.assembling': { roles: ['who'], doc: 'The spellbooks of a creature are put together. Add, merge, replace or remove books.', reads: true },
  'progression.assembling': { roles: ['who'], doc: 'The level table of a class or path is put together, after archetypes.', reads: true },
  'choices.listing': { roles: ['who'], doc: 'The options for a choice are listed. Add or remove feature ids.', reads: true },
  'level.costing': { roles: ['who'], doc: 'How much experience a level asks for in all, by the curve of the game. Change `experience`.', reads: true },
  'experience.gaining': { roles: ['who'], doc: 'A hero is about to get experience; change `amount`. `reason` is fight, check, discovery, quest or story, `about` says which.' },
  'level.gained': { roles: ['who'], doc: 'A hero has gone up a level, choices included. `into` is the class.' },
}
/** All moments in which something really happens: for handlers that work anywhere. */
export const HAPPENINGS = (Object.keys(MOMENTS) as Moment[]).filter((moment) => !MOMENTS[moment].reads)
