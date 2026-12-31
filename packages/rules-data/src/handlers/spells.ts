// Handlers that belong to single spells.
import { defineActionHandler, defineHandler, facesOf, inSlot, knockProne, dropItem, summon, type Action, type AnyHandler, type Confirmation, type World } from '@fukuro/rules'
import { z } from 'zod'
import { Amount, FeatureId, Lasting } from './params.ts'

const enemiesOf = (w: World, id: string): string[] => w.present().filter((other) => !w.isAlly(id, other) && w.isUp(other))

/** So many more rounds what somebody calls stays with them. */
const longer = (w: World, id: string, { spell }: Action): number => w.stat(id, 'summon-rounds', { tags: spell ? [spell.school, ...spell.descriptors] : [] }).total

/** One blow of the floating weapon: base attack and Wisdom against full AC, force damage. */
function forceStrike(w: World, caster: string, target: string, casterLevel: number): void {
  const parts = [...w.stat(caster, 'bab').parts, { value: w.mod(caster, 'wis'), type: 'untyped' as const, label: 'wisdom', source: 'base/wis', counts: true }]
  const bonus = parts.reduce((sum, p) => sum + p.value, 0)
  const tags = ['spell', 'force', 'evocation', 'melee']
  const ac = w.stat(target, 'ac', { tags, target: caster })
  const roll = w.d20(caster, 'attack', tags)
  const total = roll.natural + bonus + roll.bonus
  const hit = roll.natural !== 1 && (roll.natural === 20 || total >= ac.total)
  let confirm: Confirmation | null = null
  if (hit && roll.natural === 20 && !w.rule(target, 'crit-immune')) {
    const second = w.d20(caster, 'confirm', tags)
    confirm = { natural: second.natural, bonus: bonus + second.bonus, total: second.natural + bonus + second.bonus, parts }
  }
  const critical = confirm !== null && confirm.natural !== 1 && (confirm.natural === 20 || confirm.total >= ac.total)
  w.log({
    type: 'attack', attacker: caster, target, weapon: 'action.spiritual-weapon', label: 'Spiritual Weapon', ranged: false, touch: false, opportunity: false,
    natural: roll.natural, bonus: bonus + roll.bonus, total, ac: ac.total, outcome: critical ? 'critical' : hit ? 'hit' : 'miss', confirm, parts, acParts: ac.parts,
    faces: facesOf({ goal: ac.total, bonus: bonus + roll.bonus, threat: w.rule(target, 'crit-immune') ? 21 : 20 }),
  })
  if (!hit) return
  const times = critical ? 2 : 1
  const amount = w.roll('1d8', caster, 'Spiritual Weapon', times, { use: 'damage', bonus: times * Math.min(5, Math.floor(casterLevel / 3)), label: 'caster level' })
  w.damage({ target, source: caster, parts: [{ amount, type: 'force', label: 'Spiritual Weapon' }], tags, critical })
}

export const SPELLS: AnyHandler[] = [
  defineHandler({
    name: 'mirror-image', on: 'attack.hit', doc: 'The hit may strike one of state.images doubles instead.',
    run(ctx, event) {
      const images = Number(ctx.instance.state['images'])
      if (event.negated || images < 1 || ctx.die(images + 1) === 1) return
      event.negated = true
      ctx.instance.state['images'] = images - 1
      ctx.note('loses a double', { left: images - 1 })
      if (images === 1) ctx.removeInstance(ctx.instance.id, 'no doubles left')
      else ctx.touch()
    },
  }),
  defineHandler({
    name: 'reveal', on: 'spell.cast', doc: 'Ends the feature when a spell is aimed at an enemy.',
    run(ctx, event) { if (event.targets.some((id) => !ctx.isAlly(id, ctx.self))) ctx.removeInstance(ctx.instance.id, 'attacked') },
  }),
  defineHandler({
    name: 'spiritual-weapon', on: 'turn.started', doc: 'The weapon strikes state.target, or the nearest enemy once that one is down.',
    run(ctx) {
      const { state } = ctx.instance
      const wanted = String(state['target'])
      const enemies = enemiesOf(ctx, ctx.self).sort((a, b) => ctx.distance(ctx.self, a) - ctx.distance(ctx.self, b) || (a < b ? -1 : 1))
      const target = enemies.includes(wanted) ? wanted : enemies[0]
      if (!target) return
      state['target'] = target
      forceStrike(ctx, ctx.self, target, Number(state['casterLevel'] ?? 1))
    },
  }),
  defineActionHandler({
    name: 'call-spiritual-weapon', doc: 'Calls the weapon and strikes for the first time.', params: z.strictObject({ feature: FeatureId }),
    lasts: () => ({ rounds: 'caster.level' }),
    run(ctx) {
      const [target] = ctx.targets
      if (!target) return
      ctx.applyFeature(ctx.self, ctx.params.feature, { source: ctx.self, duration: { rounds: ctx.casterLevel }, state: { target, casterLevel: ctx.casterLevel, spell: ctx.action.id } })
      forceStrike(ctx, ctx.self, target, ctx.casterLevel)
    },
  }),
  defineActionHandler({
    name: 'stabilize', certain: true, doc: 'Stops the dying from bleeding.',
    run(ctx) {
      for (const id of ctx.targets) {
        ctx.creature(id).stable = true
        ctx.log({ type: 'note', who: id, feature: ctx.action.id, text: 'works, the bleeding stops', data: {} })
      }
    },
  }),
  defineActionHandler({
    name: 'color-spray', doc: 'The fewer hit dice, the worse: unconscious, blind, stunned.', params: z.strictObject({ out: FeatureId, blind: FeatureId, stunned: FeatureId }),
    run(ctx) {
      const { out, blind, stunned } = ctx.params
      for (const id of ctx.failed) {
        const dice = ctx.stat(id, 'level').total
        const give = (feature: string, rounds: number) => ctx.applyFeature(id, feature, { source: ctx.self, duration: { rounds } })
        const knocked = dice <= 2 ? ctx.roll('2d4', ctx.self, ctx.action.name, 1, { use: 'duration' }) : 0
        const blinded = dice <= 4 ? ctx.roll('1d4', ctx.self, ctx.action.name, 1, { use: 'duration' }) : 0
        if (knocked > 0) give(out, knocked)
        if (blinded > 0) give(blind, knocked + blinded)
        give(stunned, knocked + blinded + 1)
      }
    },
  }),
  defineActionHandler({
    name: 'command-word', doc: 'The caster picks the word: approach, flee, drop, fall or halt.', params: z.strictObject({ halted: FeatureId, called: FeatureId, 'sent-away': FeatureId }),
    lasts: () => ({ rounds: 1 }),
    run(ctx) {
      for (const id of ctx.failed) {
        const held = inSlot(ctx, id, 'main-hand')
        const options = [{ id: 'halt', label: 'Halt!' }, ...(ctx.rule(id, 'prone') ? [] : [{ id: 'fall', label: 'Fall!' }]), ...(held ? [{ id: 'drop', label: 'Drop it!' }] : []), { id: 'flee', label: 'Flee!' }, { id: 'approach', label: 'Come here!' }]
        const word = ctx.ask({ kind: 'command', decider: ctx.self, prompt: `Which word for ${ctx.name(id)}?`, options })
        if (word === 'fall') knockProne(ctx, id, ctx.self)
        else if (word === 'drop' && held) dropItem(ctx, held.id, id)
        // Whatever the word, obeying it takes the next turn.
        const obeys = word === 'approach' ? ctx.params.called : word === 'flee' ? ctx.params['sent-away'] : ctx.params.halted
        ctx.applyFeature(id, obeys, { source: ctx.self, duration: { rounds: 1 }, state: { casterLevel: ctx.casterLevel, dc: ctx.dc, spell: ctx.action.id } })
      }
    },
  }),
  defineActionHandler({
    name: 'by-side', certain: true, doc: 'One feature for allies, another one for enemies.', params: z.strictObject({ allies: FeatureId, enemies: FeatureId, duration: Lasting }),
    lasts: ({ params }) => params.duration,
    run(ctx) {
      for (const id of ctx.targets) {
        ctx.applyFeature(id, ctx.isAlly(id, ctx.self) ? ctx.params.allies : ctx.params.enemies, { source: ctx.self, duration: ctx.params.duration, state: { casterLevel: ctx.casterLevel, dc: ctx.dc, spell: ctx.action.id }, query: { casterLevel: ctx.casterLevel } })
      }
    },
  }),
  defineActionHandler({
    name: 'summon', doc: 'Calls one of these creatures to the chosen square.', params: z.strictObject({ creatures: z.array(z.string().regex(/^creature\./)).min(1), rounds: Amount }),
    lasts: ({ w, self, action, params }) => ({ rounds: `(${params.rounds}) + ${longer(w, self, action)}` }),
    run(ctx) {
      if (!ctx.at) return
      const { creatures } = ctx.params
      const creature = creatures.length === 1 ? creatures[0]! : ctx.ask({ kind: 'summon', decider: ctx.self, prompt: `${ctx.action.name}: which creature?`, options: creatures.map((id) => ({ id, label: ctx.content.creature(id).name })) })
      if (!summon(ctx, ctx.self, creature, ctx.at, ctx.value(ctx.params.rounds) + longer(ctx, ctx.self, ctx.action))) ctx.note('finds no room')
    },
  }),
]
