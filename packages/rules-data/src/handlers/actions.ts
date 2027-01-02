// Handlers for actions and spells.
import { canReach, climb, defineActionHandler, facesOf, highestSlot, mainWeapon, preparable, profile, provoke, push, resolveAttack, sees, slotsNeeded, space, spellbooks, type ActionContext, type ActionHandler } from '@fukuro/rules'
import { z } from 'zod'
import { escapes } from './general.ts'
import { AbilityName, Amount, FeatureId, Lasting } from './params.ts'

/** Whom a blow that has hit `first` can go on to. `beside`: where they stood, as they may have fallen since. */
const besides = (ctx: ActionContext, first: string, beside = space.squaresOf(ctx, first)): string[] =>
  ctx.present().filter((id) => id !== first && !ctx.isAlly(id, ctx.self) && ctx.isUp(id) && space.isAdjacent(space.map(ctx), beside, space.squaresOf(ctx, id)) && !canReach(ctx, ctx.self, id, mainWeapon(ctx, ctx.self)))

/** What some features give somebody against the target. */
const given = (ctx: ActionContext<{ of: string[]; stat: string }>, who: string, target: string): number =>
  ctx.modifiers(who, ctx.params.stat, { target }).reduce((sum, { value, source }) => sum + (ctx.params.of.includes(source) ? value : 0), 0)
/** What the doer has on people near that could last longer. */
const prolonged = (ctx: ActionContext<{ tag: string; feet: number | string }>) => Object.values(ctx.state.instances).filter((it) => it.source === ctx.self && it.bearer.kind === 'creature' && it.ends.some((e) => e.on === 'rounds')
  && ctx.content.has(it.feature) && it.feature.startsWith('feature.') && ctx.content.feature(it.feature).tags.includes(ctx.params.tag) && ctx.distance(ctx.self, it.bearer.id) <= ctx.value(ctx.params.feet))
/** Puts a feature on them, as the building blocks of an action do. */
function give(ctx: ActionContext, targets: readonly string[], feature: string, duration: z.output<typeof Lasting>, state: Record<string, number> = {}): void {
  const { casterLevel, dc, action } = ctx
  for (const id of targets) ctx.applyFeature(id, feature, { source: ctx.self, duration, state: { casterLevel, dc, ...(action.spell ? { spell: action.id } : {}), ...state }, query: { casterLevel } })
}

export const ACTIONS: ActionHandler<any>[] = [
  defineActionHandler({
    name: 'cleave', doc: 'An attack that goes on to a neighbouring enemy if it hits.',
    refuses: (ctx) => (profile(ctx, ctx.self, mainWeapon(ctx, ctx.self)).ranged ? 'only in melee' : null),
    lacks: (ctx, first) => (besides(ctx, first).some((id) => sees(ctx, ctx.self, id)) ? null : 'nobody beside them to go on to'),
    run(ctx) {
      const [first] = ctx.targets
      const weapon = mainWeapon(ctx, ctx.self)
      ctx.applyFeature(ctx.self, 'feature.cleaving', { source: ctx.self, duration: { rounds: 1 }, silent: true })
      const slot = { weapon, label: 'cleave', penalty: 0, offHand: false }
      if (!first || canReach(ctx, ctx.self, first, weapon)) return ctx.note('cannot reach the target')
      const beside = space.squaresOf(ctx, first)
      const outcome = resolveAttack(ctx, { attacker: ctx.self, target: first, slot })
      if (outcome !== 'hit' && outcome !== 'critical') return
      const next = besides(ctx, first, beside)
      if (next.length === 0) return
      const target = next.length === 1 ? next[0]! : ctx.ask({ kind: 'cleave', decider: ctx.self, prompt: 'Cleave: whom to strike next?', options: next.map((id) => ({ id, label: ctx.name(id) })) })
      resolveAttack(ctx, { attacker: ctx.self, target, slot })
    },
  }),
  defineActionHandler({
    name: 'push', doc: 'Pushes everybody who fails the save, or everybody it reaches if there is none, straight back: into fire, into a pit, over an edge. A wall and other creatures stop them. Nobody is moved who is more than one size larger. `feet` counts in squares of 5.',
    params: z.strictObject({ feet: Amount.default(5) }),
    refuses(ctx, target) {
      if (!ctx.state.encounter) return null
      if (space.sideOf(ctx, target) > space.sideOf(ctx, ctx.self) + 1) return 'too big'
      const { path, falls } = space.pushPath(ctx, target, ctx.self, 1)
      return path.length > 0 || falls ? null : 'cannot go back any further'
    },
    run(ctx) {
      for (const id of ctx.action.save ? ctx.failed : ctx.targets) if (!ctx.creature(id).dead) push(ctx, id, ctx.self, Math.max(0, Math.floor(ctx.value(ctx.params.feet) / space.FEET)))
    },
  }),
  defineActionHandler({
    name: 'once-each', certain: true, doc: 'Works on each creature only once: whoever it has reached gets `mark` for that long, and is refused as long as they have it.',
    params: z.strictObject({ mark: FeatureId, duration: Lasting.default({ hours: 24 }) }),
    refuses: (ctx, target) => (ctx.has(target, ctx.params.mark) ? 'has had it already' : null),
    run(ctx) { for (const id of ctx.targets) ctx.applyFeature(id, ctx.params.mark, { source: ctx.self, duration: ctx.params.duration, silent: true }) },
  }),
  defineActionHandler({
    name: 'share-bonus', certain: true,
    doc: 'Friends within `radius` feet, who see the doer, get a `share` of what the features in `of` give them on `stat` against the target. The target gets `mark`, the friends `feature` with the number in state.bonus. Whoever has a bonus of that kind of their own gets only what is missing.',
    params: z.strictObject({ of: z.array(FeatureId).min(1), stat: z.string(), share: z.number().positive().max(1), radius: Amount, feature: FeatureId, mark: FeatureId, rounds: Amount }),
    lasts: ({ params }) => ({ rounds: params.rounds }),
    refuses: (ctx, target) => (given(ctx, ctx.self, target) > 0 ? null : 'there is no bonus against them'),
    amounts: ({ rounds }) => [{ lasts: rounds }],
    run(ctx) {
      const { share, radius, feature, mark, rounds } = ctx.params
      const [reach, lasts] = [ctx.value(radius), { rounds: ctx.value(rounds) }]
      for (const target of ctx.targets) {
        const bonus = Math.floor(given(ctx, ctx.self, target) * share)
        ctx.applyFeature(target, mark, { source: ctx.self, duration: lasts })
        for (const friend of ctx.present()) {
          if (friend === ctx.self || !ctx.isAlly(friend, ctx.self) || !ctx.isUp(friend) || ctx.distance(ctx.self, friend) > reach || !sees(ctx, friend, ctx.self)) continue
          const more = bonus - given(ctx, friend, target)
          if (more > 0) ctx.applyFeature(friend, feature, { source: ctx.self, duration: lasts, state: { bonus: more } })
        }
      }
    },
  }),
  defineActionHandler({
    name: 'all-near-get', certain: true,
    doc: 'The doer and every friend within `radius` feet who sees the doer get `feature`, with numbers of the doer in its `state`. Whoever had it from the doer before loses it first. To give a bonus against one enemy, put a mark on that one with `apply` and let the feature ask for it with `target-has`.',
    params: z.strictObject({ feature: FeatureId, radius: Amount, duration: Lasting, self: z.boolean().default(true), state: z.record(z.string(), Amount).default({}) }),
    lasts: ({ params }) => params.duration,
    amounts: ({ feature, state }) => [{ gives: feature, state }],
    run(ctx) {
      const { feature, radius, duration, self } = ctx.params
      const state = Object.fromEntries(Object.entries(ctx.params.state).map(([key, value]) => [key, ctx.value(value)]))
      const reach = ctx.value(radius)
      for (const it of Object.values(ctx.state.instances)) if (it.feature === feature && it.source === ctx.self) ctx.removeInstance(it.id, 'there is a newer one')
      for (const who of ctx.present()) {
        const near = who === ctx.self ? self : ctx.isAlly(who, ctx.self) && ctx.isUp(who) && ctx.distance(ctx.self, who) <= reach && sees(ctx, who, ctx.self)
        if (near) ctx.applyFeature(who, feature, { source: ctx.self, duration, state })
      }
    },
  }),
  defineActionHandler({
    name: 'prolong', certain: true, doc: 'What whoever does it has put on somebody within `feet` lasts longer, `by` so many rounds: every feature with the `tag` that ends after some rounds. Somebody near has to have one.',
    params: z.strictObject({ tag: z.string(), feet: Amount, by: Amount.default(1) }),
    refuses: (ctx) => (prolonged(ctx).length > 0 ? null : 'nobody near has anything that could go on'),
    run(ctx) {
      for (const it of prolonged(ctx)) for (const ends of it.ends) if (ends.on === 'rounds') ends.left += ctx.value(ctx.params.by)
      ctx.touch()
    },
  }),
  defineActionHandler({
    name: 'second-save', doc: 'Whoever has not made the save of the action needs another one against the same DC, or gets `feature`: a flame that hurts, and then the sleeve is on fire. `state` are numbers for it.',
    params: z.strictObject({ save: z.enum(['fort', 'ref', 'will']), feature: FeatureId, duration: Lasting, state: z.record(z.string(), z.number()).default({}) }),
    lasts: ({ params }) => params.duration,
    run(ctx) {
      const { save, feature, duration, state } = ctx.params
      const { tags } = ctx.content.feature(feature)
      for (const id of ctx.action.save ? ctx.failed : ctx.targets) if (ctx.isUp(id) && !ctx.has(id, feature) && !ctx.save(id, save, ctx.dc, { source: ctx.self, against: ctx.content.feature(feature).name, tags })) give(ctx, [id], feature, duration, state)
    },
  }),
  defineActionHandler({
    name: 'for-others', certain: true, doc: 'Not for oneself. The rest stands in the action.',
    refuses: (ctx, target) => (target === ctx.self ? 'not for oneself' : null),
    run() {},
  }),
  defineActionHandler({
    name: 'choose-one', certain: true, doc: 'Whoever does it chooses one of these features for the targets, by its name, such as the kind of energy a spell protects from. With `instead: true` the one they had of these ends. If the action has a save, `saved` is how long it lasts for those who make it; without that they get nothing.',
    params: z.strictObject({ features: z.array(FeatureId).min(2), prompt: z.string().default('Which one?'), duration: Lasting, saved: Lasting.optional(), instead: z.boolean().default(false), /** Values worked out for whoever does it, for the state of the feature. */ state: z.record(z.string(), Amount).default({}) }),
    lasts: ({ params }) => params.duration,
    run(ctx) {
      const state = Object.fromEntries(Object.entries(ctx.params.state).map(([key, value]) => [key, ctx.value(value)]))
      const options = ctx.params.features.map((id) => ({ id, label: ctx.content.feature(id).name }))
      const feature = ctx.ask({ kind: 'choose-one', decider: ctx.self, prompt: `${ctx.action.name}: ${ctx.params.prompt}`, options })
      if (ctx.params.instead) for (const id of ctx.targets) for (const other of ctx.params.features) if (other !== feature) ctx.removeFeature(id, other, 'chosen anew')
      const { duration, saved } = ctx.params
      const resisted = ctx.action.save && !ctx.action.save.harmless ? ctx.targets.filter((id) => !ctx.failed.includes(id)) : []
      give(ctx, ctx.targets.filter((id) => !resisted.includes(id)), feature, duration, state)
      if (saved) give(ctx, resisted, feature, saved, state)
    },
  }),
  defineActionHandler({
    name: 'take-from-book', certain: true, doc: 'Whoever does it chooses a spell from their written spellbook, one of a level they can cast that takes no more than one slot. `feature` remembers it in its state as `spell`, for the handler `spell-at-hand`.',
    params: z.strictObject({ feature: FeatureId, book: z.string() }),
    run(ctx) {
      const book = spellbooks(ctx, ctx.self).find((it) => it.id === ctx.params.book)
      const options = (book ? preparable(ctx, ctx.self, book) : []).filter(({ spell, level }) => level <= highestSlot(book!) && slotsNeeded(ctx, ctx.self, book!, spell) === 1)
        .sort((a, b) => b.level - a.level).map(({ spell, level }) => ({ id: spell, label: `${ctx.content.action(spell).name} (level ${level})` }))
      if (options.length === 0) return ctx.refuse('has no spell in the book')
      ctx.instanceOf(ctx.params.feature, ctx.self).state['spell'] = ctx.ask({ kind: 'choose-one', decider: ctx.self, prompt: `${ctx.action.name}: which spell?`, options })
      ctx.touch()
    },
  }),
  defineActionHandler({
    name: 'drink-life', certain: true, doc: 'Whoever does it gets `feature`, with the damage that the action has dealt in its state as `amount`. The feature needs `state: { amount: 0 }`.',
    params: z.strictObject({ feature: FeatureId, duration: Lasting }),
    lasts: ({ params }) => params.duration,
    run(ctx) { if (ctx.dealt > 0) give(ctx, [ctx.self], ctx.params.feature, ctx.params.duration, { amount: ctx.dealt }) },
  }),
  defineActionHandler({
    name: 'by-hit-dice', doc: 'One feature for those with up to `most` hit dice, another one for those with more, such as a ray that blinds the weak and dazzles the strong.',
    params: z.strictObject({ most: Amount, weaker: FeatureId, stronger: FeatureId, duration: Lasting }),
    lasts: ({ params }) => params.duration,
    run(ctx) {
      const { most, weaker, stronger, duration } = ctx.params
      for (const id of ctx.targets) give(ctx, [id], ctx.stat(id, 'level').total > ctx.value(most) ? stronger : weaker, duration)
    },
  }),
  defineActionHandler({
    name: 'or-worse', doc: 'Gives `feature`. Those who have `has` already, and fewer hit dice than `below`, get `worse` for `worse-duration` instead. The rest of those who have it are left as they are.',
    params: z.strictObject({ feature: FeatureId, duration: Lasting, has: FeatureId, below: Amount, worse: FeatureId, 'worse-duration': Lasting }),
    lasts: ({ params }) => params.duration,
    run(ctx) {
      const { feature, duration, has, below, worse } = ctx.params
      for (const id of ctx.targets) {
        if (!ctx.has(id, has)) give(ctx, [id], feature, duration)
        else if (ctx.stat(id, 'level').total < ctx.value(below)) give(ctx, [id], worse, ctx.params['worse-duration'])
        else ctx.note('is afraid already, and too strong for more')
      }
    },
  }),
  defineActionHandler({
    name: 'apply-rolled', doc: 'Gives a feature with a number that is rolled, in its state as `amount`. Whoever makes the save of the action gets half of it. With `ability` it is never so much that less than 1 of that ability would be left. The feature needs `state: { amount: 0 }`.',
    params: z.strictObject({ feature: FeatureId, dice: z.string(), bonus: Amount.default(0), duration: Lasting, ability: AbilityName.optional() }),
    lasts: ({ params }) => params.duration,
    run(ctx) {
      const { feature, dice, bonus, duration, ability } = ctx.params
      for (const id of ctx.targets) {
        // The same spell again counts as if it came for the first time.
        const own = ctx.actives(id).find((it) => it.feature.id === feature)
        const rolled = ctx.roll(dice, ctx.self, ctx.action.name, 1, { bonus: ctx.value(bonus) })
        const half = ctx.action.save !== undefined && !ctx.failed.includes(id) ? Math.floor(rolled / 2) : rolled
        const amount = ability ? Math.min(half, Math.max(0, ctx.stat(id, `score.${ability}`).total + Number(own?.instance.state['amount'] ?? 0) - 1)) : half
        if (amount > 0) give(ctx, [id], feature, duration, { amount })
      }
    },
  }),
  defineActionHandler({
    name: 'strike', doc: 'One attack with the weapon in hand at the full bonus. The tags of the action are on it, so a feature can say what it does. Use it with `range: weapon`.',
    run(ctx) {
      for (const target of ctx.targets) resolveAttack(ctx, { attacker: ctx.self, target, slot: { weapon: mainWeapon(ctx, ctx.self), label: ctx.action.name.toLowerCase(), penalty: 0, offHand: false }, tags: ctx.action.tags })
    },
  }),
  defineActionHandler({
    name: 'fly-weapon', doc: 'The melee weapon in hand attacks from afar, with a casting ability instead of Dexterity: `ability`.', params: z.strictObject({ ability: AbilityName.default('int') }),
    run(ctx) {
      const weapon = mainWeapon(ctx, ctx.self)
      const p = profile(ctx, ctx.self, weapon)
      if (!p.weapon?.melee) ctx.refuse('needs a melee weapon in hand')
      provoke(ctx, ctx.self, 'shooting')
      if (!ctx.isUp(ctx.self)) return
      for (const target of ctx.targets) {
        resolveAttack(ctx, { attacker: ctx.self, target, slot: { weapon, label: 'flying weapon', penalty: 0, offHand: false }, as: { ranged: true, range: 1000, ability: ctx.params.ability, tags: p.tags.map((tag) => (tag === 'melee' ? 'ranged' : tag)) } })
      }
    },
  }),
  defineActionHandler({
    name: 'break-free', doc: 'A check to get rid of a feature that holds the creature.', params: z.strictObject({ feature: FeatureId }),
    run(ctx) {
      if (escapes(ctx, ctx.self, Number(ctx.instanceOf(ctx.params.feature, ctx.self).state['dc'] ?? 10))) ctx.removeFeature(ctx.self, ctx.params.feature, 'broke free')
    },
  }),
  defineActionHandler({
    name: 'climb-out', doc: 'One move action of climbing out of a pit: a quarter of the speed up the wall, with the check the pit asks for. 5 or more below it, and they fall back. For the action that the feature of a pit gives.', params: z.strictObject({}),
    run(ctx) { climb(ctx, ctx.self) },
  }),
  defineActionHandler({
    name: 'end-features', certain: true, doc: 'Ends features on the targets.', params: z.strictObject({ features: z.array(FeatureId), reason: z.string().default('ended') }),
    run(ctx) { for (const id of ctx.targets) for (const feature of ctx.params.features) ctx.removeFeature(id, feature, ctx.params.reason) },
  }),
  defineActionHandler({
    name: 'hit-dice-pool', doc: 'Affects creatures up to a number of hit dice, the weakest first, each with a save. A spell knows its DC, everything else says it in `dc`. With `in-all` those who have the feature already from whoever does it count against the pool, and are left alone. `dice` are rolled on top of the pool.',
    params: z.strictObject({ pool: Amount, dice: z.string().optional(), save: z.enum(['fort', 'ref', 'will']), dc: Amount.optional(), feature: FeatureId, duration: Lasting, 'in-all': z.boolean().default(false) }),
    lasts: ({ params }) => params.duration,
    amounts: ({ pool, dice, dc, feature }) => [{ is: 'hit dice in all', dice, bonus: pool }, { gives: feature, dc }],
    run(ctx) {
      const { pool, dice: more, save, feature, duration } = ctx.params
      const dice = (id: string) => ctx.stat(id, 'level').total
      const { tags } = ctx.content.feature(feature)
      const spell = ctx.action.spell
      const dc = ctx.params.dc === undefined ? ctx.dc : ctx.value(ctx.params.dc)
      const had = ctx.params['in-all'] ? Object.values(ctx.state.instances).filter((it) => it.feature === feature && it.source === ctx.self && it.bearer.kind === 'creature').map((it) => it.bearer.id) : []
      let left = (more ? ctx.roll(more, ctx.self, ctx.action.name, 1, { bonus: ctx.value(pool) }) : ctx.value(pool)) - had.filter((id) => ctx.state.creatures[id] && !ctx.creature(id).dead).reduce((sum, id) => sum + dice(id), 0)
      for (const id of ctx.targets.filter((it) => !had.includes(it)).sort((a, b) => dice(a) - dice(b) || (a < b ? -1 : 1))) {
        if (dice(id) > left) break
        left -= dice(id)
        if (ctx.save(id, save, dc, { source: ctx.self, against: ctx.action.name, tags: [...tags, ...(spell ? ['spell', spell.school, ...spell.descriptors] : [])] })) continue
        give(ctx, [id], feature, duration, { dc })
      }
    },
  }),
  defineActionHandler({
    name: 'dispel', doc: 'A caster level check against the spells on the target, the strongest first; the first success ends one.', params: z.strictObject({ maxBonus: z.number().default(10) }),
    run(ctx) {
      const [target] = ctx.targets
      if (!target) return
      const spells = Object.values(ctx.state.instances)
        .filter((i) => i.bearer.kind === 'creature' && i.bearer.id === target && typeof i.state['spell'] === 'string')
        .sort((a, b) => Number(b.state['casterLevel']) - Number(a.state['casterLevel']) || (a.id < b.id ? -1 : 1))
      if (spells.length === 0) return ctx.note('finds no magic')
      const roll = ctx.d20(ctx.self, 'dispel', ['dispel'])
      const bonus = Math.min(ctx.params.maxBonus, ctx.casterLevel) + roll.bonus
      for (const instance of spells) {
        const dc = 11 + Number(instance.state['casterLevel'])
        const success = roll.natural + bonus >= dc
        ctx.log({ type: 'check', actor: ctx.self, target, check: `dispel ${ctx.content.feature(instance.feature).name}`, natural: roll.natural, bonus, total: roll.natural + bonus, dc, success, parts: [{ value: bonus - roll.bonus, type: 'untyped', label: 'caster level', source: 'level', counts: true }], faces: facesOf({ goal: dc, bonus, one: false, twenty: false }) })
        if (success) return ctx.removeInstance(instance.id, 'dispelled')
      }
    },
  }),
]
