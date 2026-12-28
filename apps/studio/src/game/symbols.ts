// Which symbol and which colour stands for what a hero can do, and the drawn face of a creature.
import type { Ability } from '@fukuro/crpg'
import type { Look } from '@fukuro/render'
import { growsOn, leanOf, shareOf, type Action, type Content, type GameState, type World } from '@fukuro/rules'
import type { Face, GlyphName, Mark } from '@fukuro/ui'
import { ELEMENT_COLORS } from '@fukuro/assets-base'
import { colorOfAction } from './cues.ts'
import { lookOf, shapeOf } from './looks.ts'

export interface Symbol { glyph: GlyphName; color: string }

const CLASSES: Record<string, GlyphName> = { 'class.fighter': 'sword', 'class.rogue': 'dagger', 'class.cleric': 'sun', 'class.wizard': 'book' }
/** The sign of a class, for whoever chooses one. */
export const symbolOfClass = (id: string): GlyphName => CLASSES[id] ?? 'star'
/** Symbols for single spells and abilities. Whatever is missing here gets one from what it does. */
const ACTIONS: Record<string, GlyphName> = {
  'action.bane': 'skull', 'action.battle-rage': 'rage', 'action.bless': 'bless', 'action.break-free': 'lock', 'action.bulls-strength': 'bull', 'action.burning-hands': 'fan', 'action.channel-destruction': 'skull',
  'action.channel-healing': 'sun', 'action.channel-healing-selective': 'sun', 'action.cause-fear': 'skull', 'action.charm-monster': 'heart', 'action.charm-person': 'heart', 'action.cleave': 'cleave', 'action.color-spray': 'prism', 'action.combat-expertise': 'duel', 'action.command': 'word',
  'action.cure-light-wounds': 'heal', 'action.cure-moderate-wounds': 'heal', 'action.cure-serious-wounds': 'heal', 'action.daze': 'spiral', 'action.deadly-aim': 'aim', 'action.dispel-magic': 'unravel', 'action.divine-favor': 'star',
  'action.dominate-person': 'eye-spell', 'action.enlarge-person': 'grow', 'action.fight-defensively': 'guard', 'action.fire-bolt': 'flame', 'action.fireball': 'fireball', 'action.force-missile': 'missiles', 'action.hand-of-the-apprentice': 'throw', 'action.haste': 'wing',
  'action.hold-person': 'lock', 'action.invisibility': 'unseen', 'action.lightning-bolt': 'bolt', 'action.liquid-courage': 'mug', 'action.mage-armor': 'armor', 'action.magic-missile': 'missiles', 'action.mirror-image': 'mirror', 'action.power-attack': 'power',
  'action.prayer': 'bless', 'action.put-out-flames': 'flame', 'action.settle-up': 'scroll', 'action.remove-fear': 'heart', 'action.ray-of-frost': 'frost', 'action.rebuke-death': 'heart', 'action.scorching-ray': 'ray', 'action.searing-light': 'ray', 'action.shield': 'shield', 'action.shield-of-faith': 'ward',
  'action.sleep': 'sleep', 'action.slow': 'snail', 'action.spiritual-weapon': 'spirit', 'action.stabilize': 'drop', 'action.strength-surge': 'fist', 'action.summon-monster-1': 'paw', 'action.wake': 'rise',
  'action.web': 'web',
}
const BY_DAMAGE: Record<string, GlyphName> = { fire: 'flame', cold: 'frost', electricity: 'bolt', acid: 'drop', force: 'missiles', negative: 'skull', positive: 'sun' }
const BY_SCHOOL: Record<string, GlyphName> = { abjuration: 'ward', conjuration: 'star', divination: 'eye', enchantment: 'spiral', evocation: 'ray', illusion: 'mirror', necromancy: 'skull', transmutation: 'grow' }
const WEAPONS: Record<string, GlyphName> = {
  greatsword: 'greatsword', falchion: 'sword', dagger: 'dagger', greataxe: 'greataxe', axe: 'axe', sword: 'sword', hammer: 'hammer', club: 'mace', mace: 'mace', flail: 'mace', glaive: 'spear', spear: 'spear', staff: 'staff', crossbow: 'crossbow', bow: 'bow', sling: 'sling', 'fishing-rod': 'staff',
}
const MOVES: Record<string, GlyphName> = {
  charge: 'charge', step: 'step', withdraw: 'withdraw', trip: 'trip', disarm: 'disarm', 'bull-rush': 'shove', delay: 'hourglass', 'total-defense': 'guard', 'enemy-approaches': 'eye-near', 'enemy-casts': 'eye-spell', 'enemy-attacks': 'eye-blade', search: 'search', escape: 'withdraw', 'escape-all': 'wing',
}
const STEEL = '#e8dcc4', MOVE = '#f0c35a', TACTIC = '#9fbce0', STANCE = '#f09a5e', POTION = '#ff86a5', DEVICE = '#c9b6ff'

export function symbolOfAction(action: Action): Symbol {
  const guess = action.damage.map((d) => BY_DAMAGE[d.type]).find(Boolean) ?? (action.heal ? 'heal' : BY_SCHOOL[action.spell?.school ?? '']) ?? 'star'
  return { glyph: ACTIONS[action.id] ?? guess, color: colorOfAction(action) }
}
export function symbolOf({ shortcut, weapon, on }: Ability, state: GameState, content: Content): Symbol {
  switch (shortcut.kind) {
    case 'attack': {
      const item = weapon ? state.items[weapon] : undefined
      if (item) return { glyph: shortcut.thrown ? 'throw' : (WEAPONS[shapeOf(item.base, content)] ?? 'sword'), color: STEEL }
      return { glyph: /bite/.test(shortcut.hand) ? 'bite' : /claw/.test(shortcut.hand) ? 'claw' : 'fist', color: STEEL }
    }
    case 'full-attack': return { glyph: shortcut.style.length === 0 ? 'flurry' : /shot|bow/.test(shortcut.style[0]!) ? 'volley' : 'blades', color: STEEL }
    case 'order': return { glyph: MOVES[shortcut.order]!, color: TACTIC }
    case 'delay': return { glyph: 'hourglass', color: TACTIC }
    case 'device': return { glyph: content.has(shortcut.base) ? symbolOfAction(content.action(content.item(shortcut.base).use!)).glyph : 'scroll', color: DEVICE }
    case 'potion': return { glyph: 'potion', color: POTION }
    case 'spell': case 'action': {
      const id = shortcut.kind === 'spell' ? shortcut.spell : shortcut.action
      if (!content.has(id)) return { glyph: 'star', color: STEEL }
      const symbol = symbolOfAction(content.action(id))
      return on === null || shortcut.kind === 'spell' ? symbol : { ...symbol, color: STANCE }
    }
    default: return { glyph: MOVES[shortcut.kind]!, color: MOVE }
  }
}
export const markOf = (cost: Ability['cost']): Mark => (cost === 'full-round' || cost === '1-round' ? 'whole' : cost === 'immediate' ? 'swift' : cost)

/** Symbols for what lies on a creature. */
const EFFECTS: [RegExp, GlyphName][] = [
  [/burning/, 'flame'], [/in-debt/, 'scroll'], [/bless|prayer|smiting/, 'bless'], [/bane|shaken|fright|fear|menace|panic|cower/, 'skull'], [/charmed/, 'heart'], [/dominated/, 'eye-spell'], [/berserk|lashing/, 'rage'], [/called|sent-away/, 'word'], [/babbling/, 'spiral'], [/asleep|unconscious|knocked/, 'sleep'], [/prone/, 'trip'], [/web|entangled/, 'web'], [/held|halted|paraly|stun/, 'lock'], [/daze|confus/, 'spiral'], [/blind/, 'unseen'],
  [/injur/, 'plaster'], [/bleed|poison|dying|infernal-wound/, 'drop'], [/haste/, 'wing'], [/slow/, 'snail'], [/invisib/, 'unseen'], [/mirror/, 'mirror'], [/faith|shield/, 'shield'], [/armor/, 'armor'], [/bull/, 'bull'], [/enlarge/, 'grow'], [/rage/, 'rage'], [/liquid/, 'mug'], [/favor/, 'star'], [/defen/, 'guard'], [/power/, 'power'],
]
export const symbolOfEffect = (feature: string, harms: boolean): Symbol => ({ glyph: EFFECTS.find(([pattern]) => pattern.test(feature))?.[1] ?? 'star', color: harms ? '#ff8a75' : '#8fe0c8' })

export function faceFrom(look: Look): Face {
  if (look.asset === 'figure.spider') return { kind: 'spider' }
  if (look.asset === 'figure.elemental' || look.asset === 'figure.light') return { kind: 'element', skin: String(look['color'] ?? (ELEMENT_COLORS as Record<string, string>)[String(look['kind'])] ?? '#ffe9a0'), eyes: look['kind'] === 'earth' ? '#ffc24a' : '#ffffff' }
  // A beast may have a figure of its own. Whatever has fur has no human face.
  if (look.asset === 'figure.beast' || look['fur'] !== undefined) return { kind: 'beast', fur: String(look['fur'] ?? '#6f6a66'), snout: look['kind'] === 'dog' || look['kind'] === 'wolf' ? 'long' : 'short', ...(look['eyes'] ? { eyes: String(look['eyes']) } : {}) }
  const { skin, hair, cloth, trim, eyes, ears, nose, tusks, beard, bones, ghost, hat, halo } = look as Face
  return Object.fromEntries(Object.entries({ skin, hair: hair === null ? skin : hair, cloth, trim, eyes, ears, nose, tusks, beard, bones, ghost, long: ['long', 'curls', 'half-up', 'sidecut', 'wavy'].includes(String(look['style'])) || undefined, hat: look['hat'] === 'none' ? undefined : hat, halo, horns: look['horns'] ? true : undefined }).filter(([, value]) => value !== undefined)) as Face
}
export function faceOf(w: World, id: string): Face {
  const creature = w.creature(id)
  const grown = growsOn(creature, w.content.leanings)
  // Whoever leans furthest shines most. What players must not see does not show here either.
  const glows = w.content.leanings.filter((l) => l.shown).flatMap((l) => {
    const share = shareOf(l, leanOf(creature, l).value)
    const color = (share > 0 ? l.high : l.low).color
    return share === 0 || !color ? [] : [{ color, from: share > 0 ? 'above' as const : 'below' as const, strength: Math.abs(share) }]
  }).sort((a, b) => b.strength - a.strength)
  return { ...faceFrom(lookOf(w, id)), ...(glows[0] ? { glow: glows[0] } : {}), ...(grown ? { grown } : {}) }
}
