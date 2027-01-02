// Handlers that many definitions share. Look here before writing a new one.
import { bullRush, defineHandler, facesOf, HAPPENINGS, knockProne, maneuver, opportunitiesLeft, partnersIn, provoke, type resolveAttack, rushProblem, space, spellLevelIn, tripProblem, type ActionHandler, type Handler } from '@fukuro/rules'
import { z } from 'zod'
import { AbilityName, ActionId, Amount, FeatureId, Lasting } from './params.ts'

/** The beginning of a kind of roll, or several of them. */
const Purposes = z.union([z.string(), z.array(z.string()).min(1)])
const meant = (wanted: string | string[], purpose: string): boolean => (typeof wanted === 'string' ? [wanted] : wanted).some((it) => purpose.startsWith(it))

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
    name: 'change-night', on: 'rest.before',
    doc: 'Changes what a night gives back to the bearer. `heals` is the share of the hit points, 0.5 for half. `keeps` stays although it would be gone in the morning, `ends` goes although it would stay.',
    params: z.strictObject({ heals: z.number().min(0).max(1).default(1), keeps: z.array(FeatureId).default([]), ends: z.array(FeatureId).default([]), spells: z.boolean().default(true), uses: z.boolean().default(true) }),
    run(ctx, night) {
      const { heals, keeps, ends, spells, uses } = ctx.params
      night.hp = Math.floor(night.hp * heals)
      night.ends = [...night.ends.filter((f) => !keeps.includes(f)), ...ends]
      if (!spells) night.spells = false
      if (!uses) night.uses = false
    },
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
    name: 'also-apply', on: 'feature.applied',
    doc: 'Whoever gets `to` from the bearer gets another feature with it, for as long as `duration` says, with numbers of the bearer in its `state`. For creatures somebody calls: `to: feature.summoned`. Listen with `as: source`.', params: z.strictObject({ to: FeatureId, feature: FeatureId, duration: Lasting.default('permanent'), state: z.record(z.string(), Amount).default({}) }),
    amounts: ({ feature, state }) => [{ gives: feature, state }],
    run(ctx, event) {
      const { to, feature, duration, state } = ctx.params
      if (event.feature === to) ctx.applyFeature(event.target, feature, { source: ctx.self, duration, state: Object.fromEntries(Object.entries(state).map(([key, value]) => [key, ctx.value(value)])) })
    },
  }),
  defineHandler({
    name: 'limit-tag', on: 'feature.applying',
    doc: 'While this feature is there, no other one with the tag takes hold. Listen with `as: target`.', params: z.strictObject({ tag: z.string() }),
    run(ctx, event) { if (event.feature !== ctx.feature.id && event.tags.includes(ctx.params.tag)) event.prevented = true },
  }),
  defineHandler({
    name: 'only-the-newest', on: 'feature.applied',
    doc: 'Whoever has caused this can keep it on one creature at a time: it ends as soon as they cause the same one again, wherever that is. Listen with `as: anyone`.',
    run(ctx, event) { if (event.feature === ctx.feature.id && event.source === ctx.instance.source && event.instance !== ctx.instance.id) ctx.removeInstance(ctx.instance.id, 'there is a newer one') },
  }),
  defineHandler({
    name: 'upkeep', on: 'turn.started',
    doc: 'Each running stance with the tag costs one use of a resource per round and ends when there is none left, or when the bearer cannot act.', params: z.strictObject({ tag: z.string(), uses: z.string() }),
    run(ctx) {
      for (const { feature, instance } of ctx.actives(ctx.self).filter((a) => a.feature.kind === 'stance' && a.feature.tags.includes(ctx.params.tag))) {
        if (!ctx.rule(ctx.self, 'can-act')) ctx.removeInstance(instance.id, 'cannot go on')
        else if (!ctx.spend(ctx.self, ctx.params.uses)) ctx.removeInstance(instance.id, `no ${feature.name} left today`)
      }
    },
  }),
  defineHandler({
    name: 'after-save', on: 'save.after',
    doc: 'Depends on how a save went, which `when` cannot ask for: after a success, or with `success: false` after a failure. `feature` takes hold of whoever has made the save, for so long. Without it this feature ends. With `as: source` it hears the saves against what the bearer does.',
    params: z.strictObject({ success: z.boolean().default(true), feature: FeatureId.optional(), duration: Lasting.default({ rounds: 1 }) }),
    run(ctx, event) {
      const { success, feature, duration } = ctx.params
      if (event.success !== success) return
      if (feature) ctx.applyFeature(event.saver, feature, { source: ctx.self, duration })
      else ctx.removeInstance(ctx.instance.id, 'over')
    },
  }),
  defineHandler({
    name: 'set-roll', on: 'roll.before',
    doc: 'Some kinds of d20 roll always show the same number. `purpose` is the beginning of the kind of roll ("attack", "save", "skill"), or several of them.', params: z.strictObject({ purpose: Purposes, to: z.number().int().min(1).max(20) }),
    run(ctx, event) { if (meant(ctx.params.purpose, event.purpose)) event.forced = ctx.params.to },
  }),
  defineHandler({
    name: 'roll-twice', on: 'roll.before',
    doc: 'Rolls two d20 instead of one and keeps the better, or with `keep: low` the worse. Both at once cancel each other. `purpose` is the beginning of the kind of roll ("attack", "save", "skill"), or several of them; without it every d20. With `uses` it happens by itself as long as there is a use left. With `times` the feature ends after so many rolls, and needs `state: { rolled: 0 }`. Narrow it with `when: { tag: skill.bluff }`.',
    params: z.strictObject({ keep: z.enum(['high', 'low']).default('high'), purpose: Purposes.default(''), uses: z.string().optional(), times: Amount.optional() }),
    run(ctx, event) {
      const { keep, purpose, uses } = ctx.params
      if (!meant(purpose, event.purpose) || event.forced !== null || (event.count > 1 && event.keep === keep)) return
      if (uses !== undefined && !ctx.spend(ctx.self, uses)) return
      event.count = event.count > 1 ? 1 : 2
      event.keep = event.count > 1 ? keep : 'high'
      if (ctx.params.times === undefined) return
      const { state, id } = ctx.instance
      state['rolled'] = Number(state['rolled'] ?? 0) + 1
      ctx.touch()
      if (Number(state['rolled']) >= ctx.value(ctx.params.times)) ctx.removeInstance(id, 'used up')
    },
  }),
  defineHandler({
    name: 'count-roll-as', on: 'roll.after', doc: 'One number on the d20 counts as another, such as a natural 1 as 20. `purpose` is the beginning of the kind of roll ("attack", "save").',
    params: z.strictObject({ from: z.number().int().min(1).max(20), to: z.number().int().min(1).max(20), purpose: z.string().default('') }),
    run(ctx, event) { if (event.countsAs === ctx.params.from && event.purpose.startsWith(ctx.params.purpose)) event.countsAs = ctx.params.to },
  }),
  defineHandler({
    name: 'gain', on: HAPPENINGS, doc: 'Adds uses to a resource, up to its maximum. With `empty: true` the resource begins at 0. At feature.applied it counts only the feature itself, not others that come to the bearer.',
    params: z.strictObject({ uses: z.string(), amount: Amount.default(1) }),
    run(ctx, event, moment) { if (moment !== 'feature.applied' || ('instance' in event && event.instance === ctx.instance.id)) ctx.gain(ctx.self, ctx.params.uses, ctx.value(ctx.params.amount)) },
  }),
  defineHandler({
    name: 'lean', on: HAPPENINGS, doc: 'Moves the bearer along a leaning, such as towards good (more than 0) or evil (less than 0).',
    params: z.strictObject({ leaning: z.string().regex(/^leaning\./), by: Amount }),
    run(ctx) { ctx.lean(ctx.self, ctx.params.leaning, ctx.value(ctx.params.by)) },
  }),
  defineHandler({
    name: 'scale-leaning', on: 'leaning.changing', doc: 'Every move of a leaning in one direction counts so many times. 0: that way is closed.',
    params: z.strictObject({ leaning: z.string().regex(/^leaning\./), towards: z.enum(['low', 'high', 'both']).default('both'), times: Amount }),
    run(ctx, event) {
      const { leaning, towards, times } = ctx.params
      if (event.leaning === leaning && (towards === 'both' || (towards === 'high') === event.by > 0)) event.by *= ctx.value(times)
    },
  }),
  defineHandler({
    name: 'push-leaning', on: 'leaning.changed',
    doc: 'One leaning pushes another: every point that `of` moves away from its start, beyond `beyond` on either side, moves `leaning` by `by`. The way back pushes nothing.',
    params: z.strictObject({ of: z.string().regex(/^leaning\./), leaning: z.string().regex(/^leaning\./), beyond: z.number().min(0).default(0), by: Amount }),
    run(ctx, event) {
      const { of, leaning, beyond, by } = ctx.params
      if (event.leaning !== of) return
      const { start } = ctx.content.leaning(of)
      const past = (value: number) => Math.max(0, Math.abs(value - start) - beyond)
      const before = event.value - event.by
      // From one side to the other only the part behind the start leads away from it.
      const further = past(event.value) - ((before - start) * (event.value - start) < 0 ? 0 : past(before))
      if (further > 0) ctx.lean(ctx.self, leaning, further * ctx.value(by))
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
    name: 'book-forbids', on: 'spellbooks.assembling',
    doc: 'Spells with the `tag`, a school or a descriptor, are not on the list of this class for the bearer: nobody can learn, prepare or cast them from this book.',
    params: z.strictObject({ book: z.string(), tag: z.string() }),
    run(ctx, event) {
      const { book, tag } = ctx.params
      event.books.find((b) => b.id === book)?.forbidden.push(...ctx.content.ofKind('action').filter(({ spell }) => spell && (spell.school === tag || spell.descriptors.includes(tag))).map((it) => it.id))
    },
  }),
  defineHandler({
    name: 'book-conversions', on: 'spellbooks.assembling',
    doc: 'Any prepared spell of at least the given level can be turned into these.',
    params: z.strictObject({ book: z.string(), spells: z.record(z.string().regex(/^action\./), z.number().int().min(0)) }),
    run(ctx, event) {
      for (const [spell, level] of Object.entries(ctx.params.spells)) event.books.find((b) => b.id === ctx.params.book)?.conversions.push({ spell, level })
    },
  }),
  defineHandler({
    name: 'spell-at-hand', on: 'spellbooks.assembling',
    doc: 'The spell that was chosen with the action handler `take-from-book` can be cast without a slot. Every cast takes a use of the resource `uses`.',
    params: z.strictObject({ book: z.string(), uses: z.string() }),
    run(ctx, event) {
      const book = event.books.find((b) => b.id === ctx.params.book)
      const spell = ctx.instance.state['spell']
      const level = book && typeof spell === 'string' && ctx.content.has(spell) ? spellLevelIn(ctx, book, spell) : null
      if (level) (book!.lent ??= []).push({ spell: spell as string, level, uses: ctx.params.uses })
    },
  }),
  defineHandler({
    name: 'own-slots', on: 'spellbooks.assembling',
    doc: 'One slot more for each level of spells that the class can cast, only for spells with `tag` (a school or a descriptor) or for these `spells`. `name` is what the player reads.',
    params: z.strictObject({ book: z.string(), name: z.string(), tag: z.string().optional(), spells: z.array(ActionId).optional(), count: z.number().int().min(1).default(1) }),
    run(ctx, event) {
      const { book: id, count, ...what } = ctx.params
      const book = event.books.find((b) => b.id === id)
      if (!book) return
      const slots = book.slots.map((_, level) => (level > 0 ? count : 0))
      book.slots = book.slots.map((n, level) => n + slots[level]!)
      ;(book.reserved ??= []).push({ ...what, slots })
    },
  }),
  defineHandler({
    name: 'leave-out', on: 'choices.listing', doc: 'These features cannot be chosen, such as the own school as one to turn away from.', params: z.strictObject({ features: z.array(FeatureId).min(1) }),
    run(ctx, event) { event.options = event.options.filter((id) => !ctx.params.features.includes(id)) },
  }),
  defineHandler({
    name: 'no-choice', on: 'progression.assembling', doc: 'Takes a choice away from a class, for whoever has nothing to choose there.', params: z.strictObject({ progression: z.string(), choice: z.string() }),
    run(ctx, event) { if (event.progression === ctx.params.progression) delete event.choices[ctx.params.choice] },
  }),
  defineHandler({
    name: 'offer-choice', on: 'progression.assembling', doc: 'Adds a choice to a class, for whoever has this feature: the same fields as a choice of a class. Its prerequisites are asked as always.',
    params: z.strictObject({ progression: z.string(), choice: z.string(), at: z.array(z.number().int().min(1)).min(1), tag: z.string(), name: z.string(), text: z.string().optional() }),
    run(ctx, event) {
      const { progression, choice, ...what } = ctx.params
      if (event.progression === progression) event.choices[choice] = structuredClone(what) as typeof event.choices[string]
    },
  }),
  defineHandler({
    name: 'comes-with-levels', on: 'progression.assembling',
    doc: 'What this feature brings on later levels of a class, as if it stood in its table: `features` by level. An archetype can make a choice of it, for whoever has two such features: every choice with the name `choice`, or beginning with it, such as power-3, offers what has come by its level, and then nothing comes by itself.',
    params: z.strictObject({ progression: z.string().regex(/^(class|path)\./), choice: z.string().regex(/^[a-z0-9][a-z0-9-]*$/).optional(), features: z.record(z.string().regex(/^[1-9]\d*$/), z.array(FeatureId).min(1)) }),
    run(ctx, event) {
      const { progression, choice, features } = ctx.params
      if (event.progression !== progression) return
      const open = choice === undefined ? [] : Object.entries(event.choices).flatMap(([key, it]) => (key === choice || key.startsWith(`${choice}-`) ? [it] : []))
      for (const [level, list] of Object.entries(features)) {
        if (open.length === 0) event.table[level] = [...(event.table[level] ?? []), ...list]
        for (const it of open) if (Number(level) <= Math.min(...it.at)) it.from = [...new Set([...(it.from ?? []), ...list])]
      }
    },
  }),
  defineHandler({
    name: 'give-action', on: 'actions.listing', doc: 'The bearer has this action. Only for what hangs on a condition beside the handler (`when`): everything else stands in `actions` of the feature.', params: z.strictObject({ action: ActionId }),
    run(ctx, event) { event.actions.push(ctx.params.action) },
  }),
  defineHandler({
    name: 'swap-action', on: 'actions.listing', doc: 'Puts a better action in the place of another.', params: z.strictObject({ from: ActionId, to: ActionId }),
    run(ctx, event) { event.actions = event.actions.map((id) => (id === ctx.params.from ? ctx.params.to : id)) },
  }),
  defineHandler({
    name: 'offer-chosen', on: 'actions.listing', doc: 'Gives the action that belongs to what the feature was chosen for: "$choice" in the id stands for it.', params: z.strictObject({ action: z.string().regex(/^action\..*\$choice/) }),
    run(ctx, event) {
      const id = ctx.params.action.replace('$choice', String(ctx.instance.state['choice']))
      if (ctx.content.has(id)) event.actions.push(id)
    },
  }),
  defineHandler({
    name: 'open-choice', on: 'progression.assembling',
    doc: 'Whoever has this picks one thing more in their class or path, such as a feat of a kind. `choice` is a new name for it; `tag` or `from` says what there is, as in a class. `at` is the level of the class it comes at, 1 if nothing is said.',
    params: z.strictObject({ progression: z.string().regex(/^(class|path)\./), choice: z.string().regex(/^[a-z0-9][a-z0-9-]*$/), name: z.string(), text: z.string().optional(), tag: z.string().optional(), from: z.array(FeatureId).optional(), at: z.number().int().min(1).default(1) }),
    run(ctx, event) {
      const { progression, choice, at, ...rest } = ctx.params
      if (event.progression === progression) event.choices[choice] = { ...rest, at: [at] }
    },
  }),
  defineHandler({
    name: 'stay-up', on: 'creature.dropping',
    doc: 'Whoever is about to fall gets a feature that lends them hit points instead, if these are enough to keep them at 0 or above. It costs a use.',
    params: z.strictObject({ feature: FeatureId, lends: Amount, duration: Lasting, uses: z.string() }),
    amounts: ({ lends }) => [{ is: 'hit points lent', bonus: lends }],
    run(ctx, event) {
      const { feature, duration, uses } = ctx.params
      const amount = ctx.value(ctx.params.lends)
      if (event.prevented || ctx.hp(ctx.self) + amount < 0 || ctx.usesLeft(ctx.self, uses) < 1) return
      if (!ctx.applyFeature(ctx.self, feature, { source: ctx.self, duration, state: { amount } })) return
      ctx.spend(ctx.self, uses)
      event.prevented = true
      if (ctx.hp(ctx.self) === 0) ctx.applyFeature(ctx.self, 'feature.disabled', { source: ctx.self })
    },
  }),
  defineHandler({
    name: 'roll-state', on: HAPPENINGS, doc: 'Rolls dice into a value in the state of the feature.',
    params: z.strictObject({ key: z.string(), dice: z.string(), bonus: Amount.default(0), max: z.number().default(Infinity) }),
    run(ctx, event) {
      if ('feature' in event && event.feature !== ctx.feature.id) return
      const { key, dice, bonus, max } = ctx.params
      ctx.instance.state[key] = Math.min(max, ctx.roll(dice, ctx.self, ctx.feature.name, 1, { bonus: ctx.value(bonus) }))
      ctx.touch()
    },
  }),
  defineHandler({
    name: 'hurt-bearer', on: HAPPENINGS, doc: 'The bearer loses hit points, past all resistances.', params: z.strictObject({ dice: z.string().optional(), amount: Amount.default(0) }),
    amounts: ({ dice, amount }) => [{ is: 'damage each time', dice, bonus: amount }],
    run(ctx) {
      const { dice, amount } = ctx.params
      const total = dice ? ctx.roll(dice, ctx.self, ctx.feature.name, 1, { use: 'damage', bonus: ctx.value(amount) }) : ctx.value(amount)
      if (total > 0) ctx.damage({ target: ctx.self, source: ctx.self, parts: [{ amount: total, type: 'untyped', label: ctx.feature.name }], tags: ['self'] })
    },
  }),
  defineHandler({
    name: 'temporary-hit-points', on: ['feature.applied', 'feature.ending', 'damage.dealt'],
    doc: 'At `feature.applied` the bearer gets temporary hit points, `dice` and `bonus` together. At `feature.ending` what is left of them goes. At `damage.dealt` the feature ends if none are left. Listen with `as: target`.',
    params: z.strictObject({ dice: z.string().optional(), bonus: Amount.default(0) }),
    run(ctx, event) {
      const creature = ctx.creature(ctx.self)
      if (!('feature' in event)) {
        if (creature.temporary === 0) ctx.removeInstance(ctx.instance.id, 'used up')
        return
      }
      if (event.feature !== ctx.feature.id) return
      if (!('instance' in event)) {
        // Whatever somebody else has given, and is worth more, stays.
        if (creature.temporary <= Number(ctx.instance.state['given'] ?? 0)) creature.temporary = 0
        return
      }
      const { dice, bonus } = ctx.params
      const amount = dice ? ctx.roll(dice, ctx.self, ctx.feature.name, 1, { bonus: ctx.value(bonus) }) : ctx.value(bonus)
      ctx.instance.state['given'] = amount > creature.temporary ? Math.floor(amount) : 0
      ctx.temporaryHp(ctx.self, amount)
      ctx.touch()
    },
  }),
  defineHandler({
    name: 'save-to-end', on: ['turn.started', 'turn.ended'], doc: 'A save ends the feature. With `costs-turn` a success takes the rest of the turn.',
    params: z.strictObject({ save: z.enum(['fort', 'ref', 'will']), dc: Amount, tags: z.array(z.string()).default([]), 'costs-turn': z.boolean().default(false) }),
    run(ctx) {
      const { save, dc, tags } = ctx.params
      if (!ctx.save(ctx.self, save, ctx.value(dc), { source: ctx.instance.source, against: ctx.feature.name, tags: [...ctx.feature.tags, ...tags], ends: true })) return
      const turn = ctx.state.encounter?.turns[ctx.self]
      if (turn && ctx.params['costs-turn']) Object.assign(turn, { standard: 0, move: 0 })
      ctx.removeInstance(ctx.instance.id, 'shaken off')
    },
  }),
  defineHandler({
    name: 'weaken', on: ['attack.hit', 'damage.dealt'], doc: 'Ability damage to whoever is hit. With `kills` a score of 0 means death.', params: z.strictObject({ ability: AbilityName, dice: z.string(), kills: z.boolean().default(false) }),
    run(ctx, event) {
      const { ability, dice, kills } = ctx.params
      const { target } = event
      if (ctx.creature(target).dead || ctx.aboutTo(target) === 'die') return
      ctx.abilityDamage(target, ability, ctx.roll(dice, ctx.self, ctx.feature.name, 1, { use: 'ability-damage', ability }), ctx.self)
      if (kills && ctx.creature(target).scores[ability] !== null && ctx.stat(target, `score.${ability}`).total <= 0) ctx.kill(target, ctx.self)
    },
  }),
  defineHandler({
    name: 'poison', on: ['feature.applied', 'turn.started'],
    doc: 'Ability damage to the bearer. A save against state.dc ends it; `first` is the dose right after the bite, which has already had its save.',
    params: z.strictObject({ ability: AbilityName, dice: z.string(), first: z.boolean().default(false) }),
    run(ctx, event) {
      const { ability, dice, first } = ctx.params
      if (first !== ('feature' in event) || ('feature' in event && event.feature !== ctx.feature.id)) return
      const { source } = ctx.instance
      if (!first && ctx.save(ctx.self, 'fort', Number(ctx.instance.state['dc'] ?? 10), { source, against: ctx.feature.name, tags: ctx.feature.tags, ends: true })) return ctx.removeInstance(ctx.instance.id, 'overcome')
      ctx.abilityDamage(ctx.self, ability, ctx.roll(dice, source, ctx.feature.name, 1, { use: 'ability-damage', ability }), source)
    },
  }),
  defineHandler({
    name: 'rend', on: 'attacks.finished', doc: 'Enough hits of one kind on the same target in a full attack do extra damage.',
    params: z.strictObject({ label: z.string(), hits: z.number().int(), dice: z.string(), bonus: Amount.default(0) }),
    run(ctx, event) {
      const { label, hits, dice, bonus } = ctx.params
      for (const target of new Set(event.hits.map((h) => h.target))) {
        if (event.hits.filter((h) => h.target === target && h.label === label).length < hits || ctx.creature(target).dead) continue
        ctx.damage({ target, source: ctx.self, parts: [{ amount: ctx.roll(dice, ctx.self, ctx.feature.name, 1, { use: 'damage', bonus: ctx.value(bonus) }), type: 'slashing', label: ctx.feature.name }] })
      }
    },
  }),
  defineHandler({
    name: 'stop-regeneration', on: 'damage.dealt', doc: 'Some kinds of damage hold up regeneration until the end of the next recovery.', params: z.strictObject({ types: z.array(z.string()) }),
    run(ctx, event) {
      if (!event.types.some((type) => ctx.params.types.includes(type))) return
      ctx.instance.state['burned'] = 1
      ctx.touch()
    },
  }),
  defineHandler({
    name: 'regeneration', on: 'creature.dying', doc: 'Cannot die unless state.burned is set.',
    run(ctx, event) { if (Number(ctx.instance.state['burned']) === 0) event.prevented = true },
  }),
  defineHandler({
    name: 'extra-damage', on: 'damage.building',
    doc: 'Adds dice of damage. They are not multiplied by a critical hit. For a weapon property use: when: { using: this-item }.',
    params: z.strictObject({ dice: z.string().optional(), times: Amount.default(1), bonus: Amount.default(0), type: z.string(), precision: z.boolean().default(false), critical: z.boolean().default(false) }),
    amounts: ({ dice, times, bonus }) => [{ is: 'damage', dice, times, bonus }],
    run(ctx, event) {
      const { dice, times, bonus, type, precision, critical } = ctx.params
      if ((critical && !event.critical) || event.parts.length === 0) return
      const amount = dice ? ctx.roll(dice, ctx.self, ctx.feature.name, ctx.value(times), { use: 'damage', bonus: ctx.value(bonus) }) : ctx.value(bonus)
      const kind = type === 'weapon' ? event.parts[0]!.type : (type as typeof event.parts[0]['type'])
      if (amount > 0) event.parts.push({ amount, type: kind, label: ctx.feature.name, ...(precision ? { precision } : {}) })
    },
  }),
  defineHandler({
    name: 'apply-on-hit', on: ['damage.dealt', 'attack.hit'],
    doc: 'Puts a condition on whoever is hit, after a save if one is given. At damage.dealt it only works if damage got through. `rounds` rolls the duration, such as 1d4+1.',
    params: z.strictObject({
      feature: FeatureId, duration: Lasting.default('permanent'), rounds: z.string().optional(), save: z.strictObject({ type: z.enum(['fort', 'ref', 'will']), dc: Amount }).optional(),
      state: z.record(z.string(), Amount).default({}),
    }),
    amounts: ({ feature, state, save }) => [{ gives: feature, state, dc: save?.dc }],
    run(ctx, event) {
      const { feature, rounds, save, state } = ctx.params
      const { target } = event
      if (ctx.creature(target).dead || ctx.aboutTo(target) === 'die') return
      const { tags, name } = ctx.content.feature(feature)
      if (tags.some((tag) => ctx.rule(target, `immune.${tag}`))) return ctx.log({ type: 'immune', target, to: name })
      const dc = save ? ctx.value(save.dc) : 0
      if (save && ctx.save(target, save.type, dc, { source: ctx.self, against: ctx.feature.name, tags })) return
      const duration = rounds ? { rounds: ctx.roll(rounds, ctx.self, name, 1, { use: 'duration' }) } : ctx.params.duration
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
      if (penalty !== 0) for (const attack of event.attacks) {
        attack.penalty += penalty
        attack.because = [...(attack.because ?? []), { value: penalty, label: ctx.feature.name }]
      }
    },
  }),
  defineHandler({
    name: 'opening-for-partners', on: ['damage.dealt', 'attack.missed'], doc: 'Friends who flank the target with the bearer may strike it at once as an attack of opportunity: all who have the feature `with`, or without it a single one, whom the bearer chooses. With `uses` it costs a use.',
    params: z.strictObject({ with: FeatureId.optional(), uses: z.string().optional() }),
    run(ctx, event) {
      const { target } = event
      const { with: shared, uses } = ctx.params
      if (!ctx.isUp(target)) return
      const partners = partnersIn(ctx, ctx.self, target).filter((friend) => (shared === undefined ? opportunitiesLeft(ctx, friend) > 0 : ctx.has(friend, shared)))
      if (partners.length === 0 || (uses !== undefined && ctx.usesLeft(ctx.self, uses) < 1)) return
      const chosen = shared !== undefined || partners.length === 1 ? partners : [ctx.ask({ kind: 'opening', decider: ctx.self, prompt: `${ctx.feature.name}: who strikes?`, options: partners.map((id) => ({ id, label: ctx.name(id) })) })]
      if (uses !== undefined) ctx.spend(ctx.self, uses)
      for (const friend of chosen) if (ctx.isUp(target)) provoke(ctx, target, 'opening', { only: friend })
    },
  }),
  defineHandler({
    name: 'follow-up-trip', on: 'damage.dealt', doc: 'After a hit, tries to trip the target as a free action that does not provoke.',
    run(ctx, event) {
      const { target } = event
      if (!ctx.state.encounter || !ctx.isUp(target) || ctx.aboutTo(target) || tripProblem(ctx, ctx.self, target)) return
      if (maneuver(ctx, ctx.self, target, 'trip', { provokes: false }).success) knockProne(ctx, target, ctx.self)
    },
  }),
  defineHandler({
    name: 'follow-up-push', on: ['damage.dealt', 'attacks.finished'],
    doc: 'After a hit, tries to push the target back as a free action that does not provoke. In a full attack only after the last blow, so that none is lost: listen to both moments for that. With `uses` a try costs a use.',
    params: z.strictObject({ uses: z.string().optional() }),
    run(ctx, event) {
      const { uses } = ctx.params
      if (!ctx.state.encounter) return
      // Blows are still to come. Then the end of the attack asks again.
      if ('target' in event && (ctx.state.encounter.turns[ctx.self]?.attacks.length ?? 0) > 0) return
      const target = 'target' in event ? event.target : event.hits.findLast((it) => ctx.isUp(it.target))?.target
      if (target === undefined || !ctx.isUp(target) || ctx.aboutTo(target) || rushProblem(ctx, ctx.self, target)) return
      if (uses !== undefined && !ctx.spend(ctx.self, uses)) return
      bullRush(ctx, ctx.self, target, { provokes: false })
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
      if (!zone || !ctx.isUp(mover) || !space.squaresOf(ctx, mover).some((s) => zone.squares.includes(space.keyOf(s)))) return
      const dc = Number(ctx.instance.state['dc'] ?? 10)
      if (escapes(ctx, mover, dc)) return
      ctx.applyFeature(mover, ctx.params.feature, { source: ctx.instance.source, ends: structuredClone(ctx.instance.ends), state: { dc } })
    },
  }),
  defineHandler({
    name: 'more-experience', on: 'experience.gaining',
    doc: 'Changes the experience the bearer gets: times `factor`, then plus `add`. `reasons` limits it to some of fight, check, discovery, quest and story.',
    params: z.strictObject({ factor: z.number().min(0).default(1), add: Amount.default(0), reasons: z.array(z.enum(['fight', 'check', 'discovery', 'quest', 'story'])).optional() }),
    run(ctx, event) {
      const { factor, add, reasons } = ctx.params
      if (!reasons || reasons.includes(event.reason)) event.amount = event.amount * factor + ctx.value(add)
    },
  }),
  defineHandler({
    name: 'other-pace', on: 'level.costing', doc: 'The bearer needs more or less experience for each level: times `factor`.', params: z.strictObject({ factor: z.number().positive() }),
    run(ctx, event) { event.experience *= ctx.params.factor },
  }),
]

/** Tears itself loose: the better of combat maneuver bonus and Escape Artist against the DC. */
export function escapes(w: Parameters<typeof resolveAttack>[0], who: string, dc: number): boolean {
  const cmb = w.stat(who, 'cmb', { tags: ['escape'] })
  const artist = w.content.skill('escape-artist') ? w.stat(who, 'skill.escape-artist') : cmb
  const best = cmb.total >= artist.total ? cmb : artist
  const roll = w.d20(who, 'escape', ['escape'])
  const total = roll.natural + roll.bonus + best.total
  w.log({ type: 'check', actor: who, check: 'escape', natural: roll.natural, bonus: best.total + roll.bonus, total, dc, success: total >= dc, parts: best.parts, faces: facesOf({ goal: dc, bonus: total - roll.natural, one: false, twenty: false }) })
  return total >= dc
}
