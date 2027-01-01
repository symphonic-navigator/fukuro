// Going up a level on the character screen: which chapters there are, what a press does, and where one goes afterwards. Numbers from the rulebook.
import { change, execute, look, progressOf, type GameState, type LevelUp } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { prepare, SceneSchema } from '@fukuro/crpg'
import { describe, expect, it } from 'vitest'
import { nextIn } from '../src/game/chapters.ts'
import { picksOf, swapSpell } from '../src/game/level.ts'
import { canGoOn, featCards, inPlaces, pickCards, pressFeat, pressPick, pressSkill, pressSpell, skillCards, skillsIn, spellCards, type Card, type Pressed } from '../src/game/picking.ts'
import { pressRaise, raiseCards, Rising } from '../src/game/rising.ts'

const content = loadRules()
function game(kind: Parameters<typeof hero>[0], level: number, experience: number, and: (hero: GameState['creatures'][string]) => void = () => {}): GameState {
  const { state } = prepare(SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'a', hero: hero(kind, level), at: [1, 1], controller: 'player' }] }), content, { seed: 1 })
  return change(state, content, (w) => { const hero = w.creature(state.party[0]!.creature); hero.experience = experience; and(hero) }).state
}
function begin(...how: Parameters<typeof game>) {
  const state = game(...how)
  const id = state.party[0]!.creature
  let up: LevelUp = {}
  const now = () => new Rising(state, content, id, up, (next) => { up = next })
  const press = (did: Pressed) => { if (!('plan' in did)) throw new Error(JSON.stringify(did)); up = did.plan }
  return { state, id, now, press, get up() { return up }, set up(next: LevelUp) { up = next } }
}
const left = (rising: Rising) => Object.fromEntries(rising.chapters.map((it) => [it.id, it.left]))

describe('one known spell for another', () => {
  const book = 'class.sorcerer'
  it('level 4 of a sorcerer: one more place where one is given up, and what was learned there goes when it is kept after all', () => {
    const it4 = begin('sorcerer', 3, 9000)
    const had = [...it4.state.creatures[it4.id]!.spellbooks[book]!.known]
    it4.now().rise(book)
    const group = (level: number) => it4.now().sheet.spells.find((g) => g.level === level)!
    // Level 1 has no new place, only the change; level 2 has one new place and nothing to change yet.
    expect([group(1).room, group(1).swap!.spells.map((s) => s.id).sort(), group(1).swap!.given]).toEqual([0, [...had].sort(), null])
    expect([group(2).room, group(2).swap]).toEqual([1, undefined])
    expect(left(it4.now())['spells']).toBe(1)
    // What they know is not offered again.
    expect(spellCards(group(1), content).filter((c) => had.includes(c.id))).toEqual([])

    it4.up = swapSpell(it4.up, it4.now().sheet, book, had[0]!)
    expect([group(1).room, group(1).swap!.given, left(it4.now())['spells']]).toEqual([1, had[0], 2])
    const [card] = spellCards(group(1), content)
    expect(had).not.toContain(card!.id)
    it4.press(pressSpell(it4.up, group(1), card!.id))
    expect([it4.up.spells![book], it4.now().sheet.problem]).toEqual([{ known: [card!.id], dropped: [had[0]] }, null])
    // Another one instead: the place is free again.
    it4.up = swapSpell(it4.up, it4.now().sheet, book, had[1]!)
    expect(it4.up.spells![book]).toEqual({ dropped: [had[1]] })
    it4.up = swapSpell(it4.up, it4.now().sheet, book, had[1]!)
    expect(it4.up.spells).toBeUndefined()
  })
})

describe('a level', () => {
  it('begins with nothing chosen, not even the class they have', () => {
    const it = begin('fighter', 3, 9000)
    expect(left(it.now())).toEqual({ class: 1 })
    expect(it.now().chapters[0]!.value).toBeNull()
    expect([it.now().started, it.now().after]).toEqual([false, 'level'])
  })
  it('shows what the fourth level of a fighter leaves open: an ability point, a bonus feat, and skill points', () => {
    const it = begin('fighter', 3, 9000)
    it.now().rise('class.fighter')
    const { chapters } = it.now()
    expect(chapters.map((c) => c.id)).toEqual(['class', 'scores', 'skills', 'feats'])
    expect(chapters[0]).toMatchObject({ value: 'Fighter 4', left: 0 })
    // Two skill points for the class, and one for a human. They go on as before by themselves.
    expect(left(it.now())).toEqual({ class: 0, scores: 1, skills: 0, feats: 1 })
    expect(it.now().sheet.skills.room).toBe(3)
    expect(nextIn(chapters, 'class')!.id).toBe('scores')
    expect(nextIn(chapters, 'feats')!.id).toBe('scores')
    // Pressed again, the class is let go of, and everything with it.
    it.now().rise('class.fighter')
    expect(it.up).toEqual({})
  })
  it('raises an ability with one press, and takes it back with the next', () => {
    const it = begin('fighter', 3, 9000)
    it.now().rise('class.fighter')
    it.press(pressRaise(it.up, it.now().sheet, 'str'))
    expect(raiseCards(it.now().sheet).find((c) => c.id === 'str')).toMatchObject({ name: 'Strength', on: true })
    expect(pressRaise(it.up, it.now().sheet, 'dex')).toEqual({ say: 'All points are spent. Take one back first.' })
    it.press(pressRaise(it.up, it.now().sheet, 'str'))
    expect(it.up.raise).toBeUndefined()
  })
  it('keeps the feats they have off the list, and fills the place of the class', () => {
    const it = begin('fighter', 3, 9000)
    it.now().rise('class.fighter')
    const had = new Set(it.state.creatures[it.id]!.feats)
    const cards = featCards(it.now().sheet, content)
    expect(cards.filter((c) => had.has(c.id))).toEqual([])
    const free = cards.find((c) => c.because === null)!
    const did = pressFeat(it.up, it.now().sheet, content, free.id)
    it.press('ask' in did ? pressFeat(it.up, it.now().sheet, content, free.id, 'item.club') : did)
    expect(left(it.now())['feats']).toBe(0)
    expect(picksOf(it.up, { progression: 'class.fighter', choice: 'bonus-feat' })).toHaveLength(1)
  })
  it('has a chapter for each choice of a class, under its own name', () => {
    const it = begin('rogue', 3, 9000)
    it.now().rise('class.rogue')
    // The fourth level of a rogue: 8 skill points and one for Intelligence 12.
    expect(left(it.now())).toEqual({ class: 0, 'pick:class.rogue/talent': 1, scores: 1, skills: 0 })
    expect(it.now().sheet.skills.room).toBe(9)
    expect(it.now().chapters[1]!.name).toBe('Rogue Talent')
    expect(it.now().brings(it.now().cls!).map((step) => step.name)).toEqual(['Uncanny Dodge', 'Rogue Talent', 'Ability +1'])
  })
  it('has archetypes for a class that is new', () => {
    const it = begin('rogue', 3, 9000)
    it.now().rise('class.rogue')
    expect(it.now().archetypes).toEqual([])
    it.now().rise('class.fighter')
    expect(it.now().chapters.map((c) => c.id)).toContain('archetype')
    it.now().archetype('archetype.two-handed-fighter')
    expect([it.up.archetypes, it.now().chapters.find((c) => c.id === 'archetype')!.value]).toEqual([['archetype.two-handed-fighter'], 'Two-Handed Fighter'])
    it.now().archetype(null)
    expect(it.up.archetypes).toBeUndefined()
  })
  it('says what comes afterwards: another level, the spells of the day, or nothing', () => {
    // Experience for level 3, taken from level 1.
    const two = begin('fighter', 1, 5000)
    two.now().rise('class.fighter')
    expect(two.now().after).toBe('level')
    const cleric = begin('cleric', 1, 2000)
    cleric.now().rise('class.cleric')
    // Which spells they have in mind is chosen on the page of the spells.
    expect([cleric.now().after, cleric.now().chapters.map((c) => c.id).includes('spells')]).toEqual(['spells', false])
    const fighter = begin('fighter', 3, 9000)
    fighter.now().rise('class.fighter')
    expect(fighter.now().after).toBeNull()
  })
  it('lets a wizard write spells down, and can be taken as a whole', () => {
    const it = begin('wizard', 2, 5000)
    it.now().rise('class.wizard')
    const group = () => it.now().sheet.spells[0]!
    expect(it.now().sheet.spells.map((s) => s.kind)).toEqual(['known'])
    it.press(pressSpell(it.up, group(), 'action.web'))
    expect(it.now().chapters.find((c) => c.id === 'spells')!.value).toBe('Web')
    // The rest can wait.
    const done = execute(it.state, { type: 'level-up', actor: it.id, ...it.up }, content)
    if (done.status !== 'done') throw new Error('not done')
    expect(look(done.state, content, (w) => progressOf(w, it.id).level)).toBe(3)
  })
  it('knows what they would be like, and leaves the game alone', () => {
    const it = begin('fighter', 3, 9000)
    const before = JSON.stringify(it.state)
    it.now().rise('class.fighter')
    expect(it.now().as().state.creatures[it.id]!.progressions).toMatchObject([{ id: 'class.fighter', level: 4 }])
    expect(JSON.stringify(it.state)).toBe(before)
  })
})
describe('a choice that has to be said for what', () => {
  const group = (rising: Rising, choice: string) => rising.sheet.picks.find((it) => it.shelf !== 'feat' && it.shelf.choice === choice)!
  const take = (it: ReturnType<typeof begin>, choice: string, id: string, what?: string) => { const did = pressPick(it.now().picks, group(it.now(), choice), content, id, what); if ('plan' in did) it.now().plan(did.plan); return did }
  it('a ranger of level 5 picks a second favored enemy, and hates one of the two more', () => {
    const one = begin('ranger', 4, 1e6)
    one.now().rise('class.ranger')
    const names = (choice: string, which: (card: Card) => boolean) => pickCards(group(one.now(), choice), content).filter(which).map((card) => card.name)
    expect(names('favored-enemy', (card) => card.because !== null)).toEqual(['Undead'])
    expect(names('favored-enemy-better', () => true)).toEqual(['Undead'])
    take(one, 'favored-enemy', 'feature.favored-enemy:dragons')
    expect(names('favored-enemy-better', () => true)).toEqual(['Dragons', 'Undead'])
    take(one, 'favored-enemy-better', 'feature.favored-enemy-better:dragons')
    expect(one.now().picks.choices!['class.ranger']).toMatchObject({ 'favored-enemy-better': ['feature.favored-enemy-better:dragons'] })
    // What stood on the dragons goes with them.
    take(one, 'favored-enemy', 'feature.favored-enemy:oozes')
    expect(one.now().picks.choices!['class.ranger']).toEqual({ 'favored-enemy': ['feature.favored-enemy:oozes'] })
  })
  it('one of several things asks for what before it is taken', () => {
    const rogue = begin('rogue', 1, 1e6)
    // The first talent comes with level 2.
    rogue.now().rise('class.rogue')
    expect(take(rogue, 'talent', 'feature.minor-magic')).toEqual({ ask: 'feature.minor-magic' })
    take(rogue, 'talent', 'feature.minor-magic', 'light')
    expect(rogue.now().picks.choices!['class.rogue']).toEqual({ talent: ['feature.minor-magic:light'] })
  })
})
describe('skill points', () => {
  it('a press adds a rank as long as more fit, and then takes them back', () => {
    // Somebody whose skills were left behind: level 3, and no rank anywhere.
    const it = begin('rogue', 3, 6000)
    const bare = change(it.state, content, (w) => { w.creature(it.id).skills = {} }).state
    let up: LevelUp = {}
    const now = () => new Rising(bare, content, it.id, up, (next) => { up = next })
    const press = () => { const did = pressSkill(up, now().sheet, 'skill.climb'); if ('plan' in did) up = did.plan }
    press(); press()
    expect(up.skills).toEqual({ 'skill.climb': 2 })
    expect(skillCards(now().sheet, content).find((c) => c.id === 'skill.climb')).toMatchObject({ on: true, more: true })
    press()
    expect(up.skills).toEqual({ 'skill.climb': 3 })
    expect(skillCards(now().sheet, content).find((c) => c.id === 'skill.climb')!.more).toBeUndefined()
    // Each point has a place of its own.
    expect(skillsIn(now().sheet, content).map((c) => c.id)).toEqual(['skill.climb', 'skill.climb', 'skill.climb'])
    press()
    expect(up).toEqual({})
  })
  it('go on as before by themselves, and can be chosen by hand', () => {
    const it = begin('fighter', 3, 9000)
    it.now().rise('class.fighter')
    expect([it.now().sheet.open.skills, it.now().goesOn]).toEqual([0, true])
    const usual = it.up.skills
    it.now().asBefore(false)
    expect([it.now().sheet.open.skills, it.now().goesOn, it.up.skills]).toEqual([3, false, undefined])
    // Whoever chooses by hand is left alone, whatever else they choose.
    it.press(pressSkill(it.up, it.now().sheet, 'skill.fly'))
    it.now().plan({ ...it.up, raise: ['str'] })
    expect(it.up.skills).toEqual({ 'skill.fly': 1 })
    it.now().asBefore()
    expect(it.up.skills).toEqual(usual)
    const { skills } = it.state.creatures[it.id]!
    // Only what they have learned already, as long as there is enough of it.
    expect(Object.keys(it.up.skills!).filter((s) => !skills[s.replace('skill.', '')])).toEqual([])
  })
  it('going on as before never begins a new skill: what finds no place stays open', () => {
    // A human fighter of level 2: two points a level for the class and one for a human, no more than 2 in one skill. One is spent.
    const it = begin('fighter', 2, 0, (hero) => { hero.skills = { climb: 1 } })
    expect(it.now().sheet.skills.room).toBe(5)
    it.now().asBefore!()
    expect(it.up.skills).toEqual({ 'skill.climb': 1 })
    expect(it.now().sheet.open.skills).toBe(4)
    expect([it.now().goesOn, canGoOn(it.now().sheet)]).toEqual([true, true])
    // Without a skill that has room there is nothing to go on with, so the button is not there.
    for (const skills of [{}, { climb: 2 }] as Record<string, number>[]) expect(canGoOn(begin('fighter', 2, 0, (hero) => { hero.skills = skills }).now().sheet)).toBe(false)
  })
  it('two points in one skill are told once, with their number', () => {
    const climb = { id: 'skill.climb', name: 'Climb' }
    const swim = { id: 'skill.swim', name: 'Swim' }
    expect(inPlaces([climb, swim, climb], 4)).toEqual({ told: [{ it: climb, times: 2 }, { it: swim, times: 1 }], open: 1 })
    // The same feat for two weapons is two things.
    const [club, bow] = ['Club', 'Longbow'].map((name) => ({ id: 'feature.weapon-focus', name: `Weapon Focus (${name})` }))
    expect(inPlaces([club!, bow!], 2)).toEqual({ told: [{ it: club, times: 1 }, { it: bow, times: 1 }], open: 0 })
    expect(inPlaces([climb, climb], 1).open).toBe(0)
  })
  it('the favored class brings a hit point or a skill point', () => {
    const it = begin('fighter', 3, 9000, (hero) => { hero.favored = { 'class.fighter': { hp: 3, skills: 0 } }; hero.skills = { climb: 3, intimidate: 3, swim: 2, ride: 1 } })
    it.now().rise('class.fighter')
    const { room } = it.now().sheet.skills
    expect(left(it.now())['skills']).toBe(0)
    expect(it.now().bonus).toMatchObject({ name: 'Fighter', picked: 'hp' })
    it.now().favor('skill')
    // The point more goes on as before, too, and comes back out with the gift.
    expect([it.now().sheet.skills.room, it.now().sheet.open.skills]).toEqual([room + 1, 0])
    it.now().favor('hp')
    expect([it.now().sheet.skills.room, it.now().bonus!.picked]).toEqual([room, 'hp'])
    expect([it.now().sheet.open.skills, it.now().sheet.problem]).toEqual([0, null])
  })
  it('from level 2 on the favored class brings what it brought the level before, until the player says otherwise', () => {
    const at = (favored: NonNullable<GameState['creatures'][string]['favored']>, into = 'class.fighter') => {
      const it = begin('fighter', 3, 9000, (hero) => { hero.favored = favored; hero.skills = { climb: 3, intimidate: 3, swim: 2, ride: 1 } })
      it.now().rise(into)
      return it
    }
    const points = (it: ReturnType<typeof at>) => [it.now().bonus?.picked ?? null, left(it.now())['skills']]
    const hardy = at({ 'class.fighter': { hp: 3, skills: 0 } })
    const clever = at({ 'class.fighter': { hp: 0, skills: 3 } })
    expect([points(hardy), points(clever)]).toEqual([['hp', 0], ['skill', 0]])
    // The skill point more goes on as before, like the others.
    const { room } = clever.now().sheet.skills
    clever.now().favor('hp')
    expect(clever.now().sheet.skills.room).toBe(room - 1)
    // The last one counts, not the most.
    expect(points(at({ 'class.fighter': { hp: 2, skills: 1, last: 'skill' } }))[0]).toBe('skill')
    // Older saves do not know which was the last.
    expect(points(at({ 'class.fighter': { hp: 1, skills: 2 } }))[0]).toBe('skill')
    // Nothing was ever chosen, or it is another class: then there is nothing to go on with.
    expect([at({ 'class.fighter': { hp: 0, skills: 0 } }), at({ 'class.fighter': { hp: 3, skills: 0 } }, 'class.rogue')].map((it) => it.up.favored)).toEqual([undefined, undefined])
    hardy.now().favor('hp')
    expect(points(hardy)).toEqual([null, 1])
  })
})
