// A cloud that has patience: it remembers how long everybody has been in it.
import { defineScript } from '@fukuro/game/scripts'

export const scald = defineScript({
  name: 'scald', at: 'ground.felt', doc: 'Counts the rounds of each on this ground, and hurts from one of them on.',
  params: { from: { kind: 'number', doc: 'The first round that hurts.', default: 2 }, dice: { kind: 'text', doc: 'What it does.', default: '1d6' } },
  tells({ params, each }) {
    const left = params.from - 1 - Number(each['breaths'])
    return left > 0 ? `${left} more ${left === 1 ? 'breath' : 'breaths'} without harm` : null
  },
  run(ctx) {
    const memory = ctx.each()
    memory['breaths'] = Number(memory['breaths']) + 1
    if (Number(memory['breaths']) < ctx.params.from) return ctx.note('is getting hot')
    ctx.damage({ target: ctx.self, source: ctx.self, parts: [{ amount: ctx.roll(ctx.params.dice, ctx.self, 'the cloud'), type: 'steam', label: 'the cloud' }], tags: ['ground'] })
  },
})
