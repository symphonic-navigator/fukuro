// Enemies weigh what lies on the ground. They see the same dry run that players see. Fire: 1d6 for whoever walks in.
import { describe, expect, it } from 'vitest'
import { chargePath, look, type Point } from '@fukuro/rules'
import { arena } from './help.ts'

const burning = (x: number, y0: number, y1: number) => Array.from({ length: y1 - y0 + 1 }, (_, i) => `${x},${y0 + i}`)

describe('bad ground', () => {
  it('an orc on its way walks around a fire, and somebody whom fire does nothing walks through', () => {
    const run = (immune: boolean) => {
      const g = arena({ hero: { is: 'fighter:5', at: [1, 10] }, orc: { is: 'creature.orc', at: [17, 10], like: { values: { temperature: 0 } } } })
      g.board.edit((w) => {
        if (immune) w.applyFeature(g.ids['orc']!, 'feature.demon-traits', { source: g.ids['orc']! })
        w.ground.lay('ground.fire', burning(15, 9, 11))
      })
      const { command } = g.turnOf('orc').ask('orc')
      const path = command.type === 'charge' ? look(g.board.state, g.board.content, (w) => chargePath(w, g.ids['orc']!, g.ids['hero']!)) : (command as { path?: Point[] }).path
      return { type: command.type, burnt: (Array.isArray(path) ? path : []).some((p) => burning(15, 9, 11).includes(`${p.x},${p.y}`)) }
    }
    expect(run(false).burnt).toBe(false)
    expect(run(true).burnt).toBe(true)
  })
  it('whoever stands in a fire does not stay there to shoot', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [2, 10] }, foe: { is: 'wizard:5', at: [14, 10], side: 'monsters', like: { traits: ['trait.caster'], values: { temperature: 0 } } } })
    g.board.edit((w) => { w.ground.lay('ground.fire', ['14,10']) })
    const { command } = g.turnOf('foe').ask('foe')
    expect(['move', 'step']).toContain(command.type)
  })
  it('oil under the heroes makes a fire worth more', () => {
    const worth = (oil: boolean) => {
      const g = arena({ hero: { is: 'fighter:5', at: [5, 10] }, foe: { is: 'wizard:5', at: [14, 10], side: 'monsters', like: { traits: ['trait.caster'], values: { temperature: 0, favourites: ['action.fireball'] } } } })
      if (oil) g.board.edit((w) => { w.ground.lay('ground.oil', ['5,10', '6,10', '5,11']) })
      const { intention } = g.turnOf('foe').ask('foe')
      return intention!.because.filter((r) => r.why === 'ground').reduce((sum, r) => sum + r.points, 0)
    }
    expect(worth(false)).toBe(0)
    expect(worth(true)).toBeGreaterThan(0)
  })
})
