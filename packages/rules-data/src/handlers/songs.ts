// Performances: a roll that stands in for saves, and listeners who cannot look away. Nothing here knows a song or a class: the words stand in the features.
import { defineActionHandler, defineHandler, HAPPENINGS, sees, tagsOf, type ActionHandler, type Handler, type World } from '@fukuro/rules'
import { z } from 'zod'
import { Amount, FeatureId } from './params.ts'

/** Somebody on their feet who is no friend of theirs, near enough to be a danger. */
const danger = (w: World, id: string, other: string, feet: number): boolean => other !== id && w.isUp(other) && !w.isAlly(id, other) && w.distance(id, other) <= feet

export const SONGS: (Handler<any, any> | ActionHandler<any>)[] = [
  defineHandler({
    name: 'roll-skill', on: HAPPENINGS,
    doc: 'Throws a skill check without a goal and keeps the result in `state` under `key`, for others to measure themselves by. With `feature.applied` it is thrown once, when this feature begins.',
    params: z.strictObject({ skill: z.string().regex(/^skill\./), key: z.string() }),
    run(ctx, event) {
      if ('feature' in event && event.feature !== ctx.feature.id) return
      const { skill, key } = ctx.params
      const { natural, bonus, total, parts } = ctx.skillCheck(ctx.self, skill, 0, { unseen: true })
      ctx.instance.state[key] = total
      ctx.touch()
      ctx.log({ type: 'roll', roller: ctx.self, purpose: ctx.feature.name, die: 'd20', results: natural === null ? [] : [natural], bonus, total, parts, use: 'other' })
    },
  }),
  defineHandler({
    name: 'stand-in-for-save', on: 'save.after',
    doc: 'Where a save of the bearer has failed, `total` counts instead if it is higher than what they had thrown. Listen with `as: saver`, and say with `when` against what. `seen`: only for those who can see whoever has caused it.',
    params: z.strictObject({ total: Amount, seen: z.boolean().default(false) }),
    run(ctx, event) {
      const total = ctx.value(ctx.params.total)
      if (event.success || total <= event.total || (ctx.params.seen && !sees(ctx, ctx.self, ctx.instance.source))) return
      ctx.note(`${total} counts instead of ${event.total}`)
      if (total >= event.dc) event.success = true
    },
  }),
  defineHandler({
    name: 'free-with-total', on: HAPPENINGS,
    doc: 'Everybody who has `among` from the bearer gets another save against the spells that already hold them, with `total` as its result. Only spells that allow a save, last for a time, and have one of the `tags`. Mark a spell whose effect is over in an instant with the tag `instantaneous`: what it leaves behind stays. `seen`: only for those who can see the bearer.',
    params: z.strictObject({ among: FeatureId, tags: z.array(z.string()).min(1), total: Amount, seen: z.boolean().default(false) }),
    run(ctx, event) {
      if ('feature' in event && event.feature !== ctx.feature.id) return
      const { among, tags, seen } = ctx.params
      const total = ctx.value(ctx.params.total)
      for (const id of ctx.present()) {
        if (!ctx.actives(id).some((a) => a.feature.id === among && a.instance.id === ctx.instance.id) || (seen && !sees(ctx, id, ctx.self))) continue
        for (const { feature, instance } of ctx.actives(id)) {
          const { spell, dc } = instance.state
          if (instance.bearer.kind !== 'creature' || instance.bearer.id !== id || typeof spell !== 'string' || typeof dc !== 'number') continue
          const action = ctx.content.action(spell)
          const words = tagsOf(action)
          if (!action.save || action.save.harmless || words.includes('instantaneous') || !tags.some((tag) => words.includes(tag))) continue
          ctx.note(`${total} against ${dc}: ${ctx.name(id)} ${total >= dc ? 'shakes off' : 'does not shake off'} ${feature.name}`)
          if (total >= dc) ctx.removeInstance(instance.id, 'shaken off')
        }
      }
    },
  }),
  defineHandler({
    name: 'ends-with', on: 'feature.ending', doc: 'Lasts only as long as whoever has caused it keeps `feature` up. Listen with `as: anyone`.', params: z.strictObject({ feature: FeatureId, reason: z.string().default('it is over') }),
    run(ctx, event) { if (event.feature === ctx.params.feature && event.target === ctx.instance.source) ctx.removeInstance(ctx.instance.id, ctx.params.reason) },
  }),
  defineHandler({
    name: 'ends-without', on: ['feature.applied', 'feature.ending'],
    doc: 'Ends when nobody has `feature` from the bearer any more, or when nobody has got it in the beginning. Listen with `as: anyone`.', params: z.strictObject({ feature: FeatureId, reason: z.string().default('nobody is left') }),
    run(ctx, event, moment) {
      const { feature, reason } = ctx.params
      if (moment === 'feature.applied' ? event.feature !== ctx.feature.id || event.target !== ctx.self : event.feature !== feature || event.source !== ctx.self) return
      const left = Object.values(ctx.state.instances).some((i) => i.feature === feature && i.source === ctx.self && i.bearer.kind === 'creature' && !(moment === 'feature.ending' && i.bearer.id === event.target))
      if (!left) ctx.removeInstance(ctx.instance.id, reason)
    },
  }),
  defineHandler({
    name: 'save-when-near', on: 'turn.ended',
    doc: 'Whenever somebody who is no friend of the bearer ends a turn within `feet`, a new save ends the feature. Whoever has caused it does not count. Listen with `as: anyone`.',
    params: z.strictObject({ feet: Amount, save: z.enum(['fort', 'ref', 'will']), dc: Amount, tags: z.array(z.string()).default([]) }),
    run(ctx, event) {
      const { feet, save, dc, tags } = ctx.params
      const { source } = ctx.instance
      if (event.who === source || !danger(ctx, ctx.self, event.who, ctx.value(feet))) return
      if (ctx.save(ctx.self, save, ctx.value(dc), { source, against: ctx.feature.name, tags: [...ctx.feature.tags, ...tags], ends: true })) ctx.removeInstance(ctx.instance.id, 'notices the danger')
    },
  }),
  defineHandler({
    name: 'ends-when-cast-at', on: 'spell.cast', doc: 'Ends as soon as somebody who is no friend of the bearer casts a spell at them. Listen with `as: anyone`.', params: z.strictObject({ reason: z.string().default('a spell comes flying') }),
    run(ctx, event) { if (event.targets.includes(ctx.self) && !ctx.isAlly(ctx.self, event.caster)) ctx.removeInstance(ctx.instance.id, ctx.params.reason) },
  }),
  defineActionHandler({
    name: 'needs-calm', certain: true,
    doc: 'Works only on those who can see who does it and have nothing else to worry about: no enemy of theirs but the doer is within `feet`. Whoever has `mark` has had enough of it: give it with `apply` and `save: succeeded`.',
    params: z.strictObject({ feet: Amount, mark: FeatureId.optional() }),
    refuses(ctx, target) {
      const { feet, mark } = ctx.params
      if (mark && ctx.has(target, mark)) return 'has had enough of it for a day'
      if (!sees(ctx, target, ctx.self)) return 'cannot see you'
      const near = ctx.value(feet)
      return ctx.present().some((id) => id !== ctx.self && danger(ctx, target, id, near)) ? 'the fight is too close to them' : null
    },
    run() {},
  }),
]
