// Conditions the engine itself refers to. All other content lives in content packs.
import { BASICS } from './basics.ts'
import type { ContentPack } from './content.ts'
import { STRIKES } from './strikes.ts'

const condition = (id: string, name: string, text: string, more: object = {}) => ({ data: { id: `feature.${id}`, name, text, kind: 'condition', ...more } })

export const CORE: ContentPack = {
  name: 'core',
  definitions: [
    ...BASICS,
    condition('dying', 'Dying', 'Unconscious and losing 1 hit point per round until stable.', {
      glyph: 'drop',
      rules: [{ rule: 'can-act', set: false }, { rule: 'helpless', set: true }, { rule: 'prone', set: true }, { rule: 'threatens', set: false }],
    }),
    condition('disabled', 'Disabled', 'At exactly 0 hit points: one action per turn, and a standard action costs 1 hit point.', {
      glyph: 'plaster',
      serious: true,
      rules: [{ rule: 'single-action', set: true }],
    }),
    condition('collapsed', 'Collapsed', 'An ability score has dropped to 0.', {
      glyph: 'skull',
      rules: [{ rule: 'can-act', set: false }, { rule: 'helpless', set: true }, { rule: 'prone', set: true }, { rule: 'threatens', set: false }],
    }),
    condition('prone', 'Prone', 'Lying on the ground: -4 on melee attacks, no bows. Melee attacks against it get +4, ranged attacks -4.', {
      glyph: 'trip',
      rules: [{ rule: 'prone', set: true }],
      modifiers: [{ stat: 'attack', value: -4, when: { tag: 'melee' } }],
    }),
    condition('charging', 'Charging', '+2 on attack rolls and on pushing somebody back at the end of the run, -2 to AC until the next turn.', {
      glyph: 'charge',
      modifiers: [{ stat: 'attack', value: 2, when: { tag: 'charge' } }, { stat: 'cmb', value: 2, when: { all: [{ tag: 'charge' }, { tag: 'bull-rush' }] } }, { stat: 'ac', value: -2 }],
    }),
    condition('total-defense', 'Total Defense', '+4 dodge bonus to AC until the next turn, no attacks of opportunity.', {
      glyph: 'guard',
      modifiers: [{ stat: 'ac', value: 4, type: 'dodge' }],
      rules: [{ rule: 'threatens', set: false }],
    }),
    { data: { id: 'feature.summoned', name: 'Summoned', text: 'Vanishes when the spell ends.', kind: 'spell-effect', glyph: 'spiral' } },
    { data: { id: 'feature.fighting-defensively', name: 'Fighting Defensively', text: '-4 on attack rolls, +2 dodge bonus to AC.', kind: 'stance', glyph: 'guard', tags: ['defensive-fighting'],
      modifiers: [{ stat: 'attack', value: -4 }, { stat: 'ac', value: 2, type: 'dodge' }] } },
    { data: { id: 'feature.two-weapons', name: 'Two Weapons', text: 'The other hand strikes as well in every full attack, and all blows are harder to land. Whoever attacks with the whole turn still there begins a full attack.', kind: 'stance', glyph: 'blades', tags: ['two-weapons'],
      rules: [{ rule: 'both-hands', set: true }, { rule: 'attacks-fully', set: true, when: { tag: 'both-hands' } }] } },
    { data: { id: 'action.two-weapons', name: 'Two Weapons', text: 'Switched on, an attack with the whole turn still there is a full attack with both weapons. With only one action it stays a single blow, without the penalty.', glyph: 'blades', cost: 'free', target: { kind: 'self' }, toggle: 'feature.two-weapons' } },
    { data: { id: 'action.fight-defensively', name: 'Fight Defensively', text: 'Trade 4 points of attack for 2 points of AC.', glyph: 'guard', cost: 'free', target: { kind: 'self' }, toggle: 'feature.fighting-defensively' } },
  ],
  handlers: STRIKES,
}