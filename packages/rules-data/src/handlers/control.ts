// Handlers for fear, charm, domination and confusion, and for heroes who are lost for good.
import { defineActionHandler, defineHandler, dropItem, HAPPENINGS, inSlot, turnAgainst, type AnyHandler } from '@fukuro/rules'
import { z } from 'zod'
import { Amount, FeatureId } from './params.ts'

export const CONTROL: AnyHandler[] = [
  defineHandler({
    name: 'worsen', on: 'feature.applying',
    doc: 'Two conditions become a worse one: whoever is shaken and shaken again is frightened. `becomes` says what comes of this one together with each of the others. The new one lasts as long as the one that came. Listen with `as: target`.',
    params: z.strictObject({ becomes: z.record(FeatureId, FeatureId) }),
    run(ctx, event) {
      const worse = ctx.params.becomes[event.feature]
      if (worse === undefined || event.prevented || event.tags.some((tag) => ctx.rule(ctx.self, `immune.${tag}`))) return
      event.feature = worse
      if (worse !== ctx.feature.id) ctx.removeInstance(ctx.instance.id, 'it got worse')
    },
  }),
  defineHandler({
    name: 'drop-held', on: 'feature.applied', doc: 'As soon as this takes hold, the bearer drops what is in its hands. In a fight only. Listen with `as: target`.',
    run(ctx, event) {
      if (event.instance !== ctx.instance.id || !ctx.state.encounter?.positions[ctx.self]) return
      for (const slot of ['main-hand', 'off-hand'] as const) {
        const held = inSlot(ctx, ctx.self, slot)
        if (held && ctx.content.item(held.base).slot === 'weapon') dropItem(ctx, held.id, ctx.self)
      }
    },
  }),
  defineHandler({
    name: 'break-trust', on: ['attack.declared', 'damage.dealt'], doc: 'The feature ends as soon as whoever has caused it, or somebody on their side, attacks or hurts the bearer. Listen with `as: target`.',
    run(ctx, event) {
      const by = 'attacker' in event ? event.attacker : event.source
      const { source } = ctx.instance
      if (by !== ctx.self && ctx.state.creatures[source] && ctx.isOwn(by, source)) ctx.removeInstance(ctx.instance.id, 'the friend was none')
    },
  }),
  defineHandler({
    name: 'confusion', on: ['turn.started', 'attack.declared', 'damage.dealt'],
    doc: 'Rolls d100 at the start of a turn. 1 to 25: nothing. To 50: `babbles` takes hold. To 75: the bearer hurts itself with the dice in `hurts` and its Strength, and babbles. To 100: `lashes` takes hold. Whoever has been attacked since the last turn gets `lashes` with the attacker as its source, without a roll. Listen to the two other moments with `as: target`.',
    params: z.strictObject({ babbles: FeatureId, lashes: FeatureId, hurts: z.string() }),
    run(ctx, event) {
      const { babbles, lashes, hurts } = ctx.params
      const { state } = ctx.instance
      if (!('who' in event)) {
        const by = 'attacker' in event ? event.attacker : event.source
        if (by !== ctx.self) state['attacker'] = by
        return
      }
      const take = (feature: string, source: string) => ctx.applyFeature(ctx.self, feature, { source, duration: { rounds: 1 } })
      const attacker = state['attacker']
      delete state['attacker']
      if (typeof attacker === 'string' && ctx.state.encounter?.positions[attacker] && ctx.isUp(attacker)) { take(lashes, attacker); return }
      const roll = ctx.roll('1d100', ctx.self, ctx.feature.name, 1, { use: 'chance' })
      if (roll > 75) take(lashes, ctx.self)
      else if (roll > 25) take(babbles, ctx.self)
      if (roll <= 50 || roll > 75) return
      ctx.note('strikes at themselves')
      ctx.damage({ target: ctx.self, source: ctx.self, parts: [{ amount: Math.max(1, ctx.roll(hurts, ctx.self, ctx.feature.name, 1, { use: 'damage', bonus: ctx.mod(ctx.self, 'str'), label: 'Strength' })), type: 'untyped', label: ctx.feature.name }] })
    },
  }),
  defineHandler({
    name: 'lose-hero', on: HAPPENINGS,
    doc: 'The bearer is lost for good: they leave the party and turn on it, with `feature` on them forever. Never happens to the main hero; for them only the moment hero.lost is told. Nothing happens to somebody who is not in the party.',
    params: z.strictObject({ feature: FeatureId.nullable().default('feature.berserk'), side: z.string().default('monsters') }),
    run(ctx) { turnAgainst(ctx, ctx.self, ctx.params) },
  }),
  defineActionHandler({
    name: 'win-over',
    doc: 'One check of the doer, `check` and `bonus`, against `dc` and the Charisma of the target, or `in-fight` once there is a fight. If it succeeds, `feature` takes hold for so many `hours`. `harder` adds to the DC for some types, `highest-int` leaves out those who can think, and `tried` marks for a day whoever has been asked.',
    params: z.strictObject({
      check: z.string(), bonus: Amount.default(0), dc: Amount, 'in-fight': Amount.optional(), harder: z.record(z.string(), z.number()).default({}), 'highest-int': z.number().optional(),
      feature: FeatureId, hours: z.string(), tried: FeatureId,
    }),
    lasts: ({ params }) => ({ rolled: params.hours, of: 'hours' }),
    refuses(ctx, target) {
      const { tried, feature } = ctx.params
      const { int } = ctx.creature(target).scores
      if (int === null || int > (ctx.params['highest-int'] ?? Infinity)) return 'does not have the mind for it'
      return ctx.has(target, feature) ? 'is calm already' : ctx.has(target, tried) ? 'has been asked today' : null
    },
    amounts: ({ bonus }) => [{ adds: bonus, to: 'on the check' }],
    run(ctx) {
      const { check, bonus, harder, feature, hours, tried } = ctx.params
      const goal = ctx.value(ctx.state.encounter && !ctx.state.encounter.calm ? ctx.params['in-fight'] ?? ctx.params.dc : ctx.params.dc)
      for (const target of ctx.targets) {
        const more = Object.entries(harder).reduce((sum, [type, by]) => sum + (ctx.is(target, type) ? by : 0), 0)
        const { success } = ctx.skillCheck(ctx.self, check, goal + more + ctx.mod(target, 'cha'), { target, tags: ctx.action.tags, extra: [{ value: ctx.value(bonus), type: 'untyped', label: ctx.action.name, source: ctx.action.id }] })
        if (success) ctx.applyFeature(target, feature, { source: ctx.self, duration: { hours: ctx.roll(hours, ctx.self, ctx.action.name, 1, { use: 'duration' }) } })
        else ctx.applyFeature(target, tried, { source: ctx.self, duration: { hours: 24 } })
      }
    },
  }),
  defineActionHandler({
    name: 'for-rounds', doc: 'Those who fail the save get the feature for a number of rounds that is rolled, once for all.', params: z.strictObject({ feature: FeatureId, rounds: z.string() }),
    lasts: ({ params }) => ({ rolled: params.rounds }),
    run(ctx) {
      if (ctx.failed.length === 0) return
      const rounds = ctx.roll(ctx.params.rounds, ctx.self, ctx.action.name, 1, { use: 'duration' })
      for (const id of ctx.failed) ctx.applyFeature(id, ctx.params.feature, { source: ctx.self, duration: { rounds }, state: { casterLevel: ctx.casterLevel, dc: ctx.dc, spell: ctx.action.id } })
    },
  }),
]
