// Who is not their own master: what they do is up to what has taken hold of them.
import { describe, expect, it } from 'vitest'
import { arena, content, type Fighter } from './help.ts'

const orc = (at: [number, number], more: Partial<Fighter> = {}): Fighter => ({ is: 'creature.orc', at, ...more })
type Arena = ReturnType<typeof arena>
const put = (g: Arena, who: string, feature: string, by = who) => { g.board.edit((w) => { w.applyFeature(g.ids[who]!, `feature.${feature}`, { source: g.ids[by]! }) }); g.plan() }
const far = (g: Arena, a: string, b: string) => { const at = g.state.encounter!.positions; return Math.max(Math.abs(at[g.ids[a]!]!.x - at[g.ids[b]!]!.x), Math.abs(at[g.ids[a]!]!.y - at[g.ids[b]!]!.y)) }

describe('fear', () => {
  it('runs from what it is afraid of, and backs out of a fight first', () => {
    const g = arena({ hero: { is: 'fighter:3', at: [10, 10] }, o: orc([11, 10], { like: { values: { flees: false } } }) })
    put(g, 'o', 'frightened', 'hero')
    expect(g.minds.by[g.ids['o']!]!.intention?.what).toMatchObject({ key: 'flee', label: 'Runs away' })
    g.turnOf('o')
    expect(g.next().thought.command.type).toBe('withdraw')
    expect(far(g, 'o', 'hero')).toBeGreaterThanOrEqual(8)
  })
  it('never leaves the fight by itself, however near the edge is', () => {
    const g = arena({ hero: { is: 'fighter:3', at: [5, 5] }, o: orc([1, 5]) })
    put(g, 'o', 'panicked', 'hero')
    g.turnOf('o')
    for (let i = 0; i < 4 && g.ask('o').command.type !== 'end-turn'; i++) expect(g.next().thought.command.type).not.toBe('escape')
    expect(g.state.encounter!.positions[g.ids['o']!]).toBeDefined()
  })
  const corner = { width: 3, height: 3, walls: ['2,0', '2,1', '2,2', '0,2', '1,2'], obstacles: [], difficult: [] }
  it('without a way out the frightened fight and the panicked cover their heads', () => {
    const act = (feature: string) => {
      const g = arena({ hero: { is: 'fighter:3', at: [1, 1] }, o: orc([0, 0]) }, { map: corner })
      put(g, 'o', feature, 'hero')
      return g.turnOf('o').ask('o')
    }
    expect(act('frightened').intention?.what.key).toMatch(/^strike/)
    expect(act('panicked').command.type).toBe('total-defense')
  })
  it('one square is all the way there is: a 5-foot step, and then it does not turn around to fight', () => {
    // A corridor of three squares, and the hero reaches into two of them.
    const g = arena({ hero: { is: 'fighter:3', at: [0, 0] }, o: orc([1, 0], { like: { values: { flees: false } } }) }, { map: { width: 3, height: 1, walls: [], obstacles: [], difficult: [] } })
    put(g, 'o', 'frightened', 'hero')
    g.turnOf('o')
    expect(g.next().thought.command).toMatchObject({ type: 'move', path: [{ x: 2, y: 0 }] })
    expect(g.state.encounter!.turns[g.ids['o']!]).toMatchObject({ stepped: true, move: 1 })
    expect(g.ask('o').command.type).toBe('end-turn')
  })
  it('whoever runs gives no orders', () => {
    const g = arena({ a: { is: 'fighter:3', at: [3, 10] }, b: { is: 'wizard:3', at: [3, 12] }, chief: orc([10, 10], { group: 'gang', leads: true }), o: orc([10, 12], { group: 'gang' }) })
    expect(g.said.filter((s) => s.what === 'target').map((s) => s.who)).toContain(g.ids['chief'])
    g.said.length = 0
    put(g, 'chief', 'frightened', 'a')
    expect(g.said.filter((s) => s.what === 'target').map((s) => s.who)).not.toContain(g.ids['chief'])
  })
  it('a hero is steered the same way', () => {
    const g = arena({ hero: { is: 'fighter:3', at: [10, 10] }, o: orc([11, 10]) })
    put(g, 'hero', 'frightened', 'o')
    g.turnOf('hero')
    expect(g.ask('hero').command.type).toBe('withdraw')
  })
})

describe('called', () => {
  it('comes to whoever has called, and no further', () => {
    const g = arena({ cleric: { is: 'cleric:3', at: [10, 10] }, o: orc([15, 10]) })
    put(g, 'o', 'called', 'cleric')
    g.turnOf('o')
    g.next()
    expect(far(g, 'o', 'cleric')).toBe(1)
    expect(g.ask('o').command.type).toBe('end-turn')
  })
})

describe('charm', () => {
  it('the charmed one stands aside, and says whose friend it is', () => {
    const g = arena({ wizard: { is: 'wizard:3', at: [10, 10] }, o: orc([12, 10]), other: orc([14, 10]) })
    put(g, 'o', 'charmed', 'wizard')
    expect(g.minds.by[g.ids['o']!]!.intention).toMatchObject({ what: { label: 'Stands aside' }, because: [{ why: 'charmed', about: g.ids['wizard'] }] })
    expect(g.turnOf('o').ask('o').command.type).toBe('end-turn')
  })
  it('its new friends go for somebody else', () => {
    const g = arena({ wizard: { is: 'wizard:3', at: [6, 10] }, ally: { is: 'fighter:3', at: [10, 10] }, o: orc([11, 10]), other: orc([10, 12]) })
    put(g, 'o', 'charmed', 'wizard')
    for (const { label } of g.turnOf('ally').ask('ally').considered) expect(label).not.toMatch(/→ o$/)
    expect(g.minds.by[g.ids['ally']!]!.intention?.what.target).not.toBe(g.ids['o'])
  })
})

describe('domination', () => {
  it('whoever serves goes for their own people, and those strike back', () => {
    const g = arena({ wizard: { is: 'wizard:5', at: [4, 10] }, o: orc([11, 10], { group: 'gang' }), chief: orc([12, 10], { group: 'gang', leads: true }) })
    put(g, 'o', 'dominated', 'wizard')
    expect(g.minds.by[g.ids['o']!]!.intention?.what.target).toBe(g.ids['chief'])
    const target = (who: string) => g.turnOf(who).ask(who).intention?.what.target
    expect(target('o')).toBe(g.ids['chief'])
    expect(target('chief')).toBe(g.ids['o'])
  })
  it('a hero who serves an enemy turns on the party', () => {
    const g = arena({ brana: { is: 'fighter:3', at: [10, 10] }, iselin: { is: 'wizard:3', at: [11, 10] }, o: orc([20, 10]) })
    put(g, 'brana', 'dominated', 'o')
    expect(g.turnOf('brana').ask('brana').intention?.what.target).toBe(g.ids['iselin'])
  })
})

describe('rage', () => {
  it('strikes at whoever is closest, friend or enemy', () => {
    const g = arena({ hero: { is: 'fighter:3', at: [14, 10] }, o: orc([10, 10]), other: orc([11, 10]) })
    put(g, 'o', 'berserk')
    expect(g.turnOf('o').ask('o').intention?.what.target).toBe(g.ids['other'])
  })
  it('goes for whoever has caused it', () => {
    const g = arena({ hero: { is: 'fighter:3', at: [14, 10] }, o: orc([10, 10]), other: orc([11, 10]) })
    put(g, 'o', 'lashing-out', 'hero')
    expect(g.turnOf('o').ask('o').intention?.what.target).toBe(g.ids['hero'])
  })
  it('listens to no script', () => {
    const g = arena({ hero: { is: 'fighter:3', at: [14, 10] }, o: orc([10, 10]), other: orc([11, 10]) }, { more: { orders: (_, id) => ({ command: { type: 'end-turn', actor: id } }) } })
    expect(g.turnOf('o').ask('o').command.type).toBe('end-turn')
    put(g, 'o', 'berserk')
    expect(g.turnOf('o').ask('o').command.type).not.toBe('end-turn')
  })
})

it('somebody who can hold a mind does so', () => {
  expect(content.action('action.dominate-person').save!.wary ?? 0).toBe(0)
  expect(content.action('action.charm-person').save!.wary).toBe(5)
})
