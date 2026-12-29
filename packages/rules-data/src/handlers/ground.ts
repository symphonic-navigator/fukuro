// Handlers for what lies on the ground. The bearer is whoever stands on it.
import { defineHandler, HAPPENINGS, holdOn, knockProne, roundSince, stampOf, type AnyHandler } from '@fukuro/rules'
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
    name: 'hold-on', on: ['damage.dealt'],
    doc: 'Whoever is struck while they hang on the wall of a pit needs another check to climb, or falls. What the pit itself does shakes nobody off. For the feature a pit gives.',
    params: z.strictObject({}),
    run(ctx, event) { if (event.amount > 0 && !event.tags.includes('ground') && !event.tags.includes('falling')) holdOn(ctx, ctx.self) },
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
