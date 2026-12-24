// Handlers that many definitions share. Look here before writing a new one.
import { defineHandler, HAPPENINGS, knockProne, maneuver, resolveAttack, space, tripProblem, type ActionHandler, type Handler } from '@fukuro/rules'
import { z } from 'zod'
import { Amount, FeatureId, Lasting } from './params.ts'

export const GENERAL: (Handler<any, any> | ActionHandler<any>)[] = [
  defineHandler({
    name: 'count', on: HAPPENINGS,
    doc: 'Adds 1 to a value in the state of the feature.', params: z.strictObject({ key: z.string(), max: z.number().default(Infinity) }),
    run(ctx) {
      const { key, max } = ctx.params
      ctx.instance.state[key] = Math.min(max, Number(ctx.instance.state[key] ?? 0) + 1)
      ctx.touch()
    },
  }),
  defineHandler({
    name: 'reset-state', on: HAPPENINGS, doc: 'Sets the state of the feature back to its beginning.',
    run(ctx) {
      Object.assign(ctx.instance.state, structuredClone(ctx.feature.state))
      ctx.touch()
    },
  }),
  defineHandler({
    name: 'end-feature', on: HAPPENINGS,
    doc: 'Ends the feature.', params: z.strictObject({ reason: z.string().default('used up') }),
    run(ctx) { ctx.removeInstance(ctx.instance.id, ctx.params.reason) },
  }),
  defineHandler({
    name: 'offer-action', on: 'actions.listing',
    doc: 'Everyone else within reach may use an action on the bearer, such as waking it. Listen with `as: anyone`.', params: z.strictObject({ action: z.string(), feet: Amount.default(5) }),
    run(ctx, event) {
      if (event.who !== ctx.self && ctx.distance(event.who, ctx.self) <= ctx.value(ctx.params.feet)) event.actions.push(ctx.params.action)
    },
  }),
  defineHandler({
    name: 'then-apply', on: 'feature.ending',
    doc: 'When this feature ends, another one follows, such as fatigue after a rage.', params: z.strictObject({ feature: FeatureId, duration: Lasting }),
    run(ctx, event) { if (event.feature === ctx.feature.id) ctx.applyFeature(ctx.self, ctx.params.feature, { source: ctx.self, duration: ctx.params.duration }) },
  }),
  defineHandler({
    name: 'limit-tag', on: 'feature.applying',
    doc: 'While this feature is there, no other one with the tag takes hold. Listen with `as: target`.', params: z.strictObject({ tag: z.string() }),
    run(ctx, event) { if (event.feature !== ctx.feature.id && event.tags.includes(ctx.params.tag)) event.prevented = true },
  }),
  defineHandler({
    name: 'upkeep', on: 'turn.started',
    doc: 'Each running stance with the tag costs one use of a resource per round and ends when there is none left.', params: z.strictObject({ tag: z.string(), uses: z.string() }),
    run(ctx) {
      for (const { feature, instance } of ctx.actives(ctx.self).filter((a) => a.feature.kind === 'stance' && a.feature.tags.includes(ctx.params.tag))) {
        if (!ctx.spend(ctx.self, ctx.params.uses)) ctx.removeInstance(instance.id, `no ${feature.name} left today`)
      }
    },
  }),
  defineHandler({
    name: 'set-roll', on: 'roll.before',
    doc: 'A kind of d20 roll always shows the same number.', params: z.strictObject({ purpose: z.string(), to: z.number().int().min(1).max(20) }),
    run(ctx, event) { if (event.purpose === ctx.params.purpose) event.forced = ctx.params.to },
  }),
  defineHandler({
    name: 'reroll', on: 'roll.after',
    doc: 'Offers to roll a low d20 again for one use of a resource. `purpose` is the beginning of the kind of roll ("attack", "save"). With `as: anyone` it also works for allies.',
    params: z.strictObject({ purpose: z.string().default(''), below: z.number().int().default(11), uses: z.string() }),
    run(ctx, event) {
      const { purpose, below, uses } = ctx.params
      if (event.natural >= below || !event.purpose.startsWith(purpose) || !ctx.isAlly(ctx.self, event.roller) || ctx.usesLeft(ctx.self, uses) < 1) return
      const whose = event.roller === ctx.self ? '' : `${ctx.name(event.roller)}: `
      if (ctx.askYesNo(ctx.feature.id, ctx.self, `${whose}${ctx.feature.name}: rolled ${event.natural}. Roll again?`) && ctx.spend(ctx.self, uses)) event.countsAs = ctx.die(20)
    },
  }),
  defineHandler({
    name: 'book-spells', on: 'spellbooks.assembling',
    doc: 'Bonus spells for a spellbook, each as soon as there are slots of its level. Without `book` they go into the first one.',
    params: z.strictObject({ book: z.string().optional(), spells: z.record(z.string().regex(/^action\./), z.number().int().min(0)) }),
    run(ctx, event) {
      const book = ctx.params.book ? event.books.find((b) => b.id === ctx.params.book) : event.books[0]
      if (book) for (const [spell, level] of Object.entries(ctx.params.spells)) if (level < book.slots.length) book.extra.push({ spell, level })
    },
  }),
  defineHandler({
    name: 'extra-damage', on: 'damage.building',
    doc: 'Adds dice of damage. They are not multiplied by a critical hit. For a weapon property use: when: { using: this-item }.',
    params: z.strictObject({ dice: z.string().optional(), times: Amount.default(1), bonus: Amount.default(0), type: z.string(), precision: z.boolean().default(false), critical: z.boolean().default(false) }),
    run(ctx, event) {
      const { dice, times, bonus, type, precision, critical } = ctx.params
      if ((critical && !event.critical) || event.parts.length === 0) return
      const amount = (dice ? ctx.roll(dice, ctx.self, ctx.feature.name, ctx.value(times)) : 0) + ctx.value(bonus)
      const kind = type === 'weapon' ? event.parts[0]!.type : (type as typeof event.parts[0]['type'])
      if (amount > 0) event.parts.push({ amount, type: kind, label: ctx.feature.name, ...(precision ? { precision } : {}) })
    },
  }),
  defineHandler({
    name: 'apply-on-hit', on: ['damage.dealt', 'attack.hit'],
    doc: 'Puts a condition on whoever is hit, after a save if one is given. At damage.dealt it only works if damage got through.',
    params: z.strictObject({
      feature: FeatureId, duration: Lasting.default('permanent'), save: z.strictObject({ type: z.enum(['fort', 'ref', 'will']), dc: Amount }).optional(),
      state: z.record(z.string(), Amount).default({}),
    }),
    run(ctx, event) {
      const { feature, duration, save, state } = ctx.params
      const { target } = event
      if (ctx.creature(target).dead) return
      const { tags, name } = ctx.content.feature(feature)
      if (tags.some((tag) => ctx.rule(target, `immune.${tag}`))) return ctx.log({ type: 'immune', target, to: name })
      const dc = save ? ctx.value(save.dc) : 0
      if (save && ctx.save(target, save.type, dc, { source: ctx.self, against: ctx.feature.name, tags })) return
      ctx.applyFeature(target, feature, { source: ctx.self, duration, state: { dc, ...Object.fromEntries(Object.entries(state).map(([key, value]) => [key, ctx.value(value)])) } })
    },
  }),
  defineHandler({
    name: 'extra-attack', on: 'attacks.assembling',
    doc: 'One more attack in a full attack at the full bonus. With `penalty` all attacks suffer it; `style: true` means the player has to choose it.',
    params: z.strictObject({ penalty: z.number().default(0), style: z.boolean().default(false), ranged: z.boolean().default(false) }),
    run(ctx, event) {
      const { penalty, style, ranged } = ctx.params
      if (style && !event.style.includes(ctx.feature.id)) return
      const first = event.attacks[0]
      if (!first) return
      if (ranged && ctx.content.item(ctx.state.items[first.weapon]?.base ?? 'item.dagger').weapon?.melee !== false) return
      event.attacks.splice(1, 0, { ...first, label: ctx.feature.name.toLowerCase() })
      for (const attack of event.attacks) attack.penalty += penalty
    },
  }),
  defineHandler({
    name: 'follow-up-trip', on: 'damage.dealt', doc: 'After a hit, tries to trip the target as a free action that does not provoke.',
    run(ctx, event) {
      const { target } = event
      if (!ctx.state.encounter || !ctx.isUp(target) || tripProblem(ctx, ctx.self, target)) return
      if (maneuver(ctx, ctx.self, target, 'trip', { provokes: false }).success) knockProne(ctx, target, ctx.self)
    },
  }),
  defineHandler({
    name: 'bleed-below-zero', on: 'turn.started', doc: 'Loses 1 hit point at the start of each turn below 0 hit points.',
    run(ctx) {
      if (ctx.hp(ctx.self) >= 0) return
      ctx.creature(ctx.self).damage++
      ctx.note('bleeds on', { hp: ctx.hp(ctx.self) })
      ctx.checkDown(ctx.self, ctx.self, null)
    },
  }),
  defineHandler({
    name: 'sticky-zone', on: 'movement.entered-square', doc: 'Whoever enters the zone needs a maneuver or Escape Artist check, or gets stuck.', params: z.strictObject({ feature: FeatureId }),
    run(ctx, event) {
      const zone = ctx.zone ? ctx.state.zones[ctx.zone] : undefined
      const { mover } = event
      if (!zone || !ctx.isUp(mover) || !space.squaresOf(ctx, mover).some((s) => zone.squares.includes(space.key(s.x, s.y)))) return
      const dc = Number(ctx.instance.state['dc'] ?? 10)
      if (escapes(ctx, mover, dc)) return
      ctx.applyFeature(mover, ctx.params.feature, { source: ctx.instance.source, ends: structuredClone(ctx.instance.ends), state: { dc } })
    },
  }),
]

/** Tears itself loose: the better of combat maneuver bonus and Escape Artist against the DC. */
export function escapes(w: Parameters<typeof resolveAttack>[0], who: string, dc: number): boolean {
  const [cmb, artist] = [w.stat(who, 'cmb', { tags: ['escape'] }), w.stat(who, 'skill.escape-artist')]
  const best = cmb.total >= artist.total ? cmb : artist
  const roll = w.d20(who, 'escape', ['escape'])
  const total = roll.natural + roll.bonus + best.total
  w.log({ type: 'check', actor: who, check: 'escape', natural: roll.natural, bonus: best.total + roll.bonus, total, dc, success: total >= dc, parts: best.parts })
  return total >= dc
}
