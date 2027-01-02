// Handlers for what creatures are and do. None of them knows a certain creature.
import { defineActionHandler, defineHandler, dropItem, equip, HAPPENINGS, inSlot, maneuver, moreByDice, parseDice, takeUp, withEnergy, type AnyHandler, type World } from '@fukuro/rules'
import { z } from 'zod'
import { Amount, FeatureId, Lasting } from './params.ts'

const SaveName = z.enum(['fort', 'ref', 'will'])
const stacksOf = (w: World, id: string, feature: string) => w.actives(id).filter((a) => a.feature.id === feature && a.bearer === a.owner)

/** A weapon that stuck to somebody goes back to its owner, if nobody has it by now. */
const comesOff = (w: World, owner: string, item: unknown) => {
  if (typeof item !== 'string' || w.state.items[item]?.where.at !== 'ground') return
  takeUp(w, owner, item)
  // Only the party has sets that remember what was in the hand.
  if (!inSlot(w, owner, 'main-hand') && !inSlot(w, owner, 'off-hand')) equip(w, owner, item, 'main-hand')
}

export const CREATURES: AnyHandler[] = [
  defineHandler({
    name: 'recharge', on: 'turn.started',
    doc: 'A spent resource comes back after some rounds, rolled at the first turn after its use, such as 2d4 for a breath weapon. The feature needs `state: { wait: 0 }`.',
    params: z.strictObject({ uses: z.string(), dice: z.string() }),
    run(ctx) {
      const { uses, dice } = ctx.params
      if (ctx.usesLeft(ctx.self, uses) > 0) return
      const { state } = ctx.instance
      const wait = Number(state['wait'] ?? 0) || ctx.roll(dice, ctx.self, ctx.feature.name, 1, { use: 'duration' })
      state['wait'] = wait - 1
      ctx.touch()
      if (wait <= 1) ctx.gain(ctx.self, uses)
    },
  }),
  defineHandler({
    name: 'daunt', on: 'turn.started',
    doc: 'An enemy that begins its turn within so many feet needs a save, or a condition takes hold. Each enemy saves once per fight. For auras of menace, fear or stench. Listen with `as: anyone`.',
    params: z.strictObject({ feature: FeatureId, feet: Amount, save: SaveName, dc: Amount, duration: Lasting }),
    run(ctx, { who }) {
      const { feature, feet, save, dc, duration } = ctx.params
      const { state } = ctx.instance
      const round = ctx.state.encounter?.round
      if (round === undefined || ctx.isAlly(ctx.self, who) || !ctx.isUp(ctx.self) || !ctx.isUp(who) || ctx.distance(ctx.self, who) > ctx.value(feet)) return
      const met = (state['met'] ?? []) as string[]
      if (met.includes(who)) return
      state['met'] = [...met, who]
      ctx.touch()
      const { tags } = ctx.content.feature(feature)
      if (ctx.save(who, save, ctx.value(dc), { source: ctx.self, against: ctx.feature.name, tags })) return
      ctx.applyFeature(who, feature, { source: ctx.self, duration })
    },
  }),
  defineHandler({
    name: 'apply-to-bearer', on: HAPPENINGS,
    doc: 'Puts a condition on the bearer. With `stacking: stack` there can be up to `max` of them, one for each round for example, so that everybody sees how far something is.',
    params: z.strictObject({ feature: FeatureId, duration: Lasting.default('combat'), max: z.number().int().min(1).optional() }),
    run(ctx) {
      const { feature, duration, max } = ctx.params
      if (!ctx.isUp(ctx.self) || (max !== undefined && stacksOf(ctx, ctx.self, feature).length >= max)) return
      ctx.applyFeature(ctx.self, feature, { source: ctx.self, duration })
    },
  }),
  defineHandler({
    name: 'apply-to-attacker', on: 'damage.dealt',
    doc: 'Puts a condition on whoever hurts the bearer, after a save if one is given. `max` limits how often a condition with `stacking: stack` can lie on one creature. Listen with `as: target`.',
    params: z.strictObject({
      feature: FeatureId, duration: Lasting.default('permanent'), rounds: z.string().optional(), max: z.number().int().min(1).optional(),
      save: z.strictObject({ type: SaveName, dc: Amount }).optional(), state: z.record(z.string(), Amount).default({}),
    }),
    run(ctx, { source }) {
      const { feature, rounds, max, save, state } = ctx.params
      if (source === ctx.self || ctx.creature(source).dead || (max !== undefined && stacksOf(ctx, source, feature).length >= max)) return
      const { tags, name } = ctx.content.feature(feature)
      if (tags.some((tag) => ctx.rule(source, `immune.${tag}`))) return ctx.log({ type: 'immune', target: source, to: name })
      const dc = save ? ctx.value(save.dc) : 0
      if (save && ctx.save(source, save.type, dc, { source: ctx.self, against: ctx.feature.name, tags })) return
      const duration = rounds ? { rounds: ctx.roll(rounds, ctx.self, name, 1, { use: 'duration' }) } : ctx.params.duration
      ctx.applyFeature(source, feature, { source: ctx.self, duration, state: { dc, ...Object.fromEntries(Object.entries(state).map(([key, value]) => [key, ctx.value(value)])) } })
    },
  }),
  defineHandler({
    name: 'hold-weapon', on: 'damage.dealt',
    doc: 'A melee weapon that hurts the bearer sticks to it, unless its owner makes the save. The owner gets `feature`, which says how the weapon comes off again: with the action handler `pry-loose`, and with `end-with-source`. Natural weapons and fists do not stick. Listen with `as: target`.',
    params: z.strictObject({ feature: FeatureId, save: SaveName, dc: Amount }),
    run(ctx, { source, weapon, tags }) {
      const item = weapon === null ? undefined : ctx.state.items[weapon]
      if (!item || !tags.includes('melee') || item.where.at !== 'worn' || item.where.creature !== source) return
      const dc = ctx.value(ctx.params.dc)
      if (ctx.save(source, ctx.params.save, dc, { source: ctx.self, against: ctx.feature.name })) return
      dropItem(ctx, item.id, source)
      // It lies nowhere: nobody can pick it up.
      ctx.itemState(item.id).where = { at: 'ground', point: null }
      ctx.touch()
      ctx.applyFeature(source, ctx.params.feature, { source: ctx.self, duration: 'combat', state: { dc, item: item.id } })
    },
  }),
  defineHandler({
    name: 'end-with-source', on: 'creature.dropped',
    doc: 'The feature ends as soon as whoever has caused it is down. `gives-back`: the weapon that stuck to them, see `hold-weapon`, comes back into the hand. Listen with `as: anyone`.',
    params: z.strictObject({ 'gives-back': z.boolean().default(false) }),
    run(ctx, { who }) {
      if (who !== ctx.instance.source) return
      if (ctx.params['gives-back']) comesOff(ctx, ctx.self, ctx.instance.state['item'])
      ctx.removeInstance(ctx.instance.id, 'nothing holds any more')
    },
  }),
  defineActionHandler({
    name: 'pry-loose', doc: 'A Strength check brings back a weapon that sticks to somebody, see `hold-weapon`. `feature` is the one that says so. Its DC is the one the weapon stuck with.', params: z.strictObject({ feature: FeatureId }),
    lacks: (ctx) => { const { source } = ctx.instanceOf(ctx.params.feature, ctx.self); return ctx.state.encounter && ctx.distance(ctx.self, source) > 5 ? 'too far away' : null },
    run(ctx) {
      const held = ctx.instanceOf(ctx.params.feature, ctx.self)
      if (!ctx.skillCheck(ctx.self, 'ability-check.str', Number(held.state['dc'])).success) return
      comesOff(ctx, ctx.self, held.state['item'])
      ctx.removeInstance(held.id, 'pried off')
    },
  }),
  defineActionHandler({
    name: 'squeeze', doc: 'A combat maneuver against somebody who has `feature` from the one who does it, such as whoever sticks to it. If it works, it does damage. It does not provoke. `bonus` is for the maneuver.',
    params: z.strictObject({ feature: FeatureId, bonus: Amount.default(0), dice: z.string(), damage: Amount.default(0), type: z.string().default('bludgeoning') }),
    refuses: (ctx, target) => (ctx.actives(target).some((a) => a.feature.id === ctx.params.feature && a.instance.source === ctx.self) ? null : `does not stick to ${ctx.name(ctx.self)}`),
    run(ctx) {
      const { bonus, dice, damage, type } = ctx.params
      for (const target of ctx.targets) {
        if (!maneuver(ctx, ctx.self, target, 'grapple', { provokes: false, bonus: ctx.value(bonus) }).success) continue
        ctx.damage({ target, source: ctx.self, parts: [{ amount: ctx.roll(dice, ctx.self, ctx.action.name, 1, { use: 'damage', bonus: ctx.value(damage) }), type, label: ctx.action.name }] })
      }
    },
  }),
  defineHandler({
    name: 'call-in', on: ['turn.started', 'turn.ended', 'creature.dropped'],
    doc: 'Everyone with the feature loses it, and whoever still stands takes dice of damage for each copy it had, half after a save if one is given. Together with `apply-to-attacker` or `apply-on-hit`, marks first and pain later.',
    params: z.strictObject({ feature: FeatureId, dice: z.string(), type: z.string(), save: SaveName.optional(), dc: Amount.default(10) }),
    run(ctx) {
      const { feature, dice, type, save, dc } = ctx.params
      for (const id of ctx.present()) {
        const marks = stacksOf(ctx, id, feature).length
        if (marks === 0) continue
        // Whoever is down already has nothing left to give.
        if (!ctx.isUp(id)) {
          ctx.removeFeature(id, feature, 'written off')
          continue
        }
        const half = save !== undefined && ctx.save(id, save, ctx.value(dc), { source: ctx.self, against: ctx.feature.name })
        const amount = ctx.roll(dice, ctx.self, ctx.feature.name, marks, { use: 'damage' })
        ctx.removeFeature(id, feature, 'called in')
        ctx.damage({ target: id, source: ctx.self, parts: [{ amount, type: type as 'untyped', label: ctx.feature.name }], half })
      }
    },
  }),
  defineHandler({
    name: 'suffer', on: 'turn.started',
    doc: 'The bearer takes damage of a kind that resistances and immunities can stop: one die with so many `sides`, or these `dice`. For burning, acid and the like. If a spell has put it on them, whoever cast it adds what they add to each die of it.',
    params: z.strictObject({ sides: Amount.optional(), dice: z.string().optional(), type: z.string() }).refine((it) => (it.sides === undefined) !== (it.dice === undefined), 'needs one of sides and dice'),
    run(ctx) {
      const { sides, dice, type } = ctx.params
      const { source, state: { spell, energy } } = ctx.instance
      // The spell was of another energy than usual, and so is what it leaves behind.
      const other = typeof energy === 'string' && ctx.content.damageType(type)?.energy ? energy : undefined
      const rolled = dice ?? `1d${ctx.value(sides!)}`
      const more = typeof spell === 'string' && ctx.content.has(spell) && ctx.state.creatures[source] ? moreByDice(ctx, source, withEnergy(ctx.content, ctx.content.action(spell), other), parseDice(rolled).count) : { total: 0, parts: [] }
      const amount = ctx.roll(rolled, source, ctx.feature.name, 1, { use: 'damage' }) + more.total
      ctx.damage({ target: ctx.self, source, parts: [{ amount, type: (other ?? type) as 'fire', label: ctx.feature.name, ...(more.total === 0 ? {} : { plus: more.parts }) }] })
    },
  }),
  defineActionHandler({
    name: 'shake-off', doc: 'A save against state.dc of a feature ends it, such as putting out flames.', params: z.strictObject({ feature: FeatureId, save: SaveName }),
    run(ctx) {
      const { feature, save } = ctx.params
      const { state, source } = ctx.instanceOf(feature, ctx.self)
      if (ctx.save(ctx.self, save, Number(state['dc'] ?? 10), { source, against: ctx.content.feature(feature).name, tags: ctx.content.feature(feature).tags, ends: true })) ctx.removeFeature(ctx.self, feature, 'shaken off')
    },
  }),
]
