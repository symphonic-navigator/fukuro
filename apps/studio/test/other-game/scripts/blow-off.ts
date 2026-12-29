// A valve that loses pressure: it hurts less each time, and at last not at all.
import { defineScript } from '@fukuro/game/scripts'

export const blowOff = defineScript({
  name: 'blow-off', at: 'trap.sprung', doc: 'Steam for as many times as "left" says, then only a sad whistle.',
  params: { dice: { kind: 'text', doc: 'What it does.', default: '1d6' } },
  run(ctx) {
    const left = Number(ctx.instance.state['left'])
    if (left <= 0) return ctx.note('only whistles')
    ctx.instance.state['left'] = left - 1
    ctx.damage({ target: ctx.self, source: ctx.self, parts: [{ amount: ctx.roll(ctx.params.dice, ctx.self, 'the valve'), type: 'steam', label: 'the valve' }], tags: ['trap'] })
  },
})
