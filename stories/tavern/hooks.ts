import { defineStoryHook } from '@fukuro/story'
import { z } from 'zod'

export const hooks = [
  defineStoryHook({
    name: 'sell-powder-of', at: 'stock',
    doc: 'Sells a powder of everybody who has been beaten.',
    params: z.strictObject({ from: z.record(z.string(), z.string()) }),
    reads: ['character.fat-rat'], writes: ['item.rat-powder'],
    run(ctx) {
      for (const [beaten, powder] of Object.entries(ctx.params.from)) {
        if (ctx.test({ fate: beaten, is: 'dead' })) ctx.offer({ key: beaten, item: powder, count: 3 })
      }
    },
  }),
]
