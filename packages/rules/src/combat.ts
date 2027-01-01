// Weapons, attacks, opportunity, movement and turns.
import { finishCast } from './actions.ts'
import { criticalsOn } from './odds.ts'
import { perilsOn } from './harm.ts'
import { knowsTrap } from './traps.ts'
import { allOut, endAtEdge } from './pits.ts'
import { beginOnGround, groundsUnder, meetGrounds, movedOnGround } from './ground.ts'
import type { CountedPart, Part } from './bonus.ts'
import type { Confirmation, EventOf, Veil } from './events.ts'
import { stack } from './bonus.ts'
import { addMonster, inSlot, refresh } from './build.ts'
import type { DamagePart } from './moments.ts'
import type { Content } from './content.ts'
import { parseDice } from './expr.ts'
import { facesOf, goodFaces, type Roll } from './faces.ts'
import { SIZES, type Ability, type DamageType, type NaturalAttack, type Weapon, type Feature } from './schema.ts'
import { notice } from './secrets.ts'
import { recognise } from './lore.ts'
import { isWonOver } from './control.ts'
import { atPeace, endTruces, enmityOf, makeTruces, partySide, setEnmity, standing, watchTruces, type Enmity } from './sides.ts'
import { takeUpArms } from './sets.ts'
import * as space from './space.ts'
import type { AttackSlot, Encounter, Fixture, Point, Turn } from './state.ts'
import { resizeDamage, sizeOf } from './stats.ts'
import { naturalRef, Refusal, RuleError, type Query, type World } from './world.ts'

export function fight(w: World): Encounter {
  if (!w.state.encounter) throw new Refusal('there is no fight going on')
  return w.state.encounter
}

// ---- weapons ----

export interface Profile {
  ref: string
  name: string
  dice: string
  types: DamageType[]
  crit: [number, number]
  ranged: boolean
  /** Range increment in feet. */
  range: number
  reach: space.ThreatRange
  ability: Ability
  strength: number
  touch: boolean
  tags: string[]
  weapon: Weapon | null
}

/** What a weapon is in the rules: the kind it names, or itself. */
export const weaponKind = (content: Content, base: string): string => content.item(base).weapon?.kind ?? base
/** Whatever is said of any of these is said of the weapon: itself, and the kind it is of. */
export const weaponNames = (content: Content, base: string): string[] => [...new Set([base, weaponKind(content, base)])]
/** What somebody has chosen for this kind of weapon, such as Weapon Focus. */
export const weaponFeats = (w: World, id: string, base: string): Feature[] => {
  const names = weaponNames(w.content, base)
  const found = w.actives(id).filter((it) => it.owner === id && typeof it.instance.state['choice'] === 'string' && names.includes(it.instance.state['choice']))
  return [...new Map(found.map(({ feature }) => [feature.id, feature])).values()]
}
export function profile(w: World, id: string, ref: string, options: { thrown?: boolean; offHand?: boolean } = {}): Profile {
  const creature = w.creature(id)
  const reach = w.stat(id, 'reach').total
  const nimble = (light: boolean): Ability => (light && w.rule(id, 'finesse') && w.mod(id, 'dex') > w.mod(id, 'str') ? 'dex' : 'str')
  if (ref.startsWith('natural:')) {
    const attacks = naturals(w, id)
    const attack = naturalAttack(w, id, ref)
    if (!attack) throw new RuleError(`${creature.name} has no such natural attack`)
    // A stat block is written for its own size, a feature for somebody of medium size, as weapons are.
    const steps = SIZES.indexOf(sizeOf(w, id)) - SIZES.indexOf(ref.includes('/') ? 'medium' : creature.size)
    const only = attacks.length === 1 && attack.count === 1
    return {
      ref, name: attack.name, dice: steps === 0 ? attack.damage : resize(attack.damage, steps), types: attack.types, crit: attack.crit, ranged: false, range: 0,
      reach: { min: 0, max: reach }, ability: attack.touch ? (w.rule(id, 'incorporeal') ? 'dex' : nimble(true)) : nimble(true),
      strength: attack.touch ? 0 : (attack.strength ?? (attack.secondary ? 0.5 : only ? 1.5 : 1)), touch: attack.touch,
      tags: ['melee', 'natural', 'light', ...(attack.touch ? ['touch'] : []), ...attack.types], weapon: null,
    }
  }
  if (ref === 'unarmed') {
    return {
      ref, name: 'Unarmed strike', dice: resize('1d3', SIZES.indexOf(sizeOf(w, id)) - SIZES.indexOf('medium')), types: ['bludgeoning'], crit: [20, 2], ranged: false, range: 0,
      reach: null, ability: nimble(true), strength: options.offHand ? 0.5 : 1, touch: false, tags: ['melee', 'unarmed', 'light', 'bludgeoning'], weapon: null,
    }
  }
  const item = w.itemState(ref)
  const definition = w.content.item(item.base)
  const { weapon } = definition
  if (!weapon) throw new RuleError(`${definition.name} is not a weapon`)
  const thrown = Boolean(options.thrown) && weapon.melee && weapon.range !== undefined
  const ranged = !weapon.melee || thrown
  const strength = !weapon.melee ? (weapon.strength ? 1 : 0) : options.offHand ? 0.5 : weapon.hands === 'two' ? 1.5 : 1
  return {
    ref, name: item.name ?? definition.name, dice: resize(weapon.damage, SIZES.indexOf(sizeOf(w, id)) - SIZES.indexOf('medium')), types: weapon.types, crit: weapon.crit as [number, number],
    ranged, range: weapon.range ?? 0, reach: weapon.melee ? (weapon.reach ? { min: 5, max: reach * 2 } : { min: 0, max: reach }) : null,
    ability: ranged ? 'dex' : nimble(weapon.hands === 'light' || weapon.finesse), strength, touch: false,
    tags: [ranged ? 'ranged' : 'melee', ...(thrown ? ['thrown'] : []), 'manufactured', weapon.training, { light: 'light', one: 'one-handed', two: 'two-handed' }[weapon.hands], ...weapon.types, ...weaponNames(w.content, item.base), ...definition.tags],
    weapon,
  }
}
function resize(dice: string, steps: number): string {
  const { bonus } = parseDice(dice)
  const plain = dice.replace(/\s*[+-]\s*\d+$/, '')
  return resizeDamage(plain, steps) + (bonus ? `${bonus > 0 ? '+' : ''}${bonus}` : '')
}

const held = (w: World, id: string, slot: 'main-hand' | 'off-hand'): string | null => {
  const item = inSlot(w, id, slot)
  return item && w.rule(id, 'holds-weapons') && w.content.item(item.base).weapon ? item.id : null
}
export interface Natural { ref: string; attack: NaturalAttack; /** Those that take its place against some. */ instead: Omit<Natural, 'instead'>[] }
/** Natural attacks from the stat block and from features, each with its name for commands. Those that are only `against` some stand under the one whose place they take. */
export function naturals(w: World, id: string): Natural[] {
  const { definition } = w.creature(id)
  const own = definition ? w.content.creature(definition).attacks.map((attack, index) => ({ ref: `natural:${index}`, attack })) : []
  const gained = w.actives(id).filter((active) => active.feature.attacks.length > 0 && w.holds(active.feature.when, active, {}))
    .flatMap((active) => active.feature.attacks.map((attack, index) => ({ ref: `${naturalRef(active.feature.id)}/${index}`, attack })))
  const all: Natural[] = []
  for (const it of [...own, ...gained]) {
    if (it.attack.against === undefined) all.push({ ...it, instead: [] })
    else all.at(-1)?.instead.push(it)
  }
  return all
}
/** A natural attack by its name for commands, also one that takes the place of another. */
export const naturalAttack = (w: World, id: string, ref: string): NaturalAttack | undefined => naturals(w, id).flatMap((it) => [it, ...it.instead]).find((it) => it.ref === ref)?.attack
/** What somebody really strikes with if they attack this target with this weapon: a natural attack may give way to another one. */
export function weaponAgainst(w: World, id: string, target: string, weapon: string): string {
  if (!weapon.startsWith('natural:')) return weapon
  const it = naturals(w, id).find(({ ref, instead }) => ref === weapon || instead.some((other) => other.ref === weapon))
  return it ? (it.instead.find(({ attack }) => w.is(target, attack.against!)) ?? it).ref : weapon
}
/** The weapon used when nothing else is said: the one in hand, the first natural attack, or fists. */
export function mainWeapon(w: World, id: string): string {
  return held(w, id, 'main-hand') ?? naturals(w, id)[0]?.ref ?? held(w, id, 'off-hand') ?? 'unarmed'
}
export function weaponsOf(w: World, id: string): string[] {
  const hands = [held(w, id, 'main-hand'), held(w, id, 'off-hand')].filter((ref) => ref !== null)
  const all = [...hands, ...naturals(w, id).map(({ ref }) => ref)]
  return all.length > 0 ? all : ['unarmed']
}
/** The widest area this creature threatens. */
export function threatRange(w: World, id: string): space.ThreatRange {
  if (w.creature(id).dead || !w.rule(id, 'can-act') || !w.rule(id, 'can-attack') || !w.rule(id, 'threatens')) return null
  const ranges = weaponsOf(w, id).map((ref) => (ref === 'unarmed' && w.rule(id, 'unarmed-threatens') ? { min: 0, max: w.stat(id, 'reach').total } : profile(w, id, ref).reach)).filter((r) => r !== null)
  if (ranges.length === 0) return null
  return { min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)) }
}
function opportunityWeapon(w: World, id: string, squares: Point[]): string | null {
  return weaponsOf(w, id).find((ref) => {
    const { reach } = profile(w, id, ref)
    const range = ref === 'unarmed' && w.rule(id, 'unarmed-threatens') ? { min: 0, max: w.stat(id, 'reach').total } : reach
    return space.threatens(w, id, squares, range)
  }) ?? null
}

// ---- seeing ----

export function sees(w: World, id: string, other: string): boolean {
  if (id === other) return true
  if (w.rule(id, 'blind')) return false
  return !w.rule(other, 'invisible') || Boolean(w.rule(other, 'outlined')) || Boolean(w.rule(id, 'sees-invisible'))
}
/** What little light hides, in percent. Those who see in the dark do not care. */
export function shade(w: World, id: string, target: string, distance = w.distance(id, target)): number {
  const light = space.lightOn(w, target)
  if (light === null || distance <= Number(w.rule(id, 'darkvision'))) return 0
  return light === 'dark' ? 50 : w.rule(id, 'low-light-vision') ? 0 : 20
}
/** What hides the target from this attack, if anything does. Several things don't add up: the strongest counts. */
export function veilOver(w: World, attacker: string, target: string, query: Query, distance?: number): Veil | null {
  if (w.rule(attacker, 'ignores-concealment', query)) return null
  const at = w.state.encounter?.positions
  const inFight = at?.[attacker] !== undefined && at[target] !== undefined
  const veils: Veil[] = [
    { chance: sees(w, attacker, target) ? 0 : 50, why: w.rule(attacker, 'blind') ? 'blind' : 'unseen' },
    { chance: inFight ? shade(w, attacker, target, distance) : 0, why: inFight && space.lightOn(w, target) === 'dark' ? 'dark' : 'dim' },
    ...[...w.modifiers(target, 'miss-chance', { tags: query.tags ?? [], target: attacker }), ...w.modifiers(attacker, 'attacks-miss', { tags: query.tags ?? [], target })].map((m) => ({ chance: m.value, why: m.source.split('/')[0]! })),
  ]
  const thickest = veils.reduce((most, veil) => (veil.chance > most.chance ? veil : most))
  return thickest.chance > 0 ? thickest : null
}
export function isFlatFooted(w: World, id: string): boolean {
  if (w.rule(id, 'never-flat-footed')) return false
  const { encounter } = w.state
  return Boolean(w.rule(id, 'flat-footed')) || (encounter !== null && encounter.winner === null && !encounter.acted.includes(id))
}
export function losesDex(w: World, target: string, attacker: string): boolean {
  if (w.rule(target, 'helpless')) return true
  if (w.rule(target, 'never-flat-footed')) return Boolean(w.rule(target, 'loses-dex'))
  return isFlatFooted(w, target) || Boolean(w.rule(target, 'loses-dex')) || !sees(w, target, attacker)
}

// ---- one attack ----

export interface AttackOptions {
  attacker: string
  target: string
  slot: AttackSlot
  thrown?: boolean
  opportunity?: boolean
  tags?: string[]
  /** Changes the weapon for this attack only, for example a melee weapon that flies through the air. */
  as?: Partial<Profile>
}
export interface Preview {
  /** Attack bonus with its parts, and the AC it goes against. */
  bonus: number
  parts: ReturnType<typeof stack>['parts']
  ac: number
  acParts: ReturnType<typeof stack>['parts']
  /** What makes it miss although it would hit, or null. */
  veil: Veil | null
  tags: string[]
  cover: 0 | 1 | 2
  profile: Profile
}
/** With whom somebody flanks a target right now. Nobody outside of a fight. */
export function partnersIn(w: World, attacker: string, target: string): string[] {
  const at = w.state.encounter?.positions
  return at?.[attacker] && at[target] ? [...space.flankersWith(w, attacker, target, threatRange)] : []
}
/** Everything about an attack that is known before the dice fall. `profile.ref` is what it is really struck with. */
export function previewAttack(w: World, options: AttackOptions): Preview {
  const { attacker, target } = options
  const slot = { ...options.slot, weapon: weaponAgainst(w, attacker, target, options.slot.weapon) }
  const p = { ...profile(w, attacker, slot.weapon, { ...(options.thrown ? { thrown: true } : {}), offHand: slot.offHand }), ...options.as }
  const inFight = w.state.encounter !== null && w.state.encounter.positions[attacker] !== undefined && w.state.encounter.positions[target] !== undefined
  const distance = inFight ? w.distance(attacker, target) : 5
  const tags = [...p.tags, 'attack', ...(options.opportunity ? ['opportunity'] : []), ...(options.tags ?? []), ...(slot.offHand ? ['off-hand'] : [])]
  if (distance <= 30) tags.push('within-30')
  if (!p.ranged && inFight && space.flanks(w, attacker, target, threatRange)) tags.push('flanking')
  if (!p.ranged && inFight && space.isAbove(w, attacker, target)) tags.push('higher-ground')
  if (losesDex(w, target, attacker)) tags.push('denied-dex')
  const query: Query = { tags, target, weapon: slot.weapon, ability: p.ability, strength: p.strength }
  const extra: Part[] = []
  const add = (value: number, label: string) => value !== 0 && extra.push({ value, type: 'untyped', label, source: `situation/${label}` })
  const named = slot.because ?? []
  add(slot.penalty - named.reduce((sum, it) => sum + it.value, 0), slot.label)
  for (const it of named) add(it.value, it.label)
  if (tags.includes('flanking')) add(2, 'flanking')
  if (tags.includes('higher-ground')) add(1, 'higher ground')
  if (!sees(w, target, attacker)) add(2, 'unseen')
  if (inFight && space.isSqueezing(w, attacker)) add(-4, 'squeezing')
  if (p.ranged) {
    add(-2 * Math.max(0, Math.ceil(distance / Math.max(5, p.range)) - 1), 'range')
    if (inFight && engaged(w, target, attacker)) add(Number(w.rule(attacker, 'into-melee-penalty', query)), 'into melee')
  }
  if (p.weapon && !w.rule(attacker, 'proficient', { tags: [p.weapon.training, ...weaponNames(w.content, w.itemState(slot.weapon).base)] })) add(-4, 'not proficient')
  for (const worn of w.worn(attacker)) {
    const armor = w.content.item(worn.base).armor
    if (armor && armor.checkPenalty < 0 && !w.rule(attacker, 'proficient', { tags: [armor.kind, worn.base] })) add(armor.checkPenalty, 'untrained armor')
  }
  const attack = w.stat(attacker, 'attack', query)
  const attackTotal = stack([...attack.parts, ...extra])

  const acTags = [...tags, ...(p.touch ? ['touch'] : []), ...(tags.includes('denied-dex') ? ['flat-footed'] : [])]
  const ac = w.stat(target, 'ac', { tags: acTags, target: attacker, weapon: slot.weapon })
  const situation: Part[] = []
  const addAc = (value: number, label: string) => situation.push({ value, type: 'untyped', label, source: `situation/${label}` })
  const cover = inFight ? space.coverFor(w, attacker, target, p.ranged) : 0
  if (cover === 1 && !w.rule(attacker, 'ignores-cover', query)) addAc(4, 'cover')
  if (inFight && space.isSqueezing(w, target)) addAc(-4, 'squeezing')
  if (w.rule(target, 'prone')) addAc(p.ranged ? 4 : -4, 'prone')
  else if (w.rule(target, 'helpless') && !p.ranged) addAc(-4, 'helpless')
  const acTotal = stack([...ac.parts, ...situation])
  return { bonus: attackTotal.total, parts: attackTotal.parts, ac: acTotal.total, acParts: acTotal.parts, veil: veilOver(w, attacker, target, query, distance), tags, cover, profile: p }
}
/** Chance to hit in percent, from what is known. Abilities that step in after the roll are not included. */
export function hitChance(w: World, preview: Preview, attacker: string): number {
  return Math.round((goodFaces(facesOf(attackRoll(w, preview, attacker))) / 20) * (100 - (preview.veil?.chance ?? 0)))
}
/** No critical hit on this one: by their nature, or because the difficulty has none. */
export const spared = (w: World, target: string, attacker: string, tags: string[]): boolean => criticalsOn(w, target) === 'none' || Boolean(w.rule(target, 'crit-immune', { tags, target: attacker }))
/** An attack as the die sees it. `query` names the target, `bonus` is what the roll itself added. */
export function attackRoll(w: World, preview: Preview, attacker: string, query: Query = {}, bonus = 0): Roll {
  const immune = query.target !== undefined && spared(w, query.target, attacker, preview.tags)
  return {
    goal: preview.ac, bonus: preview.bonus + bonus, one: Boolean(w.rule(attacker, 'natural-one-misses', query)), twenty: Boolean(w.rule(attacker, 'natural-twenty-hits', query)),
    threat: immune ? 21 : threatLow(w, attacker, preview.profile, query),
  }
}
/**
 * Is the target in melee with a friend of the shooter? It is if either of the two threatens the other. Somebody helpless only counts while being attacked.
 * A friend who is 10 feet away or more leaves room enough for the shot.
 */
export function engaged(w: World, target: string, shooter: string): boolean {
  const threatens = (id: string, other: string) => space.threatens(w, id, space.squaresOf(w, other), threatRange(w, id))
  const attacks = (id: string, other: string) => w.state.encounter?.turns[id]?.struck?.includes(other) ?? false
  const counts = (id: string, other: string) => (w.isUp(id) && !w.rule(id, 'helpless')) || attacks(other, id)
  return w.present().some((id) => id !== shooter && id !== target && !w.creature(id).dead && w.isAlly(id, shooter) && !w.isAlly(id, target)
    && w.distance(id, target) < 10 && (threatens(id, target) || threatens(target, id)) && counts(id, target) && counts(target, id))
}

export function threatLow(w: World, attacker: string, p: Profile, query: Query): number {
  const width = 21 - p.crit[0]
  return 21 - width * Number(w.rule(attacker, 'crit-range-factor', query)) - Number(w.rule(attacker, 'crit-range-bonus', query))
}

export function resolveAttack(w: World, options: AttackOptions): 'hit' | 'critical' | 'miss' | 'stopped' {
  const { attacker, target } = options
  const slot = { ...options.slot, weapon: weaponAgainst(w, attacker, target, options.slot.weapon) }
  const facts = { attacker, target, weapon: slot.weapon }
  if (w.emit('attack.declared', { ...facts, tags: previewAttack(w, options).tags, prevented: false }).prevented) return 'stopped'
  if (!w.isUp(attacker) || w.creature(target).dead) return 'stopped'
  const p = previewAttack(w, options)
  const turn = w.state.encounter?.turns[attacker]
  if (turn && !p.profile.ranged && !turn.struck?.includes(target)) turn.struck = [...(turn.struck ?? []), target]
  const query: Query = { tags: p.tags, target, weapon: slot.weapon, ability: p.profile.ability, strength: p.profile.strength }
  const roll = w.d20(attacker, 'attack', p.tags)
  const bonus = p.bonus + roll.bonus
  const total = roll.natural + bonus
  const autoMiss = roll.natural === 1 && w.rule(attacker, 'natural-one-misses', query)
  const autoHit = roll.natural === 20 && w.rule(attacker, 'natural-twenty-hits', query)
  let hit = !autoMiss && (autoHit || total >= p.ac)
  const veil = hit && p.veil ? { ...p.veil, rolled: w.die(100) } : null
  const concealed = veil !== null && veil.rolled <= veil.chance
  if (concealed) hit = false
  let critical = false
  let confirm: Confirmation | null = null
  if (hit && roll.natural >= threatLow(w, attacker, p.profile, query) && !spared(w, target, attacker, p.tags)) {
    const threat = w.emit('crit.threatened', { ...facts, tags: p.tags, confirmed: w.rule(attacker, 'crit-confirms', query) ? true : null })
    if (threat.confirmed === null) {
      const second = w.d20(attacker, 'confirm', p.tags)
      const only = w.modifiers(attacker, 'attack', { ...query, tags: [...p.tags, 'confirm-only'] }).filter((m) => !p.parts.some((q) => q.source === m.source)).map((m) => ({ ...m, counts: true }))
      const bonus = p.bonus + second.bonus + only.reduce((sum, m) => sum + m.value, 0)
      confirm = { natural: second.natural, bonus, total: second.natural + bonus, parts: [...p.parts, ...only] }
      critical = second.natural === 20 || (second.natural !== 1 && confirm.total >= p.ac)
    } else critical = threat.confirmed
  }
  let negated = false
  if (hit) {
    const event = w.emit('attack.hit', { ...facts, tags: p.tags, natural: roll.natural, bonus, total, ac: p.ac, critical, negated: false })
    negated = event.negated
    critical = event.critical
  }
  const outcome = negated ? 'negated' : critical ? 'critical' : hit ? 'hit' : concealed ? 'concealed' : 'miss'
  w.log({
    type: 'attack', attacker, target, weapon: slot.weapon, label: p.profile.name, ranged: p.profile.ranged, touch: p.profile.touch, opportunity: options.opportunity ?? false, ...(p.tags.includes('charge') ? { charge: true } : {}),
    natural: roll.natural, bonus, total, ac: p.ac, outcome, confirm, parts: p.parts, acParts: p.acParts, ...(veil ? { veil } : {}), faces: facesOf(attackRoll(w, p, attacker, query, roll.bonus)), ...(p.profile.dice === '0' ? {} : { dice: p.profile.dice }),
  })
  if (!hit || negated) {
    if (!negated) w.emit('attack.missed', { ...facts, tags: p.tags, natural: roll.natural, bonus, total, ac: p.ac })
    return 'miss'
  }
  let multiplier = 1
  if (critical) {
    multiplier = w.emit('crit.confirmed', { ...facts, tags: p.tags, multiplier: p.profile.crit[1] + w.stat(attacker, 'crit.multiplier', query).total }).multiplier
  }
  const damage = w.stat(attacker, 'damage.weapon', query)
  const { count, sides, bonus: fixed } = parseDice(p.profile.dice)
  const results = Array.from({ length: multiplier * count }, () => w.die(sides))
  const rolled = results.reduce((sum, n) => sum + n, 0)
  const parts: DamagePart[] = p.profile.dice === '0' ? [] : [{
    amount: Math.max(1, rolled + (fixed + damage.total) * multiplier), type: p.profile.types[0]!, alsoTypes: p.profile.types.slice(1), label: p.profile.name,
    ...(multiplier > 1 ? { extra: (multiplier - 1) / multiplier } : {}), work: { dice: p.profile.dice, results, times: multiplier, parts: damage.parts },
  }]
  if (turn && !options.opportunity) turn.hits.push({ weapon: slot.weapon, label: slot.label, target })
  const tags = critical ? [...p.tags, 'critical'] : p.tags
  w.damage({ target, source: attacker, parts, tags, weapon: slot.weapon, critical })
  return critical ? 'critical' : 'hit'
}

// ---- opportunity ----

export function mayTakeOpportunity(w: World, id: string, against: string, squares: Point[]): string | null {
  return opportunitiesLeft(w, id) > 0 ? opportunityAgainst(w, id, against, squares) : null
}
/** The weapon for it, however often somebody has struck already. */
export function opportunityAgainst(w: World, id: string, against: string, squares: Point[]): string | null {
  if (fight(w).winner !== null || w.isAlly(id, against) || !w.rule(id, 'can-attack') || !w.rule(id, 'threatens') || !sees(w, id, against)) return null
  return opportunityWeapon(w, id, squares)
}
/** How many attacks of opportunity somebody has left this round. */
export function opportunitiesLeft(w: World, id: string): number {
  const { encounter } = w.state
  if (!encounter || encounter.winner !== null || !w.isUp(id) || !w.rule(id, 'can-act') || (isFlatFooted(w, id) && !w.rule(id, 'opportunity-while-flat-footed'))) return 0
  return Math.max(0, Number(w.rule(id, 'opportunity-attacks')) - (encounter.opportunities[id] ?? 0))
}
export type ProvokedBy = 'moving' | 'casting' | 'shooting' | 'maneuver' | 'standing-up' | 'item' | 'opening'
/** An attack of opportunity that would come. `at`: where the one it strikes would stand by then. `chance`: to hit, in percent. */
export interface Foreseen { who: string; at: Point; chance: number; reason: ProvokedBy }
/** Somebody lowers their guard. Whoever threatens the squares may strike: see `reaction.opportunity`. `already`: who has had this chance, such as during the same walk. */
export function provoke(w: World, provoker: string, reason: ProvokedBy, options: { squares?: Point[]; already?: Set<string>; only?: string } = {}): void {
  if (!w.state.encounter) return
  const squares = options.squares ?? space.squaresOf(w, provoker)
  if (w.run.foreseen) {
    for (const id of w.present()) {
      if (id === provoker || options.already?.has(id) || (options.only ?? id) !== id || opportunitiesLeft(w, id) <= w.run.foreseen.filter((it) => it.who === id).length) continue
      const weapon = opportunityAgainst(w, id, provoker, squares)
      const preview = weapon && previewAttack(w, { attacker: id, target: provoker, slot: { weapon, label: 'attack of opportunity', penalty: 0, offHand: false }, opportunity: true, tags: [`provoked-by-${reason}`] })
      if (!preview || preview.cover === 2) continue
      w.run.foreseen.push({ who: id, at: { ...fight(w).positions[provoker]! }, chance: hitChance(w, preview, id), reason })
      options.already?.add(id)
    }
    return
  }
  const already = [...(options.already ?? [])]
  w.emit('opportunity.given', { provoker, reason, squares, already, only: options.only ?? null })
  for (const id of already) options.already?.add(id)
}
/** What a hit with this does on average. */
export function averageHit(w: World, attacker: string, target: string, { profile: p, tags }: Pick<ReturnType<typeof previewAttack>, 'profile' | 'tags'>): number {
  if (p.dice === '0') return 0
  const { count, sides, bonus } = parseDice(p.dice)
  return Math.max(1, (count * (sides + 1)) / 2 + bonus + w.stat(attacker, 'damage.weapon', { tags, target, weapon: p.ref, ability: p.ability, strength: p.strength }).total)
}

// ---- full attacks ----

export const holdsTwo = (w: World, id: string): boolean => held(w, id, 'main-hand') !== null && held(w, id, 'off-hand') !== null
/** Whether they want every attack with the weapon in hand to be a full one, as long as there is time for it. */
export const attacksFully = (w: World, id: string): boolean =>
  Boolean(w.rule(id, 'attacks-fully', { tags: [...profile(w, id, mainWeapon(w, id)).tags, ...(holdsTwo(w, id) ? ['both-hands'] : [])] }))
/** Styles beyond the plain full attack: two-weapon fighting and those that come from features. */
export function attackStyles(w: World, id: string): { id: string; name: string }[] {
  const styles: { id: string; name: string }[] = []
  if (holdsTwo(w, id)) styles.push({ id: 'two-weapon', name: 'Two weapons' })
  for (const active of w.actives(id)) if (active.feature.tags.includes('full-attack-style') && !styles.some((s) => s.id === active.feature.id)) styles.push({ id: active.feature.id, name: active.feature.name })
  return styles
}
/** On natural attacks that go along with others: -5, or less for whoever has learned to use them together. */
export const secondaryPenalty = (w: World, id: string): number => Math.min(0, -5 + Number(w.rule(id, 'secondary-penalty-reduction')))
export function fullAttack(w: World, id: string, style: string[] = []): AttackSlot[] {
  const attacks: AttackSlot[] = []
  const main = held(w, id, 'main-hand')
  const natural = naturals(w, id)
  if (main || natural.length === 0) {
    const weapon = main ?? held(w, id, 'off-hand') ?? 'unarmed'
    const bab = w.stat(id, 'bab').total
    const count = Math.max(1, Math.min(Number(w.rule(id, 'max-iterative-attacks')), Math.ceil(bab / 5)))
    const off = held(w, id, 'off-hand')
    const both = (style.includes('two-weapon') || Boolean(w.rule(id, 'both-hands'))) && main !== null && off !== null
    let mainPenalty = 0
    let offPenalty = 0
    const trained = Number(w.rule(id, 'two-weapon-penalty-reduction'))
    if (both) {
      const light = w.content.item(w.itemState(off).base).weapon!.hands === 'light'
      mainPenalty = (light ? -4 : -6) + (trained > 0 ? 2 : 0)
      offPenalty = (light ? -8 : -10) + (trained > 0 ? 6 : 0)
    }
    for (let i = 0; i < count; i++) attacks.push({ weapon, label: i === 0 ? 'first attack' : `attack ${i + 1}`, penalty: mainPenalty - 5 * i, ...(mainPenalty ? { because: [{ value: mainPenalty, label: 'two weapons' }] } : {}), offHand: false })
    if (both) for (let i = 0; i < Math.max(1, trained); i++) attacks.push({ weapon: off, label: 'off hand', penalty: offPenalty - 5 * i, because: [{ value: offPenalty, label: 'two weapons' }], offHand: true })
  }
  const second = secondaryPenalty(w, id)
  natural.forEach(({ ref, attack }) => {
    // Hands that hold a weapon can't claw at the same time.
    if (main && /claw|slam|talon/i.test(attack.name)) return
    for (let i = 0; i < attack.count; i++) {
      attacks.push({ weapon: ref, label: attack.name.toLowerCase(), penalty: attack.secondary || main ? second : 0, ...((attack.secondary || main) && second !== 0 ? { because: [{ value: second, label: 'secondary attack' }] } : {}), offHand: false })
    }
  })
  return w.emit('attacks.assembling', { attacker: id, attacks, style }).attacks
}

// ---- movement ----

export function threatenedSquares(w: World, mover: string): Set<string> {
  const m = space.map(w)
  const set = new Set<string>()
  for (const id of w.present()) {
    if (id === mover || w.isAlly(id, mover) || !w.isUp(id)) continue
    const range = threatRange(w, id)
    if (!range) continue
    const at = fight(w).positions[id]!
    const reach = Math.ceil(range.max / 5) + 1
    const side = space.sideOf(w, id)
    for (let x = at.x - reach; x < at.x + side + reach; x++) {
      for (let y = at.y - reach; y < at.y + side + reach; y++) {
        for (const p of space.floorsAt(m, x, y)) if (space.isOpen(m, p) && space.threatens(w, id, [p], range)) set.add(space.keyOf(p))
      }
    }
  }
  return set
}

/** Walks a path square by square. Stops early if something on the way ends the movement. */
export function walk(w: World, id: string, path: Point[], kind: 'move' | 'step' | 'charge' | 'withdraw'): boolean {
  const encounter = fight(w)
  const already = new Set<string>()
  for (const [index, to] of path.entries()) {
    const from = encounter.positions[id]!
    const safe = kind === 'step' || (kind === 'withdraw' && index === 0) || !w.rule(id, 'provokes-by-moving')
    const event = w.emit('movement.leaving-square', { mover: id, from: space.keyOf(from), to: space.keyOf(to), provokes: !safe })
    if (event.provokes) {
      const prone = w.rule(id, 'prone')
      provoke(w, id, 'moving', { already })
      if (!w.isUp(id) || !w.rule(id, 'can-act') || !w.rule(id, 'can-move') || (w.rule(id, 'prone') && !prone)) return false
    }
    const [under, lay] = [groundsUnder(w, id), w.rule(id, 'prone')]
    encounter.positions[id] = { x: to.x, y: to.y, layer: to.layer }
    w.touch()
    w.log({ type: 'moved', who: id, from: { ...from }, to: { ...encounter.positions[id]! }, kind })
    const { stops } = w.emit('movement.entered-square', { mover: id, from: space.keyOf(from), to: space.keyOf(to), stops: false })
    const sprung = movedOnGround(w, id, under)
    const unknown = Object.values(w.state.zones).filter((zone) => zone.trap?.is === 'armed' && !knowsTrap(w.state, zone, w.creature(id).side)).map((zone) => zone.id)
    notice(w, id)
    triggerReady(w, 'enemy-approaches', id)
    // Nobody walks on into a trap they have just seen.
    const seen = unknown.length > 0 && w.isUp(id) && perilsOn(w, id, path.slice(index + 1)).some((it) => unknown.includes(it.zone))
    if (stops || sprung || seen || (!lay && w.rule(id, 'prone')) || !w.isUp(id) || !w.rule(id, 'can-act') || !w.rule(id, 'can-move')) return false
  }
  return true
}
/** Pushes somebody straight away from `by`, up to so many squares, and over an edge if there is one. */
export function push(w: World, id: string, by: string, squares: number): void {
  const encounter = fight(w)
  const { path, falls } = space.pushPath(w, id, by, squares)
  for (const to of falls ? [...path, falls.to] : path) {
    const from = { ...encounter.positions[id]! }
    const under = groundsUnder(w, id)
    encounter.positions[id] = { ...to }
    w.touch()
    w.log({ type: 'moved', who: id, from, to: { ...to }, kind: 'pushed' })
    if (falls && to === falls.to) fall(w, id, falls.feet)
    if (w.creature(id).dead) return
    w.emit('movement.entered-square', { mover: id, from: space.keyOf(from), to: space.keyOf(to), stops: false })
    movedOnGround(w, id, under)
  }
}
/** The map is another one now. Whoever has lost the ground under their feet falls, and whoever stands in a wall is pushed out of it. */
export function changeMap(w: World, map: Encounter['map']): void {
  const encounter = fight(w)
  const before = encounter.map
  encounter.map = map
  w.touch()
  for (const id of w.present()) {
    const at = encounter.positions[id]!
    const gone = space.squaresAt(before, at, space.sideOf(w, id)).filter((p) => !space.isOpen(map, p))
    if (gone.length === 0 || w.creature(id).dead) continue
    const height = space.heightOf(before, at)
    // With one foot still on it, they jump back.
    const below = gone.length < space.sideOf(w, id) ** 2 ? undefined : space.floorsAt(map, at.x, at.y).filter((p) => space.heightOf(map, p) < height).sort((p, q) => space.heightOf(map, q) - space.heightOf(map, p))[0]
    const to = space.nearestFree(w, id, below ?? at)
    if (!to) continue
    const under = groundsUnder(w, id)
    encounter.positions[id] = to
    w.touch()
    w.log({ type: 'moved', who: id, from: { ...at }, to: { ...to }, kind: 'pushed' })
    const feet = height - space.heightOf(map, to)
    if (feet > 0) fall(w, id, feet)
    movedOnGround(w, id, under)
  }
}
/** What the ground does to somebody who comes down on it. `skill`: they jumped, and know how to land. */
export function fall(w: World, id: string, feet: number, skill?: string): number {
  const eased = skill !== undefined && feet >= 10 && !w.skillProblem(id, skill, 15) && w.skillCheck(id, skill, 15, { tags: ['falling'] }).success
  const dice = Math.min(20, Math.floor((feet - (eased ? 10 : 0)) / 10))
  if (dice <= 0) return 0
  const amount = w.damage({ target: id, source: id, tags: ['falling'], parts: [{ amount: w.roll('1d6', id, 'falling', dice, { use: 'damage' }), type: 'bludgeoning', label: `a fall of ${feet} feet` }] })
  if (amount > 0 && w.isUp(id) && !w.rule(id, 'prone')) w.applyFeature(id, 'feature.prone', { source: id })
  return amount
}
/** Whether their whole turn is a single action, as in a surprise round. Such a charge goes no further than their speed. */
export const isShort = (w: World, id: string): boolean => {
  const { standard, move } = newTurn(w, id, w.state.encounter?.surprise ?? false)
  return standard >= 1 && move < 1
}
/** How far somebody can charge now, in feet. */
export const chargeFeet = (w: World, id: string): number => w.stat(id, 'speed').total * (isShort(w, id) ? 1 : 2)
/** The straight run of a charge, or the reason why there is none. */
export function chargePath(w: World, id: string, target: string): Point[] | string {
  const most = chargeFeet(w, id)
  const m = space.map(w)
  const from = fight(w).positions[id]!
  const side = space.sideOf(w, id)
  const goal = space.squaresOf(w, target)
  const reach = profile(w, id, mainWeapon(w, id)).reach ?? { min: 0, max: w.stat(id, 'reach').total }
  // Nobody charges across a pit.
  const open = w.rule(id, 'flies') ? new Map<string, string>() : space.pits(w)
  let best: Point[] | null = null
  let bestLength = Infinity
  // Whoever is large stands on more squares than the one that is counted, all of them to the right and below.
  for (const to of space.floorsNear(m, goal, Math.max(reach.max, 5) + (side - 1) * 5)) {
    const { x, y } = to
    const squares = space.squaresAt(m, to, side)
    if (!space.withinReach(m, squares, goal, reach.max) || (reach.min > 0 && space.isAdjacent(m, squares, goal))) continue
    const length = space.gridDistance(x - from.x, y - from.y)
    if (length < 10 && space.fits(w, id, to)) return 'already too close to charge: it takes at least 10 feet'
    if (length < 10 || length > most || length >= bestLength || !space.fits(w, id, to)) continue
    const steps = Math.max(Math.abs(x - from.x), Math.abs(y - from.y))
    // Straight on the map; stairs may lead it to another floor.
    const path: Point[] = []
    for (let i = 1; i <= steps; i++) {
      const before = path.at(-1) ?? from
      const next = space.stepFrom(m, before, Math.round(from.x + ((x - from.x) * i) / steps) - before.x, Math.round(from.y + ((y - from.y) * i) / steps) - before.y)
      if (!next) break
      path.push(next)
    }
    if (path.length < steps || path.at(-1)!.layer !== to.layer || !path.every((p) => space.fits(w, id, p) && (open.size === 0 || !space.squaresAt(m, p, side).some((s) => open.has(space.keyOf(s))))) || space.pathCost(w, id, path) !== lengthOf(from, path)) continue
    best = path
    bestLength = length
  }
  return best ?? 'there is no free, straight line of at least 10 feet'
}
/** Why somebody cannot be charged from here, in a few words, with the way it would have to be and what is wrong on it. For whoever wants to see it: finding a run does not need this. */
export function chargeTrouble(w: World, id: string, target: string): { why: string; way: Point[]; bad: Point[] } {
  const most = chargeFeet(w, id)
  const m = space.map(w)
  const from = fight(w).positions[id]!
  const side = space.sideOf(w, id)
  const goal = space.squaresOf(w, target)
  const reach = profile(w, id, mainWeapon(w, id)).reach ?? { min: 0, max: w.stat(id, 'reach').total }
  const rough = space.roughFor(w, id)
  const seen = (p: Point) => space.occupants(w, p, id).filter((it) => sees(w, id, it))
  const ends = [...space.floorsNear(m, goal, Math.max(reach.max, 5) + (side - 1) * 5)]
    .filter((to) => { const squares = space.squaresAt(m, to, side); return space.withinReach(m, squares, goal, reach.max) && !(reach.min > 0 && space.isAdjacent(m, squares, goal)) })
    .map((to) => ({ to, length: space.gridDistance(to.x - from.x, to.y - from.y) }))
  const nearest = Math.min(...ends.map((e) => e.length))
  if (nearest < 10) return { why: 'too close to charge: it takes at least 10 feet', way: [], bad: [] }
  const tries = ends.filter((e) => e.length <= most).map(({ to, length }) => {
    const steps = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y))
    const [way, bad]: [Point[], Point[]] = [[], []]
    for (let i = 1; i <= steps; i++) {
      const before = way.at(-1) ?? from
      const flat = { x: Math.round(from.x + ((to.x - from.x) * i) / steps), y: Math.round(from.y + ((to.y - from.y) * i) / steps), layer: before.layer }
      const next = space.stepFrom(m, before, flat.x - before.x, flat.y - before.y)
      const at = next ?? flat
      way.push(at)
      const squares = space.squaresAt(m, at, side)
      const shut = squares.filter((s) => !space.isOpen(m, s) || space.occupants(w, s, id).length > 0 || rough.has(space.keyOf(s)))
      if (shut.length > 0) bad.push(...shut)
      else if (!next) bad.push(at)
    }
    return { way, bad, length, line: Math.hypot(to.x - from.x, to.y - from.y) }
  }).sort((a, b) => a.bad.length - b.bad.length || a.length - b.length || a.line - b.line)
  const [best] = tries
  if (!best) return { why: `too far to charge: ${nearest} feet, and ${most} are possible`, way: [], bad: [] }
  const { way, bad } = best
  const who = bad.flatMap(seen)[0]
  const why = who ? `${w.name(who)} is in the way` : bad.length > 0 && bad.every((p) => space.isOpen(m, p) && rough.has(space.keyOf(p)) && space.occupants(w, p, id).length === 0) ? 'difficult ground in the way' : bad.length > 0 ? 'something is in the way' : 'no free, straight line'
  return { why, way, bad }
}
/** Feet of a way, whatever the ground. Every second diagonal step counts double. `before`: diagonals of this walk that are already done. */
export function lengthOf(from: Point, path: Point[], before = 0): number {
  const diagonals = path.filter((p, i) => p.x !== (path[i - 1] ?? from).x && p.y !== (path[i - 1] ?? from).y).length
  return (path.length + Math.floor((diagonals + before) / 2)) * 5
}

// ---- turns ----

export function newTurn(w: World, id: string, surprise: boolean): Turn {
  const slow = surprise || Boolean(w.rule(id, 'single-action'))
  const moveOnly = Boolean(w.rule(id, 'move-only'))
  const extra = (name: string) => Number(w.rule(id, `extra-${name}-actions`))
  return {
    standard: moveOnly ? 0 : 1 + extra('standard'), move: slow && !moveOnly ? 0 : 1 + extra('move'), swift: 1 + extra('swift'),
    moved: false, stepped: false, attacks: [], hits: [], started: true, ...(slow ? { single: true as const } : {}),
  }
}
/** Whoever is down to a single action, or to moving, in the middle of a turn: what has been done counts, and a full attack ends. */
export function limitTurns(w: World): void {
  const encounter = fight(w)
  for (const id of new Set([currentActor(encounter), ...encounter.waiting, ...encounter.ended])) {
    const turn = id === null ? undefined : encounter.turns[id]
    if (id === null || !turn || !w.state.creatures[id] || w.creature(id).dead) continue
    const moveOnly = Boolean(w.rule(id, 'move-only'))
    const single = !turn.single && Boolean(w.rule(id, 'single-action'))
    if (moveOnly ? turn.standard <= 0 : !single) continue
    if (moveOnly) turn.standard = 0
    else {
      const whole = (name: string) => 1 + Number(w.rule(id, `extra-${name}-actions`))
      const spent = whole('standard') - turn.standard + whole('move') - Math.max(0, turn.move)
      turn.single = true
      turn.standard = Math.min(turn.standard, Math.max(0, whole('standard') - spent))
      turn.move = Math.min(turn.move, 0)
    }
    finishAttacks(w, id)
    turn.attacks = []
    w.touch()
  }
}
export function startCombat(w: World, positions: Record<string, Point>, map: Encounter['map'], unaware: string[], more: { enmity?: Enmity[]; first?: string | undefined; fixtures?: Record<string, Fixture>; coming?: string[]; together?: readonly (readonly string[])[]; partyCanDie?: boolean; goOn?: boolean; place?: string | undefined } = {}): void {
  const ids = Object.keys(positions)
  w.state.encounter = {
    map, outcome: null, enmity: [], truces: [], gone: [], first: null, recognised: [], positions: {}, order: [], current: -1, round: 0, surprise: unaware.length > 0 && unaware.length < ids.length, unaware: unaware.filter((id) => !w.rule(id, 'acts-in-surprise')), acted: [], turns: {}, opportunities: {}, ready: {}, delaying: [], finished: [], fixtures: more.fixtures ?? {}, coming: more.coming ?? [], waiting: [], goOn: more.goOn ?? false, ended: [], casting: {}, winner: null, partyCanDie: more.partyCanDie ?? true, place: more.place ?? null,
  }
  const encounter = w.state.encounter
  setEnmity(encounter, more.enmity ?? [])
  // The figures walk to their squares; where two want the same one, the later one takes the next free.
  for (const id of ids) {
    w.creature(id)
    const at = space.nearestFree(w, id, positions[id]!)
    if (!at) throw new RuleError(`there is no room for ${w.name(id)}`)
    encounter.positions[id] = at
    w.touch()
    w.log({ type: 'joined', who: id, by: id, at: { ...at } })
  }
  for (const id of ids) {
    takeUpArms(w, id)
    refresh(w, id, 'combat')
    w.emit('combat.started', { who: id })
  }
  const lead = new Map((more.together ?? []).flatMap((group) => { const here = group.filter((id) => ids.includes(id)); return here.map((id) => [id, here[0]!] as const) }))
  const rolled = new Map<string, ReturnType<typeof rollInitiative>>()
  for (const id of ids) {
    const by = lead.get(id) ?? id
    if (!rolled.has(by)) rolled.set(by, rollInitiative(w, by))
    encounter.order.push({ creature: id, initiative: rolled.get(by)!.total })
  }
  const bonus = new Map(ids.map((id) => [id, w.stat(id, 'initiative').total]))
  const group = (id: string) => lead.get(id) ?? id
  encounter.order.sort((a, b) => b.initiative - a.initiative || bonus.get(b.creature)! - bonus.get(a.creature)! || (group(a.creature) === group(b.creature) ? (a.creature < b.creature ? -1 : 1) : group(a.creature) < group(b.creature) ? -1 : 1))
  // Whoever strikes the first blow does so in the surprise round. Afterwards the dice count.
  if (encounter.surprise && more.first !== undefined && encounter.positions[more.first] && !encounter.unaware.includes(more.first)) {
    encounter.first = more.first
    encounter.order.sort((a, b) => Number(b.creature === more.first) - Number(a.creature === more.first))
  }
  w.log({ type: 'initiative', order: structuredClone(encounter.order), rolls: [...rolled.values()] })
  makeTruces(w)
  for (const id of ids) notice(w, id)
  recognise(w)
  nextTurn(w)
}
function rollInitiative(w: World, id: string): EventOf<'initiative'>['rolls'][number] {
  const { total, parts } = w.stat(id, 'initiative')
  const roll = w.d20(id, 'initiative', ['initiative'])
  const bonus = total + roll.bonus
  return { who: id, natural: roll.natural, bonus, total: roll.natural + bonus, parts }
}
/** Whoever has heard of it and comes running: they roll, and act when the order comes to them. */
export function comeLate(w: World, creatures: Record<string, Point>, enmity: Enmity[] = []): void {
  const encounter = fight(w)
  setEnmity(encounter, enmity)
  for (const [id, at] of Object.entries(creatures)) {
    const place = space.nearestFree(w, id, at)
    if (!place) throw new RuleError(`there is no room for ${w.name(id)}`)
    encounter.positions[id] = place
    encounter.gone = encounter.gone.filter((other) => other !== id)
    encounter.coming = encounter.coming.filter((other) => other !== id)
    w.touch()
    takeUpArms(w, id)
    refresh(w, id, 'combat')
    w.emit('combat.started', { who: id })
    const rolled = rollInitiative(w, id)
    const initiative = rolled.total
    const found = encounter.order.findIndex((entry) => entry.initiative < initiative)
    const index = found < 0 ? encounter.order.length : found
    encounter.order.splice(index, 0, { creature: id, initiative })
    if (index <= encounter.current) encounter.current++
    // They come running: nobody catches them unprepared.
    encounter.acted.push(id)
    w.log({ type: 'joined', who: id, by: id, at: { ...place } })
    movedOnGround(w, id, [])
    notice(w, id)
  }
  recognise(w)
  makeTruces(w)
}
/** The fight does not wait for them any more. */
export function callOff(w: World, creatures: readonly string[]): void {
  const encounter = fight(w)
  encounter.coming = encounter.coming.filter((id) => !creatures.includes(id))
  w.touch()
  checkVictory(w)
}
/** Why somebody cannot get away from here, or null. */
export function escapeProblem(w: World, id: string): { by: string; feet: number } | null {
  const feet = Number(w.rule(id, 'escape-distance'))
  const by = w.present().find((other) => w.isUp(other) && !w.isAlly(id, other) && space.distanceBetween(w, id, other) < feet)
  return by === undefined ? null : { by, feet }
}
function takeOut(w: World, id: string, how: 'escaped' | 'spared' | 'let-go'): void {
  const encounter = fight(w)
  const index = encounter.order.findIndex((entry) => entry.creature === id)
  if (index >= 0) encounter.order.splice(index, 1)
  if (index >= 0 && index < encounter.current) encounter.current--
  for (const list of [encounter.positions, encounter.turns, encounter.casting, encounter.ready, encounter.opportunities]) delete list[id]
  encounter.waiting = encounter.waiting.filter((other) => other !== id)
  encounter.ended = encounter.ended.filter((other) => other !== id)
  encounter.gone.push(id)
  w.touch()
  w.log({ type: 'left', who: id, how })
}
/** Out of the fight, alive. */
export function escape(w: World, ids: string[], how: 'escaped' | 'spared' = 'escaped'): void {
  const encounter = fight(w)
  const acting = currentActor(encounter)
  for (const id of ids) takeOut(w, id, how)
  if (acting !== null && ids.includes(acting)) encounter.current--
  if (!checkVictory(w) && acting !== null && ids.includes(acting)) nextTurn(w)
}
/** Puts a creature into the running fight, acting right after `by`. */
export function joinCombat(w: World, id: string, by: string, at: Point): boolean {
  const encounter = fight(w)
  const place = space.nearestFree(w, id, at)
  if (!place) return false
  encounter.positions[id] = place
  const index = encounter.order.findIndex((entry) => entry.creature === by)
  encounter.order.splice(index + 1, 0, { creature: id, initiative: encounter.order[index]?.initiative ?? 0 })
  if (index + 1 <= encounter.current) encounter.current++
  encounter.acted.push(id)
  w.touch()
  w.log({ type: 'joined', who: id, by, at: { ...place } })
  movedOnGround(w, id, [])
  notice(w, id)
  recognise(w)
  return true
}

/** Puts a creature somewhere else at once, without crossing the squares between. */
export function teleport(w: World, id: string, at: Point): boolean {
  const encounter = fight(w)
  const from = encounter.positions[id]
  const place = space.nearestFree(w, id, at)
  if (!from || !place) return false
  const under = groundsUnder(w, id)
  encounter.positions[id] = place
  w.touch()
  w.log({ type: 'moved', who: id, from: { ...from }, to: { ...place }, kind: 'placed' })
  w.emit('movement.entered-square', { mover: id, from: space.keyOf(from), to: space.keyOf(place), stops: false })
  movedOnGround(w, id, under)
  notice(w, id)
  return true
}

/** Calls a creature into the fight. It belongs to `by`, acts right after it and disappears after some rounds. */
export function summon(w: World, by: string, definition: string, at: Point, rounds: number): string | null {
  const master = w.creature(by)
  const id = addMonster(w, definition, { side: w.sideOf(by), controller: w.handOf(by), link: { to: by, as: 'summon' } })
  if (w.state.encounter && !joinCombat(w, id, by, at)) {
    w.leave(id)
    return null
  }
  w.applyFeature(id, 'feature.summoned', { source: by, duration: { rounds }, silent: true })
  return id
}

export const currentActor = (encounter: Encounter): string | null => encounter.order[encounter.current]?.creature ?? null

/** `able`: whoever acts ends it by choice, and could go on. */
export function endTurn(w: World, able = true): void {
  const encounter = fight(w)
  const actor = currentActor(encounter)
  if (actor) {
    const follows = following(w, actor).length > 0
    if (able && follows && encounter.goOn && w.handOf(actor) === 'player') encounter.ended.push(actor)
    else {
      if (!follows) endForGood(w)
      finishAttacks(w, actor)
      turnOver(w, actor)
    }
  }
  if (!checkVictory(w)) nextTurn(w)
}
/** Somebody else acts now: nobody goes back to these turns any more, and what comes at the end of a turn happens. */
function endForGood(w: World): void {
  const encounter = fight(w)
  const { ended } = encounter
  encounter.ended = []
  for (const id of ended) {
    if (!w.state.creatures[id] || w.creature(id).dead) continue
    finishAttacks(w, id)
    turnOver(w, id)
  }
}
function turnOver(w: World, id: string): void {
  w.emit('turn.ended', { who: id })
  if (fight(w).positions[id]) endAtEdge(w, id)
}
export function finishAttacks(w: World, id: string): void {
  const turn = fight(w).turns[id]
  if (!turn || turn.hits.length === 0) return
  const { hits } = turn
  turn.hits = []
  turn.attacks = []
  w.emit('attacks.finished', { attacker: id, hits })
}
/** The next one acts, without the end of anybody's turn. */
export const passTurn = (w: World): void => nextTurn(w)
function nextTurn(w: World): void {
  const encounter = fight(w)
  for (let guard = 0; guard < 2000; guard++) {
    const [first] = encounter.ended
    if (first !== undefined && (!w.state.creatures[first] || following(w, first).length === 0)) {
      endForGood(w)
      if (checkVictory(w)) return
    }
    encounter.current++
    if (encounter.current >= encounter.order.length || encounter.round === 0) {
      if (encounter.round > 0 || encounter.current > 0) encounter.surprise = false
      encounter.current = 0
      encounter.round++
      w.state.clock++
      if (encounter.round > 1) encounter.surprise = false
      if (encounter.round > 1 && encounter.first !== null) {
        const [entry] = encounter.order.splice(encounter.order.findIndex((e) => e.creature === encounter.first), 1)
        const found = encounter.order.findIndex((e) => e.initiative < entry!.initiative)
        encounter.order.splice(found < 0 ? encounter.order.length : found, 0, entry!)
        encounter.first = null
      }
      endTruces(w)
      w.log({ type: 'round', round: encounter.round, surprise: encounter.surprise })
      // Effects of creatures that are not in the fight still run out.
      w.countDown(1, (creature) => !encounter.order.some((entry) => entry.creature === creature))
      for (const id of w.present()) w.emit('round.started', { who: id, round: encounter.round })
    }
    const actor = currentActor(encounter)
    if (actor === null) throw new RuleError('nobody is left to act')
    meetGrounds(w)
    if (encounter.waiting.includes(actor) ? resumeTurn(w, actor) : startTurn(w, actor)) return
    if (checkVictory(w)) return
  }
  throw new RuleError('nobody has been able to act for a very long time')
}
/**
 * Who can act right now, one after another or in turns: the acting creature and those that follow it without anybody in between,
 * if they are on its side and played by the same hand. The acting creature comes first. Last come those who have ended their turn and could still go on.
 */
export function together(w: World): string[] {
  const { encounter, creatures } = w.state
  const actor = encounter && encounter.winner === null ? currentActor(encounter) : null
  if (!encounter || !actor) return []
  const [side, hand] = [w.sideOf(actor), w.handOf(actor)]
  return [actor, ...following(w, actor), ...encounter.ended.filter((id) => creatures[id] && w.isUp(id) && w.sideOf(id) === side && w.handOf(id) === hand)]
}
/** Who acts next, without anybody in between who is not of the same side and hand as `like`. */
function following(w: World, like: string): string[] {
  const encounter = fight(w)
  const { creatures } = w.state
  const [side, hand] = [w.sideOf(like), w.handOf(like)]
  const group: string[] = []
  for (const { creature: id } of encounter.order.slice(encounter.current + 1)) {
    const creature = creatures[id]
    if (!creature || creature.dead || encounter.ended.includes(id)) continue
    if (w.sideOf(id) !== side || w.handOf(id) !== hand) break
    if (w.isUp(id) && !(encounter.surprise && encounter.unaware.includes(id))) group.push(id)
  }
  return group
}
/** Lets another one of the group go on. The turn of the first one waits. */
export function switchTurn(w: World, to: string): void {
  const encounter = fight(w)
  encounter.waiting.push(currentActor(encounter)!)
  if (encounter.ended.includes(to)) {
    encounter.ended = encounter.ended.filter((id) => id !== to)
    encounter.waiting.push(to)
  }
  const index = encounter.order.findIndex((entry) => entry.creature === to)
  if (index < encounter.current) encounter.current--
  const [entry] = encounter.order.splice(index, 1)
  encounter.order.splice(encounter.current, 0, entry!)
  w.touch()
  if (!(encounter.waiting.includes(to) ? resumeTurn(w, to) : startTurn(w, to)) && !checkVictory(w)) nextTurn(w)
}
function resumeTurn(w: World, id: string): boolean {
  const encounter = fight(w)
  encounter.waiting = encounter.waiting.filter((other) => other !== id)
  if (!w.state.creatures[id] || w.creature(id).dead) return false
  if (!w.isUp(id) || !w.rule(id, 'can-act')) {
    turnOver(w, id)
    return false
  }
  w.log({ type: 'turn', who: id, again: true })
  return true
}
/** False if the creature cannot do anything and its turn is over at once. */
function startTurn(w: World, id: string): boolean {
  const encounter = fight(w)
  const creature = w.creature(id)
  encounter.waiting = encounter.waiting.filter((other) => other !== id)
  w.countDown(1, (caster) => caster === id)
  if (creature.dead || !w.state.creatures[id]) return false
  finishCast(w, id)
  if (encounter.winner !== null || creature.dead) return false
  if (encounter.surprise && encounter.unaware.includes(id)) return false
  delete encounter.ready[id]
  delete encounter.opportunities[id]
  refresh(w, id, 'round')
  const healing = w.stat(id, 'fast-healing').total
  if (healing > 0 && creature.damage > 0) w.heal(id, healing, id)
  if (w.has(id, 'feature.dying') && !creature.stable) bleed(w, id)
  if (creature.dead) return false
  const before = encounter.turns[id]
  encounter.turns[id] = newTurn(w, id, encounter.surprise)
  // An immediate action since the last turn has used up the swift action of this one.
  if (before && before.swift < 0) encounter.turns[id]!.swift += before.swift
  if (!encounter.acted.includes(id)) encounter.acted.push(id)
  w.touch()
  w.log({ type: 'turn', who: id })
  w.emit('turn.started', { who: id })
  if (!creature.dead) beginOnGround(w, id)
  if (creature.dead || !w.isUp(id) || !w.rule(id, 'can-act') || encounter.winner !== null) {
    if (!creature.dead) turnOver(w, id)
    return false
  }
  const control = w.controlOf(id)
  if (control) w.log({ type: 'not-free', who: id, kind: control.kind, feature: control.feature, by: control.by })
  // Conditions gained at the start of the turn already limit it.
  const limits = newTurn(w, id, encounter.surprise)
  const turn = encounter.turns[id]!
  turn.standard = Math.min(turn.standard, limits.standard)
  turn.move = Math.min(turn.move, limits.move)
  if (limits.single) turn.single = true
  // Still at it: this turn goes into the work, too.
  if (encounter.casting[id]) Object.assign(turn, { standard: Math.min(0, turn.standard), move: Math.min(0, turn.move) })
  return true
}
function bleed(w: World, id: string): void {
  const roll = w.d20(id, 'stabilize', ['stabilize'])
  const { roll: { goal: dc, bonus: mod }, parts } = previewBleed(w, id)
  const success = roll.natural === 20 || roll.natural + mod + roll.bonus >= dc
  w.log({ type: 'check', actor: id, check: 'stabilize', natural: roll.natural, bonus: mod + roll.bonus, total: roll.natural + mod + roll.bonus, dc, success, parts, faces: facesOf({ goal: dc, bonus: mod + roll.bonus, one: false }) })
  if (success) w.creature(id).stable = true
  else {
    w.creature(id).damage++
    w.checkDown(id, id, null)
  }
}
/** The check at the start of each turn with which somebody dying stops bleeding by themselves: Constitution against 10, harder by each point below 0. */
export function previewBleed(w: World, id: string): { roll: Roll; parts: CountedPart[] } {
  const { total, parts } = w.stat(id, 'ability-check.con', { tags: ['ability-check', 'ability-check.con', 'stabilize'] })
  return { roll: { goal: 10 - Math.min(0, w.hp(id)), bonus: total, one: false }, parts }
}
/** Ends the fight when nobody is left who is against somebody else, or when the party has got away. */
export function checkVictory(w: World): boolean {
  const encounter = fight(w)
  if (encounter.winner !== null) return true
  const sides = standing(w)
  watchTruces(w)
  const ours = partySide(w)
  const fled = ours !== null && !sides.includes(ours) && encounter.gone.some((id) => w.creature(id).side === ours)
  if (!fled && sides.some((a) => sides.some((b) => enmityOf(encounter, a, b) > 0))) return false
  const won = ours !== null && sides.includes(ours)
  // They come to their senses among people who have won, and go.
  if (won && !fled) for (const id of w.present()) if (w.isUp(id) && isWonOver(w, id, ours) && !atPeace(encounter, w.creature(id).side, ours)) takeOut(w, id, 'let-go')
  closeCombat(w, won ? ours : (sides[0] ?? 'nobody'), fled ? 'fled' : 'victory')
  return true
}
/** The end, for whatever reason. */
export function closeCombat(w: World, winner: string, outcome: NonNullable<Encounter['outcome']>): void {
  const encounter = fight(w)
  Object.assign(encounter, { winner, outcome })
  allOut(w)
  const everyone = [...Object.keys(encounter.positions), ...encounter.gone]
  w.log({ type: 'combat-ended', winner, outcome })
  for (const id of everyone) if (!w.creature(id).dead) w.emit('combat.ended', { who: id })
  w.removeWhere((ends) => ends.on === 'combat-end', 'combat over')
}

/** Whether an immediate action is still available. In the turns of others it borrows the next swift action. */
export function hasImmediate(w: World, id: string): boolean {
  const encounter = fight(w)
  const turn = encounter.turns[id]
  if (!turn || !w.isUp(id) || !w.rule(id, 'can-act') || isFlatFooted(w, id)) return false
  return turn.swift >= (currentActor(encounter) === id ? 1 : 0)
}
export function takeImmediate(w: World, id: string): boolean {
  if (!hasImmediate(w, id)) return false
  const encounter = fight(w)
  const turn = encounter.turns[id]!
  turn.swift = currentActor(encounter) === id ? turn.swift - 1 : -1
  return true
}

// ---- readied actions ----

export const TRIGGERS = ['enemy-approaches', 'enemy-casts', 'enemy-attacks'] as const
export type Trigger = (typeof TRIGGERS)[number]
/** Something happens that somebody may be waiting for. What they do comes before the action that triggers it: see `reaction.readied-attack`. */
export function triggerReady(w: World, trigger: Trigger, cause: string): void {
  if (Object.keys(fight(w).ready).length > 0) w.emit('ready.triggered', { cause, trigger })
}
/** Whoever has waited acts from now on directly before the one who triggered it. */
export function moveBefore(w: World, id: string, cause: string): void {
  const encounter = fight(w)
  const own = encounter.order.findIndex((entry) => entry.creature === id)
  if (own < 0 || id === cause || !encounter.order.some((entry) => entry.creature === cause)) return
  // Their turn of this round lies behind them, and that of the other one ahead: they come first already, and would only act twice.
  if (own < encounter.current && encounter.order.findIndex((entry) => entry.creature === cause) > encounter.current) return
  const acting = currentActor(encounter)
  const [entry] = encounter.order.splice(own, 1)
  encounter.order.splice(encounter.order.findIndex((e) => e.creature === cause), 0, entry!)
  encounter.current = encounter.order.findIndex((e) => e.creature === acting)
}

/** Why the target cannot be attacked with this weapon from here, or null if it can. */
export function canReach(w: World, attacker: string, target: string, weapon: string, thrown = false): string | null {
  if (w.creature(target).dead) return 'already dead'
  if (!sees(w, attacker, target)) return 'cannot be seen'
  const p = profile(w, attacker, weapon, { thrown })
  const from = space.squaresOf(w, attacker)
  const to = space.squaresOf(w, target)
  const beyond = limitsOf(w, attacker, p)(from, to)
  if (beyond) return beyond
  if (p.ranged && w.rule(attacker, 'prone') && !p.tags.includes('thrown') && !p.tags.includes('crossbow')) return 'not while prone'
  return space.coverFor(w, attacker, target, p.ranged) === 2 ? 'no line of effect' : null
}
/** Says what is too far for a weapon, or too near. */
function limitsOf(w: World, attacker: string, p: ReturnType<typeof profile>): (from: Point[], to: Point[]) => string | null {
  const m = space.map(w)
  if (p.ranged) {
    const most = p.range * (p.tags.includes('thrown') ? 5 : 10)
    return (from, to) => (space.distanceOf(m, from, to) > most ? 'too far away' : null)
  }
  const reach = p.reach ?? { min: 0, max: w.stat(attacker, 'reach').total }
  return (from, to) => (!space.withinReach(m, from, to, reach.max) ? 'out of reach' : reach.min > 0 && space.isAdjacent(m, from, to) ? 'too close for this weapon' : null)
}
/** Every square on which this weapon reaches somebody from here. Empty if it reaches the whole map. */
export function weaponSquares(w: World, attacker: string, weapon: string, thrown = false): Point[] {
  const beyond = limitsOf(w, attacker, profile(w, attacker, weapon, { thrown }))
  return space.withinLimits(w, attacker, (from, to) => beyond(from, to) !== null)
}
