// What the party knows about creatures. DCs from the rulebook: 10 plus challenge rating, 5 for common and 15 for rare ones, and one more piece for every 5 points.
import { describe, expect, it } from 'vitest'
import { checkContent, CORE, formatIssue, knownOf, learn, loadGame, saveGame, study, studyOf, whoKnows } from '../src/index.ts'
import { contentOf, pack, Table } from '../src/testing.ts'
import { definitions, handlers, soldier } from './fixtures.ts'

const more: object[] = [
  { id: 'skill.graves', name: 'Graves', ability: 'int', untrained: 10, studies: ['undead'] },
  { id: 'skill.beasts', name: 'Beasts', ability: 'int', untrained: 10, studies: ['giant'] },
  { id: 'feature.howl', name: 'Howl', text: 'Everybody runs.', kind: 'monster-ability' },
  { id: 'feature.chill', name: 'Chill', text: 'Cold hands.', kind: 'monster-ability' },
  { id: 'feature.dry', name: 'Dry', text: 'Burns well.', kind: 'monster-ability', rules: [{ rule: 'vulnerable.fire', set: true }, { rule: 'immune.poison', set: true }] },
  { id: 'creature.wight', name: 'Wight', text: 'Cold.', cr: 1, type: 'undead', alignment: 'NE', size: 'medium', speed: 30, scores: { str: 14, dex: 12, con: null, int: 10, wis: 10, cha: 10 }, hitDice: 2, hitDie: 8, bab: 1, saves: { fort: 0, ref: 0, will: 3 }, naturalArmor: 2,
    attacks: [{ name: 'Claw', damage: '1d4', types: ['slashing'], count: 2, features: ['feature.chill'] }], features: ['feature.bony', 'feature.dry', 'feature.howl'] },
  { id: 'creature.old-wight', under: 'creature.wight', name: 'Old Wight', cr: 5, hitDice: 6, scores: { str: 18 }, features: ['feature.fireproof'], without: ['feature.howl'] },
]
const content = contentOf(pack('test', definitions, handlers), pack('more', more))
/** Scholar: 5 ranks and +2 for Intelligence. */
function setup(names = ['Scholar']) {
  const t = new Table(content)
  const heroes = names.map((name) => t.hero(soldier(name, { scores: { str: 10, dex: 10, con: 10, int: 14, wis: 10, cha: 10 }, skills: name === 'Scholar' ? { graves: 5 } : {} })))
  t.edit((w) => { w.state.party = heroes.map((creature) => ({ creature, as: 'active' as const })) })
  return { t, heroes }
}
/** A fight in which the first dice are initiatives, and then come these rolls. */
function meet(t: Table, heroes: string[], foes: string[], rolls: number[]) {
  t.edit((w) => { w.state.encounter = null })
  const ids = [...heroes, ...foes.map((f) => t.monster(f))]
  t.dice(...ids.map((_, i) => 20 - i), ...rolls)
  t.do({ type: 'start-combat', map: { width: 20, height: 20, walls: [], obstacles: [], difficult: [] }, positions: Object.fromEntries(ids.map((id, i) => [id, { x: i * 2, y: 0, layer: 0 }])) })
  return { ids, lore: t.happened('lore') }
}
const known = (t: Table, key: string) => t.look((w) => knownOf(w, studyOf(content, key)))

describe('meeting a creature', () => {
  it('is a roll against 10 plus its challenge rating, and one more step for every 5 points', () => {
    for (const [die, level] of [[3, 0], [4, 1], [8, 1], [9, 2], [14, 3], [19, 4]] as const) {
      const { t, heroes } = setup()
      const { lore } = meet(t, heroes, ['creature.wight'], [die])
      expect(lore).toMatchObject([{ about: 'creature.wight', before: 0, level, rolls: [{ who: heroes[0], skill: 'skill.graves', natural: die, bonus: 7, dc: 11 }] }])
      expect(known(t, 'creature.wight')).toMatchObject({ level, met: 1, beaten: 0, defence: level >= 1, nature: level >= 2, attack: level >= 3, gifts: level >= 4 })
    }
  })
  it('counts the best roll of all, and those without training only know what is easy', () => {
    const { t, heroes } = setup(['Scholar', 'Brute'])
    // DC 11 is too hard for somebody without ranks.
    expect(meet(t, heroes, ['creature.wight'], [9]).lore[0]!.rolls.map((r) => r.who)).toEqual([heroes[0]])
  })
  it('rolls once for each sort in a fight, and again in the next, but never forgets', () => {
    const { t, heroes } = setup()
    expect(meet(t, heroes, ['creature.wight', 'creature.wight'], [9]).lore).toHaveLength(1)
    expect(meet(t, heroes, ['creature.wight'], [1]).lore).toMatchObject([{ before: 2, level: 2 }])
    expect(meet(t, heroes, ['creature.wight'], [19]).lore).toMatchObject([{ before: 2, level: 4 }])
    expect(meet(t, heroes, ['creature.wight'], []).lore).toHaveLength(0)
    expect(known(t, 'creature.wight')).toMatchObject({ met: 4, level: 4 })
  })
  it('happens only for the party, and for whoever joins later as well', () => {
    const { t, heroes } = setup()
    const { ids } = meet(t, heroes, ['creature.giant'], [])
    expect(t.state.lore).toMatchObject({ 'creature.giant': { met: 1 } })
    const late = t.monster('creature.wight')
    t.dice(10, 4).do({ type: 'join-combat', creatures: { [late]: { x: 9, y: 9, layer: 0 } } })
    expect(t.happened('lore')).toMatchObject([{ about: 'creature.wight', level: 1 }])
    t.edit((w) => w.kill(ids[1]!, heroes[0]!))
    expect(t.state.lore['creature.giant']).toMatchObject({ beaten: 1 })
  })
  it('is remembered with the place of the first meeting, and what came last is the latest', () => {
    const { t, heroes } = setup()
    const at = (place: string, foe: string) => {
      t.edit((w) => { w.state.encounter = null })
      const ids = [...heroes, t.monster(foe)]
      t.do({ type: 'start-combat', place, map: { width: 20, height: 20, walls: [], obstacles: [], difficult: [] }, positions: Object.fromEntries(ids.map((id, i) => [id, { x: i * 2, y: 0, layer: 0 }])) })
    }
    at('Old mill', 'creature.wight')
    at('Quarry', 'creature.giant')
    at('Quarry', 'creature.wight')
    expect(t.state.lore).toMatchObject({ 'creature.wight': { met: 2, place: 'Old mill', last: 3 }, 'creature.giant': { met: 1, place: 'Quarry', last: 2 } })
  })
  it('says beforehand who has the best chance, and what the die has to show', () => {
    const { t, heroes } = setup(['Brute', 'Scholar'])
    const who = (key: string, step: number) => t.look((w) => whoKnows(w, heroes, studyOf(content, key), step))
    // DC 11 against +7, and 5 more for each part.
    expect([1, 2, 4].map((step) => who('creature.wight', step))).toEqual([4, 9, 19].map((die) => ({ who: heroes[1], skill: 'skill.graves', die })))
    expect(who('creature.old-wight', 4)?.die).toBe(23)
    // Nobody is trained in beasts.
    expect(who('creature.giant', 1)).toBeNull()
  })
  it('can be learned without a roll', () => {
    const { t } = setup()
    t.edit((w) => learn(w, 'creature.wight', 2))
    expect(t.happened('lore')).toMatchObject([{ level: 2, rolls: [] }])
    t.edit((w) => learn(w, 'creature.wight', 1))
    expect(t.state.lore['creature.wight']!.level).toBe(2)
  })
})

describe('versions of a creature', () => {
  it('take what they do not say from the one they are under', () => {
    const [young, old] = [content.creature('creature.wight'), content.creature('creature.old-wight')]
    expect(old).toMatchObject({ type: 'undead', text: 'Cold.', hitDie: 8, hitDice: 6, cr: 5, scores: { str: 18, dex: 12 }, attacks: young.attacks })
    expect(old.features).toEqual(['feature.bony', 'feature.dry', 'feature.fireproof'])
    expect(content.kin('creature.old-wight')).toEqual(['creature.wight', 'creature.old-wight'])
  })
  it('share what makes up their kind, but not their numbers', () => {
    const { t, heroes } = setup()
    meet(t, heroes, ['creature.wight'], [19])
    const old = known(t, 'creature.old-wight')
    expect(old).toMatchObject({ level: 0, defence: false, attack: false })
    expect([...old.features].sort()).toEqual(['feature.bony', 'feature.chill', 'feature.dry'])
    // The old one is rolled for again, against 15.
    expect(meet(t, heroes, ['creature.old-wight'], [8]).lore).toMatchObject([{ level: 1, rolls: [{ dc: 15, total: 15 }] }])
    expect(known(t, 'creature.old-wight')).toMatchObject({ defence: true, attack: false })
  })
  it('tell of each other in both directions', () => {
    const { t, heroes } = setup()
    meet(t, heroes, ['creature.old-wight'], [18])
    expect(known(t, 'creature.wight')).toMatchObject({ level: 0, nature: true, defence: false })
  })
  it('may not stand under each other in a circle', () => {
    const circle = [{ ...more[5], under: 'creature.old-wight' }, more[6]!]
    const { issues } = checkContent([CORE, pack('test', definitions, handlers), pack('more', [...more.slice(0, 5), ...circle])])
    expect(issues.map(formatIssue).join('\n')).toContain('versions of each other')
  })
})

describe('what there is to know', () => {
  it('is read from the creature', () => {
    const s = studyOf(content, 'creature.wight')
    // Two d8 are 9. AC: 10 + 1 for Dexterity + 2.
    expect(s).toMatchObject({ hp: 9, ac: 13, touch: 11, flat: 12, dc: 11, skills: ['skill.graves'], weak: ['fire'], immune: ['poison'], reductions: [{ amount: 5, bypass: ['bludgeoning'] }], saves: { fort: 0, ref: 1, will: 3 } })
    expect(s.attacks).toMatchObject([{ name: 'Claw', count: 2, bonus: 3, dice: '1d4', damage: 2, riders: [{ name: 'Chill' }] }])
    expect(s.gifts).toMatchObject([{ name: 'Bony', nature: true }, { name: 'Dry', nature: true }, { name: 'Howl', nature: false }])
  })
  it('shows what works on somebody right now', () => {
    const t = new Table(content)
    const id = t.monster('creature.wight')
    t.edit((w) => w.applyFeature(id, 'feature.fireproof', { source: id }))
    expect(t.look((w) => study(w, id)).resist).toEqual([{ type: 'fire', amount: 5 }])
    expect(studyOf(content, 'creature.wight').resist).toEqual([])
  })
  it('a skill that replaces others knows what they knew', () => {
    const game = contentOf(pack('test', definitions, handlers), pack('more', more), pack('game', [{ id: 'skill.lore', name: 'Lore', ability: 'int', replaces: ['skill.graves', 'skill.beasts'] }]))
    expect(game.studies('skill.lore')).toEqual(['undead', 'giant'])
    expect(studyOf(game, 'creature.wight').skills).toEqual(['skill.lore'])
  })
})

it('stays in a saved game, and older saves know nothing yet', () => {
  const { t, heroes } = setup()
  meet(t, heroes, ['creature.wight'], [9])
  const file = JSON.parse(saveGame(t.state)) as { state: Record<string, unknown> }
  const loaded = loadGame(JSON.stringify(file), content)
  expect(loaded.ok && loaded.state.lore).toEqual({ 'creature.wight': { level: 2, met: 1, beaten: 0, last: 1, place: null } })
  delete file.state['lore']
  const old = loadGame(JSON.stringify(file), content)
  expect(old.ok && old.state.lore).toEqual({})
})
