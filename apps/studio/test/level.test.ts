// Choosing a level, before it is taken. Numbers from the rulebook.
import { change, execute, giveItem, removeItem, look, openPicks, isOpen, skillRanks, syncFeatures, type GameState, type LevelUp } from '@fukuro/rules'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { rulesContent } from '@fukuro/rules-data'
import { prepare, SceneSchema } from '@fukuro/crpg'
import { featCards, forWhat, forWhich, pressFeat } from '../src/game/picking.ts'
import { describe, expect, it } from 'vitest'
import { growthOf } from '../src/gui/screen.ts'
import { addRaise, addRank, addSpell, alongWords, levelSheet, nextChoice, openWords, picksOf, skillsAsBefore, togglePick, withClass } from '../src/game/level.ts'

const content = loadRules()
/** A hero with the experience for a level. */
function game(kind: Parameters<typeof hero>[0], level: number, experience: number): GameState {
  const { state } = prepare(SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'a', hero: hero(kind, level), at: [1, 1], controller: 'player' }] }), content, { seed: 1 })
  return change(state, content, (w) => { w.creature(state.party[0]!.creature).experience = experience }).state
}

it('walks a fighter from level 3 to 4: an ability point, a bonus feat, and skill points', () => {
  const state = game('fighter', 3, 9000)
  const id = state.party[0]!.creature
  const idle = levelSheet(state, content, id, {})
  expect(idle.progress).toMatchObject({ level: 3, next: 9000, ready: 1 })
  expect(idle.classes[0]).toMatchObject({ id: 'class.fighter', level: 4 })
  expect(idle.classes.length).toBeGreaterThan(3)
  expect(idle.picks).toEqual([])

  let up = withClass({}, 'class.fighter')
  let sheet = levelSheet(state, content, id, up)
  expect(sheet.problem).toBeNull()
  expect([sheet.raises.room, sheet.picks.length, sheet.open.feats]).toEqual([1, 1, 0])
  // Base attack 3 to 4, Fortitude 3 to 4, Reflex and Will stay at 1.
  expect(sheet.numbers.map((n) => [n.name, n.after - n.before]).filter(([name]) => ['Attack', 'Fortitude', 'Reflex', 'Will'].includes(String(name)))).toEqual([['Attack', 1], ['Fortitude', 1]])

  up = addRaise(up, 'str', 1)
  expect(levelSheet(state, content, id, up).raises.rows.find((r) => r.id === 'str')).toMatchObject({ now: 1, most: 1 })
  const [group] = levelSheet(state, content, id, up).picks
  const free = group!.options.filter((o) => !o.taken && o.because.length === 0)
  up = togglePick(up, group!.shelf, free[0]!.id, group!.room, content)
  up = togglePick(up, group!.shelf, free[1]!.id, group!.room, content)
  expect(picksOf(up, group!.shelf)).toHaveLength(1)
  up = skillsAsBefore(state, content, id, up)
  sheet = levelSheet(state, content, id, up)
  expect([openWords(sheet.open), sheet.problem]).toEqual([[], null])
  const done = execute(state, { type: 'level-up', actor: id, ...up }, content)
  if (done.status !== 'done') throw new Error('not done')
  expect(look(done.state, content, (w) => isOpen(openPicks(w, id)))).toBe(false)
  // New ranks count, whatever the window calls the skill.
  for (const [skill, ranks] of Object.entries(up.skills!)) expect(look(done.state, content, (w) => skillRanks(w, id, skill))).toBe(look(state, content, (w) => skillRanks(w, id, skill)) + ranks)
})
it('does not take a weapon feat for the same weapon twice, and says so at the choice', () => {
  const state = game('fighter', 1, 2000)
  const id = state.party[0]!.creature
  const up = withClass({}, 'class.fighter')
  const sheet = levelSheet(state, content, id, up)
  const focus = 'feature.weapon-focus'
  expect(featCards(sheet, content).find((it) => it.id === focus)).toMatchObject({ on: false, because: null, had: ['item.greatsword'] })
  expect(pressFeat(up, sheet, content, focus)).toEqual({ ask: focus })
  expect(pressFeat(up, sheet, content, focus, 'item.greatsword')).toEqual({ say: 'Weapon Focus (Greatsword) is there already.' })
  // Another weapon is another feat.
  const did = pressFeat(up, sheet, content, focus, 'item.club')
  if (!('plan' in did)) throw new Error('no plan')
  const next = levelSheet(state, content, id, did.plan)
  expect(next.problem).toBeNull()
  // Taken out again, the club is free again.
  const back = pressFeat(did.plan, next, content, focus)
  expect(back).toEqual({ plan: up })
})
describe('a feat that stands on another one for the same weapon', () => {
  const special = 'feature.weapon-specialization'
  const fighter = (level: number, experience: number, focus: string[] = ['item.greatsword']) => {
    const state = game('fighter', level, experience)
    const id = state.party[0]!.creature
    return { id, state: change(state, content, (w) => { const c = w.creature(id); c.feats = [...c.feats.filter((f) => !f.startsWith('feature.weapon-focus')), ...focus.map((it) => `feature.weapon-focus:${it}`)]; w.touch(); syncFeatures(w, id) }).state }
  }
  const up = withClass({}, 'class.fighter')
  it('is offered for that weapon only', () => {
    const { state, id } = fighter(3, 9000)
    const sheet = levelSheet(state, content, id, up)
    const card = featCards(sheet, content).find((it) => it.id === special)!
    expect(card).toMatchObject({ because: null, only: ['item.greatsword'] })
    expect(forWhat(content, card)).toEqual([{ value: 'item.greatsword', label: 'Greatsword', there: false }])
    expect(pressFeat(up, sheet, content, special, 'item.club')).toEqual({ say: 'Weapon Specialization needs Weapon Focus (Club).' })
    const did = pressFeat(up, sheet, content, special, 'item.greatsword')
    if (!('plan' in did)) throw new Error('no plan')
    expect(levelSheet(state, content, id, did.plan).problem).toBeNull()
    // Whoever comes around the page is stopped by the rules.
    expect(levelSheet(state, content, id, { ...up, choices: { 'class.fighter': { 'bonus-feat': [`${special}:item.club`] } } }).problem).toBe('Weapon Specialization needs Weapon Focus (Club).')
  })
  it('asks for which one with what the hero carries first, and never for a weapon that is of another kind', () => {
    const { state, id } = fighter(3, 9000, [])
    // One in hand, one only in the third set, one in the bag.
    const { state: given, result: [club, clapper] } = change(state, content, (w) => {
      for (const it of Object.values(w.state.items)) if (content.item(it.base).weapon) removeItem(w, it.id)
      return [{ item: 'item.club' }, { item: 'item.heavy-mace', name: 'Old Bell Clapper' }, { item: 'item.old-scimitar' }].map((it) => giveItem(w, id, it)) as [string, string, string]
    })
    const done = execute(given, { type: 'arrange', actor: id, sets: [{ 'main-hand': club }, {}, { 'main-hand': clapper }], active: 0 }, content)
    if (!('state' in done)) throw new Error('the sets could not be arranged')
    const laden = done.state
    const asked = forWhich(laden, content, id, { id: 'feature.weapon-focus' })
    expect(asked.slice(0, 4).map((it) => [it.label, it.mine, it.ready])).toEqual([
      ['Club', 'in set I', true], ['Heavy Mace', 'Old Bell Clapper, in set III', true], ['Scimitar', 'Rusty Scimitar, in the bag', false], ['Bastard Sword', null, false],
    ])
    expect(asked.some((it) => it.value === 'item.old-scimitar')).toBe(false)
  })
  it('says what is missing to somebody without the other one', () => {
    const { state, id } = fighter(3, 9000, [])
    expect(featCards(levelSheet(state, content, id, up), content).find((it) => it.id === special)!.because).toBe('Needs Weapon Focus for the same choice.')
  })
  it('is no longer offered when it is there for every such weapon', () => {
    const { state, id } = fighter(4, 15000)
    const offered = (it: GameState) => featCards(levelSheet(it, content, id, up), content).some((card) => card.id === special)
    expect(offered(state)).toBe(false)
    const second = change(state, content, (w) => { const c = w.creature(id); c.feats = c.feats.map((f) => (f === 'feature.toughness' ? 'feature.weapon-focus:item.club' : f)); w.touch(); syncFeatures(w, id) }).state
    expect(offered(second)).toBe(true)
  })
})
it('gives a cleric new slots to fill, and takes a spell back', () => {
  const state = game('cleric', 1, 2000)
  const id = state.party[0]!.creature
  let up = withClass({}, 'class.cleric')
  const [group] = levelSheet(state, content, id, up).spells
  expect(group).toBeDefined()
  up = addSpell(up, group!, group!.rows[0]!.id, 1)
  expect(levelSheet(state, content, id, up).problem).toBeNull()
  expect(levelSheet(state, content, id, up).spells[0]!.rows[0]).toMatchObject({ now: 1 })
  expect(addSpell(up, group!, group!.rows[0]!.id, -1)).toEqual({ into: 'class.cleric' })
})
it('leaves nothing empty behind, and drops everything with the class', () => {
  expect(addRank(addRank({}, 'skill.climb', 1), 'skill.climb', -1)).toEqual({})
  expect(addRaise(addRaise({}, 'str', 1), 'str', -1)).toEqual({})
  expect(withClass({ into: 'class.fighter', raise: ['str'] }, 'class.rogue')).toEqual({ into: 'class.rogue' })
  expect(withClass({ into: 'class.fighter' }, 'class.fighter')).toEqual({})
})
it('offers no class without the experience for it', () => {
  const state = game('rogue', 2, 4999)
  expect(levelSheet(state, content, state.party[0]!.creature, {}).classes).toEqual([])
  expect(levelSheet(state, content, state.party[0]!.creature, withClass({}, 'class.rogue')).problem).toBe('not enough experience: 4999 of 5000')
})
it('lets a wizard write two spells, and prepare them at once', () => {
  const state = game('wizard', 2, 5000)
  const id = state.party[0]!.creature
  let up = withClass({}, 'class.wizard')
  const book = () => levelSheet(state, content, id, up).spells.find((s) => s.upTo)!
  // At level 3 there are spells of the second level. Iselin has one spell less than she could have: there were no more of the first.
  expect(book()).toMatchObject({ kind: 'known', level: 2, room: 3 })
  expect(book().rows.map((r) => r.id)).toContain('action.web')
  expect(book().rows.map((r) => r.id)).not.toContain('action.magic-missile')
  const slots = () => levelSheet(state, content, id, up).spells.find((s) => s.kind === 'prepared' && s.level === 2)!
  expect(slots().rows.map((r) => r.id)).not.toContain('action.web')
  up = addSpell(up, book(), 'action.web', 1)
  expect(book().room).toBe(3)
  expect(slots().rows.map((r) => r.id)).toContain('action.web')
  up = addSpell(up, slots(), 'action.web', 1)
  expect(levelSheet(state, content, id, up).problem).toBeNull()
  // Without the page there is nothing to prepare from.
  expect(levelSheet(state, content, id, addSpell(up, book(), 'action.web', -1)).problem).toBe('Web is not in the spellbook')
})
describe('the sign for a new level', () => {
  const signs = (state: GameState) => look(state, content, (w) => growthOf(w, state.party[0]!.creature))
  const wizard = () => {
    const state = game('wizard', 1, 0)
    const id = state.party[0]!.creature
    // Whatever Iselin could still write down is written, so nothing is left to choose.
    let up: LevelUp = {}
    for (;;) {
      const group = levelSheet(state, content, id, up).spells.find((s) => s.kind === 'known')
      const row = group?.rows.find((r) => r.now < r.most)
      if (!group || !row || group.rows.reduce((sum, r) => sum + r.now, 0) >= group.room) break
      up = addSpell(up, group, row.id, 1)
    }
    if (Object.keys(up).length === 0) return { state, id }
    const done = execute(state, { type: 'level-up', actor: id, ...up }, content)
    if (done.status !== 'done') throw new Error('not done')
    return { state: done.state, id }
  }
  it('is there for a level, and is gone when all of it is chosen', () => {
    expect(signs(game('fighter', 3, 8999))).toBeNull()
    expect(signs(game('fighter', 3, 9000))).toBe('a level is ready')
    const { state, id } = wizard()
    expect(signs(state)).toBeNull()
    const less = change(state, content, (w) => { const c = w.creature(id); c.skills = { ...c.skills, [Object.keys(c.skills)[0]!]: 0 } }).state
    expect(signs(less)).toBe('something is still to be chosen')
  })
  it('does not come for a slot in which no spell lies, whatever has emptied it', () => {
    const { state, id } = wizard()
    const emptier = change(state, content, (w) => { w.creature(id).spellbooks['class.wizard']!.prepared = [] }).state
    expect(look(emptier, content, (w) => openPicks(w, id)).spells.some((s) => s.kind === 'prepared')).toBe(true)
    expect(signs(emptier)).toBeNull()
    expect(levelSheet(emptier, content, id, {}).spells).toEqual([])
    expect(openWords(levelSheet(emptier, content, id, {}).open)).toEqual([])
    // The page of a new hero still asks for all of it.
    expect(levelSheet(emptier, content, id, {}, { slots: true }).spells.length).toBeGreaterThan(0)
  })
  it('comes when there is more to write into the book, because that stays', () => {
    const { state, id } = wizard()
    const keener = change(state, content, (w) => { w.creature(id).scores.int = 20 }).state
    expect(look(keener, content, (w) => openPicks(w, id)).spells.some((s) => s.kind === 'known')).toBe(true)
    expect(signs(keener)).toBe('something is still to be chosen')
  })
})

it('says what a companion gains that goes up along with its master, and when there is something to choose for it', () => {
  const choosy = rulesContent(loadDefinitions().map((it) => ((it.data as { id: string }).id === 'class.animal-companion' ? { ...it, data: { ...(it.data as object), choices: { trick: { at: [3, 6], from: ['feature.dodge', 'feature.power-attack'] } } } } : it)))
  const ranger = hero('ranger', 4)
  const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'a', hero: { ...ranger, feats: [...(ranger.feats ?? []), 'feature.bond-wolf'] }, at: [1, 1], controller: 'player' }] }), choosy, { seed: 1 })
  const id = ids['a']!
  const wolf = Object.values(state.creatures).find((it) => it.link?.to === id)!
  // The level of the ranger - 3: Core Rulebook, Hunter's Bond.
  expect(nextChoice(state, choosy, wolf.id)).toBe(3)
  expect(levelSheet(state, choosy, id, {}).along).toEqual([])
  const [along] = levelSheet(state, choosy, id, withClass({}, 'class.ranger')).along
  expect(along).toMatchObject({ id: wolf.id, from: 1, level: 2, open: false, next: 3 })
  // From 2 to 3 hit dice, d8 each, and base attack 1 to 2: Core Rulebook, table of animal companions.
  const [hp, attack] = ['Hit points', 'Attack'].map((name) => along!.numbers.find((it) => it.name === name)!)
  expect(hp!.after - hp!.before).toBeGreaterThanOrEqual(5)
  expect(attack!.after - attack!.before).toBe(1)
  // With the third hit die comes the second feat, and it picks that by itself.
  expect(along!.gains).toHaveLength(1)
  const rex = { ...along!, name: 'Rex', gains: [{ name: 'Evasion', text: '', pick: 'feature.evasion' }], numbers: [{ name: 'Hit points', before: 13, after: 21 }, { name: 'Attack', before: 2, after: 4 }] }
  expect(alongWords(rex)).toBe('Rex goes along to level 2: hit points 21, attack +4. New: Evasion.')
  expect(alongWords({ ...rex, from: 0, open: true })).toBe('Rex comes along, at level 2: hit points 21, attack +4. There is something to choose for Rex.')
})
