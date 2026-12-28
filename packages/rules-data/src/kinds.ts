// Ways to begin a game, for whoever makes a hero of their own: four classes with sensible wishes. 20 points each.
import type { HeroKind } from '@fukuro/rules'

const features = (...names: string[]) => names.map((name) => `feature.${name}`)
const spells = (...names: string[]) => names.map((name) => `action.${name}`)
const items = (...names: string[]) => names.map((name) => ({ item: `item.${name}` }))

export const HERO_KINDS: HeroKind[] = [
  {
    id: 'fighter', name: 'Fighter', class: 'class.fighter', line: 'Stands in front and hits hard. The easiest start.', can: ['Greatsword and chainmail', 'Every weapon, every armor'],
    scores: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 }, freeScore: 'str', cloth: '#7d2430', outfit: 'leather',
    feats: features('power-attack', 'weapon-focus:item.greatsword', 'dodge', 'toughness', 'iron-will'), choices: { 'bonus-feat': features('cleave', 'improved-initiative', 'weapon-focus:item.greatsword') },
    skills: ['climb', 'intimidate', 'swim', 'survival', 'ride', 'craft'], equipment: items('greatsword', 'chainmail', 'shortbow'),
  },
  {
    id: 'rogue', name: 'Rogue', class: 'class.rogue', line: 'Strikes where it hurts, opens what is locked, sees what is hidden.', can: ['Sneak Attack beside a friend', 'Locks, traps, sleight of hand'],
    scores: { str: 12, dex: 16, con: 14, int: 12, wis: 10, cha: 11 }, freeScore: 'dex', cloth: '#2f4f43', outfit: 'traveller',
    feats: features('weapon-finesse', 'improved-initiative', 'dodge', 'toughness', 'iron-will'),
    skills: ['stealth', 'perception', 'disable-device', 'sleight-of-hand', 'bluff', 'acrobatics', 'sense-motive', 'climb', 'escape-artist', 'diplomacy', 'swim', 'appraise', 'intimidate', 'linguistics'],
    equipment: items('short-sword', 'studded-leather', 'shortbow', 'potion-of-cure-light-wounds'),
  },
  {
    id: 'cleric', name: 'Cleric', class: 'class.cleric', line: 'Heals, blesses, and burns the undead. Tougher than they look.', can: ['Healing for everybody near', 'Hammer, shield and prayers'],
    scores: { str: 14, dex: 10, con: 14, int: 8, wis: 16, cha: 12 }, freeScore: 'wis', cloth: '#b59a55', outfit: 'traveller',
    feats: features('selective-channeling', 'combat-casting', 'toughness', 'iron-will'), choices: { domain: features('healing-domain', 'sun-domain') },
    skills: ['heal', 'knowledge-religion', 'diplomacy', 'sense-motive', 'spellcraft', 'knowledge-planes', 'knowledge-history', 'linguistics'],
    spells: [spells('stabilize'), spells('bless', 'shield-of-faith', 'divine-favor', 'command')], equipment: items('warhammer', 'heavy-shield', 'scale-mail', 'light-crossbow'),
  },
  {
    id: 'wizard', name: 'Wizard', class: 'class.wizard', line: 'Fragile, clever, and the reason the room is on fire.', can: ['Magic Missile, Sleep, Burning Hands', 'Knows nearly everything'],
    scores: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 }, freeScore: 'int', cloth: '#2f4390', outfit: 'mage-coat',
    feats: features('improved-initiative', 'dodge', 'toughness', 'combat-casting', 'iron-will'), choices: { school: features('evoker') },
    skills: ['spellcraft', 'knowledge-arcana', 'knowledge-history', 'knowledge-planes', 'knowledge-dungeoneering', 'linguistics', 'knowledge-religion', 'knowledge-nature', 'knowledge-local', 'appraise'],
    spells: [spells('ray-of-frost', 'daze'), spells('magic-missile', 'mage-armor', 'sleep', 'burning-hands', 'shield', 'color-spray', 'enlarge-person', 'summon-monster-1')], equipment: items('quarterstaff', 'light-crossbow'),
  },
]
