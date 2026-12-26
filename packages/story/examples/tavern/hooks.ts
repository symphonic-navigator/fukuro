import { defineStoryHook } from '@fukuro/story'
import { z } from 'zod'

export const hooks = [
  defineStoryHook({
    name: 'offer-each-trinket', at: 'options',
    doc: 'One option per trinket in the bags.',
    params: z.strictObject({ group: z.string(), to: z.string() }),
    reads: ['group.trinkets'],
    run(ctx) {
      for (const item of ctx.held(ctx.params.group)) {
        ctx.offer({ key: item, text: `Give away ${ctx.name(item)}.`, summary: 'The player gives a trinket away.', effects: [{ take: item, count: 1 }], to: ctx.params.to })
      }
    },
  }),
]
