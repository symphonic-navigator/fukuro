// Enemies and pits: they keep off the edge, they climb if they can, and they open pits under those they do not want to meet.
import { describe, expect, it } from 'vitest'
import { arena } from './help.ts'

const HOLE = ['8,9', '9,9', '8,10', '9,10']
const dig = (g: ReturnType<typeof arena>, by: string, squares = HOLE) => g.board.edit((w) => { w.ground.pour('ground.pit', squares, { source: g.ids[by]!, state: { casterLevel: 6, dc: 30 } }) })

describe('pits', () => {
  it('an orc walks around one, and does not end its turn at the edge if it can help it', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [1, 10] }, orc: { is: 'creature.orc', at: [13, 10], like: { values: { temperature: 0, tactics: 1 } } } })
    dig(g, 'hero')
    const { command } = g.turnOf('orc').ask('orc')
    if (command.type !== 'move') throw new Error(JSON.stringify(command))
    const path = (command as { path?: { x: number; y: number }[] }).path ?? []
    expect(path.length).toBeGreaterThan(0)
    expect(path.some((p) => HOLE.includes(`${p.x},${p.y}`))).toBe(false)
    const end = path.at(-1)!
    expect(end.x >= 7 && end.x <= 10 && end.y >= 8 && end.y <= 11).toBe(false)
  })
  it('a spider at the bottom stands up and climbs out', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [1, 10] }, spider: { is: 'creature.giant-spider', at: [8, 9], like: { values: { temperature: 0 } } } })
    dig(g, 'hero')
    expect(g.board.state.encounter!.positions[g.ids['spider']!]!.down).toBeDefined()
    g.board.edit((w) => w.removeFeature(g.ids['spider']!, 'feature.prone', 'test'))
    expect(g.turnOf('spider').ask('spider').command).toMatchObject({ type: 'use', action: 'action.climb-out' })
  })
  it('a wizard opens one under a fighter who comes closer', () => {
    const g = arena({ hero: { is: 'fighter:5', at: [5, 10] }, foe: { is: 'wizard:7', at: [14, 10], side: 'monsters', like: { traits: ['trait.caster'], values: { temperature: 0 } } } })
    g.board.edit((w) => {
      const book = w.creature(g.ids['foe']!).spellbooks['class.wizard']!
      book.known.push('action.create-pit')
      for (const p of book.prepared) p.used = true
      Object.assign(book.prepared.find((p) => p.level === 2)!, { spell: 'action.create-pit', used: false })
    })
    const { intention } = g.turnOf('foe').ask('foe')
    expect(intention).toMatchObject({ what: { key: 'action.create-pit' } })
    expect(intention!.because.map((r) => r.why)).toContain('ground')
  })
})
