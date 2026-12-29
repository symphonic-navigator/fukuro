// Handlers for reactions: what could be done, and doing it. See docs/cookbook/add-a-reaction.md.
import { actionValue, castable, defineReaction, facesOf, mainWeapon, previewAttack, rangeOf, sees, space, spellbooks, spellFailure, useSlot, type AnyHandler, type CastOption, type Offer, type Roll, type World } from '@fukuro/rules'
import { z } from 'zod'
import { ActionId } from './params.ts'

/** Whether a spell somebody has could reach that far. Those that begin at the caster reach as far as they are big. */
function reaches(w: World, self: string, { spell, casterLevel }: CastOption, target: string): boolean {
  const action = w.content.action(spell)
  const p = { actor: self, action, casterLevel }
  return w.distance(self, target) <= Math.max(rangeOf(w, p), actionValue(w, p, action.target.size))
}
/** The cheapest way to cast each of these spells against somebody. */
function waysToCast(w: World, self: string, spells: readonly string[], against: string): CastOption[] {
  const all = castable(w, self).filter((it) => it.left > 0)
  return [...new Set(spells)].flatMap((spell) => all.filter((it) => it.spell === spell && reaches(w, self, it, against)).sort((a, b) => a.level - b.level).slice(0, 1))
}
const priceOf = (w: World, { spell, left, level }: CastOption): string => {
  const { name } = w.content.action(spell)
  return Number.isFinite(left) ? `${name} of level ${level}, ${left} left` : name
}

export const REACTIONS: AnyHandler[] = [
  defineReaction({
    name: 'counterspell', on: 'spell.countering',
    doc: 'Spends a spell to cancel one. The same spell does it for certain, if somebody on this side has recognised it with `skill` (DC 15 + its level). One of `with` works against any spell, with a caster level check (d20 + caster level, up to `maxBonus`, against 11 + that of the other). The weight for a `limit` is the level of the spell.',
    params: z.strictObject({ with: z.array(ActionId).default([]), maxBonus: z.number().default(10), skill: z.string().default('spellcraft') }),
    able: (ctx) => castable(ctx, ctx.self).length > 0,
    notice(ctx, event) {
      const { self, params: { skill } } = ctx
      if (!sees(ctx, self, event.caster) || !castable(ctx, self).some((it) => it.left > 0)) return
      const side = ctx.sideOf(self)
      const dc = 15 + event.level
      // Without such a skill in the game everybody knows spells when they see them.
      if (!ctx.content.skill(skill)) return void event.seen.push({ who: self, side, skill, natural: 0, bonus: 0, dc, success: true })
      const check = ctx.skillCheck(self, skill, dc, { target: event.caster, tags: ['recognising'], unseen: true })
      if (check.natural !== null) event.seen.push({ who: self, side, skill, natural: check.natural, bonus: check.bonus, dc: check.dc, success: check.success })
    },
    offer(ctx, event) {
      const { self, params } = ctx
      if (event.countered || !ctx.rule(self, 'can-cast') || !sees(ctx, self, event.caster)) return null
      const known = event.seen.some((it) => it.side === ctx.sideOf(self) && it.success)
      const books = spellbooks(ctx, self)
      return waysToCast(ctx, self, [...(known ? [event.spell] : []), ...params.with], event.caster).map((it): Offer => {
        const same = known && it.spell === event.spell
        const lost = spellFailure(ctx, self, books.find((b) => b.id === it.book)!, ctx.content.action(it.spell))
        const roll = same ? null : dispelling(event.casterLevel, it.casterLevel, params.maxBonus)
        const works = roll ? facesOf(roll).replaceAll('m', '').length * 5 : 100
        return {
          way: it.spell, name: `Counter with ${ctx.content.action(it.spell).name}`, price: priceOf(ctx, it),
          good: same ? 'Both spells are gone' : known ? 'The spell is gone' : 'The spell is gone, whatever it was', ...(roll ? { roll } : {}), chance: Math.round((works * (100 - lost)) / 100),
          // An unknown one may be the worst.
          ...(known ? { weight: event.level } : {}), worth: 2 + (known ? event.level : Math.min(9, Math.ceil(event.casterLevel / 2))) - it.level,
        }
      })
    },
    run(ctx, event, { way }) {
      const { self, params } = ctx
      const known = event.seen.some((it) => it.side === ctx.sideOf(self) && it.success)
      const it = waysToCast(ctx, self, [way!], event.caster)[0]!
      const book = spellbooks(ctx, self).find((b) => b.id === it.book)!
      const action = ctx.content.action(it.spell)
      const lost = spellFailure(ctx, self, book, action)
      useSlot(ctx, self, book, it.spell, it.level)
      ctx.touch()
      if (lost > 0) {
        const rolled = ctx.die(100)
        ctx.log({ type: 'roll', roller: self, purpose: 'arcane spell failure', die: 'd100', results: [rolled], bonus: 0, total: rolled, note: `${lost}%`, use: 'chance' })
        if (rolled <= lost) return ctx.log({ type: 'note', who: self, feature: it.spell, text: 'is lost', data: {} })
      }
      if (!known || it.spell !== event.spell) {
        const { goal, bonus: fixed } = dispelling(event.casterLevel, it.casterLevel, params.maxBonus)
        const { natural, bonus: extra } = ctx.d20(self, 'dispel', ['dispel', 'countering'])
        const bonus = fixed + extra
        const success = natural + bonus >= goal
        ctx.log({ type: 'check', actor: self, target: event.caster, check: 'counterspell', natural, bonus, total: natural + bonus, dc: goal, success, parts: [{ value: fixed, type: 'untyped', label: 'caster level', source: 'level', counts: true }], faces: facesOf({ goal, bonus, one: false, twenty: false }) })
        if (!success) return
      }
      event.countered = true
      ctx.log({ type: 'countered', caster: event.caster, by: self, spell: known ? event.spell : null, with: it.spell })
    },
  }),
  defineReaction({
    name: 'cover-ally', on: 'attack.hit',
    doc: 'Raises the armor class of somebody within `feet` against the blow that has just hit them. Only offered if that makes it a miss. The bonus has a `type` and does not add to one of the same type. Use it with `as: ally of target`.',
    params: z.strictObject({ bonus: z.number().default(2), type: z.string().default('shield'), feet: z.number().default(5) }),
    offer(ctx, event) {
      const ac = event.ac + gainOf(ctx, event)
      if (event.negated || event.tags.includes('touch') || (event.natural === 20 && ctx.rule(event.attacker, 'natural-twenty-hits', { tags: event.tags })) || event.total >= ac) return null
      if (!ctx.isUp(ctx.self) || !near(ctx, ctx.self, event.target, ctx.params.feet)) return null
      return { good: `Armor class ${ac}, the blow misses`, chance: 100, worth: 5 }
    },
    run(ctx, event) {
      event.ac += gainOf(ctx, event)
      event.negated = true
    },
  }),
  defineReaction({
    name: 'parry', on: 'attack.hit',
    doc: 'An attack roll against the one that has just hit in melee; a higher result turns the hit into a miss. Use it with `as: target`.',
    offer(ctx, event) {
      // A touch from a spell has no weapon that could be turned aside.
      if (event.negated || event.tags.includes('ranged') || event.weapon.startsWith('action.') || !ctx.isUp(ctx.self) || !ctx.rule(ctx.self, 'can-act') || !ctx.rule(ctx.self, 'can-attack')) return null
      const mine = turning(ctx, ctx.self, event.attacker)
      return mine.profile.weapon?.melee ? { good: 'The blow misses', roll: { goal: event.total + 1, bonus: mine.bonus, one: false, twenty: false }, worth: 5 } : null
    },
    run(ctx, event) {
      const mine = turning(ctx, ctx.self, event.attacker)
      const roll = ctx.d20(ctx.self, 'parry', mine.tags)
      const bonus = mine.bonus + roll.bonus
      event.negated = roll.natural + bonus > event.total
      ctx.log({ type: 'check', actor: ctx.self, target: event.attacker, check: 'parry', natural: roll.natural, bonus, total: roll.natural + bonus, dc: event.total + 1, success: event.negated, parts: mine.parts, faces: facesOf({ goal: event.total + 1, bonus, one: false, twenty: false }) })
    },
  }),
  defineReaction({
    name: 'reroll', on: 'roll.after',
    doc: 'Rolls a low d20 again. `purpose` is the beginning of the kind of roll ("attack", "save"). With `as: anyone` it also works for allies.',
    params: z.strictObject({ purpose: z.string().default(''), below: z.number().int().default(11) }),
    offer(ctx, event) {
      const { purpose, below } = ctx.params
      return event.natural < below && event.countsAs === event.natural && event.purpose.startsWith(purpose) && ctx.isAlly(ctx.self, event.roller) ? { good: `Rolled ${event.natural}. The new roll counts` } : null
    },
    run(ctx, event) { event.countsAs = ctx.die(20) },
  }),
]
const dispelling = (theirs: number, mine: number, max: number): Roll => ({ goal: 11 + theirs, bonus: Math.min(max, mine), one: false, twenty: false })
const turning = (w: World, self: string, attacker: string) => previewAttack(w, { attacker: self, target: attacker, slot: { weapon: mainWeapon(w, self), label: 'parry', penalty: 0, offHand: false } })
const near = (w: World, a: string, b: string, feet: number): boolean => w.state.encounter !== null && space.distanceOf(space.map(w), space.squaresOf(w, a), space.squaresOf(w, b)) <= feet
/** What the bonus adds to what they have. */
function gainOf(ctx: World & { params: { bonus: number; type: string } }, { attacker, target, tags }: { attacker: string; target: string; tags: string[] }): number {
  const { bonus, type } = ctx.params
  const has = ctx.stat(target, 'ac', { tags, target: attacker }).parts.filter((it) => it.counts && it.type === type).reduce((sum, it) => sum + it.value, 0)
  return Math.max(0, bonus - has)
}
