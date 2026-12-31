// Handlers for what the domains and the spells of clerics do.
import { ALL_KNOWN, defineActionHandler, defineHandler, learn, loreDc, loreKey, type Ability, type AnyHandler } from '@fukuro/rules'
import { z } from 'zod'
import { AbilityName, Amount, FeatureId } from './params.ts'

export const DIVINE: AnyHandler[] = [
  defineHandler({
    name: 'ward-off', on: 'attack.declared',
    doc: 'Whoever attacks the bearer needs a save against state.dc. Those who fail get `feature` for as long as this lasts, and their blow is not struck. Each of them saves once. Listen with `as: target`.',
    params: z.strictObject({ save: z.enum(['fort', 'ref', 'will']), feature: FeatureId }),
    run(ctx, event) {
      const { save, feature } = ctx.params
      const { state } = ctx.instance
      const { attacker } = event
      const passed = `passed ${attacker}`
      if (event.prevented || state[passed] === true || attacker === ctx.self || ctx.has(attacker, feature)) return
      if (ctx.save(attacker, save, Number(state['dc'] ?? 10), { source: ctx.instance.source, against: ctx.feature.name, tags: ['spell', ...ctx.feature.tags] })) { state[passed] = true; return }
      ctx.applyFeature(attacker, feature, { source: ctx.self, ends: structuredClone(ctx.instance.ends) })
      event.prevented = true
    },
  }),
  defineHandler({
    name: 'share-damage', on: 'damage.taking', doc: 'Whoever has caused this feature takes half of all damage in place of the bearer, as long as they stand. Listen with `as: target`.',
    run(ctx, event) {
      const { source } = ctx.instance
      if (source === ctx.self || event.tags.includes('shared') || event.amount < 1) return
      if (!ctx.state.creatures[source] || !ctx.isUp(source)) return ctx.removeInstance(ctx.instance.id, 'nobody shares it any more')
      const own = Math.floor(event.amount / 2)
      ctx.damage({ target: source, source: event.source, parts: [{ amount: event.amount - own, type: 'untyped', label: ctx.feature.name }], tags: ['shared'] })
      event.amount = own
    },
  }),
  defineHandler({
    name: 'absorb', on: 'damage.reducing', doc: 'Swallows damage of one type until state.left is used up. Listen with `as: target`.', params: z.strictObject({ type: z.string() }),
    run(ctx, event) {
      const { state } = ctx.instance
      const before = Number(state['left'] ?? 0)
      let left = before
      for (const part of event.parts) {
        if (part.type !== ctx.params.type || left < 1) continue
        const taken = Math.min(left, part.amount)
        part.amount -= taken
        left -= taken
      }
      if (left === before) return
      state['left'] = left
      ctx.note(`takes ${before - left} points`, { left })
      if (left < 1) ctx.removeInstance(ctx.instance.id, 'used up')
      else ctx.touch()
    },
  }),
  defineHandler({
    name: 'temporary-hit-points', on: ['feature.applied', 'feature.ending'],
    doc: 'Temporary hit points while this lasts: the dice and the bonus. They do not add up with others, the better count. Listen to both moments with `as: target`: at feature.ending what is left of them goes.',
    params: z.strictObject({ dice: z.string().optional(), bonus: Amount.default(0) }),
    run(ctx, event, moment) {
      const { state } = ctx.instance
      if (event.feature !== ctx.feature.id) return
      const creature = ctx.creature(ctx.self)
      if (moment === 'feature.ending') { creature.temporary = Math.max(0, creature.temporary - Number(state['lent'] ?? 0)); return }
      if ('instance' in event && event.instance !== ctx.instance.id) return
      const { dice, bonus } = ctx.params
      const amount = dice ? ctx.roll(dice, ctx.instance.source, ctx.feature.name, 1, { bonus: ctx.value(bonus) }) : ctx.value(bonus)
      const before = creature.temporary
      ctx.temporaryHp(ctx.self, amount)
      state['lent'] = creature.temporary - before
    },
  }),
  defineHandler({
    name: 'slip-free', on: 'turn.started', doc: 'Whoever begins a turn held by one of these features gets rid of all of them. It costs a use each time.', params: z.strictObject({ features: z.array(FeatureId).min(1), uses: z.string() }),
    run(ctx) {
      const holding = ctx.params.features.filter((id) => ctx.has(ctx.self, id))
      if (holding.length > 0 && ctx.spend(ctx.self, ctx.params.uses)) for (const id of holding) ctx.removeFeature(ctx.self, id, ctx.feature.name)
    },
  }),
  defineHandler({
    name: 'dull', on: 'feature.applied',
    doc: 'Rolls once how much some scores of the bearer lose while this lasts, and writes it into the state under the names of the abilities, but never so much that less than 1 is left. Modifiers take it from there: "-state.int". Listen with `as: target`.',
    params: z.strictObject({ dice: z.string(), abilities: z.array(AbilityName).min(1) }),
    run(ctx, event) {
      if (event.instance !== ctx.instance.id) return
      const lost = ctx.roll(ctx.params.dice, ctx.instance.source, ctx.feature.name)
      for (const ability of ctx.params.abilities) ctx.instance.state[ability] = Math.max(0, Math.min(lost, ctx.stat(ctx.self, `score.${ability}`).total - 1))
      ctx.touch()
    },
  }),
  defineActionHandler({
    name: 'know-by-touch', certain: true, doc: 'The party learns about the target what a check with this total would have told: one part for reaching the DC, one more for each 5 above it.', params: z.strictObject({ total: Amount }),
    refuses: (ctx, target) => ((ctx.state.lore[loreKey(ctx.creature(target))]?.level ?? 0) >= ALL_KNOWN ? 'is known already' : null),
    run(ctx) {
      for (const id of ctx.targets) {
        const over = ctx.value(ctx.params.total) - loreDc(ctx, id)
        if (over < 0) ctx.note('learns nothing')
        else learn(ctx, loreKey(ctx.creature(id)), 1 + Math.floor(over / 5))
      }
    },
  }),
  defineActionHandler({
    name: 'restore', doc: 'Gives back so many points of one ability that was damaged. With several, whoever does it chooses. Ends `features` as well.', params: z.strictObject({ dice: z.string(), features: z.array(FeatureId).default([]) }),
    refuses: (ctx, target) => (Object.values(ctx.creature(target).abilityDamage).some((lost) => lost > 0) || ctx.params.features.some((id) => ctx.has(target, id)) ? null : 'lacks nothing'),
    run(ctx) {
      for (const id of ctx.targets) {
        for (const feature of ctx.params.features) ctx.removeFeature(id, feature, ctx.action.name)
        const creature = ctx.creature(id)
        const hurt = (Object.keys(creature.abilityDamage) as Ability[]).filter((ability) => creature.abilityDamage[ability]! > 0)
        if (hurt.length === 0) continue
        const ability = hurt.length === 1 ? hurt[0]! : (ctx.ask({ kind: 'restore', decider: ctx.self, prompt: `${ctx.action.name}: which ability?`, options: hurt.map((it) => ({ id: it, label: `${it.toUpperCase()}, ${creature.abilityDamage[it]} lost` })) }) as Ability)
        const left = creature.abilityDamage[ability]! - ctx.roll(ctx.params.dice, ctx.self, ctx.action.name, 1, { use: 'healing' })
        if (left > 0) creature.abilityDamage[ability] = left
        else delete creature.abilityDamage[ability]
        ctx.touch()
      }
    },
  }),
]
