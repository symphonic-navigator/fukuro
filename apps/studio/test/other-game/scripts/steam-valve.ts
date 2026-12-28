// What a stoker does when a blow lands: a valve opens, and nobody sees anything any more.
import { defineScript } from '@fukuro/game/scripts'

export const hideInSteam = defineScript({
  name: 'hide-in-steam', at: 'attack.hit', doc: 'A cloud of steam in which a blow may miss.',
  params: { goal: { kind: 'number', doc: 'What a d20 has to reach.', default: 11 } },
  offer: (ctx, blow) => (blow.negated ? null : { good: 'The blow misses', roll: { goal: ctx.params.goal, bonus: ctx.mod(ctx.self, 'dex'), one: false, twenty: false } }),
  run(ctx, blow) {
    blow.negated = ctx.die(20) + ctx.mod(ctx.self, 'dex') >= ctx.params.goal
    ctx.note(blow.negated ? 'hides them' : 'is blown away')
  },
})
