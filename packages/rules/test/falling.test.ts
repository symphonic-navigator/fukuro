// What the rules do with a party that cannot die: they fall, and lie there until somebody helps them or the fight is over.
import { describe, expect, it } from 'vitest'
import { loadGame, saveGame, setFoesDie } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const content = contentOf(pack('falling', [...definitions, { id: 'feature.stubborn', name: 'Stubborn', kind: 'monster-ability', rules: [{ rule: 'fights-below-zero', set: true }] }], handlers))
const fight = (partyCanDie = false) => {
  const t = new Table(content)
  const mira = t.hero(soldier('Mira'))
  const brute = t.monster('creature.brute')
  t.edit((w) => { w.state.party = [{ creature: mira, as: 'active' }] })
  t.fight({ [mira]: [2, 2], [brute]: [3, 2] })
  t.edit((w) => { w.state.encounter!.partyCanDie = partyCanDie })
  const hit = (target: string, amount: number) => t.edit((w) => w.damage({ target, source: brute, parts: [{ amount, type: 'slashing', label: 'test' }] }))
  const now = (id = mira) => t.look((w) => ({ dead: w.creature(id).dead, up: w.isUp(id), stable: w.creature(id).stable }))
  return { t, mira, brute, hit, now }
}

describe('a party that cannot die', () => {
  it('falls no deeper than where it would have died, and bleeds no more', () => {
    const { t, mira, hit, now } = fight()
    hit(mira, 300)
    expect(now()).toEqual({ dead: false, up: false, stable: true })
    expect(t.events.map((e) => e.type)).toContain('dropped')
    expect(t.events.map((e) => e.type)).not.toContain('died')
    const con = t.look((w) => w.stat(mira, 'score.con').total)
    expect(t.look((w) => w.hp(mira))).toBe(-con)
    hit(mira, 300)
    expect(t.look((w) => w.hp(mira))).toBe(-con)
    expect(t.events.map((e) => e.type)).not.toContain('dropped')
    // A spell can still bring her back in the middle of the fight.
    t.edit((w) => w.heal(mira, con + 5, mira))
    expect([now().up, t.look((w) => w.hp(mira))]).toEqual([true, 5])
  })
  it('bleeds as always as long as it is not that deep', () => {
    const { t, mira, hit, now } = fight()
    hit(mira, t.look((w) => w.hp(mira)) + 3)
    expect(now()).toEqual({ dead: false, up: false, stable: false })
  })
  it('falls too when the last level or the last point of Constitution goes, or a spell simply kills', () => {
    for (const blow of ['level', 'con', 'kill']) {
      const { t, mira, brute, now } = fight()
      t.edit((w) => { if (blow === 'level') w.negativeLevels(mira, 40, brute); else if (blow === 'con') w.abilityDamage(mira, 'con', 40, brute); else w.kill(mira, brute) })
      expect(now(), blow).toMatchObject({ dead: false, up: false })
      expect(t.look((w) => [w.stat(mira, 'level').total >= 1, w.stat(mira, 'score.con').total >= 1]), blow).toEqual([true, true])
      expect(t.edit((w) => w.getUp(mira)), blow).toBe(true)
      expect([now().up, t.look((w) => w.hp(mira)) >= 1], blow).toEqual([true, true])
    }
  })
  it('gets up from Strength 0, and whoever stands does not get up', () => {
    const { t, mira, brute } = fight()
    expect(t.edit((w) => w.getUp(mira))).toBe(false)
    t.edit((w) => w.abilityDamage(mira, 'str', 40, brute))
    expect(t.has(mira, 'feature.collapsed')).toBe(true)
    expect(t.edit((w) => w.getUp(mira))).toBe(true)
    expect([t.has(mira, 'feature.collapsed'), t.look((w) => w.stat(mira, 'score.str').total)]).toEqual([false, 1])
  })
  it('its enemies die, and by the rulebook so does the party', () => {
    const one = fight()
    one.hit(one.brute, 300)
    expect(one.now(one.brute).dead).toBe(true)
    const other = fight(true)
    other.hit(other.mira, 300)
    expect(other.now().dead).toBe(true)
  })
  it('an older save in the middle of a fight goes on by the rulebook', () => {
    const { t } = fight()
    const file = JSON.parse(saveGame(t.state)) as { state: { encounter: Record<string, unknown> } }
    delete file.state.encounter['partyCanDie']
    const loaded = loadGame(JSON.stringify(file), content)
    expect(loaded.ok && loaded.state.encounter!.partyCanDie).toBe(true)
  })
})

describe('a game where enemies are dead at once', () => {
  const at = (id: 'mira' | 'brute', left: number, more: string[] = [], foesDie = true) => {
    const f = fight(true)
    f.t.edit((w) => {
      for (const feature of more) w.applyFeature(f[id], feature, { source: f[id] })
      setFoesDie(w, foesDie ? 'heroes' : null)
    })
    f.hit(f[id], f.t.look((w) => w.hp(f[id])) - left)
    return { ...f, now: () => f.now(f[id]) }
  }
  it('they die with their last hit point, and the fight is won', () => {
    for (const left of [0, -1]) {
      const { t, now } = at('brute', left)
      expect(now(), String(left)).toMatchObject({ dead: true, up: false })
      expect(t.events.map((e) => e.type)).toContain('died')
    }
    expect(at('brute', 1).now()).toMatchObject({ dead: false, up: true })
  })
  it('the party goes by the rulebook, and so do enemies without the switch', () => {
    expect(at('mira', -1).now()).toMatchObject({ dead: false, up: false })
    expect(at('brute', -1, [], false).now()).toMatchObject({ dead: false, up: false })
  })
  it('friends of the party who are not in it are no enemies', () => {
    const { t, brute, hit, now } = fight(true)
    t.edit((w) => { w.creature(brute).side = 'village'; setFoesDie(w, 'heroes'); w.state.encounter!.enmity = [{ sides: ['heroes', 'village'], level: 0 }] })
    hit(brute, t.look((w) => w.hp(brute)) + 1)
    expect(now(brute)).toMatchObject({ dead: false, up: false })
  })
  it('whoever fights on below zero still does', () => {
    expect(at('brute', -1, ['feature.stubborn']).now()).toMatchObject({ dead: false, up: true })
  })
})
