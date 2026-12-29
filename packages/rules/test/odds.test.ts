// The numbers of the rulebook bent for one side: enemies that hit less often, and wounds that are smaller. A difficulty level is made of it.
import { describe, expect, it } from 'vitest'
import { loadGame, saveGame, setOdds, withKarma, type Odds } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const content = contentOf(pack('odds', definitions, handlers))
const duel = (odds: Partial<Odds> | null = null) => {
  const t = new Table(content)
  const mira = t.hero(soldier('Mira'))
  const brute = t.monster('creature.brute')
  t.fight({ [mira]: [2, 2], [brute]: [3, 2] })
  t.edit((w) => setOdds(w, odds && { side: 'heroes', ...odds }))
  const total = (id: string, stat: string) => t.look((w) => w.stat(id, stat).total)
  return { t, mira, brute, total }
}

describe('the odds of a side', () => {
  it('leave everything as it is when nothing is said', () => {
    const [plain, bent] = [duel(), duel({})]
    for (const stat of ['attack', 'ac', 'save.fort', 'save.ref', 'save.will', 'cmb', 'cmd', 'hp']) expect(bent.total(bent.brute, stat)).toBe(plain.total(plain.brute, stat))
    expect(bent.t.state.odds).toBeUndefined()
  })
  it('make every roll of the enemies lower, and say so', () => {
    const [plain, bent] = [duel(), duel({ rolls: -4 })]
    for (const stat of ['attack', 'ac', 'save.fort', 'save.ref', 'save.will', 'cmb', 'cmd']) {
      expect([stat, bent.total(bent.brute, stat)]).toEqual([stat, plain.total(plain.brute, stat) - 4])
      expect([stat, bent.total(bent.mira, stat)]).toEqual([stat, plain.total(plain.mira, stat)])
    }
    expect(bent.t.look((w) => w.stat(bent.brute, 'attack').parts).find((p) => p.label === 'difficulty')?.value).toBe(-4)
  })
  it('change the hit points of the enemies, at least one is left', () => {
    // 2d8 and no constitution: 9, see the fixture.
    const full = duel().total(duel().brute, 'hp')
    const { brute, mira, total } = duel({ toughness: 0.5 })
    expect(total(brute, 'hp')).toBe(Math.floor(full / 2))
    expect(total(mira, 'hp')).toBe(duel().total(mira, 'hp'))
    expect(duel({ toughness: 0.01 }).total(brute, 'hp')).toBe(1)
  })
  it('scale the wounds of the party from wherever they come, but not those of the enemies', () => {
    const { t, mira, brute } = duel({ damage: 0.2 })
    const hurt = (target: string, amount: number) => { t.edit((w) => w.damage({ target, source: brute, parts: [{ amount, type: 'fire', label: 'test' }] })); return t.events.find((e) => e.type === 'damage')! }
    expect(hurt(mira, 10)).toMatchObject({ amount: 2, eased: { from: 10, to: 2 } })
    // A blow that hurts at all always hurts a little.
    expect(hurt(mira, 1)).toMatchObject({ amount: 1 })
    expect(hurt(mira, 1)).not.toHaveProperty('eased')
    expect(hurt(brute, 5)).toMatchObject({ amount: 5 })
  })
  it('can make them worse', () => {
    const { t, mira, brute } = duel({ damage: 1.5 })
    t.edit((w) => w.damage({ target: mira, source: brute, parts: [{ amount: 5, type: 'fire', label: 'test' }] }))
    expect(t.events.find((e) => e.type === 'damage')).toMatchObject({ amount: 7, eased: { from: 5, to: 7 } })
  })

  const struck = (odds: Partial<Odds>, by: 'brute' | 'mira') => {
    const { t, mira, brute } = duel(odds)
    const [actor, target] = by === 'brute' ? [brute, mira] : [mira, brute]
    t.edit((w) => { w.creature(target).damage = -50 })
    t.turnOf(actor).dice(...(odds.criticals === 'none' && by === 'brute' ? [20, 4] : [20, 20, 4, 2])).do({ type: 'attack', actor, target })
    return { attack: t.happened('attack')[0]!, damage: t.happened('damage')[0]! }
  }
  it('take critical hits away from whoever strikes the party', () => {
    expect(struck({}, 'brute').attack.outcome).toBe('critical')
    const none = struck({ criticals: 'none' }, 'brute')
    expect(none.attack).toMatchObject({ outcome: 'hit', confirm: null })
    expect(none.attack.faces).not.toContain('critical')
    expect(struck({ criticals: 'none' }, 'mira').attack.outcome).toBe('critical')
  })
  it('halve what a critical hit adds', () => {
    const [full, half] = [struck({}, 'brute').damage, struck({ criticals: 'half' }, 'brute').damage]
    // Twice the damage becomes one and a half times.
    expect(half.eased).toEqual({ from: full.amount, to: Math.floor(full.amount * 0.75) })
    expect(struck({ criticals: 'half' }, 'mira').damage).not.toHaveProperty('eased')
  })

  it('change in the middle of a fight, and nobody falls from that', () => {
    const { t, brute, total } = duel()
    const hp = () => t.look((w) => w.hp(brute))
    t.edit((w) => w.damage({ target: brute, source: brute, parts: [{ amount: total(brute, 'hp') - 1, type: 'fire', label: 'test' }] }))
    expect(hp()).toBe(1)
    t.edit((w) => setOdds(w, { side: 'heroes', toughness: 0.5 }))
    expect(hp()).toBeGreaterThanOrEqual(1)
    t.edit((w) => setOdds(w, null))
    expect([hp() >= 1, t.state.odds]).toEqual([true, undefined])
  })
  it('keep the share of hit points somebody has left', () => {
    const { t, brute, total } = duel()
    const full = total(brute, 'hp')
    t.edit((w) => { w.creature(brute).damage = Math.floor(full / 2) })
    t.edit((w) => setOdds(w, { side: 'heroes', toughness: 2 }))
    expect(t.look((w) => w.hp(brute))).toBe(full * 2 - Math.round((Math.floor(full / 2) * full * 2) / full))
  })
  it('are saved with the game', () => {
    const { t } = duel({ rolls: -2, criticals: 'half' })
    const loaded = loadGame(saveGame(t.state), content)
    expect('state' in loaded ? loaded.state.odds : loaded).toEqual({ side: 'heroes', rolls: -2, criticals: 'half' })
  })
})

describe('kinder dice', () => {
  it('can be switched on and off in the middle of a game, and roll on from where they were', () => {
    const { t } = duel()
    const seeded = { ...t.state, dice: { kind: 'seeded' as const, s: [1, 2, 3, 4] } }
    const kind = withKarma(seeded, true)
    expect(kind.dice).toEqual({ kind: 'karmic', s: [1, 2, 3, 4], recent: [] })
    expect(withKarma(kind, true)).toBe(kind)
    expect(withKarma(kind, false).dice).toEqual(seeded.dice)
  })
})
