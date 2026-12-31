// Handlers for what lies on the ground. The bearer is whoever stands on it.
import { defineHandler, HAPPENINGS, holdOn, knockProne, roundSince, space, stampOf, type AnyHandler } from '@fukuro/rules'
import { z } from 'zod'
import { Amount, FeatureId } from './params.ts'

export const GROUND: AnyHandler[] = [
  defineHandler({
    name: 'harm-bearer', on: HAPPENINGS,
    doc: 'The bearer takes dice of damage of a kind that resistances and immunities can stop, half or nothing after a save if one is given. For ground that burns: listen at `ground.felt`.',
    params: z.strictObject({ dice: z.string(), type: z.string(), save: z.strictObject({ type: z.enum(['fort', 'ref', 'will']), dc: Amount, effect: z.enum(['half', 'negates']).default('half') }).optional() }),
    run(ctx) {
      const { dice, type, save } = ctx.params
      const { self, instance, feature: { name } } = ctx
      if (ctx.state.creatures[self]?.dead !== false) return
      const source = ctx.state.creatures[instance.source] ? instance.source : self
      // Nobody rolls for what cannot hurt them.
      if (ctx.rule(self, `immune.${type}`)) return
      const trap = ctx.zone !== null && ctx.state.zones[ctx.zone]?.trap !== undefined
      const amount = ctx.roll(dice, source, name, 1, { use: 'damage' })
      const half = save !== undefined && ctx.save(self, save.type, ctx.value(save.dc), { source, against: name, ...(trap ? { tags: ['trap'] } : {}) })
      if (half && save.effect === 'negates') return
      ctx.damage({ target: self, source, parts: [{ amount, type, label: name }], half, tags: trap ? ['trap'] : ctx.zone ? ['ground'] : [] })
    },
  }),
  defineHandler({
    name: 'lose-feature', on: HAPPENINGS, doc: 'Takes a feature off the bearer, such as flames when they step into water.', params: z.strictObject({ feature: FeatureId, reason: z.string().default('over') }),
    run(ctx) { if (ctx.state.creatures[ctx.self]) ctx.removeFeature(ctx.self, ctx.params.feature, ctx.params.reason) },
  }),
  defineHandler({
    name: 'pour-around', on: HAPPENINGS,
    doc: 'Pours a ground out around the bearer, or around every enemy it has a line to: `size` 5 is one square on every side. With a ground that has `lasts: 1` and `then`, it announces a blow. `dc` is handed to the ground as state.dc.',
    params: z.strictObject({ ground: z.string().regex(/^ground\./), around: z.enum(['enemies', 'bearer']).default('enemies'), feet: Amount.default(60), size: Amount.default(5), dc: Amount.optional() }),
    run(ctx) {
      const { ground, around, feet, size, dc } = ctx.params
      const { self } = ctx
      if (!ctx.state.encounter?.positions[self] || !ctx.isUp(self)) return
      const m = space.map(ctx)
      const own = space.squaresOf(ctx, self)
      const reach = ctx.value(feet)
      const middle = around === 'bearer' ? [self] : ctx.present().filter((id) => !ctx.isAlly(self, id) && ctx.isUp(id) && ctx.distance(self, id) <= reach && space.hasLine(m, own, space.squaresOf(ctx, id)))
      const squares = [...new Set(middle.flatMap((id) => space.burstAround(ctx, id, ctx.value(size)).map(space.keyOf)))]
      if (squares.length > 0) ctx.ground.pour(ground, squares, dc === undefined ? {} : { state: { dc: ctx.value(dc) } })
    },
  }),
  defineHandler({
    name: 'take-back-ground', on: HAPPENINGS, doc: 'All of a ground that the bearer has made is gone, such as when they fall.', params: z.strictObject({ ground: z.string().regex(/^ground\./) }),
    run(ctx) {
      const mine = Object.values(ctx.state.zones).filter(({ id }) => { const it = ctx.state.instances[`${id}/effect`]; return it?.feature === ctx.params.ground && it.source === ctx.self })
      const layer = ctx.content.ground(ctx.params.ground).in
      for (const { squares } of mine) ctx.ground.clear([...squares], layer)
    },
  }),
  defineHandler({
    name: 'hold-on', on: ['damage.dealt'],
    doc: 'Whoever is struck while they hang on the wall of a pit needs another check to climb, or falls. What the pit itself does shakes nobody off. For the feature a pit gives.',
    params: z.strictObject({}),
    run(ctx, event) { if (event.amount > 0 && !event.tags.includes('ground') && !event.tags.includes('falling')) holdOn(ctx, ctx.self) },
  }),
  defineHandler({
    name: 'catch', on: 'ground.felt',
    doc: 'Whoever is on this ground needs a save each round, or `feature` takes hold of them, such as plants that grab. Those who have it already are left alone. With `rounds`, such as 1d4+1, it stays as long as they are on the ground and for so many rounds after. The DC is state.dc if a spell has made the ground.',
    params: z.strictObject({ feature: FeatureId, save: z.enum(['fort', 'ref', 'will']), dc: Amount.default(10), rounds: z.string().optional() }),
    run(ctx) {
      const { self, params: { feature, save, rounds } } = ctx
      const has = ctx.has(self, feature)
      if (!ctx.isUp(self) || (has && rounds === undefined)) return
      const dc = Number(ctx.instance.state['dc'] ?? ctx.value(ctx.params.dc))
      const source = ctx.state.creatures[ctx.instance.source] ? ctx.instance.source : self
      if (!has && ctx.save(self, save, dc, { source, against: ctx.feature.name, tags: ctx.content.feature(feature).tags })) return
      ctx.applyFeature(self, feature, { source, state: { dc }, ...(rounds === undefined ? {} : { duration: { rounds: ctx.roll(rounds, source, ctx.feature.name, 1, { use: 'duration' }) } }) })
    },
  }),
  defineHandler({
    name: 'slip', on: ['ground.felt', 'movement.entered-square'],
    doc: 'Slippery ground. Whoever walks on it needs a check once a round, or gets no further (`feature`) and falls unless they save against Reflex. 5 or more below the DC: they fall. Whoever has it come under them only saves. The DC of the save is state.dc if a spell has made it. Listen at both moments.',
    params: z.strictObject({ dc: Amount, skill: z.string().default('acrobatics'), feature: FeatureId }),
    run(ctx, event) {
      const { self, feature: { name } } = ctx
      if (!ctx.isUp(self) || ctx.rule(self, 'prone')) return
      const dc = ctx.value(ctx.params.dc)
      const source = ctx.state.creatures[ctx.instance.source] ? ctx.instance.source : self
      const falls = () => { if (!ctx.rule(self, 'immune.trip')) knockProne(ctx, self, source) }
      const stands = () => ctx.save(self, 'ref', Number(ctx.instance.state['dc'] ?? dc), { source, against: name })
      if ('how' in event) {
        if (event.how === 'laid' && !stands()) falls()
        return
      }
      const memory = ctx.each()
      if (!('stops' in event) || !roundSince(ctx, memory['slipped'])) return
      memory['slipped'] = stampOf(ctx)
      const skill = ctx.content.skill(ctx.params.skill) ? ctx.params.skill : 'ability-check.dex'
      const { success, total } = ctx.skillCheck(self, skill, dc)
      if (success) return
      event.stops = true
      ctx.applyFeature(self, ctx.params.feature, { source: self, duration: { rounds: 1 } })
      if (total <= dc - 5 || !stands()) falls()
    },
  }),
]
