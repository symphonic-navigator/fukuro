import { prepare, SceneSchema, type Scene, type SceneCreature } from '@fukuro/crpg'
import { isOpen, lastingPicks, look, openPicks, skillRanks, spellbooks } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { faceOf } from '../src/game/symbols.ts'
import { chaptersOf, nextOpen } from '../src/game/chapters.ts'
import { forWhich, featCards, pickCards, POSSIBLE, pressFeat, pressPick, pressSkill, pressSpell, sift, skillWorths, type Card, type Pressed } from '../src/game/picking.ts'
import { lookOf, voiceOf } from '../src/game/looks.ts'
import { CLOTHS, chosenIn, Making, type MakingDeps } from '../src/game/making.ts'
import { readScene, writeScene } from '../src/scene-file.ts'

const content = loadRules()
const scene = (chosen: SceneCreature['chosen'] = true): Scene => SceneSchema.parse({ name: 'Jetty', size: [8, 8], creatures: [
  { key: 'guard', hero: hero('fighter', 2, 'Guard'), side: 'bystanders', at: [1, 1] },
  { key: 'me', hero: { ...hero('fighter', 1, 'Nobody'), ancestry: 'ancestry.human' }, chosen, at: [3, 3], money: 5 },
] })
function start(chosen?: SceneCreature['chosen'], from = scene(chosen), more: Partial<MakingDeps> = {}) {
  const ends: (Scene | null)[] = []
  const making = new Making(from, { content, changed: () => {}, done: (it) => ends.push(it), ...more })
  return { making, ends }
}
/** Numbers that look like chance and are always the same. */
function dice(seed = 7) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }
/** Somebody complete of this class: the rest is up to fate. */
function whole(kind: string, chosen?: SceneCreature['chosen']) {
  const it = start(chosen)
  it.making.kind(kind)
  it.making.archetype(null)
  it.making.fate(dice())
  return it
}
const open = (making: Making) => chaptersOf(making).filter((it) => it.left > 0).map((it) => it.id)
const press = (making: Making, pressed: Pressed) => { if (!('plan' in pressed)) throw new Error(JSON.stringify(pressed)); making.plan(pressed.plan) }
const feat = (making: Making, id: string, what?: string) => press(making, pressFeat(making.made.picks, making.sheet, content, `feature.${id}`, what))

describe('the player makes a hero', () => {
  it('a skill says what a point would make of it, even when all points are spent', () => {
    // Apprentice: +1 to Spellcraft. Intelligence 16 gives +3, the rank +1, a skill of the class +3.
    const { making } = start()
    making.kind('hero-kind.wizard')
    making.set({ scores: { ...making.choice.scores, int: 16 } })
    expect(skillWorths(making).get('skill.spellcraft')).toMatchObject({ now: null, then: '+7' })
    expect(skillWorths(making).get('skill.spellcraft')!.made.map((it) => it.value).sort()).toEqual(['+1', '+3', '+3'])
    // Not of the class, and nobody has to learn it first: only the rank is added.
    expect(skillWorths(making).get('skill.stealth')).toMatchObject({ now: '+0', then: '+1' })
    for (const id of ['spellcraft', 'knowledge-arcana', 'knowledge-religion', 'climb', 'swim', 'bluff'].map((it) => `skill.${it}`)) { const pressed = pressSkill(making.picks, making.sheet, id); if ('plan' in pressed) making.plan(pressed.plan) }
    expect(skillWorths(making).get('skill.spellcraft')).toMatchObject({ now: '+7', then: null })
    expect(skillWorths(making).get('skill.stealth')).toMatchObject({ now: '+0', then: '+1' })
  })
  it('whom chance makes is between 25 and 35, and nobody gets the eyes of an animal by it', () => {
    const { making } = start()
    const random = dice(3)
    for (let i = 0; i < 200; i++) {
      making.surprise(random)
      expect(making.shape['age']).toBeGreaterThanOrEqual(25)
      expect(making.shape['age']).toBeLessThanOrEqual(35)
      expect(['cat', 'goat']).not.toContain(making.choice.looks.pupil)
      expect(['glowing', 'infernal']).not.toContain(making.choice.looks.iris)
      expect(making.choice.looks.eyeGlow).toBe('none')
    }
  })
  it('the pupils of a cat and eyes that glow are there for everybody who wants them', () => {
    const { making, ends } = whole('hero-kind.wizard')
    expect(making.gazes('pupil').map((it) => it.id)).toEqual(['round', 'cat', 'star', 'veiled'])
    expect(making.gazes('eyeGlow').map((it) => it.id)).toEqual(['none', 'glowing'])
    // Whether an eye glows is a choice of its own, so no iris is called like that.
    expect(making.gazes('iris').map((it) => it.id)).toEqual(['plain', 'rays', 'ringed', 'sunburst', 'infernal'])
    making.look({ pupil: 'cat', eyeGlow: 'glowing' })
    making.begin()
    const { state, ids } = prepare(ends[0]!, content)
    expect(look(state, content, (w) => lookOf(w, ids['me']!))).toMatchObject({ pupil: 'cat', eyeGlow: 'glowing' })
  })
  it('an older hero whose iris glowed comes back with eyes that glow', () => {
    const older = scene()
    const entry = older.creatures.find((c) => c.chosen)!
    const again = (iris: string) => new Making({ ...older, creatures: [{ ...entry, hero: { ...entry.hero!, looks: { iris } } }] }, { content, changed: () => {}, done: () => {} }).choice.looks
    expect(again('glowing')).toMatchObject({ iris: 'plain', eyeGlow: 'glowing' })
    expect(again('infernal')).toMatchObject({ iris: 'infernal', eyeGlow: 'glowing' })
    expect(again('rays')).toMatchObject({ iris: 'rays', eyeGlow: 'none' })
  })
  it('finds the hero who is left to the player', () => {
    expect(chosenIn(scene())?.key).toBe('me')
    expect(chosenIn(scene(false))).toBeNull()
  })
  it('begins with nobody: everything is open, and the game does not begin like this', () => {
    const { making, ends } = start({ peoples: ['human', 'dwarf'] })
    expect([making.choice.said, making.choice.name, making.stage, making.untouched]).toEqual([[], '', 'shadow', true])
    expect(open(making)).toEqual(['species', 'sex', 'looks', 'background', 'stands', 'name', 'class', 'archetype', 'scores', 'skills', 'feats'])
    expect(chaptersOf(making).map((it) => it.value).filter((it) => it !== null)).toEqual([])
    expect([making.left, making.total('str'), making.wrong]).toEqual([20, 10, expect.stringContaining('Still open: Species, Sex')])
    making.begin()
    expect(ends).toEqual([])
  })
  it('nobody has to choose where there is only one', () => {
    expect(start().making.has('species')).toBe(true)
    expect(start(['rogue']).making.has('class')).toBe(true)
  })
  it('knows how much there is to pick as soon as species and class are known', () => {
    const { making } = start({ peoples: ['human', 'dwarf'] })
    making.kind('hero-kind.fighter')
    const left = () => Object.fromEntries(chaptersOf(making).map((it) => [it.id, it.left]))
    expect(left()).toMatchObject({ feats: 1, skills: 1 })
    making.people('ancestry.human')
    // Feats: one of the first level, one as a human, one of the class. Skills: 2 points, 1 as a human, and what the favored class brings.
    expect(left()).toMatchObject({ feats: 3, skills: 4, scores: 21 })
    making.people('ancestry.dwarf')
    expect(left()).toMatchObject({ feats: 2, skills: 3, scores: 20 })
    // A cleric has two domains and no list to learn; a wizard writes a book: 3 spells, and none more with Intelligence 10.
    making.kind('hero-kind.cleric')
    expect([left()['pick:domain'], left()['spells']]).toEqual([2, undefined])
    making.kind('hero-kind.wizard')
    expect([left()['pick:school'], left()['spells']]).toEqual([1, 3])
  })
  it('goes on with the next open chapter, and around', () => {
    const { making } = start()
    expect([nextOpen(making)?.id, nextOpen(making, 'sex')?.id, nextOpen(making, 'feats')?.id]).toEqual(['sex', 'looks', 'sex'])
    making.fate(dice())
    expect(nextOpen(making)).toBeNull()
  })
  it('fate chooses the rest, leaves what is chosen, and is one step back', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { making, ends } = start({ peoples: ['human', 'dwarf'] })
      making.kind('hero-kind.wizard')
      making.set({ name: 'Mira' })
      for (const _ of [1, 2]) making.step('con', 1)
      const before = making.choice
      making.fate(dice(seed))
      expect([making.wrong, making.left, making.choice.kind, making.choice.name]).toEqual([null, 0, 'hero-kind.wizard', 'Mira'])
      expect(making.choice.scores.con).toBeGreaterThanOrEqual(12)
      making.undo()
      expect(making.choice).toBe(before)
      making.fate(dice(seed))
      making.begin()
      const me = ends[0]!.creatures.find((c) => c.key === 'me')!
      // What the scene says about them stays.
      expect(me).toMatchObject({ at: [3, 3], money: 5, hero: { name: 'Mira', background: expect.stringMatching(/^background\./) } })
      expect(ends[0]!.creatures[0]).toEqual(scene().creatures[0])
    }
  })
  it('fate gives the best score to what an archetype casts with', () => {
    // A witch casts with Intelligence, a defiant one with Charisma.
    for (const [archetype, best] of [[null, 'int'], ['archetype.defiant-witch', 'cha']] as const) {
      const { making } = start()
      making.kind('hero-kind.witch')
      making.archetype(archetype)
      making.fate(dice())
      const { scores } = making.choice
      expect([Object.entries(scores).sort(([, a], [, b]) => b - a)[0]![0], making.choice.freeScore, making.wrong]).toEqual([best, best, null])
    }
  })
  it('takes steps back, and all small steps of one slider at once', () => {
    const { making } = start()
    making.background('background.fisher')
    for (const age of [40, 45, 50]) making.slide('age', age)
    making.undo()
    expect([making.shape['age'] === 50, making.choice.background]).toEqual([false, 'background.fisher'])
    making.undo()
    expect([making.choice.background, making.has('background'), making.canUndo]).toEqual([null, false, false])
  })
  it('goes on with somebody who was left half done', () => {
    const { making } = start()
    making.set({ name: 'Mira' })
    const again = start(true, scene(), { from: making.choice }).making
    expect([again.choice.name, again.untouched]).toEqual(['Mira', false])
    again.anew()
    expect(again.untouched).toBe(true)
  })
  it('is a shadow, then of clay, then a person, and tries things on', () => {
    const { making } = start({ peoples: ['human', 'dwarf'] })
    const skin = () => making.scene.creatures.find((c) => c.key === 'me')!.hero!.looks!['skin']
    const [dark] = [skin()]
    making.try('class', 'hero-kind.wizard')
    expect([making.scene.creatures.find((c) => c.key === 'me')!.hero!.classes[0]!.id, making.has('class'), making.canUndo]).toEqual(['class.wizard', false, false])
    making.try(null)
    expect(skin()).toBe(dark)
    making.people('ancestry.dwarf')
    expect([making.stage, skin() === dark]).toEqual(['clay', false])
    making.be({ skin: '#553322' })
    expect([making.stage, skin()]).toEqual(['person', '#553322'])
  })
  it('stands for something: the letters come from the content', () => {
    const { making } = start()
    expect([making.compass, chaptersOf(making).find((it) => it.id === 'stands')!.value]).toEqual([[['LG', 'NG', 'CG'], ['LN', 'N', 'CN'], ['LE', 'NE', 'CE']], null])
    making.align('CG')
    expect(chaptersOf(making).find((it) => it.id === 'stands')!.value).toBe('Chaotic good')
    making.align('N')
    expect(chaptersOf(making).find((it) => it.id === 'stands')!.value).toBe('Neutral')
  })
  it('knows names, and writes one letter after the other', () => {
    const { making } = start()
    making.figure('figure.person-woman')
    making.anotherName()
    expect(making.choice.name).toBe('Marit')
    making.figure('figure.person-man')
    making.anotherName()
    expect(making.choice.name).toBe('Anselm')
    making.set({ name: '' })
    for (const c of 'ANNA-LENA') making.letter(c)
    expect(making.choice.name).toBe('Anna-Lena')
    making.erase()
    expect(making.choice.name).toBe('Anna-Len')
    const own = start({ names: ['Ada', 'Bea'] }).making
    for (const name of ['Ada', 'Bea', 'Ada']) { own.anotherName(); expect(own.choice.name).toBe(name) }
  })
  it('puts name, words, class and looks into the scene, and they come back from its file', () => {
    const { making, ends } = whole('hero-kind.wizard')
    making.set({ name: '  Mira ' })
    making.figure('figure.person-woman')
    making.be({ shape: '', skin: '#553322', hair: '#16110f', style: 'topknot', beard: 'none', eyes: '#3f73a6', outfit: 'leather', trim: '#c9a13b' })
    making.look({ otherEye: '#c98a1e', iris: 'rays', pupil: 'cat' })
    making.slide('weight', 0.35)
    making.slide('height', 172)
    making.slide('age', 61)
    making.begin()
    const text = writeScene(ends[0]!, () => undefined)
    const read = readScene(text, content)
    if (!read.ok) throw new Error(read.problem)
    const { state, ids } = prepare(read.scene, content)
    const creature = state.creatures[ids['me']!]!
    expect(creature).toMatchObject({ name: 'Mira', pronoun: 'she', side: 'heroes', controller: 'player', progressions: [{ id: 'class.wizard', level: 1 }] })
    look(state, content, (w) => {
      expect(lookOf(w, creature.id)).toMatchObject({ asset: 'figure.person-woman', skin: '#553322', hair: '#16110f', style: 'topknot', eyes: '#3f73a6', otherEye: '#c98a1e', iris: 'rays', pupil: 'cat', clothes: 'leather', trim: '#c9a13b', shape: 'height 172, weight 0.35, age 61', weapon: 'staff' })
      expect(faceOf(w, creature.id)).toMatchObject({ skin: '#553322', hair: '#16110f' })
    })
  })
  it('a hero who is called like somebody else does not look like them', () => {
    const { making } = start()
    making.set({ name: 'Brana' })
    const { state, ids } = making.prepared
    look(state, content, (w) => expect(lookOf(w, ids['me']!).asset).toBe('figure.person-woman'))
    expect(voiceOf(state.creatures[ids['me']!], content)).not.toBe('brana')
  })
  it('the pronouns follow the figure, whatever the scene says', () => {
    const { making } = start()
    const pronoun = () => making.scene.creatures.find((c) => c.key === 'me')!.hero!.pronoun
    expect(pronoun()).toBe('she')
    making.figure('figure.person-man')
    expect(pronoun()).toBe('he')
    making.figure('figure.person-woman')
    expect(pronoun()).toBe('she')
    const other = scene()
    other.creatures.find((c) => c.key === 'me')!.hero!.pronoun = 'they'
    const { making: theirs } = start(true, other)
    theirs.figure('figure.person-man')
    expect(theirs.scene.creatures.find((c) => c.key === 'me')!.hero!.pronoun).toBe('he')
  })
  it('clothes change with the class until somebody chooses others', () => {
    const { making } = start()
    making.kind('hero-kind.rogue')
    expect(making.choice.looks.cloth).toBe('#2f4f43')
    // A wizard's coat is not chosen as long as somebody only looks at it.
    making.try('class', 'hero-kind.wizard')
    expect(making.choice.looks.cloth).toBe('#2f4f43')
    making.look({ cloth: CLOTHS[7]! })
    making.kind('hero-kind.cleric')
    expect(making.choice.looks.cloth).toBe(CLOTHS[7])
  })
  it('other clothes, chosen by hand, stay when the class changes', () => {
    const { making } = start()
    making.kind('hero-kind.wizard')
    expect(making.choice.looks.outfit).toBe('mage-coat')
    making.look({ outfit: 'traveller' })
    making.kind('hero-kind.fighter')
    expect(making.choice.looks.outfit).toBe('traveller')
  })
  it('sliders change one line of the save, and nothing else', () => {
    const { making } = start()
    making.slide('weight', 0.5)
    making.slide('noseLength', -3)
    expect(making.choice.looks.shape).toBe('weight 0.5, noseLength -1')
    making.asBegun(['noseLength'])
    expect(making.choice.looks.shape).toBe('weight 0.5')
    expect([making.begun(['weight']), making.begun(['noseLength'])]).toEqual([false, true])
    making.asBegun(['weight'])
    expect(making.scene.creatures.find((c) => c.key === 'me')!.hero!.looks).not.toHaveProperty('shape')
  })
  it('knows which kind of face it is, until somebody changes it', () => {
    const { making } = start()
    expect(making.face).toBe('Classic')
    making.face = 'Sharp'
    expect(making.face).toBe('Sharp')
    making.slide('weight', 1)
    expect(making.face).toBe('Sharp')
    making.slide('lips', 0.9)
    expect(making.face).toBeNull()
  })
  it('another figure keeps what was changed, but not what makes a woman or a man', () => {
    const { making } = start()
    making.slide('build', 0.3)
    making.slide('weight', 0.5)
    making.figure('figure.person-man')
    expect([making.shape['build'], making.shape['height'], making.shape['weight'], making.choice.looks.style]).toEqual([1, 182, 0.5, 'tousled'])
  })
  it('any hero by chance comes back from the save as they were', () => {
    const random = dice()
    for (let i = 0; i < 30; i++) {
      const { making } = start()
      if (i % 2) making.figure('figure.person-man')
      making.surprise(random)
      const { making: again } = start(true, making.scene)
      expect(again.choice.looks).toEqual(making.choice.looks)
      expect(again.shape).toEqual(making.shape)
    }
  })
  it('a hero from before there were sliders gets the new figure, and old hair becomes the usual one', () => {
    const old = scene()
    old.creatures.find((c) => c.key === 'me')!.hero!.looks = { figure: 'figure.man', style: 'swept', hair: '#16110f', skin: '#553322', cloth: '#7d2430' }
    const { making } = start(true, old)
    expect(making.choice.looks).toMatchObject({ figure: 'figure.person-man', style: 'tousled', hair: '#16110f', skin: '#553322', shape: '' })
  })
  it('scores cost points, there are only 20, and all begin at 10', () => {
    const { making } = start()
    // 16 costs 10 points, 17 costs 13, 18 costs 17.
    for (let i = 0; i < 6; i++) making.step('str', 1)
    expect([making.total('str'), making.left, making.priceOf('str')]).toEqual([16, 10, 3])
    making.gift('str')
    expect([making.total('str'), making.gifted]).toEqual([18, ['str']])
    making.gift('dex')
    expect([making.total('str'), making.total('dex')]).toEqual([16, 12])
    making.gift('dex')
    expect(making.gifted).toEqual([])
    for (let i = 0; i < 9; i++) making.step('cha', -1)
    // 7 gives 4 points back, and lower does not go.
    expect([making.choice.scores.cha, making.left, making.canStep('cha', -1)]).toEqual([7, 14, false])
  })
  it('a score that nobody has said to be gifted counts as it is', () => {
    const { making } = start()
    making.kind('hero-kind.fighter')
    const strength = () => { const { state, ids } = making.prepared; return look(state, content, (w) => w.stat(ids['me']!, 'score.str').total) }
    expect(strength()).toBe(10)
    making.gift('str')
    expect(strength()).toBe(12)
  })
  it('does not begin without a name', () => {
    const { making, ends } = whole('hero-kind.fighter')
    making.set({ name: ' ' })
    expect(making.wrong).toBe('Still open: Name, portrait.')
    making.begin()
    expect(ends).toEqual([])
    making.cancel()
    expect(ends).toEqual([null])
  })
  describe('tags', () => {
    const card = (id: string, tags: string[], because: string | null = null): Card => ({ id, name: id, text: '', glyph: 'star', group: tags[0]!, tags, on: false, because })
    const cards = [card('cleave', ['Melee', 'Damage'], 'Needs STR 13.'), card('dodge', ['Defense']), card('reflexes', ['Melee', 'Defense']), card('aim', ['Ranged', 'Damage'])]
    const left = (on: string[]) => sift('feats', cards, on)
    it('several tags mean all of them, and each says how much would be left', () => {
      expect(left([]).count).toBe(4)
      expect(left(['Melee']).groups.map((it) => [it.name, it.cards.map((c) => c.id)])).toEqual([['Melee', ['reflexes', 'cleave']]])
      expect(Object.fromEntries(left(['Melee']).pills.map((it) => [it.tag, it.left]))).toEqual({ [POSSIBLE]: 1, Melee: 2, Ranged: 0, Defense: 1, Damage: 1 })
      expect(left(['Melee', 'Defense']).groups.flatMap((it) => it.cards.map((c) => c.id))).toEqual(['reflexes'])
      expect(left(['Melee', 'Ranged']).groups).toEqual([])
    })
    it('what cannot be chosen stays in sight, behind the others, unless somebody wants only what can', () => {
      expect(left([]).groups[0]!.cards.map((it) => it.id)).toEqual(['reflexes', 'cleave'])
      expect(left([POSSIBLE]).count).toBe(3)
    })
    it('a card says shortly what is missing', () => {
      const { making } = start()
      making.kind('hero-kind.fighter')
      expect(featCards(making.sheet, content).find((it) => it.id === 'feature.cleave')!.because).toBe('Needs STR 13, Power Attack.')
    })
    it('everything there is to choose has a group', () => {
      const { making } = start()
      making.kind('hero-kind.wizard')
      expect(featCards(making.sheet, content).filter((it) => it.group === 'Other').map((it) => it.id)).toEqual([])
    })
  })

  describe('feats, skills and spells', () => {
    const spec = (making: Making) => making.made.spec
    it('a feat goes into the narrowest place, and what needs more says so', () => {
      const { making } = start()
      making.kind('hero-kind.fighter')
      expect([spec(making).feats, spec(making).classes[0]!.choices]).toEqual([[], { 'bonus-feat': [] }])
      feat(making, 'point-blank-shot')
      feat(making, 'precise-shot')
      expect([spec(making).classes[0]!.choices!['bonus-feat'], spec(making).feats]).toEqual([['feature.point-blank-shot'], ['feature.precise-shot']])
      expect(pressFeat(making.made.picks, making.sheet, content, 'feature.power-attack')).toEqual({ say: 'Power Attack needs STR 13.' })
      feat(making, 'toughness')
      expect(pressFeat(making.made.picks, making.sheet, content, 'feature.iron-will')).toEqual({ say: 'All places are taken. Take one out first.' })
      // Whatever stands on it goes with it.
      feat(making, 'point-blank-shot')
      expect([spec(making).classes[0]!.choices!['bonus-feat'], spec(making).feats]).toEqual([[], ['feature.toughness']])
    })
    it('a feat of battle has no place left where only other feats go', () => {
      const { making } = start({ peoples: ['dwarf'] })
      making.kind('hero-kind.fighter')
      feat(making, 'toughness')
      expect(pressFeat(making.made.picks, making.sheet, content, 'feature.iron-will')).toEqual({ say: 'The place that is left is for other feats.' })
      feat(making, 'improved-initiative')
      expect(making.open.feats + making.open.choices.length).toBe(0)
    })
    it('a feat for one weapon asks for which', () => {
      const { making } = start()
      making.kind('hero-kind.fighter')
      expect(pressFeat(making.made.picks, making.sheet, content, 'feature.weapon-focus')).toEqual({ ask: 'feature.weapon-focus' })
      feat(making, 'weapon-focus', 'item.club')
      expect([spec(making).classes[0]!.choices!['bonus-feat'], chaptersOf(making).find((it) => it.id === 'feats')!.value]).toEqual([['feature.weapon-focus:item.club'], 'Weapon Focus (Club)'])
      expect(featCards(making.sheet, content).find((it) => it.id === 'feature.weapon-focus')!.on).toBe(true)
    })
    it('and names the weapon the class begins with', () => {
      const { making } = start({ peoples: ['dwarf'] })
      making.kind('hero-kind.fighter')
      const { state, id } = making.as()
      const [first] = forWhich(state, content, id, { id: 'feature.weapon-focus' })
      const held = Object.values(state.items).find((it) => it.where.at === 'worn' && it.where.slot === 'main-hand')!
      expect(first).toMatchObject({ value: held.base, mine: 'in set I', ready: true })
    })
    it('another class keeps what still fits, and what belongs to the class is open again', () => {
      const { making } = start()
      making.kind('hero-kind.fighter')
      feat(making, 'improved-initiative')
      feat(making, 'toughness')
      press(making, pressSkill(making.made.picks, making.sheet, 'skill.climb'))
      making.archetype('archetype.two-handed-fighter')
      expect(spec(making).classes[0]!.archetypes).toEqual(['archetype.two-handed-fighter'])
      making.kind('hero-kind.wizard')
      expect([spec(making).feats, spec(making).skills, making.has('archetype'), spec(making).classes[0]!.archetypes]).toEqual([['feature.toughness'], { climb: 1 }, false, undefined])
    })
    it('drops a pick when the archetype takes that choice away, and knows it again without the archetype', () => {
      const { making } = start()
      making.kind('hero-kind.ranger')
      const enemies = () => spec(making).classes[0]!.choices?.['favored-enemy']
      making.plan({ ...making.picks, choices: { 'class.ranger': { 'favored-enemy': ['feature.favored-enemy:undead'] } } })
      expect(enemies()).toEqual(['feature.favored-enemy:undead'])
      making.archetype('archetype.field-operative')
      expect([enemies(), making.made.faults]).toEqual([undefined, []])
      making.archetype(null)
      expect(enemies()).toEqual(['feature.favored-enemy:undead'])
    })
    it('skills cost a point each, and there are no more than there are', () => {
      const { making } = start()
      making.kind('hero-kind.fighter')
      for (const id of ['climb', 'swim', 'stealth']) press(making, pressSkill(making.made.picks, making.sheet, `skill.${id}`))
      expect(pressSkill(making.made.picks, making.sheet, 'skill.ride')).toEqual({ say: 'All points are spent. Take one back first.' })
      // The first level brings a hit point or a skill point for the favored class.
      making.favor('skill')
      press(making, pressSkill(making.made.picks, making.sheet, 'skill.intimidate'))
      expect(open(making)).not.toContain('skills')
      const { state, ids } = making.prepared
      // Intimidate is a skill of the class: 1 rank and 3.
      expect(look(state, content, (w) => [w.stat(ids['me']!, 'skill.intimidate').total, skillRanks(w, ids['me']!, 'climb')])).toEqual([4, 1])
    })
    it('a favored class brings a hit point, if they say so', () => {
      const { making } = start()
      making.kind('hero-kind.fighter')
      const hp = () => { const { state, ids } = making.prepared; return look(state, content, (w) => w.stat(ids['me']!, 'hp').total) }
      expect(hp()).toBe(10)
      making.favor('hp')
      expect(hp()).toBe(11)
    })
    it('a favored enemy is chosen out of all kinds, and another one takes its place', () => {
      const { making } = start()
      making.kind('hero-kind.ranger')
      const group = () => making.sheet.picks.find((it) => it.shelf !== 'feat' && it.shelf.choice === 'favored-enemy')!
      const cards = () => pickCards(group(), content)
      expect(cards().map((it) => it.name)).toEqual(Object.values(content.feature('feature.favored-enemy').asks!).map((it) => it.name))
      expect(cards().filter((it) => it.on || it.because)).toEqual([])
      for (const kind of ['evil-outsiders', 'undead']) press(making, pressPick(making.made.picks, group(), content, `feature.favored-enemy:${kind}`))
      expect([spec(making).classes[0]!.choices!['favored-enemy'], cards().filter((it) => it.on).map((it) => it.name)]).toEqual([['feature.favored-enemy:undead'], ['Undead']])
      expect(chaptersOf(making).find((it) => it.id === 'pick:favored-enemy')).toMatchObject({ value: 'Undead', left: 0 })
      press(making, pressPick(making.made.picks, group(), content, 'feature.favored-enemy:undead'))
      expect(spec(making).classes[0]!.choices!['favored-enemy']).toEqual([])
    })
    it('a draconic bloodline asks which dragon, and brings its scales', () => {
      const { making } = start()
      making.figure('figure.person-woman')
      making.be({ skin: '#e3b38f' })
      making.kind('hero-kind.sorcerer')
      const group = () => making.sheet.picks.find((it) => it.shelf !== 'feat' && it.shelf.choice === 'bloodline')!
      const take = (id: string, what?: string) => { const did = pressPick(making.made.picks, group(), content, id, what); press(making, did); return did }
      const shown = () => { const { state, ids } = making.prepared; return look(state, content, (w) => lookOf(w, ids['me']!)) as Record<string, unknown> }
      const mine = () => making.scene.creatures.find((c) => c.key === 'me')!.hero!.looks!
      expect([making.scales, making.scaled, shown()['scales']]).toEqual([[], '', undefined])
      expect(pressPick(making.made.picks, group(), content, 'feature.draconic-bloodline')).toEqual({ ask: 'feature.draconic-bloodline' })
      take('feature.draconic-bloodline', 'gold')
      expect(making.scales.map((it) => it.id)).toEqual(['temples', 'throat', 'stardust', 'one-side', 'none'])
      expect(shown()).toMatchObject({ scales: 'temples', scaleColor: '#e0ab32', scaleSheen: 'metal' })
      // Nobody has chosen that, so it is not written down, and another dragon has other scales.
      expect(mine()).not.toHaveProperty('scales')
      take('feature.draconic-bloodline')
      expect([making.scales, shown()['scales']]).toEqual([[], undefined])
      take('feature.draconic-bloodline', 'green')
      expect(shown()).toMatchObject({ scales: 'temples', scaleColor: '#35703a' })
      expect(shown()['scaleSheen']).toBeUndefined()
      making.look({ scales: 'one-side', scaleColor: '#5b3a7a' })
      expect([making.scaled, shown()['scales'], shown()['scaleColor']]).toEqual(['one-side', 'one-side', '#5b3a7a'])
      making.look({ scales: 'none' })
      expect([making.scaled, shown()['scales']]).toEqual(['none', 'none'])
      // Without the blood there are none, whatever was chosen before.
      making.look({ scales: 'throat' })
      take('feature.fey-bloodline')
      expect([making.scales, shown()['scales']]).toEqual([[], undefined])
      expect(mine()).not.toHaveProperty('scales')
    })
    it('a school changes hands, two domains do not', () => {
      const { making } = start()
      const group = (choice: string) => making.sheet.picks.find((it) => it.shelf !== 'feat' && it.shelf.choice === choice)!
      making.kind('hero-kind.wizard')
      const [first, second] = group('school').options
      for (const it of [first!, second!]) press(making, pressPick(making.made.picks, group('school'), content, it.id))
      expect(spec(making).classes[0]!.choices!['school']).toEqual([second!.id])
      making.kind('hero-kind.cleric')
      // Chaos wants somebody chaotic, so only those that fit now are asked.
      const [a, b, c] = group('domain').options.filter((it) => it.because.length === 0)
      for (const it of [a!, b!]) press(making, pressPick(making.made.picks, group('domain'), content, it.id))
      expect(pressPick(making.made.picks, group('domain'), content, c!.id)).toEqual({ say: 'All places are taken. Take one out first.' })
    })
    it('a wizard writes a book, and nothing is asked about cantrips or the first day', () => {
      const { making, ends } = whole('hero-kind.wizard')
      expect(making.sheet.spells.map((it) => [it.kind, it.upTo])).toEqual([['known', true]])
      const [mine] = making.sheet.spells[0]!.rows.filter((it) => it.now > 0)
      press(making, pressSpell(making.made.picks, making.sheet.spells[0]!, mine!.id))
      expect(making.wrong).toBe('Still open: Spells.')
      press(making, pressSpell(making.made.picks, making.sheet.spells[0]!, mine!.id))
      making.begin()
      const { state, ids } = prepare(ends[0]!, content)
      const id = ids['me']!
      // The day is still to be prepared, and every slot can be filled at once.
      expect(state.creatures[id]!.spellbooks['class.wizard']).toMatchObject({ prepared: [], fresh: true })
      expect(look(state, content, (w) => [isOpen(lastingPicks(openPicks(w, id))), isOpen(openPicks(w, id))])).toEqual([false, true])
    })
    it('where the scene begins with a fight, the day is prepared for them', () => {
      const { making, ends } = start(true, scene(), { daybreak: false })
      making.kind('hero-kind.cleric')
      making.fate(dice())
      making.begin()
      const { state, ids } = prepare(ends[0]!, content)
      expect(look(state, content, (w) => [isOpen(openPicks(w, ids['me']!)), spellbooks(w, ids['me']!).length])).toEqual([false, 1])
    })
    it('nobody is left with something to choose, whatever the class', () => {
      for (const kind of ['fighter', 'rogue', 'cleric', 'wizard']) {
        const { making } = whole(`hero-kind.${kind}`)
        const { state, ids } = making.prepared
        expect([making.wrong, look(state, content, (w) => isOpen(lastingPicks(openPicks(w, ids['me']!))))], kind).toEqual([null, false])
      }
    })
  })
  it('what the scene gives them is in their hands, and the things of the class are there too', () => {
    const { making } = start({ kinds: ['fighter', 'wizard', 'cleric', 'rogue'], with: [{ item: 'item.club' }] })
    for (const { id, equipment } of making.kinds) {
      making.kind(id)
      const { state, ids } = making.prepared
      const items = Object.values(state.items)
      const hands = items.filter((it) => it.where.at === 'worn' && it.where.creature === ids['me'] && it.where.slot === 'main-hand')
      expect(hands.map((it) => it.base)).toEqual(['item.club'])
      for (const { item } of equipment) expect(items.map((it) => it.base)).toContain(item)
    }
  })
  describe('the species they are born as', () => {
    it('is that of the scene, and there is nothing to choose if the scene names no other', () => {
      const { making } = start()
      expect([making.peoples.map((it) => it.name), making.choice.ancestry, making.birth]).toEqual([['Human'], 'ancestry.human', { freeScores: 1, bonusFeats: 1, bonusSkills: 1, features: [], open: [] }])
    })
    it('can be one of several, each with its own scores, traits and body', () => {
      const { making, ends } = start({ peoples: ['human', 'dwarf'] })
      making.slide('muscle', 0.4)
      making.people('ancestry.dwarf')
      // A dwarf: Constitution and Wisdom 2 higher, Charisma 2 lower.
      expect([making.total('con'), making.total('wis'), making.total('cha'), making.total('str')]).toEqual([12, 12, 8, 10])
      expect([making.shape['legs'], making.shape['muscle'], making.face]).toEqual([0.64, 0.4, 'Classic'])
      making.figure('figure.person-man')
      expect(making.shape['height']).toBeCloseTo(182 * 0.76, 0)
      making.face = making.faces[1]!
      expect(making.face).toBe(making.faces[1])
      making.fate(dice())
      making.begin()
      expect(ends[0]!.creatures.find((c) => c.key === 'me')!.hero).toMatchObject({ ancestry: 'ancestry.dwarf' })
      making.people('ancestry.elf')
      expect(making.choice.ancestry).toBe('ancestry.dwarf')
    })
    it('a trait instead of others: Dual Talent raises two scores and costs a feat and the skill points', () => {
      const { making } = start()
      making.kind('hero-kind.wizard')
      making.trait('feature.dual-talent')
      const left = () => Object.fromEntries(chaptersOf(making).map((it) => [it.id, it.left]))
      expect(left()).toMatchObject({ scores: 22, feats: 1, skills: 3 })
      making.gift('int')
      making.gift('con')
      expect([making.total('int'), making.total('con'), left()['scores']]).toEqual([12, 12, 20])
      // A third one takes the place of the last.
      making.gift('dex')
      expect(new Set(making.gifted)).toEqual(new Set(['int', 'dex']))
      making.trait('feature.silver-tongued')
      expect(making.choice.traits).toEqual(['feature.silver-tongued'])
      making.trait('feature.silver-tongued')
      expect([making.choice.traits, left()['feats']]).toEqual([[], 2])
    })
  })
  it('a scene can allow only some classes', () => {
    const { making } = start(['rogue', 'cleric'])
    expect([making.kinds.map((k) => k.id), making.choice.kind]).toEqual([['hero-kind.rogue', 'hero-kind.cleric'], 'hero-kind.rogue'])
  })
})
