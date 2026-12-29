// Handlers for what traps do. They listen at `trap.sprung`; the bearer is whoever the trap hits.
import { defineHandler, fall, trapStrikes, type AnyHandler } from '@fukuro/rules'
import { z } from 'zod'
import { Amount } from './params.ts'

const Blow = {
  attack: z.number().int().describe('The bonus of the attack.'),
  dice: z.string(), type: z.string().default('piercing'),
  /** Such as { from: 19, times: 2 }. */
  critical: z.strictObject({ from: z.number().int().min(2).max(20).default(20), times: z.number().int().min(2).default(2) }).prefault({}),
}
export const TRAPS: AnyHandler[] = [
  defineHandler({
    name: 'trap-attack', on: ['trap.sprung'],
    doc: 'The trap attacks whoever it hits, against their armor class: a bolt, a blade, a falling stone. `also`: more damage on a hit, not multiplied less or more than the rest. `count`: how many attacks, as dice.',
    params: z.strictObject({ ...Blow, ranged: z.boolean().default(false), also: z.array(z.strictObject({ dice: z.string(), type: z.string() })).default([]), count: z.string().optional() }),
    run(ctx) {
      const { attack, dice, type, critical, ranged, also, count } = ctx.params
      const { self, feature: { name } } = ctx
      const times = count === undefined ? 1 : ctx.roll(count, self, name)
      for (let i = 0; i < times && ctx.state.creatures[self]?.dead === false; i++) trapStrikes(ctx, self, { zone: ctx.zone!, name, attack, ranged, critical, damage: [{ dice, type }, ...also] })
    },
  }),
  defineHandler({
    name: 'trap-fall', on: ['trap.sprung'],
    doc: 'The floor gives way: a fall of so many feet, unless a Reflex save helps. `spikes`: what waits at the bottom, as with trap-attack. Whoever flies stays up.',
    params: z.strictObject({ feet: z.number().int().min(10), dc: Amount, spikes: z.strictObject({ ...Blow, count: z.string().default('1d4') }).optional() }),
    run(ctx) {
      const { feet, dc, spikes } = ctx.params
      const { self, feature: { name } } = ctx
      if (ctx.rule(self, 'flies') || ctx.save(self, 'ref', ctx.value(dc), { source: self, against: name, tags: ['trap'] })) return
      fall(ctx, self, feet)
      if (!spikes) return
      const { attack, dice, type, critical, count } = spikes
      for (let i = ctx.roll(count, self, name); i > 0 && ctx.state.creatures[self]?.dead === false; i--) trapStrikes(ctx, self, { zone: ctx.zone!, name, attack, ranged: false, critical, damage: [{ dice, type }] })
    },
  }),
]
