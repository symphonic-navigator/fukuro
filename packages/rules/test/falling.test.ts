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

describe('somebody who has had enough instead of falling', () => {
  const sulky = contentOf(pack('sulky', [...definitions, { id: 'feature.huff', name: 'In a Huff', kind: 'condition', tags: ['out-of-it'], rules: [{ rule: 'can-act', set: false }, { rule: 'threatens', set: false }] },
    { id: 'feature.easily-offended', name: 'Easily Offended', kind: 'monster-ability', rules: [{ rule: 'gives-up', set: 'feature.huff' }] }], handlers))
  const start = () => {
    const t = new Table(sulky)
    const mira = t.hero(soldier('Mira'))
    const pip = t.hero(soldier('Pip'))
    const brute = t.monster('creature.brute')
    // By the rulebook, so that nothing but this rule keeps Pip alive.
    t.edit((w) => { w.applyFeature(pip, 'feature.easily-offended', { source: pip }) })
    t.fight({ [mira]: [2, 2], [pip]: [2, 3], [brute]: [3, 2] })
    const hit = (amount: number) => t.edit((w) => w.damage({ target: pip, source: brute, parts: [{ amount, type: 'slashing', label: 'test' }] }))
    const now = () => t.look((w) => ({ dead: w.creature(pip).dead, up: w.isUp(pip), gaveUp: w.gaveUp(pip), hp: w.hp(pip) }))
    return { t, mira, pip, brute, hit, now }
  }
  it('neither dies nor lies there bleeding, and nobody hurts it any more', () => {
    for (const blow of [0, 5, 300]) {
      const { t, pip, hit, now } = start()
      hit(t.look((w) => w.hp(pip)) + blow)
      expect(now(), String(blow)).toEqual({ dead: false, up: false, gaveUp: true, hp: 0 })
      expect(t.has(pip, 'feature.dying') || t.has(pip, 'feature.disabled')).toBe(false)
      expect(hit(300)).toBe(0)
      expect(now().hp).toBe(0)
      expect(t.events.map((e) => e.type)).not.toContain('died')
    }
  })
  it('nor does a spell or a lost level kill it', () => {
    for (const blow of ['level', 'con', 'kill']) {
      const { t, pip, brute, now } = start()
      t.edit((w) => { if (blow === 'level') w.negativeLevels(pip, 40, brute); else if (blow === 'con') w.abilityDamage(pip, 'con', 40, brute); else w.kill(pip, brute) })
      expect(now(), blow).toMatchObject({ dead: false, up: false, gaveUp: true })
    }
  })
  it('any healing wins it over again, and it can have enough a second time', () => {
    const { t, pip, hit, now } = start()
    hit(300)
    t.edit((w) => w.heal(pip, 3, pip))
    expect(now()).toEqual({ dead: false, up: true, gaveUp: false, hp: 3 })
    hit(3)
    expect(now()).toMatchObject({ up: false, gaveUp: true })
    expect(t.edit((w) => w.getUp(pip))).toBe(true)
    expect(now()).toEqual({ dead: false, up: true, gaveUp: false, hp: 1 })
  })
  it('the last one who has had enough does not hold the fight open', () => {
    const { t, mira, brute, hit } = start()
    hit(300)
    t.edit((w) => { w.kill(mira, brute) })
    expect(t.look((w) => w.present().filter((id) => w.isUp(id)))).toEqual([brute])
  })
})

describe('somebody who is down to a single action in the middle of the turn', () => {
  const more = contentOf(pack('short', [...definitions, { id: 'feature.slow', name: 'Slow', kind: 'condition', rules: [{ rule: 'single-action', set: true }] },
    { id: 'feature.sick', name: 'Sick', kind: 'condition', rules: [{ rule: 'move-only', set: true }] }], handlers))
  const start = (item = 'item.sword', level = 1) => {
    const t = new Table(more)
    const mira = t.hero(soldier('Mira', { classes: [{ id: 'class.soldier', level }], equipment: [{ item }] }))
    const brute = t.monster('creature.brute')
    t.fight({ [mira]: [5, 5], [brute]: [6, 5] }).turnOf(mira)
    const attack = { type: 'attack', actor: mira, target: brute } as const
    const standUp = { type: 'stand-up', actor: mira } as const
    const left = () => { const { standard, move } = t.state.encounter!.turns[mira]!; return [standard, move] }
    /** The brute strikes at the next chance, and that leaves exactly 0 hit points. */
    const doomed = (command: Parameters<typeof t.do>[0]) => {
      const before = t.state
      t.dice(19, 1, 3, 3, 3).do(command, 'yes')
      const lost = t.happened('damage').find((e) => e.target === mira)!.amount
      t.state = before
      t.edit((w) => { w.creature(mira).damage += w.hp(mira) - lost })
      t.dice(19, 1, 3, 3, 3).do(command, 'yes')
      expect(t.hp(mira)).toBe(0)
    }
    return { t, mira, brute, attack, standUp, left, doomed }
  }
  it('has used it by standing up', () => {
    const { t, mira, attack, standUp, doomed, left } = start()
    t.edit((w) => { w.applyFeature(mira, 'feature.prone', { source: mira }) })
    doomed(standUp)
    expect(t.has(mira, 'feature.disabled')).toBe(true)
    expect(left()).toEqual([0, 0])
    expect(t.refused(attack)).toBe('only one action in this turn')
    // The next turn has one again.
    t.do({ type: 'end-turn', actor: mira })
    t.do({ type: 'end-turn', actor: t.look((w) => w.state.encounter!.order[w.state.encounter!.current]!.creature) })
    expect(left()).toEqual([1, 0])
  })
  it('has used it by attacking, and gets no further blows of a full attack', () => {
    const { t, mira, brute, left, doomed } = start('item.bow', 6)
    const full = { type: 'full-attack', actor: mira, target: brute } as const
    doomed(full)
    expect(left()).toEqual([0, 0])
    expect(t.state.encounter!.turns[mira]!.attacks).toEqual([])
    expect(t.refused(full)).toBe('needs a whole turn')
    expect(t.refused({ type: 'move', actor: mira, path: [{ x: 4, y: 5, layer: 0 }, { x: 3, y: 5, layer: 0 }] })).toBe('too far')
  })
  it('still has it if nothing has been done yet, and loses nothing twice', () => {
    const { t, mira, left, attack } = start()
    t.edit((w) => { w.applyFeature(mira, 'feature.slow', { source: mira }) })
    for (let i = 0; i < 2; i++) {
      t.do({ type: 'step', actor: mira, to: { x: 5, y: 5 + (i === 0 ? 1 : 0), layer: 0 } })
      expect(left()).toEqual([1, 0])
      if (i === 0) t.state.encounter!.turns[mira]!.stepped = false
    }
    t.dice(2).do(attack)
    expect(left()).toEqual([0, 0])
  })
  it('has it no longer after a friend has taken over for a while', () => {
    const t = new Table(more)
    const [a, b] = [t.hero(soldier('A')), t.hero(soldier('B'))]
    const brute = t.monster('creature.brute')
    t.fight({ [a]: [2, 5], [b]: [4, 5], [brute]: [12, 5] }).turnOf(a)
    t.do({ type: 'move', actor: a, path: [{ x: 2, y: 6, layer: 0 }, { x: 2, y: 7, layer: 0 }] })
    t.do({ type: 'switch', actor: a, to: b })
    t.edit((w) => { w.applyFeature(a, 'feature.slow', { source: b }) })
    t.do({ type: 'switch', actor: b, to: a })
    expect(t.state.encounter!.turns[a]).toMatchObject({ standard: 0, move: 0 })
  })
  it('keeps only the move action when sick', () => {
    for (const moved of [false, true]) {
      const { t, mira, left, attack } = start()
      if (moved) t.state.encounter!.turns[mira]!.move = 0
      t.edit((w) => { w.applyFeature(mira, 'feature.sick', { source: mira }) })
      t.do({ type: 'step', actor: mira, to: { x: 5, y: 6, layer: 0 } })
      expect(left()).toEqual([0, moved ? 0 : 1])
      expect(t.refused(attack)).toBe('the standard action is used')
    }
  })
})
