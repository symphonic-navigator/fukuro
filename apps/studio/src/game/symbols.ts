// Which symbol and which colour stands for what a hero can do, and the drawn face of a creature.
import { strengthOf, type Ability } from '@fukuro/crpg'
import type { Look } from '@fukuro/render'
import { growsOn, leaningShown, leanOf, shareOf, withEnergy, type Action, type Content, type GameState, type World } from '@fukuro/rules'
import { isGlyph, type Face, type GlyphName, type ItemArtName, type Mark } from '@fukuro/ui'
import { ELEMENT_COLORS } from '@fukuro/assets-base'
import { colorOfAction } from './cues.ts'
import { HELD } from './held.ts'
import { artOf } from './item-looks.ts'
import { lookOf, shapeOf } from './looks.ts'

export interface Symbol { glyph: GlyphName; color: string; /** How strong it is among its kind. Nobody writes it down: packages/crpg/src/strength.ts. */ rank?: number | null; art?: ItemArtName }

const drawn = (name: string | undefined): GlyphName | undefined => (name !== undefined && isGlyph(name) ? name : undefined)
/** The sign of a class, for whoever chooses one. */
export const symbolOfClass = (id: string, content: Content): GlyphName => (content.has(id) && drawn(content.progression(id).glyph)) || 'star'
const MOVES: Record<string, GlyphName> = {
  charge: 'charge', step: 'step', withdraw: 'withdraw', trip: 'trip', disarm: 'disarm', 'bull-rush': 'shove', delay: 'hourglass', 'total-defense': 'guard', 'enemy-approaches': 'eye-near', 'enemy-casts': 'eye-spell', 'enemy-attacks': 'eye-blade', search: 'search', escape: 'withdraw', 'escape-all': 'wing', 'cast-defensively': 'ward', 'little-blessings': 'blessings', 'stand-up': 'stand-up', crawl: 'crawl',
}
const STEEL = '#e8dcc4', MOVE = '#f0c35a', TACTIC = '#9fbce0', STANCE = '#f09a5e', POTION = '#ff86a5', DEVICE = '#c9b6ff'

/** Its own sign, or one from what it does. */
export function symbolOfAction(action: Action, content: Content): Symbol {
  const guess = action.damage.map((d) => drawn(content.damageType(d.type)?.glyph)).find(Boolean) ?? (action.heal ? 'heal' : action.spell && drawn(content.school(action.spell.school)?.glyph)) ?? 'star'
  return { glyph: drawn(action.glyph) ?? guess, color: colorOfAction(action, content), rank: strengthOf(action.id, content) }
}
export function symbolOf({ shortcut, weapon, on, name = '', energy }: Ability, state: GameState, content: Content): Symbol {
  switch (shortcut.kind) {
    case 'attack': {
      const item = weapon ? state.items[weapon] : undefined
      if (item) return { glyph: shortcut.thrown ? 'throw' : (HELD[shapeOf(item.base, content)] ?? 'sword'), color: STEEL }
      const what = `${shortcut.hand} ${name}`
      // Teeth and claws by their name. Others have the sign of the feature that brings them, if there is one.
      const brought = `feature.${/^natural:(.+)\/\d+$/.exec(shortcut.hand)?.[1] ?? ''}`
      return { glyph: /bite|teeth|fang/i.test(what) ? 'bite' : /claw|talon/i.test(what) ? 'claw' : ((content.has(brought) && drawn(content.feature(brought).glyph)) || 'fist'), color: STEEL }
    }
    case 'full-attack': return { glyph: shortcut.style.length === 0 ? 'flurry' : /shot|bow/.test(shortcut.style[0]!) ? 'volley' : 'blades', color: STEEL }
    case 'order': return { glyph: MOVES[shortcut.order]!, color: TACTIC }
    case 'ready': return { glyph: (content.has(shortcut.reaction) && drawn(content.reaction(shortcut.reaction).glyph)) || 'hourglass', color: TACTIC }
    case 'delay': return { glyph: 'hourglass', color: TACTIC }
    case 'device': return content.has(shortcut.base) ? { ...symbolOfAction(content.action(content.item(shortcut.base).use!), content), color: DEVICE } : { glyph: 'scroll', color: DEVICE }
    case 'potion': {
      // The bottle, as it lies in the bag. What is in it says how strong it is.
      const use = content.has(shortcut.base) ? content.item(shortcut.base).use : undefined
      return { glyph: 'potion', color: POTION, rank: use === undefined ? null : strengthOf(use, content), art: artOf(shortcut.base, content) }
    }
    case 'spell': case 'action': {
      const id = shortcut.kind === 'spell' ? shortcut.spell : shortcut.action
      if (!content.has(id)) return { glyph: 'star', color: STEEL }
      const symbol = symbolOfAction(withEnergy(content, content.action(id), energy), content)
      return on === null || shortcut.kind === 'spell' ? symbol : { ...symbol, color: STANCE }
    }
    default: return { glyph: MOVES[shortcut.kind]!, color: MOVE }
  }
}
export const markOf = (cost: Ability['cost']): Mark => (cost === 'full-round' || cost === '1-round' ? 'whole' : cost === 'immediate' ? 'swift' : cost)

/** For what lies on a creature. */
export const symbolOfEffect = (feature: string, harms: boolean, content: Content): Symbol => ({ glyph: drawn(content.feature(feature).glyph) ?? 'star', color: harms ? '#ff8a75' : '#8fe0c8' })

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
  const glows = w.content.leanings.filter((l) => leaningShown(l)).flatMap((l) => {
    const share = shareOf(l, leanOf(creature, l).value)
    const color = (share > 0 ? l.high : l.low).color
    return share === 0 || !color ? [] : [{ color, from: share > 0 ? 'above' as const : 'below' as const, strength: Math.abs(share) }]
  }).sort((a, b) => b.strength - a.strength)
  return { ...faceFrom(lookOf(w, id)), ...(glows[0] ? { glow: glows[0] } : {}), ...(grown ? { grown } : {}) }
}
