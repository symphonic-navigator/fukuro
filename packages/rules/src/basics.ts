// The lists every game begins with: where things are worn, what hurts, what magic is made of, what one pays with, the light of scenes, and how one strikes back. A game changes them like any other definition, and `without: [school.*]` empties one.
import type { Written } from './layers.ts'

const slot = (id: string, name: string, side: 'left' | 'right' | 'below', glyph: string, more: object = {}): Written => ({ data: { id: `slot.${id}`, name, side, glyph, ...more } })
const hurts = (id: string, more: object = {}): Written => ({ data: { id: `damage-type.${id}`, name: id.replace(/^./, (c) => c.toUpperCase()), ...more } })
const school = (id: string, glyph: string, color: string, more: object = {}): Written => ({ data: { id: `school.${id}`, name: id.replace(/^./, (c) => c.toUpperCase()), glyph, color, ...more } })

export const BASICS: readonly Written[] = [
  slot('main-hand', 'Main hand', 'left', 'sword', { takes: ['weapon'], quick: true, order: 5 }),
  slot('off-hand', 'Off hand', 'right', 'shield', { takes: ['weapon', 'shield'], quick: true, order: 6 }),
  slot('armor', 'Armor', 'left', 'armor', { order: 4 }),
  slot('head', 'Head', 'left', 'head', { look: { picture: 'helmet' }, order: 1 }),
  slot('neck', 'Neck', 'left', 'necklace', { look: { picture: 'amulet-of-natural-armor' }, order: 2 }),
  slot('cloak', 'Cloak', 'left', 'cloak', { look: { picture: 'cloak-of-resistance' }, order: 3 }),
  slot('belt', 'Belt', 'right', 'belt', { look: { picture: 'belt-of-constitution' }, order: 2 }),
  slot('hands', 'Hands', 'right', 'glove', { look: { picture: 'gloves' }, order: 1 }),
  slot('feet', 'Feet', 'below', 'step', { look: { picture: 'boots-of-striding' }, order: 1 }),
  slot('ring-1', 'Ring', 'right', 'ring', { look: { picture: 'ring-of-protection' }, takes: ['ring'], order: 3 }),
  slot('ring-2', 'Ring', 'right', 'ring', { look: { picture: 'ring-of-protection' }, takes: ['ring'], order: 4 }),

  ...['slashing', 'piercing', 'bludgeoning'].map((it) => hurts(it, { physical: true })),
  hurts('fire', { energy: true, glyph: 'flame', color: '#ff7a2a' }), hurts('cold', { energy: true, glyph: 'frost', color: '#8fdcff' }), hurts('electricity', { energy: true, glyph: 'bolt', color: '#a9a6ff' }), hurts('acid', { energy: true, glyph: 'splash', color: '#a6e04a' }), hurts('sonic', { energy: true }),
  hurts('force', { glyph: 'missiles', color: '#b79bff' }), hurts('positive', { glyph: 'sun' }), hurts('negative', { glyph: 'skull' }), hurts('holy'), hurts('unholy'), hurts('untyped'),

  school('abjuration', 'ward', '#8fb8ff'), school('conjuration', 'star', '#ffd98a'), school('divination', 'eye', '#c8f0ff'), school('enchantment', 'spiral', '#ff8ad0'),
  school('evocation', 'ray', '#ffb04a'), school('illusion', 'mirror', '#c09bff'), school('necromancy', 'skull', '#8a5bd6'), school('transmutation', 'grow', '#7fe0a0'),
  school('universal', 'star', '#dfe6ff', { special: false }),

  { data: { id: 'coin.gold', name: 'Gold piece', short: 'gp', worth: 100 } },
  { data: { id: 'coin.silver', name: 'Silver piece', short: 'sp', worth: 10 } },
  { data: { id: 'coin.copper', name: 'Copper piece', short: 'cp', worth: 1 } },

  { data: { id: 'mood.cellar', name: 'Cellar', light: { open: 'normal', roofed: 'normal' }, sky: '#7f95c4', ground: '#33291f', ambient: 0.75, sun: '#9fb6e6', sunLevel: 0.9, sunFrom: [-7, 16, 5], fog: '#0a0c12', lamps: 1, exposure: 1.15 } },
  { data: { id: 'mood.night', name: 'Moonlit night', light: { open: 'dim', roofed: 'dark' }, hour: 23, sky: '#5b78b8', ground: '#1c2420', ambient: 0.6, sun: '#a9c3ff', sunLevel: 1.3, sunFrom: [-10, 13, -6], fog: '#080d18', lamps: 1, exposure: 1.1 } },
  { data: { id: 'mood.dusk', name: 'Dusk, warm in the west', light: { open: 'normal', roofed: 'dim' }, hour: 19, sky: '#8d9cc8', ground: '#3b342f', ambient: 0.7, sun: '#ffb283', sunLevel: 0.8, sunFrom: [-12, 7, 5], fog: '#2c3442', lamps: 1, exposure: 1.15 } },
  { data: { id: 'mood.day', name: 'Day', light: { open: 'bright', roofed: 'normal' }, sky: '#bcd6ff', ground: '#6b5f45', ambient: 1.3, sun: '#ffe9c4', sunLevel: 3.6, sunFrom: [9, 15, 6], fog: '#a9bfd8', lamps: 0.25, exposure: 0.85 } },
  { data: { id: 'mood.cave', name: 'Deep cave', light: { open: 'normal', roofed: 'normal' }, sky: '#6f86c4', ground: '#2a3448', ambient: 0.75, sun: '#8fa8e8', sunLevel: 0.35, sunFrom: [-4, 16, 5], fog: '#000000', lamps: 1, exposure: 1.5 } },
  { data: { id: 'mood.tavern', name: 'Firelight', light: { open: 'normal', roofed: 'normal' }, sky: '#8f7f86', ground: '#5a3a24', ambient: 0.62, sun: '#8fb0ff', sunLevel: 0.4, sunFrom: [-4, 11, -9], fog: '#050403', lamps: 1, exposure: 1.25 } },
  { data: { id: 'mood.inferno', name: 'Glow from below', light: { open: 'normal', roofed: 'normal' }, sky: '#8a5a58', ground: '#ff5a22', ambient: 0.6, sun: '#ff9a63', sunLevel: 0.45, sunFrom: [-5, 14, 7], fog: '#070202', lamps: 1, exposure: 1.3 } },

  // What everybody can do outside of their turn. The code is in strikes.ts.
  { data: { id: 'reaction.opportunity', name: 'Attack of opportunity', text: 'One blow at whoever runs past, shoots or casts beside you.', glyph: 'sword', cue: 'An enemy lowers its guard in your reach', verb: 'Strike',
    on: 'opportunity.given', as: 'enemy of provoker', everyone: true, cost: 'opportunity', handler: 'strike-of-opportunity',
    limit: { name: 'With', start: 0, steps: [{ from: 0, name: 'any chance' }, { from: 25, name: '25 % or better' }, { from: 50, name: '50 % or better' }, { from: 75, name: '75 % or better' }] } } },
  { data: { id: 'reaction.readied-attack', name: 'Readied attack', text: 'You chose what to wait for in your own turn. So it happens without another question, unless you want one.', glyph: 'hourglass', cue: 'What you have been waiting for happens', verb: 'Strike',
    on: 'ready.triggered', as: 'enemy of cause', everyone: true, cost: 'readied', start: 'always', handler: 'readied-strike' } },
]
