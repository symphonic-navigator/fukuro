// A tiny made-up rule set, so that the engine is tested on its own.
import { z } from 'zod'
import { defineHandler, type AnyHandler } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'

const scores = { str: 14, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }
export const definitions: object[] = [
  { id: 'ancestry.human', name: 'Human', size: 'medium', speed: 30, bonusFeats: 1 },
  { id: 'feature.trained', name: 'Weapon Training', kind: 'class-feature', rules: [{ rule: 'proficient', set: true }] },
  { id: 'class.soldier', name: 'Soldier', hitDie: 10, bab: 'full', goodSaves: ['fort'], skills: ['climb'], table: { 1: ['feature.trained'], 2: ['feature.tough'], 3: ['feature.drill'] }, choices: { trick: { at: [1, 4], tag: 'trick' } } },
  { id: 'class.mage', name: 'Mage', hitDie: 6, bab: 'half', goodSaves: ['will'], table: { 1: [] },
    casting: { list: 'mage', ability: 'int', kind: 'prepared', arcane: true, slots: { 1: [3, 1], 3: [4, 2, 1], 5: [4, 3, 2, 1] } } },
  { id: 'feature.tough', name: 'Tough', kind: 'class-feature', modifiers: [{ stat: 'hp', value: 'level' }] },
  { id: 'feature.drill', name: 'Drill', kind: 'class-feature', modifiers: [{ stat: 'initiative', value: 2 }] },
  { id: 'feature.trick-a', name: 'Trick A', kind: 'choice', tags: ['trick'] },
  { id: 'feature.trick-b', name: 'Trick B', kind: 'choice', tags: ['trick'], prerequisites: [{ value: 'score.str', min: 15 }] },
  { id: 'archetype.guard', name: 'Guard', of: 'class.soldier', removes: ['feature.tough'], adds: { 1: ['feature.wall'] }, extraPicks: { trick: 1 } },
  { id: 'archetype.sentry', name: 'Sentry', of: 'class.soldier', removes: ['feature.tough'] },
  { id: 'feature.wall', name: 'Wall', kind: 'class-feature', modifiers: [{ stat: 'ac', value: 1, type: 'dodge' }] },
  { id: 'item.sword', name: 'Sword', slot: 'weapon', tags: ['blade'], weapon: { training: 'martial', hands: 'one', damage: '1d8', types: ['slashing'], crit: [19, 2] } },
  { id: 'item.dagger', name: 'Dagger', slot: 'weapon', weapon: { training: 'simple', hands: 'light', damage: '1d4', types: ['piercing'], crit: [19, 2], range: 10 } },
  { id: 'item.spear', name: 'Long Spear', slot: 'weapon', weapon: { training: 'simple', hands: 'two', damage: '1d8', types: ['piercing'], crit: [20, 3], reach: true } },
  { id: 'item.bow', name: 'Bow', slot: 'weapon', weapon: { training: 'martial', hands: 'two', melee: false, range: 60, damage: '1d6', types: ['piercing'], crit: [20, 3] } },
  { id: 'item.oar', name: 'Oar', slot: 'weapon', weapon: { training: 'simple', hands: 'one', damage: '1d3', types: ['bludgeoning'], crit: [20, 2], tool: true } },
  { id: 'item.mail', name: 'Mail', slot: 'armor', armor: { kind: 'medium', bonus: 5, maxDex: 2, checkPenalty: -4, spellFailure: 25, slows: true } },
  { id: 'item.shield', name: 'Shield', slot: 'shield', armor: { kind: 'shield', bonus: 2, checkPenalty: -1, spellFailure: 15 } },
  { id: 'item.ring', name: 'Ring', slot: 'ring', features: ['feature.ring-of-luck'] },
  { id: 'item.potion', name: 'Potion', slot: 'none', use: 'action.mend', useLevel: 1 },
  { id: 'feature.ring-of-luck', name: 'Luck', kind: 'item-property', modifiers: [{ stat: 'save.all', value: 1, type: 'luck' }] },
  { id: 'feature.hungry', name: 'Hungry', kind: 'item-property', state: { kills: 0 }, modifiers: [{ stat: 'damage.weapon', value: 'min(state.kills * 2, 6)', when: { using: 'this-item' } }],
    on: { 'creature.dropped': { as: 'by', handler: 'count', params: { key: 'kills' }, when: { using: 'this-item' } }, rest: { handler: 'reset' } } },
  { id: 'feature.shaky', name: 'Shaky', kind: 'condition', tags: ['fear'], modifiers: [{ stat: 'attack', value: -2 }, { stat: 'save.all', value: -2 }] },
  { id: 'feature.frozen', name: 'Frozen', kind: 'condition', rules: [{ rule: 'can-act', set: false }, { rule: 'helpless', set: true }] },
  { id: 'feature.night-eyes', name: 'Night Eyes', kind: 'racial-trait', rules: [{ rule: 'darkvision', set: 60 }] },
  { id: 'feature.brave', name: 'Brave', kind: 'racial-trait', rules: [{ rule: 'immune.fear', set: true }] },
  { id: 'feature.banner', name: 'Banner', kind: 'class-feature', aura: { feature: 'feature.inspired', affects: 'allies', radius: 10 } },
  { id: 'feature.inspired', name: 'Inspired', kind: 'class-feature', modifiers: [{ stat: 'attack', value: 'max(1, mod.cha)', type: 'morale' }] },
  { id: 'feature.reroll', name: 'Second Chance', kind: 'feat', resources: { luck: { max: 1, per: 'rest' } }, on: { 'roll.after': { handler: 'offer-reroll' } } },
  { id: 'feature.bony', name: 'Bony', kind: 'monster-ability', reductions: [{ amount: 5, bypass: ['bludgeoning'] }], rules: [{ rule: 'dies-at-zero', set: true }] },
  { id: 'feature.fireproof', name: 'Fireproof', kind: 'monster-ability', modifiers: [{ stat: 'resist.fire', value: 5 }] },
  { id: 'feature.stoked', name: 'Stoked', kind: 'monster-ability', rules: [{ rule: 'heals-from.fire', set: 3 }] },
  { id: 'feature.unliving', name: 'Unliving', kind: 'monster-ability', rules: [{ rule: 'heals-from-negative', set: true }] },
  { id: 'feature.echo', name: 'Echo', kind: 'condition', on: { 'damage.dealt': { as: 'target', handler: 'echo' } } },
  { id: 'creature.brute', name: 'Brute', cr: 1, type: 'humanoid', subtypes: ['orc'], alignment: 'CE', size: 'medium', speed: 30, scores, hitDice: 2, hitDie: 8, bab: 1, saves: { fort: 3, ref: 0, will: 0 }, features: ['feature.trained'], equipment: [{ item: 'item.sword' }] },
  { id: 'creature.giant', name: 'Giant', cr: 3, type: 'giant', alignment: 'CE', size: 'large', speed: 40, scores: { ...scores, str: 20 }, hitDice: 4, hitDie: 8, bab: 3, saves: { fort: 4, ref: 1, will: 1 }, naturalArmor: 5, attacks: [{ name: 'Slam', damage: '1d6', types: ['bludgeoning'] }] },
  { id: 'creature.bones', name: 'Bones', cr: 1, type: 'undead', alignment: 'NE', size: 'medium', speed: 30, scores: { ...scores, con: null }, hitDice: 1, hitDie: 8, bab: 0, saves: { fort: 0, ref: 0, will: 2 }, attacks: [{ name: 'Claw', damage: '1d4', types: ['slashing', 'piercing'], count: 2 }], features: ['feature.bony'] },
  { id: 'skill.climb', name: 'Climb', ability: 'str', armor: true },
  { id: 'skill.swim', name: 'Swim', ability: 'str', armor: true },
  { id: 'skill.spot', name: 'Spot', ability: 'wis', tags: ['senses'] },
  { id: 'skill.locks', name: 'Locks', ability: 'dex', untrained: false },
  { id: 'skill.old-lore', name: 'Old Lore', ability: 'int', untrained: 10 },
  { id: 'action.bolt', name: 'Bolt', target: { kind: 'creature', range: 100 }, damage: [{ dice: '1d4', bonus: 1, type: 'force' }], shots: 'min(5, floor((caster.level + 1) / 2))', spell: { lists: { mage: 1 }, school: 'evocation', resistance: true } },
  { id: 'action.blast', name: 'Blast', target: { kind: 'burst', range: 400, size: 20 }, save: { type: 'ref', effect: 'half' }, damage: [{ dice: '1d6', times: 'min(caster.level, 10)', type: 'fire' }], spell: { lists: { mage: 3 }, school: 'evocation', descriptors: ['fire'] } },
  { id: 'action.scare', name: 'Scare', target: { kind: 'creature', range: 30, who: 'enemies' }, save: { type: 'will', effect: 'negates' }, apply: [{ feature: 'feature.shaky', duration: { rounds: 'caster.level' } }], spell: { lists: { mage: 1 }, school: 'necromancy', descriptors: ['fear'] } },
  { id: 'action.mend', name: 'Mend', tags: ['positive'], target: { kind: 'creature', range: 'touch' }, heal: { dice: '1d8', bonus: 'min(caster.level, 5)' }, spell: { lists: { mage: 1 }, school: 'conjuration' } },
]
export const handlers: AnyHandler[] = [
  defineHandler({ name: 'count', on: ['creature.dropped', 'attack.hit'], doc: 'Counts up a value in the state.', params: z.strictObject({ key: z.string() }),
    run(ctx) { ctx.instance.state[ctx.params.key] = Number(ctx.instance.state[ctx.params.key] ?? 0) + 1 } }),
  defineHandler({ name: 'reset', on: 'rest', doc: 'Back to the starting state.', run(ctx) { Object.assign(ctx.instance.state, structuredClone(ctx.feature.state)) } }),
  defineHandler({ name: 'offer-reroll', on: 'roll.after', doc: 'Offers to roll again.',
    run(ctx, event) {
      if (event.purpose !== 'attack' || ctx.usesLeft(ctx.self, 'luck') < 1) return
      if (!ctx.askYesNo('reroll', ctx.self, `Rolled ${event.natural}. Roll again?`)) return
      ctx.spend(ctx.self, 'luck')
      event.countsAs = ctx.die(20)
    } }),
  defineHandler({ name: 'echo', on: 'damage.dealt', doc: 'Hurts itself for being hurt, without end.', run(ctx) { ctx.damage({ target: ctx.self, source: ctx.self, parts: [{ amount: 1, type: 'untyped', label: 'echo' }] }) } }),
]
export const content = contentOf(pack('test', definitions, handlers))
export const table = (): Table => new Table(content)
export const soldier = (name: string, more: object = {}) => ({
  name, classes: [{ id: 'class.soldier', level: 1, choices: { trick: ['feature.trick-a'] } }], scores: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 14 }, equipment: [{ item: 'item.sword' }], ...more,
})
