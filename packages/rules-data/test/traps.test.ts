// Traps by the rulebook. Arrow: +15, 1d8+1, triple on a critical hit. Pit: 20 feet, 2d6, Reflex 20 avoids. Axe: +10 on everybody in a line.
// Burning hands: 2d4 fire, Reflex 11 for half, magic, 26 to find and to disarm. Trapfinding: half the level of a rogue, at least 1.
import { describe, expect, it } from 'vitest'
import { disarmOdds, disarmProblem, harmOf, layTrap, notice, search, setTrap, setTries, type AnyCommand } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
const at = (x: number, y: number) => ({ x, y, layer: 0 })
const row = (y: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `${from + i},${y}`)
function setup(trap = 'arrow', squares = ['6,5'], more: object = {}) {
  const t = new Table(content)
  const [vex, bram, orc] = [t.hero(hero('rogue', 5)), t.hero(hero('fighter', 5)), t.monster('creature.orc')] as [string, string, string]
  t.fight({ [bram]: [2, 5], [vex]: [2, 8], [orc]: [18, 18] }).turnOf(bram)
  t.edit((w) => layTrap(w, { id: 'it', trap: `trap.${trap}`, squares, side: 'heroes', ...more }))
  const find = () => { t.edit((w) => { w.state.secrets['it']!.found = vex }) }
  const walk = (who: string, ...path: [number, number][]) => t.do({ type: 'move', actor: who, path: path.map(([x, y]) => at(x, y)) } as AnyCommand)
  const is = () => t.state.zones['it']?.trap?.is
  const lost = (who: string) => t.look((w) => w.creature(who).damage)
  /** So that nobody finds it by chance. */
  const blunt = () => { t.edit((w) => { w.state.secrets['it']!.dc = 99 }) }
  return { t, vex, bram, orc, find, walk, is, lost, blunt }
}

describe('a trap nobody knows of', () => {
  it('goes off under whoever walks onto it, ends their walk, and is seen from then on', () => {
    const { t, bram, walk, is, lost, blunt } = setup()
    blunt()
    t.dice(1, 1, 15, 4)
    walk(bram, [3, 5], [4, 5], [5, 5], [6, 5], [7, 5])
    expect(is()).toBe('sprung')
    expect(lost(bram)).toBe(5)
    expect(t.state.encounter!.positions[bram]).toMatchObject({ x: 6, y: 5 })
    expect(t.state.secrets['it']!.found).toBe(bram)
    expect(t.happened('found')).toEqual([])
    expect(t.happened('trap')).toMatchObject([{ who: bram, change: 'sprung', name: 'Arrow Trap' }])
  })
  it('gives nothing away to those who do not know it, and is known to the others', () => {
    const { t, bram, orc, find } = setup()
    expect(harmOf(t.state, content, 'it', bram)).toBeNull()
    expect(harmOf(t.state, content, 'it', orc)).not.toBeNull()
    find()
    expect(harmOf(t.state, content, 'it', bram)).not.toBeNull()
  })
  it('is found in passing, and whoever was about to walk onto it stops', () => {
    const { t, bram, walk, is } = setup()
    t.dice(20)
    walk(bram, [3, 5], [4, 5], [5, 5], [6, 5], [7, 5])
    expect(is()).toBe('armed')
    expect(t.state.encounter!.positions[bram]).toMatchObject({ x: 3, y: 5 })
  })
  it('does not stop anybody whose way leads past it', () => {
    const { t, bram, walk } = setup()
    t.dice(20)
    walk(bram, [3, 6], [4, 6], [5, 6], [6, 6])
    expect(t.state.secrets['it']!.found).toBe(bram)
    expect(t.state.encounter!.positions[bram]).toMatchObject({ x: 6, y: 6 })
  })
  it('counts for whoever is pushed onto it, enemies too', () => {
    const { t, orc, is } = setup()
    t.edit((w) => { w.state.encounter!.positions[orc] = at(5, 5); w.touch() })
    t.do({ type: 'end-turn', actor: t.state.encounter!.order[0]!.creature })
    t.turnOf(orc)
    t.dice(2)
    t.do({ type: 'move', actor: orc, path: [at(6, 5)] } as AnyCommand)
    expect(is()).toBe('sprung')
  })
  it('lets those pass who fly', () => {
    const { t, bram, walk, is, blunt } = setup('pit', ['6,5', '7,5'])
    blunt()
    t.edit((w) => { w.applyFeature(bram, 'feature.flight', { source: bram }) })
    if (!t.look((w) => w.rule(bram, 'flies'))) throw new Error('needs somebody who flies')
    walk(bram, [3, 5], [4, 5], [5, 5], [6, 5], [7, 5])
    expect(is()).toBe('armed')
  })
})

describe('what they do', () => {
  it('an arrow that rolls low misses, and a 20 that is confirmed hits three times as hard', () => {
    const one = setup()
    one.find()
    one.t.dice(2)
    one.walk(one.bram, [3, 5], [4, 5], [5, 5], [6, 5])
    expect(one.lost(one.bram)).toBe(0)
    expect(one.t.happened('trap-attack')).toMatchObject([{ target: one.bram, bonus: 15, total: 17, outcome: 'miss' }])
    const two = setup()
    two.find()
    two.t.dice(20, 19, 2, 3, 4)
    two.walk(two.bram, [3, 5], [4, 5], [5, 5], [6, 5])
    expect(two.t.happened('trap-attack')[0]!.outcome).toBe('critical')
    expect(two.lost(two.bram)).toBe(12)
  })
  it('a pit: Reflex 20, or down for 2d6, and everybody on it goes down', () => {
    const { t, bram, vex, walk, find, lost } = setup('pit', ['6,5', '7,5', '6,6', '7,6'])
    find()
    t.edit((w) => { w.state.encounter!.positions[vex] = at(7, 6); w.touch() })
    t.dice(1, 3, 4, 20)
    walk(bram, [3, 5], [4, 5], [5, 5], [6, 5])
    expect([lost(bram), lost(vex)]).toEqual([7, 0])
    expect([t.has(bram, 'feature.prone'), t.has(vex, 'feature.prone')]).toEqual([true, false])
  })
  it('an axe swings along the whole line, not only where it was set off', () => {
    const { t, bram, vex, walk, find, lost } = setup('swinging-axe', ['6,5'], { area: row(5, 6, 7) })
    find()
    t.edit((w) => { w.state.encounter!.positions[vex] = at(7, 5); w.touch() })
    t.dice(19, 1, 19, 2)
    walk(bram, [3, 5], [4, 5], [5, 5], [6, 5])
    expect([lost(bram), lost(vex)]).toEqual([2, 3])
  })
  it('works out the chance and the damage from the armor of whoever asks', () => {
    const { t, bram, find } = setup()
    find()
    const ac = t.stat(bram, 'ac')
    const harm = harmOf(t.state, content, 'it', bram)!
    expect(harm.chance).toBeCloseTo(Math.min(19, 21 - (ac - 15)) / 20)
    expect(harm.types).toEqual(['piercing'])
    expect(harm.damage).toBeGreaterThan(3)
  })
})

describe('disarming', () => {
  const deed = (actor: string): AnyCommand => ({ type: 'disarm-trap', actor, trap: 'it' })
  const beside = (s: ReturnType<typeof setup>, who: string) => { s.t.edit((w) => { w.state.encounter!.positions[who] = at(5, 5); w.state.encounter!.positions[s.bram] = who === s.bram ? at(5, 5) : at(2, 5); w.touch() }); s.t.turnOf(who) }
  it('makes it harmless for good', () => {
    const s = setup()
    s.find()
    beside(s, s.vex)
    s.t.dice(20)
    s.t.do(deed(s.vex))
    expect(s.is()).toBe('disarmed')
    expect(harmOf(s.t.state, content, 'it', s.vex)).toBeNull()
    s.t.turnOf(s.vex)
    s.walk(s.vex, [6, 5], [7, 5])
    expect(s.lost(s.vex)).toBe(0)
  })
  it('can be tried again if it fails by 4, and sets it off if it fails by 5', () => {
    const s = setup()
    s.find()
    beside(s, s.vex)
    const bonus = s.t.stat(s.vex, 'skill.disable-device', { tags: ['trap'] })
    s.t.dice(20 - 4 - bonus)
    s.t.do(deed(s.vex))
    expect(s.is()).toBe('armed')
    s.t.turnOf(s.vex)
    s.t.dice(20 - 5 - bonus, 2)
    s.t.do(deed(s.vex))
    expect(s.is()).toBe('sprung')
    expect(s.t.happened('trap-attack')).toHaveLength(1)
  })
  it('is tried once at each level by everybody, or once and never again, in games that want it so', () => {
    for (const how of ['once-a-level', 'once'] as const) {
      const s = setup()
      s.t.edit((w) => { setTries(w, how) })
      s.find()
      beside(s, s.vex)
      s.t.dice(20 - 4 - s.t.stat(s.vex, 'skill.disable-device', { tags: ['trap'] }))
      s.t.do(deed(s.vex))
      expect(s.is()).toBe('armed')
      s.t.turnOf(s.vex)
      expect(s.t.refused(deed(s.vex))).toContain('has tried it already')
      expect(s.t.look((w) => disarmOdds(w, s.vex, 'it'))).toBeNull()
      // Somebody else has a try of their own.
      s.t.edit((w) => { w.creature(s.bram).skills['disable-device'] = 5; w.touch() })
      expect(s.t.look((w) => disarmProblem(w, s.bram, 'it', { near: true }))).toBeNull()
      s.t.edit((w) => { w.creature(s.vex).progressions[0]!.level++; w.touch() })
      expect(s.t.look((w) => disarmProblem(w, s.vex, 'it')) === null).toBe(how === 'once-a-level')
      // The rule is taken back: so is what it forbade.
      s.t.edit((w) => { setTries(w, null) })
      expect(s.t.look((w) => disarmProblem(w, s.vex, 'it'))).toBeNull()
    }
  })
  it('needs somebody who knows how, who knows of it and stands beside it', () => {
    const s = setup()
    beside(s, s.vex)
    expect(s.t.refused(deed(s.vex))).toContain('no trap')
    s.find()
    s.t.edit((w) => { w.state.encounter!.positions[s.vex] = at(3, 5); w.touch() })
    expect(s.t.refused(deed(s.vex))).toContain('too far away')
    beside(s, s.bram)
    expect(s.t.refused(deed(s.bram))).toMatch(/Disable Device/i)
  })
  it('of magic traps takes trapfinding', () => {
    const s = setup('burning-hands')
    s.find()
    expect(s.t.look((w) => disarmProblem(w, s.vex, 'it', { near: true }))).toBeNull()
    s.t.edit((w) => { w.creature(s.bram).skills['disable-device'] = 5; w.touch() })
    expect(s.t.look((w) => disarmProblem(w, s.bram, 'it', { near: true }))).toContain('magic')
  })
})

describe('time and levers', () => {
  it('some are ready again after a while', () => {
    const s = setup()
    s.find()
    s.t.edit((w) => { const { trap } = w.state.zones['it']!; trap!.is = 'sprung'; trap!.back = 2; w.countDown(1, () => true) })
    expect(s.is()).toBe('sprung')
    s.t.edit((w) => w.countDown(1, () => true))
    expect(s.is()).toBe('armed')
  })
  it('a lever or a script disarms and arms them', () => {
    const s = setup()
    s.t.edit((w) => setTrap(w, 'it', 'disarmed'))
    expect(s.is()).toBe('disarmed')
    s.t.edit((w) => w.traps.set('it', 'armed'))
    expect(s.is()).toBe('armed')
  })
})

describe('a rogue', () => {
  it('finds traps with half their level more, and nothing else', () => {
    const s = setup()
    const seen = s.t.stat(s.vex, 'skill.perception')
    expect(s.t.stat(s.vex, 'skill.perception', { tags: ['trap'] }) - seen).toBe(2)
    s.t.edit((w) => { w.state.encounter!.positions[s.vex] = at(5, 6); w.touch() })
    s.t.dice(20)
    s.t.edit((w) => search(w, s.vex))
    expect(s.t.happened('found')[0]!.check!.bonus).toBe(seen + 2)
    expect(s.t.edit((w) => { w.state.secrets['it']!.found = null; w.state.secrets['it']!.tried = {}; notice(w, s.vex) })).toBeUndefined()
  })
  it('dodges them from the third level on', () => {
    const s = setup()
    expect(s.t.stat(s.vex, 'save.ref', { tags: ['trap'] }) - s.t.stat(s.vex, 'save.ref')).toBe(1)
    expect(s.t.stat(s.vex, 'ac', { tags: ['trap'] }) - s.t.stat(s.vex, 'ac')).toBe(1)
  })
})
