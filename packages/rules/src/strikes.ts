// The two reactions the engine itself counts on: attacks of opportunity, and attacks somebody has waited with.
import { attackRoll, averageHit, canReach, fight, hitChance, mainWeapon, opportunityAgainst, previewAttack, resolveAttack, sees, type AttackOptions } from './combat.ts'
import { defineReaction, type AnyHandler } from './content.ts'
import type { Offer } from './reactions.ts'
import type { World } from './world.ts'

/** An attack as an offer. Its limit is the chance to hit. */
function strikeOffer(w: World, strike: AttackOptions): Offer {
  const { attacker, target, slot: { weapon } } = strike
  const preview = previewAttack(w, strike)
  const chance = hitChance(w, preview, attacker)
  const damage = averageHit(w, attacker, target, preview, weapon)
  return { name: `Strike with ${preview.profile.name}`, good: `${Math.floor(damage)} damage on average`, roll: attackRoll(w, preview, attacker, { tags: preview.tags, target, weapon }), chance, weight: chance, worth: Math.max(1, damage) }
}

export const STRIKES: AnyHandler[] = [
  defineReaction({
    name: 'strike-of-opportunity', on: 'opportunity.given', doc: 'An attack with the best weapon at hand against somebody who lowers their guard.',
    offer(ctx, event) {
      const strike = opportunityOf(ctx, ctx.self, event)
      return strike && previewAttack(ctx, strike).cover < 2 ? strikeOffer(ctx, strike) : null
    },
    run(ctx, event) {
      const strike = opportunityOf(ctx, ctx.self, event)!
      event.already.push(ctx.self)
      resolveAttack(ctx, strike)
    },
    passed(ctx, event) { event.already.push(ctx.self) },
  }),
  defineReaction({
    name: 'readied-strike', on: 'ready.triggered', doc: 'The attack somebody has waited with, against whoever does what they have been waiting for.',
    offer(ctx, event) {
      const { self } = ctx
      const { cause, trigger } = event
      if (fight(ctx).ready[self]?.trigger !== trigger || !ctx.isUp(cause) || !ctx.rule(self, 'can-attack') || !sees(ctx, self, cause)) return null
      const weapon = mainWeapon(ctx, self)
      return canReach(ctx, self, cause, weapon) === null ? strikeOffer(ctx, readied(self, cause, weapon)) : null
    },
    run(ctx, event) { resolveAttack(ctx, readied(ctx.self, event.cause, mainWeapon(ctx, ctx.self))) },
  }),
]
const readied = (attacker: string, target: string, weapon: string): AttackOptions => ({ attacker, target, slot: { weapon, label: 'readied attack', penalty: 0, offHand: false } })
function opportunityOf(w: World, self: string, { provoker, reason, squares, already, only }: { provoker: string; reason: string; squares: Parameters<typeof opportunityAgainst>[3]; already: string[]; only: string | null }): AttackOptions | null {
  if (self === provoker || !w.isUp(provoker) || already.includes(self) || (only !== null && only !== self)) return null
  const weapon = opportunityAgainst(w, self, provoker, squares)
  return weapon ? { attacker: self, target: provoker, slot: { weapon, label: 'attack of opportunity', penalty: 0, offHand: false }, opportunity: true, tags: [`provoked-by-${reason}`] } : null
}
