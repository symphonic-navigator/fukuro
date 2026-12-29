// A glove that is a weapon and a magic implement: every blow stores some of the storm, and once in a fight it lets go of all of it.
import { defineScript } from '@fukuro/game/scripts'

export const chargeTheGlove = defineScript({
  name: 'charge-the-glove', at: 'attack.hit', doc: 'Every blow stores one bolt.',
  params: { most: { kind: 'number', doc: 'So many bolts and no more.', default: 3 } },
  run(ctx) {
    const stored = Number(ctx.instance.state['stored'])
    if (stored < ctx.params.most) ctx.instance.state['stored'] = stored + 1
  },
})
export const letTheStormGo = defineScript({
  name: 'let-the-storm-go', at: 'action', doc: 'Lets go of every stored bolt at once. One more comes through the open gate.',
  params: { die: { kind: 'text', doc: 'What one bolt does.', default: 'd6' } },
  refuses: (ctx, target) => (ctx.rule(target, 'flies') ? 'the storm finds no way into the air' : null),
  run(ctx) {
    const glove = ctx.actives(ctx.self).find((it) => it.feature.id === 'feature.stored-storm')!.instance
    const bolts = Number(glove.state['stored']) + (ctx.game.test({ state: 'state.gate-open' }) ? 1 : 0)
    if (bolts === 0) ctx.refuse('nothing is stored in the glove')
    for (const target of ctx.targets) {
      const amount = ctx.roll(`${bolts}${ctx.params.die}`, ctx.self, 'the storm')
      ctx.damage({ target, source: ctx.self, parts: [{ amount, type: 'electricity', label: 'the storm' }], half: !ctx.failed.includes(target) })
    }
    glove.state['stored'] = 0
  },
})
