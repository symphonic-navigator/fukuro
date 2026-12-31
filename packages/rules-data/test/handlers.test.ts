// The shared handlers that no content of our own uses yet, each on a small made-up feature.
import { describe, expect, it } from 'vitest'
import { buildContent, changeMap, CORE, fullAttack, space, spellbooks } from '@fukuro/rules'
import { pack, Table } from '@fukuro/rules/testing'
import { rulesPack } from '../src/index.ts'
import { hero, loadDefinitions } from '../src/node.ts'

const feature = (id: string, more: object) => ({ id: `feature.${id}`, name: id, kind: 'spell-effect', ...more })
const content = buildContent([CORE, rulesPack(loadDefinitions()), pack('samples', [
  feature('fury', { modifiers: [{ stat: 'attack', value: 2 }], on: { 'feature.ending': { handler: 'then-apply', params: { feature: 'feature.weary', duration: { rounds: 2 } } } } }),
  feature('weary', { modifiers: [{ stat: 'attack', value: -2 }] }),
  feature('hum', { kind: 'stance', tags: ['tune'] }),
  feature('singer', { resources: { tune: { max: 2, per: 'rest' } }, on: { 'turn.started': { handler: 'upkeep', params: { tag: 'tune', uses: 'tune' } } } }),
  feature('ward-a', { tags: ['ward'], on: { 'feature.applying': { as: 'target', handler: 'limit-tag', params: { tag: 'ward' } } } }),
  feature('ward-b', { tags: ['ward'] }),
  feature('steady-eye', { on: { 'roll.before': { handler: 'set-roll', params: { purpose: 'attack', to: 12 } } } }),
  feature('second-try', { resources: { tries: { max: 1, per: 'rest' } }, reactions: ['reaction.second-try'] }),
  { id: 'reaction.second-try', name: 'Second try', cue: 'You roll badly', on: 'roll.after', cost: 'free', uses: 'tries', handler: 'reroll', params: { purpose: 'attack' } },
  feature('gift', { on: { 'spellbooks.assembling': { handler: 'book-spells', params: { spells: { 'action.cure-everything': 1, 'action.much-later': 9 } } } } }),
  feature('haunted', { on: { 'rest.before': { handler: 'change-night', params: { heals: 0.5, keeps: ['feature.injured'], ends: ['feature.haunted'], spells: false } } } }),
  feature('mark', { stacking: 'stack' }),
  feature('stamper', { on: {
    'turn.started': [{ handler: 'apply-to-bearer', params: { feature: 'feature.mark', max: 2 } }, { handler: 'pour-around', params: { ground: 'ground.mark', feet: 30, dc: '10 + level' } }],
    'creature.dropped': { handler: 'take-back-ground', params: { ground: 'ground.mark' } },
  } }),
  { id: 'ground.mark', name: 'Mark', state: { dc: 5 } },
  feature('sweeper', { resources: { sweep: { max: 1, per: 'rest' } }, actions: ['action.sweep', 'action.shoo'] }),
  { id: 'action.sweep', name: 'Sweep', cost: 'swift', target: { kind: 'creature', who: 'enemies', range: 'touch' }, uses: 'sweep', save: { type: 'ref', dc: '10 + floor(level / 2) + mod.dex', effect: 'negates' }, handler: 'push' },
  { id: 'action.shoo', name: 'Shoo', target: { kind: 'creature', who: 'enemies', range: 'touch' }, handler: 'push', params: { feet: 10 } },
  feature('tail', { attacks: [{ name: 'Tail', damage: '1d4', types: ['bludgeoning'], secondary: true }] }),
  feature('pushy', { resources: { shove: { max: 1, per: 'round' } }, on: {
    'damage.dealt': { as: 'source', handler: 'follow-up-push', params: { uses: 'shove' }, when: { tag: 'natural' } },
    'attacks.finished': { handler: 'follow-up-push', params: { uses: 'shove' } },
  } }),
  { id: 'action.cure-everything', name: 'Cure everything', target: { kind: 'self' }, spell: { lists: {}, school: 'universal' } },
  { id: 'action.much-later', name: 'Much later', target: { kind: 'self' }, spell: { lists: {}, school: 'universal' } },
])])

const setup = (kind: string, ...features: string[]) => {
  const t = new Table(content)
  const a = t.hero(hero(kind, 1))
  const orc = t.monster('creature.orc')
  t.fight({ [a]: [2, 2], [orc]: [3, 2] })
  t.edit((w) => features.forEach((f) => w.applyFeature(a, `feature.${f}`, { source: a })))
  t.turnOf(a)
  return { t, a, orc, attack: (...answers: string[]) => { t.do({ type: 'attack', actor: a, target: orc }, ...answers); return t.happened('attack')[0]!.natural } }
}

describe('shared handlers', () => {
  it('pour-around, apply-to-bearer, take-back-ground: signs under every enemy in reach, a count that ends, and all of it gone with whoever made it', () => {
    const { t, a, orc } = setup('fighter', 'stamper')
    const far = t.monster('creature.orc')
    t.edit((w) => { w.state.encounter!.positions[orc] = { x: 6, y: 6, layer: 0 }; w.state.encounter!.positions[far] = { x: 15, y: 6, layer: 0 } })
    const marks = () => t.look((w) => w.actives(a).filter((it) => it.feature.id === 'feature.mark').length)
    const squares = () => t.look((w) => ['6,6', '5,5', '7,7', '4,6', '2,2', '15,6'].filter((at) => w.ground.at(at).length > 0))
    t.edit((w) => w.emit('turn.started', { who: a }))
    expect([marks(), squares()]).toEqual([1, ['6,6', '5,5', '7,7']])
    expect(Object.values(t.state.instances).find((it) => it.feature === 'ground.mark')!.state).toMatchObject({ dc: 11 })
    for (let i = 0; i < 3; i++) t.edit((w) => w.emit('turn.started', { who: a }))
    expect(marks()).toBe(2)
    t.edit((w) => w.kill(a, orc))
    expect(squares()).toEqual([])
  })
  it('then-apply: one feature follows another', () => {
    const { t, a } = setup('fighter', 'fury')
    t.edit((w) => w.removeFeature(a, 'feature.fury', 'over'))
    expect([t.has(a, 'feature.fury'), t.has(a, 'feature.weary')]).toEqual([false, true])
  })
  it('upkeep: a stance costs a use every round', () => {
    const { t, a, orc } = setup('fighter', 'singer', 'hum')
    const seen: boolean[] = []
    for (let i = 0; i < 3; i++) {
      t.edit((w) => { w.creature(orc).damage = 0 })
      t.turnOf(orc).do({ type: 'end-turn', actor: orc })
      seen.push(t.has(a, 'feature.hum'))
    }
    expect(seen).toEqual([true, true, false])
  })
  it('limit-tag: the first of a kind keeps the others out', () => {
    const { t, a } = setup('fighter', 'ward-a', 'ward-b')
    expect([t.has(a, 'feature.ward-a'), t.has(a, 'feature.ward-b')]).toEqual([true, false])
  })
  it('set-roll: the die obeys', () => {
    const { t, attack } = setup('fighter', 'steady-eye')
    t.dice(1, 1, 1)
    expect(attack()).toBe(12)
  })
  describe('push', () => {
    const push = (action: string, die: number, prepare: (it: ReturnType<typeof setup>) => void = () => {}) => {
      const it = setup('rogue', 'sweeper')
      prepare(it)
      it.t.dice(die, 3, 3)
      it.t.do({ type: 'use', actor: it.a, action, targets: [it.orc] })
      return { ...it, where: () => { const { x, y } = it.t.state.encounter!.positions[it.orc]!; return [x, y] } }
    }
    it('sends whoever fails the save one square straight back, as a swift action', () => {
      const { t, a, where } = push('action.sweep', 2)
      expect(where()).toEqual([4, 2])
      // Level 1 and the Dexterity of the one who pushes.
      expect(t.happened('save')).toMatchObject([{ save: 'ref', dc: 10 + t.look((w) => w.mod(a, 'dex')) }])
      expect(t.refused({ type: 'use', actor: a, action: 'action.sweep', targets: [t.happened('save')[0]!.saver] })).toBeTruthy()
    })
    it('and nobody who makes it', () => expect(push('action.sweep', 20).where()).toEqual([3, 2]))
    it('without a save everybody goes, and as far as `feet` says', () => expect(push('action.shoo', 2).where()).toEqual([5, 2]))
    it('is refused where somebody has a wall behind them', () => {
      const { t, a, orc } = setup('rogue', 'sweeper')
      t.edit((w) => changeMap(w, { ...space.map(w), walls: ['4,2'] }))
      expect(t.refused({ type: 'use', actor: a, action: 'action.sweep', targets: [orc] })).toMatch(/cannot go back any further/)
    })
    it('into fire they burn', () => {
      const { t } = push('action.sweep', 2, ({ t, a }) => t.edit((w) => w.ground.pour('ground.fire', ['4,2'], { source: a, state: { casterLevel: 1, dc: 12, spellLevel: 1 } })))
      expect(t.happened('damage').length).toBeGreaterThan(0)
    })
  })
  it('reroll: asks after a low roll, once per use', () => {
    const { t, a, attack } = setup('fighter', 'second-try')
    t.dice(3, 17, 1, 1)
    expect(attack('yes')).toBe(17)
    t.turnOf(a).dice(3)
    expect(attack()).toBe(3)
  })
  it('book-spells: more spells, as soon as there are slots', () => {
    const { t, a } = setup('wizard', 'gift')
    expect(t.look((w) => spellbooks(w, a)[0]!.extra.map((e) => e.spell))).toEqual(['action.cure-everything'])
  })
  it('change-night: a haunted sleep heals half, and only once', () => {
    const t = new Table(content)
    const a = t.hero(hero('cleric', 3))
    t.edit((w) => { w.creature(a).damage = 9; for (const f of ['feature.haunted', 'feature.injured']) w.applyFeature(a, f, { source: a }) })
    t.do({ type: 'rest', creatures: [a] })
    expect([t.state.creatures[a]!.damage, t.has(a, 'feature.injured'), t.has(a, 'feature.haunted')]).toEqual([5, true, false])
    t.do({ type: 'rest', creatures: [a] })
    expect([t.state.creatures[a]!.damage, t.has(a, 'feature.injured')]).toEqual([0, false])
  })
  it('with Multiattack the second kind of attack has -2 instead of -5', () => {
    const t = new Table(content)
    const id = t.monster('creature.wolf')
    t.edit((w) => { w.applyFeature(id, 'feature.tail', { source: id }) })
    const all = () => t.look((w) => fullAttack(w, id)).map((it) => [it.label, it.penalty, it.because?.[0]?.value])
    expect(all()).toEqual([['bite', 0, undefined], ['tail', -5, -5]])
    t.edit((w) => { w.applyFeature(id, 'feature.multiattack', { source: id }) })
    expect(all()).toEqual([['bite', 0, undefined], ['tail', -2, -2]])
  })
  describe('a push after a bite', () => {
    const wolf = (...more: string[]) => {
      const t = new Table(content)
      const [id, foe] = [t.monster('creature.dog'), t.monster('creature.orc', { side: 'heroes' })]
      t.edit((w) => { for (const it of ['pushy', ...more]) w.applyFeature(id, `feature.${it}`, { source: id }) })
      t.fight({ [id]: [3, 3], [foe]: [4, 3] }).turnOf(id)
      return { t, id, foe, x: () => t.state.encounter!.positions[foe]!.x }
    }
    it('follows a hit, with the roll of a bull rush and without provoking', () => {
      const { t, id, foe, x } = wolf()
      t.dice(19, 1, 20).do({ type: 'attack', actor: id, target: foe })
      expect(t.happened('check')).toMatchObject([{ check: 'bull-rush', success: true }])
      expect(x()).toBeGreaterThan(4)
      expect(t.happened('attack')).toHaveLength(1)
    })
    it('waits for the last blow, comes also if that one misses, and once a round', () => {
      const { t, id, foe, x } = wolf('tail')
      t.dice(19, 1, 1).do({ type: 'full-attack', actor: id, target: foe })
      expect([t.happened('check'), x()]).toEqual([[], 4])
      t.dice(2, 20).do({ type: 'full-attack', actor: id, target: foe })
      expect(t.happened('check')).toHaveLength(1)
      expect(x()).toBeGreaterThan(4)
      expect(t.look((w) => w.usesLeft(id, 'shove'))).toBe(0)
    })
  })
})
