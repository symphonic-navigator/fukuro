// The names content may use for stats and rules. A content pack can add its own.
import { CONTROLS } from './control.ts'

export interface NameInfo {
  doc: string
  /** As it stands behind a number that the player reads, such as "on attack rolls" in "+2 on attack rolls". With a word of its own for exactly one: [one, many]. In a family `{}` is the last part of the name. */
  word?: string | readonly [one: string, many: string]
}
export interface RuleInfo extends NameInfo { default: boolean | number | string; /** All it can be, if it is a word. */ values?: readonly string[]; /** When it is true, the first value counts in place of the second, such as mod.dex and mod.str. */ instead?: readonly [by: string, usual: string]; /** Each point of it counts for so much, such as class.cleric: only for the line that says what a feature comes to. */ each?: string }

/** A trailing dot means a family: resist.fire, skill.stealth, resource.channel. */
export const STATS: Record<string, NameInfo> = {
  attack: { word: 'on attack rolls', doc: 'Attack rolls. Narrow it with tags such as melee, ranged, touch, opportunity, charge.' },
  'damage.weapon': { word: 'damage', doc: 'Damage of weapon and natural attacks; multiplied on a critical hit.' },
  'damage.spell': { word: 'spell damage', doc: 'Damage of spells, added once per spell: to the one roll of an area, or to the first missile or ray that strikes.' },
  'damage.die': { word: 'damage for every die of a spell', doc: 'Damage of spells, added for every die that is rolled for it, also where a spell goes on hurting. Tags: the school, the descriptors, item for scrolls and wands.' },
  ac: { word: 'armor class', doc: 'Armor class. Touch and flat-footed AC leave out the right bonus types by themselves.' },
  'armor-max-dex': { word: 'to the Dexterity limit of armor', doc: 'Added to the Dexterity limit of worn armor.' },
  'armor-check': { word: 'on the armor check penalty', doc: 'Reduces the armor check penalty.' },
  hp: { word: ['hit point', 'hit points'], doc: 'Maximum hit points.' },
  'death-point': { word: ['hit point below 0 before death', 'hit points below 0 before death'], doc: 'How far below 0 hit points somebody dies: their Constitution score, and at least 1.' },
  initiative: { word: 'on initiative', doc: 'Initiative checks.' },
  speed: { word: ['foot of speed', 'feet of speed'], doc: 'Land speed in feet.' },
  'size-steps': { doc: 'Counts as this many sizes larger (or smaller).' },
  reach: { word: ['foot of reach', 'feet of reach'], doc: 'Natural reach in feet.' },
  'mind-reading': { doc: 'How much somebody sees of what goes on in the heads of enemies, on top of what the scene gives everybody. 1: what they are up to, and against whom.' },
  carry: { doc: 'How many pounds somebody can carry: the heavy load of the rulebook, by Strength and size. The bag of the party holds the sum.' },
  cmb: { word: 'on combat maneuvers', doc: 'Combat maneuver bonus. Tags: trip, disarm, bull-rush.' },
  cmd: { word: 'against combat maneuvers', doc: 'Combat maneuver defense. Tags: trip, disarm, bull-rush.' },
  'crit.multiplier': { doc: 'Added to the critical multiplier of a weapon.' },
  concentration: { word: 'on concentration', doc: 'Concentration checks. Tag: defensive.' },
  'caster-level': { word: 'caster level', doc: 'Caster level.' },
  'spell-dc': { word: 'to the save DC of spells', doc: 'Save DC of spells; tags carry the school and descriptors.' },
  'spell-resistance': { word: 'spell resistance', doc: 'Spell resistance; the highest counts.' },
  'spell-penetration': { word: 'against spell resistance', doc: 'Caster level checks against spell resistance.' },
  'miss-chance': { word: 'percent for attacks to miss', doc: 'Chance in percent that attacks against this creature miss; the highest counts.' },
  'attacks-miss': { doc: 'Chance in percent that the attacks of this creature miss, whoever they are against, as if they could not see well; the highest counts.' },
  'enhancement.armor': { doc: 'The magic bonus that worn armor counts as having, if its own is not better. Plain clothes count as armor without a bonus of its own.' },
  'enhancement.shield': { doc: 'The same for a shield, if there is one.' },
  'fast-healing': { word: ['hit point each round', 'hit points each round'], doc: 'Hit points regained at the start of each turn.' },
  level: { word: 'level', doc: 'Character level or hit dice, negative levels included.' },
  bab: { word: 'base attack bonus', doc: 'Base attack bonus.' },
  challenge: { doc: 'Challenge rating, which decides how much experience it is worth to beat this creature. By the stat block, or by class levels and half the mythic tier.' },
  'mythic.tier': { doc: 'Sum of all mythic tiers.' },
  'save.all': { word: 'on all saves', doc: 'All three saves.' },
  'save.fort': { word: 'on Fortitude saves', doc: 'Fortitude saves.' },
  'save.ref': { word: 'on Reflex saves', doc: 'Reflex saves.' },
  'save.will': { word: 'on Will saves', doc: 'Will saves.' },
  'skill.all': { word: 'on skills', doc: 'All skills. Narrow it with the id of a skill or one of its tags.' },
  'ability-check.': { word: 'on {} checks', doc: 'Checks with a bare ability, such as ability-check.str to break down a door.' },
  'score.': { word: '{}', doc: 'An ability score, such as score.str.' },
  'skill.': { word: 'on {}', doc: 'One skill, such as skill.acrobatics.' },
  'resist.': { word: 'resistance to {}', doc: 'Energy resistance, such as resist.fire; the highest counts.' },
  'resource.': { word: ['use', 'uses'], doc: 'Maximum uses of a resource.' },
  'summon-rounds': { word: ['round for called creatures', 'rounds for called creatures'], doc: 'Rounds that creatures somebody calls stay longer. Tags: the school and the descriptors of the spell.' },
  'channel-level': { word: ['level for channeling', 'levels for channeling'], doc: 'The level that counts for feats which use up channeled energy, such as the one that turns undead away.' },
  'companion.': { word: ['level of the {} companion', 'levels of the {} companion'], doc: 'The level of a companion, such as companion.animal. Nothing at first: every class that has one adds its share, so they stack.' },
  'slots.': { word: ['spell of level {}', 'spells of level {}'], doc: 'Extra spell slots per spell level, such as slots.1.' },
}

export const RULES: Record<string, RuleInfo> = {
  control: { default: 'own', values: ['own', ...CONTROLS], doc: 'Who is their own master. flees: runs from the source. comes: goes to the source. berserk: strikes at the source, or at whoever is closest if it is its own source. serves: fights for the source. befriended: stands aside, and does nothing to the source. An aura cannot set it.' },
  'can-act': { default: true, doc: 'False: no actions at all (paralysed, asleep, stunned).' },
  'can-attack': { default: true, doc: 'False: no attacks.' },
  'prepares-anytime': { default: false, doc: 'True: spells that are prepared anew are ready at once, also after the first spell of the day. Slots that are used stay used. Tags: the class.' },
  'slots-needed': { default: 1, doc: 'How many slots a prepared spell takes, such as 2 for a school somebody has turned away from. Tags: the spell, its school and its descriptors, and the class.' },
  'can-cast': { default: true, doc: 'False: no spells.' },
  'holds-weapons': { default: true, doc: 'False: weapons in hand do not count, only natural attacks (a transformed body).' },
  'can-move': { default: true, doc: 'False: stuck in place.' },
  'can-charge': { default: true, doc: 'False: cannot charge (fatigued).' },
  'single-action': { default: false, doc: 'True: one standard or one move action per turn (staggered, zombies). If it begins in the middle of a turn, what has been done counts.' },
  'move-only': { default: false, doc: 'True: only one move action per turn (nauseated).' },
  helpless: { default: false, doc: 'True: Dexterity counts as 0 and melee attacks get +4.' },
  'body-blocks': { default: false, doc: 'True: its body is in the way when it lies there dying or dead. Everybody else can be walked over once they are down.' },
  'disarms-magic-traps': { default: false, doc: 'True: can disarm magic traps too.' },
  'climb-speed': { word: ['foot of climbing', 'feet of climbing'], default: 0, doc: 'Feet a move action takes it up a wall. Above 0 it climbs without a roll, as if it had thrown a 10.' },
  flies: { default: false, doc: 'True: does not touch the floor, and feels only ground that hangs in the air.' },
  prone: { default: false, doc: 'True: lying on the ground.' },
  'flat-footed': { default: false, doc: 'True: loses the Dexterity bonus to AC.' },
  'loses-dex': { default: false, doc: 'True: denied the Dexterity bonus to AC without being flat-footed.' },
  'never-flat-footed': { default: false, doc: 'True: keeps the Dexterity bonus while flat-footed or attacked unseen.' },
  'acts-in-surprise': { default: false, doc: 'True: acts in the surprise round even if they have noticed nothing.' },
  'cannot-be-flanked': { default: false, doc: 'True: flanking gives no bonus against this creature.' },
  'keeps-out': { default: false, doc: 'True: takes no part in a fight that begins. It waits where it stands, is in nobody\'s way, and nobody can hurt it.' },
  'carries-touch': { default: false, doc: 'True, for a companion: spells of its master with the range touch also reach from where it stands, as long as it can act. Other actions of its master do so with the tag carried.' },
  'flanks-for-enemies': { default: false, doc: 'True: when somebody is flanked it counts as a friend of its enemies, and not of its own side.' },
  invisible: { default: false, doc: 'True: cannot be seen by those without a special sense.' },
  outlined: { default: false, doc: 'True: can be seen although it is invisible, such as covered in glittering dust.' },
  'sees-invisible': { default: false, doc: 'True: invisibility does not matter.' },
  'sheds-light': { default: 0, doc: 'Feet of normal light around it, such as from a torch.' },
  darkvision: { word: ['foot of darkvision', 'feet of darkvision'], default: 0, doc: 'Feet it sees in the dark.' },
  'low-light-vision': { default: false, doc: 'True: dim light is as good as day.' },
  blind: { default: false, doc: 'True: sees nothing.' },
  incorporeal: { default: false, doc: 'True: half damage from magic weapons and spells, none from mundane weapons; attacks ignore armor.' },
  'ghost-touch': { default: false, doc: 'True (for an attack): works fully against incorporeal creatures.' },
  'opportunity-attacks': { word: ['attack of opportunity per round', 'attacks of opportunity per round'], default: 1, doc: 'Attacks of opportunity per round.' },
  'opportunity-while-flat-footed': { default: false, doc: 'True: may take attacks of opportunity while flat-footed.' },
  'unarmed-threatens': { default: false, doc: 'True: fists threaten like a weapon and do not provoke.' },
  threatens: { default: true, doc: 'False: never threatens squares.' },
  'provokes-by-moving': { default: true, doc: 'False: leaving threatened squares does not provoke.' },
  'provokes-by-casting': { default: true, doc: 'False: spells do not provoke.' },
  'provokes-by-shooting': { default: true, doc: 'False: ranged attacks do not provoke.' },
  'provokes-by-maneuver': { default: true, doc: 'False: combat maneuvers do not provoke. Tags: trip, disarm, bull-rush.' },
  'uses-things': { default: true, doc: 'False: has no hands for levers and catapults.' },
  'escape-distance': { default: 60, doc: 'Feet between somebody and every enemy before they can leave a fight.' },
  'stands-up-freely': { default: false, doc: 'True: getting up from the ground is a free action. It still provokes.' },
  'sneaks-at-full-speed': { default: false, doc: 'True: walks as fast on tiptoe as otherwise.' },
  'extra-standard-actions': { word: ['standard action each turn', 'standard actions each turn'], default: 0, doc: 'Additional standard actions each turn.' },
  'extra-move-actions': { word: ['move action each turn', 'move actions each turn'], default: 0, doc: 'Additional move actions each turn.' },
  'extra-swift-actions': { word: ['swift action each turn', 'swift actions each turn'], default: 0, doc: 'Additional swift actions each turn.' },
  'max-iterative-attacks': { default: 4, doc: 'How many attacks the base attack bonus can give.' },
  'two-weapon-penalty-reduction': { default: 0, doc: '1: the feat, off-hand penalty shrinks. Higher values give more off-hand attacks.' },
  'secondary-penalty-reduction': { default: 0, doc: 'How much of the -5 on secondary natural attacks is taken away: 3 with Multiattack.' },
  'finesse': { instead: ['mod.dex', 'mod.str'], default: false, doc: 'True: light weapons use Dexterity for attack rolls.' },
  'comes-within': { word: ['foot of distance, and nearer if need be', 'feet of distance, and nearer if need be'], default: 0, doc: 'Feet. Whoever shoots from farther away than this walks up to here first, if that costs nothing but the move action. 0: shoots from wherever it is possible. A wish for whoever gives the orders; the rules themselves move nobody. Tags: those of the weapon.' },
  'both-hands': { default: false, doc: 'True: a full attack strikes with the off hand as well, with the penalties for two weapons. Says nothing while one hand is empty.' },
  'attacks-fully': { default: false, doc: 'True: whoever is told to attack begins a full attack, if the whole turn is still there and it brings more than one blow. A wish for whoever gives the orders; the command `attack` stays one blow. Tags: those of the weapon, and both-hands with a weapon in each hand.' },
  'into-melee-penalty': { default: -4, doc: 'Penalty for shooting at someone in melee with a friend: either of the two threatens the other, and they are less than 10 feet apart.' },
  'natural-one-misses': { default: true, doc: 'False: a natural 1 is only a low roll.' },
  'natural-twenty-hits': { default: true, doc: 'False: a natural 20 is only a high roll.' },
  'crit-range-factor': { default: 1, doc: 'Multiplies the threat range of the weapon (keen: 2). Doublings do not stack.' },
  'crit-range-bonus': { default: 0, doc: 'Widens the threat range by this many numbers, after the factor.' },
  'crit-confirms': { default: false, doc: 'True: threats are always confirmed.' },
  'crit-immune': { default: false, doc: 'True: critical hits count as normal hits.' },
  'precision-immune': { default: false, doc: 'True: takes no precision damage.' },
  'ignores-reduction': { default: false, doc: 'True (for an attack): damage reduction does not apply.' },
  'ignores-resistance': { default: false, doc: 'True: energy resistance of the target does not apply.' },
  'ignores-immunity': { default: false, doc: 'True: immunities of the target do not apply.' },
  'ignores-concealment': { default: false, doc: 'True: miss chances do not apply.' },
  'ignores-cover': { default: false, doc: 'True: cover gives no AC bonus against this attack.' },
  'ignores-difficult-terrain': { default: false, doc: 'True: difficult terrain costs nothing extra.' },
  'immune.': { default: false, doc: 'Immunity to a damage type, a condition or a tag: immune.fire, immune.poison, immune.mind-affecting.' },
  'vulnerable.': { default: false, doc: 'Takes half as much again from this damage type.' },
  'unlimited.': { default: false, doc: 'The named resource has no limit.' },
  'stance-slots.': { word: '{} at once', default: 1, doc: 'How many stances with this tag can be active at once.' },
  'death-threshold': { default: true, doc: 'False: does not die from damage.' },
  'fights-below-zero': { default: false, doc: 'True: stays conscious below 0 hit points (but still dies at the usual point).' },
  'dies-at-zero': { default: false, doc: 'True: destroyed at 0 hit points (undead, constructs).' },
  harmless: { default: false, doc: 'True: enemies leave them alone as long as anybody else stands against them. Whoever plays an enemy by hand can still pick them, and what hits everybody in a place hits them too.' },
  'holds-out': { default: true, doc: 'False: does not go on fighting alone. A side is beaten as soon as nobody else of it stands.' },
  'knows-aid': { default: false, doc: 'True: can give first aid although it is an animal or mindless.' },
  'rolls-along': { default: false, doc: 'True: a companion that comes with a feature is one of those who may roll when a conversation asks the party for a skill. Not for skills with the tag talking.' },
  'gives-up': { default: '', doc: 'The id of a condition that takes hold of somebody without hit points, in place of falling or dying. It needs the tag out-of-it: they take no more part in the fight, nobody can hurt them, any healing brings them back, and after the fight they get up without an injury.' },
  'heals-from.': { default: 0, doc: 'Damage of this type heals instead: one hit point for so many points. 1 heals in full, 3 a third. Such as heals-from.fire.' },
  'heals-from-negative': { default: false, doc: 'True: negative energy heals and positive energy hurts.' },
  'spell-failure': { default: true, doc: 'False: armor does not disturb arcane spells.' },
  'spells-provoke-concentration': { default: true, doc: 'False: never needs to concentrate.' },
  'class-skill': { default: false, doc: 'True: counts as a class skill, whatever the class says. Tags: the id of the skill and its tags.' },
  untrained: { default: false, doc: 'True: can try a skill that needs training without a single rank. Tags: the id of the skill and its tags, such as knowledge.' },
  'skill-by': { default: '', doc: 'The id of another skill, such as skill.perform, whose whole bonus counts instead if it is higher. Tags: the id of the skill it stands in for, and its tags.' },
  'energy-of-spells': { default: '', doc: 'A kind of energy, such as fire: spells that do damage by another energy do it by this one, and count as spells of it. Cantrips, scrolls and wands too.' },
  'ignores-prerequisites': { default: false, doc: 'True: features can be taken without their prerequisites.' },
  'level-cap': { default: 20, doc: 'Highest character level.' },
  'archetypes-overlap': { default: false, doc: 'True: archetypes may touch the same feature.' },
  'armor-slows': { default: true, doc: 'False: armor does not reduce speed. Tags: medium, heavy.' },
  evasion: { default: false, doc: 'True: no damage instead of half after a successful Reflex save.' },
  'improved-evasion': { default: false, doc: 'True: only half damage after a failed Reflex save.' },
  'loads-freely': { default: false, doc: 'True: loading a weapon takes no time.' },
  'draws-freely': { default: false, doc: 'True: drawing a weapon is a free action.' },
  proficient: { default: false, doc: 'Weapon and armor training. Tags: simple, martial, exotic, the item id, light, medium, heavy, shield.' },
}

export function lookupName<T>(table: Record<string, T>, name: string): T | undefined {
  if (Object.hasOwn(table, name)) return table[name]
  const family = Object.keys(table).find((key) => key.endsWith('.') && name.startsWith(key) && name.length > key.length)
  return family === undefined ? undefined : table[family]
}

export function closest(name: string, candidates: Iterable<string>): string | undefined {
  let best: string | undefined
  let bestDistance = Math.max(2, Math.floor(name.length / 3)) + 1
  for (const candidate of candidates) {
    const distance = editDistance(name, candidate)
    if (distance < bestDistance) [best, bestDistance] = [candidate, distance]
  }
  return best
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)))
    }
    row = next
  }
  return row[b.length]!
}

/** Tags the engine itself puts on rolls, attacks and damage. Content adds its own: every tag of a weapon, spell or action is on its attacks too. */
export const TAGS: Record<string, string> = {
  attack: 'every attack roll with a weapon', melee: 'melee attack', ranged: 'ranged attack', thrown: 'thrown weapon', touch: 'touch attack',
  opportunity: 'attack of opportunity', charge: 'attack at the end of a charge', 'full-attack': 'part of a full attack', 'off-hand': 'attack with the off hand', 'both-hands': 'at the rule attacks-fully: a weapon in each hand',
  flanking: 'the target is flanked', 'higher-ground': 'in melee: the attacker stands higher', 'denied-dex': 'the target cannot dodge', 'within-30': 'the target is at most 30 feet away', critical: 'on damage: a critical hit',
  'confirm-only': 'only on the roll that confirms a critical hit', 'flat-footed': 'on AC and CMD: Dexterity does not count', 'provoked-by-moving': 'on AC: an attack of opportunity because of movement',
  natural: 'natural attack', unarmed: 'unarmed strike', manufactured: 'made weapon', simple: 'simple weapon', martial: 'martial weapon', exotic: 'exotic weapon',
  light: 'light weapon, or light armor on armor-slows', 'one-handed': 'one-handed weapon', 'two-handed': 'two-handed weapon', medium: 'medium armor on armor-slows', heavy: 'heavy armor on armor-slows', shield: 'shield',
  'gets-loose': 'on an ability: it gets its doer out of whatever holds them, and enemies use it for that', climbing: 'on a check: climbing out of a pit', pit: 'on a save: against falling into a pit',
  'out-of-it': 'on a condition: whoever has it has had enough, see the rule gives-up',
  ground: 'on damage: it comes from the ground somebody stands on',
  trap: 'comes from a trap; on a check: finding or disarming one', disarming: 'on a check: making a trap harmless',
  maneuver: 'any combat maneuver', trip: 'trip', disarm: 'disarm', 'bull-rush': 'pushing somebody back', sunder: 'breaking things', spell: 'comes from a spell', 'touch-spell': 'on a spell: it has the range touch', carried: 'on an ability with the range touch: a companion that carries touches does it for its master', defensive: 'concentration to cast defensively', casting: 'casting', shooting: 'shooting',
  skill: 'check with a skill; its id and tags are there too', noticing: 'on a check: catching sight of something hidden in passing', searching: 'on a check: looking for something hidden on purpose', tracking: 'on a Survival check: following tracks. Checks of a story say so with `tags: [tracking]`', recalling: 'on a check: what somebody knows about a creature they meet',
  footing: 'on an Acrobatics check: keeping one\'s balance on narrow or uneven ground. Checks of a story say so with `tags: [footing]`',
  endurance: 'on a check or a save: holding out, such as against hunger, heat, cold, a forced march or a long swim. Checks of a story say so with `tags: [endurance]`',
  peaceful: 'on an ability: using it on somebody is no attack. Between fights it begins none',
  initiative: 'on the roll for initiative',
  posing: 'on a Disguise check: passing for a thing, such as a chest',
  grapple: 'on a combat maneuver: holding somebody and squeezing them',
  stabilize: 'on the Constitution check of somebody who is bleeding to death',
  'ability-check': 'check with a bare ability; so is its stat, such as ability-check.str',
  nasty: 'on a spell or an ability: enemies leave it out if the difficulty spares the party their worst tricks',
  fort: 'Fortitude save', ref: 'Reflex save', will: 'Will save',
}
