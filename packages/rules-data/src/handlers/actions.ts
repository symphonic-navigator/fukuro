// Handlers for actions and spells.
import { canReach, climb, defineActionHandler, facesOf, mainWeapon, profile, provoke, push, resolveAttack, sees, space, type ActionContext, type ActionHandler } from '@fukuro/rules'
import { z } from 'zod'
import { escapes } from './general.ts'
import { AbilityName, Amount, FeatureId, Lasting } from './params.ts'

/** Whom a blow that has hit `first` can go on to. `beside`: where they stood, as they may have fallen since. */
const besides = (ctx: ActionContext, first: string, beside = space.squaresOf(ctx, first)): string[] =>
  ctx.present().filter((id) => id !== first && !ctx.isAlly(id, ctx.self) && ctx.isUp(id) && space.isAdjacent(space.map(ctx), beside, space.squaresOf(ctx, id)) && !canReach(ctx, ctx.self, id, mainWeapon(ctx, ctx.self)))

/** What some features give somebody against the target. */
const given = (ctx: ActionContext<{ of: string[]; stat: string }>, who: string, target: string): number =>
  ctx.modifiers(who, ctx.params.stat, { target }).reduce((sum, { value, source }) => sum + (ctx.params.of.includes(source) ? value : 0), 0)

export const ACTIONS: ActionHandler<any>[] = [
  defineActionHandler({
    name: 'cleave', doc: 'An attack that goes on to a neighbouring enemy if it hits.',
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
    refuses: (ctx, target) => (given(ctx, ctx.self, target) > 0 ? null : 'there is no bonus against them'),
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
    name: 'for-others', certain: true, doc: 'Not for oneself. The rest stands in the action.',
    refuses: (ctx, target) => (target === ctx.self ? 'not for oneself' : null),
    run() {},
  }),
  defineActionHandler({
    name: 'choose-one', certain: true, doc: 'Whoever does it chooses one of these features for the targets, by its name, such as the kind of energy a spell protects from.',
    params: z.strictObject({ features: z.array(FeatureId).min(2), prompt: z.string().default('Which one?'), duration: Lasting, /** Values worked out for whoever does it, for the state of the feature. */ state: z.record(z.string(), Amount).default({}) }),
    run(ctx) {
      const state = Object.fromEntries(Object.entries(ctx.params.state).map(([key, value]) => [key, ctx.value(value)]))
      const options = ctx.params.features.map((id) => ({ id, label: ctx.content.feature(id).name }))
      const feature = ctx.ask({ kind: 'choose-one', decider: ctx.self, prompt: `${ctx.action.name}: ${ctx.params.prompt}`, options })
      for (const id of ctx.targets) ctx.applyFeature(id, feature, { source: ctx.self, duration: ctx.params.duration, state: { casterLevel: ctx.casterLevel, dc: ctx.dc, spell: ctx.action.id, ...state }, query: { casterLevel: ctx.casterLevel } })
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
    name: 'hit-dice-pool', doc: 'Affects creatures up to a number of hit dice, the weakest first, each with a save.',
    params: z.strictObject({ pool: Amount, save: z.enum(['fort', 'ref', 'will']), feature: FeatureId, duration: Lasting }),
    run(ctx) {
      const { pool, save, feature, duration } = ctx.params
      const dice = (id: string) => ctx.stat(id, 'level').total
      const { tags } = ctx.content.feature(feature)
      const spell = ctx.action.spell
      let left = ctx.value(pool)
      for (const id of [...ctx.targets].sort((a, b) => dice(a) - dice(b) || (a < b ? -1 : 1))) {
        if (dice(id) > left) break
        left -= dice(id)
        if (ctx.save(id, save, ctx.dc, { source: ctx.self, against: ctx.action.name, tags: [...tags, ...(spell ? ['spell', spell.school, ...spell.descriptors] : [])] })) continue
        ctx.applyFeature(id, feature, { source: ctx.self, duration, state: { casterLevel: ctx.casterLevel, dc: ctx.dc, spell: ctx.action.id }, query: { casterLevel: ctx.casterLevel } })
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
