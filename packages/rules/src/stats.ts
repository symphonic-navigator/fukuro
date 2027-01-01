// The starting point of every number, before features add their modifiers.
import type { Part, BonusType } from './bonus.ts'
import { evalExpr } from './expr.ts'
import { ABILITIES, SIZES, type Ability, type BaseName, type Progression, type Size, type Skill } from './schema.ts'
import type { Content } from './content.ts'
import { oddsOnHitPoints, oddsOnRolls } from './odds.ts'
import type { CreatureState } from './state.ts'
import type { Query, World } from './world.ts'

const SIZE_MODIFIER: Record<Size, number> = { fine: 8, diminutive: 4, tiny: 2, small: 1, medium: 0, large: -1, huge: -2, gargantuan: -4, colossal: -8 }
export const sizeModifier = (size: Size): number => SIZE_MODIFIER[size]
export const maneuverSizeModifier = (size: Size): number => -SIZE_MODIFIER[size]
/** Squares along one side. */
export const SPACE: Record<Size, number> = { fine: 1, diminutive: 1, tiny: 1, small: 1, medium: 1, large: 2, huge: 3, gargantuan: 4, colossal: 6 }
const REACH: Record<Size, number> = { fine: 0, diminutive: 0, tiny: 0, small: 5, medium: 5, large: 10, huge: 15, gargantuan: 20, colossal: 30 }

/** The size that counts now: effects such as enlarge change it through the stat "size-steps". */
export function sizeOf(w: World, id: string): Size {
  const steps = w.modifiers(id, 'size-steps').reduce((sum, part) => sum + part.value, 0)
  const index = SIZES.indexOf(w.creature(id).size) + steps
  return SIZES[Math.max(0, Math.min(SIZES.length - 1, index))]!
}

const DAMAGE_STEPS = ['1', '1d2', '1d3', '1d4', '1d6', '1d8', '1d10', '2d6', '2d8', '3d6', '3d8', '4d6', '4d8', '6d6', '6d8', '8d6']
const LARGER: Record<string, string> = { '1d8': '2d6', '1d10': '2d8', '1d12': '3d6', '2d4': '2d6', '2d6': '3d6', '2d8': '3d8', '2d10': '4d8' }
const SMALLER: Record<string, string> = { '1d12': '1d10', '2d4': '1d6', '2d6': '1d10', '2d8': '2d6', '2d10': '2d8', '3d6': '2d6', '3d8': '2d8' }
export function resizeDamage(dice: string, steps: number): string {
  // What does no damage, such as the tongue of a friendly dog, does none at any size.
  if (dice === '0') return dice
  let current = dice
  for (; steps > 0; steps--) current = LARGER[current] ?? DAMAGE_STEPS[Math.min(DAMAGE_STEPS.length - 1, DAMAGE_STEPS.indexOf(current) + 1)] ?? current
  for (; steps < 0; steps++) current = SMALLER[current] ?? DAMAGE_STEPS[Math.max(0, DAMAGE_STEPS.indexOf(current) - 1)] ?? current
  return current
}

const BAB = { full: 1, 'three-quarters': 0.75, half: 0.5, none: 0 }

/** Hit dice of a class: as many as levels, if it does not say otherwise. */
export const diceOf = ({ dice }: Pick<Progression, 'dice'>, level: number): number => dice?.[Math.min(level, dice.length) - 1] ?? level
/** What a class sets instead of `own`, such as the hit points of a familiar. */
export function baseOf(w: World, creature: CreatureState, base: BaseName, own: number, query: Query = {}): number {
  return creature.progressions.reduce((sum, { id, level }) => {
    const expr = w.content.progression(id).bases?.[base]
    return expr === undefined ? sum : evalExpr(expr, (name) => (name === 'own' ? sum : name === 'level' ? level : w.value(name, undefined, query, creature.id)))
  }, own)
}

export function saveBase(w: World, creature: CreatureState, type: 'fort' | 'ref' | 'will'): number {
  const block = creature.definition ? w.content.creature(creature.definition).saves[type] : 0
  return baseOf(w, creature, `save.${type}`, creature.progressions.reduce((sum, { id, level }) => {
    const progression = w.content.progression(id)
    if (!id.startsWith('class.')) return sum
    const dice = diceOf(progression, level)
    return sum + (progression.goodSaves.includes(type) ? 2 + Math.floor(dice / 2) : Math.floor(dice / 3))
  }, block))
}

/** The undead have no constitution; charisma stands in for it. */
const vigor = (creature: CreatureState): Ability => (creature.scores.con === null && creature.type === 'undead' ? 'cha' : 'con')

function maxHp(w: World, creature: CreatureState): Part[] {
  const con = w.mod(creature.id, vigor(creature))
  let dice = 0
  let count = 0
  let first = true
  if (creature.definition) {
    const { hitDice, hitDie } = w.content.creature(creature.definition)
    dice += Math.floor(hitDice * (hitDie + 1) / 2)
    count += hitDice
    first = false
  }
  let extra = 0
  for (const { id, level } of creature.progressions) {
    const progression = w.content.progression(id)
    const { hitDie, hitPoints } = progression
    extra += hitPoints * level
    if (hitDie === 0) continue
    const many = diceOf(progression, level)
    // Companions have the average of all dice, like the creatures of a stat block.
    if (progression.companion) { dice += Math.floor(many * (hitDie + 1) / 2); count += many; first = false; continue }
    // Maximum at the very first level, then the average rounded up.
    dice += first ? hitDie + (level - 1) * (hitDie / 2 + 1) : level * (hitDie / 2 + 1)
    first = false
    count += level
  }
  const favored = Object.values(creature.favored ?? {}).reduce((sum, it) => sum + it.hp, 0)
  const own = Math.max(count, dice + con * count) + extra + favored
  const set = baseOf(w, creature, 'hp', own)
  if (set !== own) return [part(Math.max(1, set), 'as a companion', 'bases'), part(-5 * creature.negativeLevels, 'negative levels', 'negative')]
  const parts = [part(dice, 'hit dice'), part(con * count, ABILITY_NAMES[vigor(creature)], 'con'), part(extra, 'mythic'), part(favored, 'favored class')]
  const sum = dice + con * count
  if (sum < count) parts.push(part(count - sum, 'at least 1 per level', 'minimum'))
  const factor = oddsOnHitPoints(w, creature.id)
  if (factor !== 1) { const all = Math.max(sum, count) + extra + favored; parts.push(part(Math.max(1, Math.floor(all * factor)) - all, DIFFICULTY)) }
  parts.push(part(-5 * creature.negativeLevels, 'negative levels', 'negative'))
  return parts
}

/** How the odds are called wherever parts are listed. */
const DIFFICULTY = 'difficulty'
const part = (value: number, label: string, key = label, type: BonusType = 'untyped'): Part => ({ value, type, label, source: `base/${key}` })
export const ABILITY_NAMES: Record<Ability, string> = { str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' }
const SAVE_ABILITY = { fort: 'con', ref: 'dex', will: 'wis' } as const

/** What a check can be made with: a skill of this game, or a bare ability. */
export interface CheckKind {
  /** Also the name of its stat: "skill.climb" or "ability-check.str". */
  id: string
  name: string
  skill: Skill | null
  tags: string[]
}
/** What counts under a name such as "climb" or "strength". Skills go first. Null if there is nothing like it. */
export function checkKind(content: Content, name: string): CheckKind | null {
  const skill = content.skill(name)
  if (skill) return { id: skill.id, name: skill.name, skill, tags: ['skill', ...content.skillNames(skill.id).map((n) => `skill.${n}`), ...skill.tags] }
  const ability = ABILITIES.find((a) => ABILITY_NAMES[a] === name || `ability-check.${a}` === name)
  if (!ability) return null
  const id = `ability-check.${ability}`
  const word = ABILITY_NAMES[ability]
  return { id, name: word.charAt(0).toUpperCase() + word.slice(1), skill: null, tags: ['ability-check', id] }
}
/** Everything a check can be made with in this game, also under the names of skills that others have replaced. */
export const checkNames = (content: Content): string[] =>
  [...new Set([...content.ofKind('skill').flatMap((s) => content.skillNames(s.id)), ...Object.values(ABILITY_NAMES)])]

/** Ranks in a skill. If it replaces several, the best of them counts. */
export const skillRanks = (w: World, id: string, skill: string): number => {
  const found = w.content.skill(skill)
  const { skills } = w.creature(id)
  // Saves from before 2026-12-29 can have ranks from a new level under the whole id.
  return found ? baseOf(w, w.creature(id), 'ranks', Math.max(...w.content.skillNames(found.id).map((name) => (skills[name] ?? 0) + (skills[`skill.${name}`] ?? 0))), { tags: [found.id] }) : 0
}

/** By one of their classes, or because something says so, such as a bloodline. */
export function isClassSkill(w: World, id: string, skill: string): boolean {
  const kind = checkKind(w.content, skill)
  if (!kind?.skill) return false
  const names = w.content.skillNames(kind.id)
  return w.creature(id).progressions.some((p) => w.content.progression(p.id).skills.some((name) => names.includes(name))) || Boolean(w.rule(id, 'class-skill', { tags: kind.tags }))
}

export function armorCheckPenalty(w: World, id: string): number {
  const eased = w.stat(id, 'armor-check').total
  return w.worn(id).reduce((sum, item) => {
    const armor = w.content.item(item.base).armor
    return sum + (armor ? Math.min(0, armor.checkPenalty + (item.masterwork || item.enhancement > 0 ? 1 : 0) + (armor.kind === 'shield' ? 0 : eased)) : 0)
  }, 0)
}

/** Speed before armor and effects. */
export const baseSpeed = (w: World, creature: CreatureState): number =>
  creature.definition ? w.content.creature(creature.definition).speed : creature.ancestry ? w.content.ancestry(creature.ancestry).speed : 30

/** The heaviest load by Strength, in pounds, from the rulebook. Every 10 points make it four times as much. */
const LOADS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 150, 175, 200, 230, 260, 300, 350, 400, 460, 520, 600, 700, 800, 920, 1040, 1200, 1400]
export function heavyLoad(strength: number): number {
  const score = Math.max(0, Math.floor(strength))
  return score < LOADS.length ? LOADS[score]! : heavyLoad(score - 10) * 4
}
const LIFTS: Record<Size, number> = { fine: 1 / 8, diminutive: 1 / 4, tiny: 1 / 2, small: 3 / 4, medium: 1, large: 2, huge: 4, gargantuan: 8, colossal: 16 }

const BENT = ['attack', 'ac', 'cmb', 'cmd', 'save.fort', 'save.ref', 'save.will']
export function baseParts(w: World, creature: CreatureState, name: string, query: Query): Part[] {
  const odds = w.state.odds && BENT.includes(name) ? oddsOnRolls(w, creature.id) : 0
  const parts = writtenParts(w, creature, name, query)
  return odds === 0 ? parts : [...parts, part(odds, DIFFICULTY)]
}
/** As it is written in the rulebook. */
function writtenParts(w: World, creature: CreatureState, name: string, query: Query): Part[] {
  const { id } = creature
  const negative = part(-creature.negativeLevels, 'negative levels', 'negative')
  const ability = (key: Ability, factor = 1): Part => {
    const mod = w.mod(id, key)
    return part(mod > 0 ? Math.floor(mod * factor) : mod, ABILITY_NAMES[key], key)
  }
  const [family, ...rest] = name.split('.')
  const key = rest.join('.')
  switch (family) {
    case 'score':
      return [part(baseOf(w, creature, name as BaseName, creature.scores[key as Ability] ?? 0), 'base'), part(-(creature.abilityDamage[key as Ability] ?? 0), 'ability damage')]
    case 'ability-check':
      return [ability(key as Ability), negative]
    case 'save': {
      if (key === 'all') return []
      const type = key as keyof typeof SAVE_ABILITY
      return [part(saveBase(w, creature, type), 'base save'), ability(type === 'fort' ? vigor(creature) : SAVE_ABILITY[type]), negative]
    }
    case 'skill': {
      const skill = key === 'all' ? null : w.content.skill(key)
      if (!skill) return []
      const ranks = skillRanks(w, id, key)
      const trained = ranks > 0 && isClassSkill(w, id, skill.id)
      return [
        part(ranks, 'ranks'), ...(skill.ability ? [ability(skill.ability)] : []), part(trained ? 3 : 0, 'class skill'),
        part(skill.armor ? armorCheckPenalty(w, id) : 0, 'armor'), negative,
      ]
    }
    case 'resource': {
      return w.actives(id).flatMap((active) => {
        const resource = active.feature.resources[key]
        return resource ? [{ value: Math.max(0, w.value(resource.max, active, query)), type: 'untyped' as const, label: active.feature.name, source: active.feature.id }] : []
      })
    }
  }
  switch (name) {
    case 'level': {
      const dice = creature.definition ? w.content.creature(creature.definition).hitDice : 0
      return [part(dice + creature.progressions.filter((p) => p.id.startsWith('class.')).reduce((sum, p) => sum + diceOf(w.content.progression(p.id), p.level), 0), 'levels'), negative]
    }
    case 'mythic.tier':
      return [part(creature.progressions.filter((p) => p.id.startsWith('path.')).reduce((sum, p) => sum + p.level, 0), 'tiers')]
    case 'bab': {
      const parts = [
        ...(creature.definition ? [part(w.content.creature(creature.definition).bab, 'hit dice')] : []),
        ...creature.progressions.map((p) => { const its = w.content.progression(p.id); return part(Math.floor(BAB[its.bab] * diceOf(its, p.level)), its.name) }),
      ]
      const own = parts.reduce((sum, it) => sum + it.value, 0)
      const set = baseOf(w, creature, 'bab', own)
      return set === own ? parts : [part(set, 'as a companion', 'bases')]
    }
    case 'challenge': {
      const levels = creature.progressions.filter((p) => p.id.startsWith('class.')).reduce((sum, p) => sum + diceOf(w.content.progression(p.id), p.level), 0)
      const tiers = creature.progressions.filter((p) => p.id.startsWith('path.')).reduce((sum, p) => sum + p.level, 0)
      // Somebody with nothing but class levels counts one less than their level, and 1/2 at the first.
      const own = creature.definition ? w.content.creature(creature.definition).cr + levels : Math.max(0.5, levels - 1)
      return [part(own, 'challenge rating'), part(Math.floor(tiers / 2), 'mythic')]
    }
    case 'attack': {
      const item = query.weapon ? w.state.items[query.weapon] : undefined
      return [
        part(w.stat(id, 'bab').total, 'base attack'), ability(query.ability ?? 'str'), part(sizeModifier(sizeOf(w, id)), 'size'), negative,
        part(item ? Math.max(item.enhancement, item.masterwork ? 1 : 0) : 0, item?.enhancement ? 'enhancement' : 'masterwork', 'enhancement', 'enhancement'),
      ]
    }
    case 'damage.weapon': {
      const item = query.weapon ? w.state.items[query.weapon] : undefined
      return [...(query.strength ? [ability('str', query.strength)] : []), part(item?.enhancement ?? 0, 'enhancement', 'enhancement', 'enhancement')]
    }
    case 'ac': {
      const parts = [part(10, 'base')]
      let maxDex = Infinity
      // The same armor with a better bonus than its own stands beside it, and the better of the two counts.
      const lend = (type: 'armor' | 'shield', bonus: number) => parts.push(...w.modifiers(id, `enhancement.${type}`).map((m) => ({ ...part(bonus + m.value, m.label, '', type), source: m.source })))
      if (!w.worn(id).some((item) => { const kind = w.content.item(item.base).armor?.kind; return kind && kind !== 'shield' })) lend('armor', 0)
      for (const item of w.worn(id)) {
        const { armor, name: itemName } = w.content.item(item.base)
        if (!armor) continue
        const type = armor.kind === 'shield' ? 'shield' : 'armor'
        lend(type, armor.bonus)
        parts.push(part(armor.bonus + item.enhancement, item.name ?? itemName, `worn/${item.id}`, type))
        if (armor.maxDex !== undefined) maxDex = Math.min(maxDex, armor.maxDex + w.stat(id, 'armor-max-dex').total)
      }
      const helpless = w.rule(id, 'helpless')
      parts.push(part(helpless ? -5 : Math.min(w.mod(id, 'dex'), maxDex), helpless ? 'helpless' : ABILITY_NAMES.dex, 'dex'))
      parts.push(part(sizeModifier(sizeOf(w, id)), 'size'))
      if (creature.definition) parts.push(part(baseOf(w, creature, 'natural-armor', w.content.creature(creature.definition).naturalArmor), 'natural armor', 'natural', 'natural-armor'))
      return parts
    }
    case 'hp': return maxHp(w, creature)
    case 'death-point': return [part(creature.scores.con === null ? 1 : Math.max(1, w.stat(id, 'score.con').total), ABILITY_NAMES.con, 'con')]
    case 'initiative': return [ability('dex')]
    case 'speed': {
      const base = baseSpeed(w, creature)
      const slowed = w.worn(id).some((item) => {
        const { armor } = w.content.item(item.base)
        return armor?.slows && w.rule(id, 'armor-slows', { tags: [armor.kind] })
      })
      return [part(base, 'base'), part(slowed ? -(Math.floor(base / 15) * 5) : 0, 'armor')]
    }
    case 'carry': return [part(heavyLoad(w.stat(id, 'score.str').total) * LIFTS[sizeOf(w, id)], 'heavy load')]
    case 'reach': {
      const own = creature.definition ? w.content.creature(creature.definition).reach : undefined
      return [part(own ?? REACH[sizeOf(w, id)], 'base')]
    }
    case 'cmb': {
      const small = SIZES.indexOf(sizeOf(w, id)) <= SIZES.indexOf('tiny')
      return [part(w.stat(id, 'bab').total, 'base attack'), ability(small ? 'dex' : (query.ability ?? 'str')), part(maneuverSizeModifier(sizeOf(w, id)), 'size'), negative]
    }
    case 'cmd': {
      const flatFooted = query.tags?.includes('flat-footed')
      const carried = w.modifiers(id, 'ac', query).filter((p) => ['circumstance', 'deflection', 'dodge', 'insight', 'luck', 'morale', 'profane', 'sacred'].includes(p.type) || p.value < 0)
      const dex = w.mod(id, 'dex')
      return [
        part(10, 'base'), part(w.stat(id, 'bab').total, 'base attack'), ability('str'), part(flatFooted ? Math.min(0, dex) : dex, ABILITY_NAMES.dex, 'dex'),
        part(maneuverSizeModifier(sizeOf(w, id)), 'size'), negative, ...carried.filter((p) => !(flatFooted && p.type === 'dodge')),
      ]
    }
    case 'caster-level': return [part(query.casterLevel ?? 0, 'class level')]
    case 'concentration': return [part(query.casterLevel ?? 0, 'caster level'), ability(query.ability ?? 'int')]
    case 'spell-penetration': return [part(query.casterLevel ?? 0, 'caster level')]
    default: return []
  }
}
