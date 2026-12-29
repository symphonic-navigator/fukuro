import { prepare, SceneSchema, type Scene, type SceneCreature } from '@fukuro/crpg'
import { isOpen, look, openPicks, skillRanks } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { faceOf } from '../src/game/symbols.ts'
import { addRank, addSpell, togglePick } from '../src/game/level.ts'
import { lookOf, voiceOf } from '../src/game/looks.ts'
import { CLOTHS, chosenIn, Making } from '../src/game/making.ts'
import { readScene, writeScene } from '../src/scene-file.ts'

const content = loadRules()
const scene = (chosen: SceneCreature['chosen'] = true): Scene => SceneSchema.parse({ name: 'Jetty', size: [8, 8], creatures: [
  { key: 'guard', hero: hero('fighter', 2, 'Guard'), side: 'bystanders', at: [1, 1] },
  { key: 'me', hero: { ...hero('fighter', 1, 'Nobody'), ancestry: 'ancestry.human' }, chosen, at: [3, 3], money: 5 },
] })
function start(chosen?: SceneCreature['chosen'], from = scene(chosen)) {
  const ends: (Scene | null)[] = []
  const making = new Making(from, { content, changed: () => {}, done: (it) => ends.push(it) })
  return { making, ends }
}

describe('the player makes a hero', () => {
  it('finds the hero who is left to the player', () => {
    expect(chosenIn(scene())?.key).toBe('me')
    expect(chosenIn(scene(false))).toBeNull()
  })
  it('begins with a complete hero, so that nobody has to choose anything', () => {
    const { making, ends } = start()
    expect([making.choice.name, making.choice.kind, making.left, making.wrong]).toEqual(['Nobody', 'hero-kind.fighter', 0, null])
    making.begin()
    const me = ends[0]!.creatures.find((c) => c.key === 'me')!
    // What the scene says about them stays.
    expect(me).toMatchObject({ at: [3, 3], money: 5, hero: { name: 'Nobody', looks: { figure: 'figure.person-woman' } } })
    expect(ends[0]!.creatures[0]).toEqual(scene().creatures[0])
  })
  it('stands for something: the letters come from the content, and stop at the ends', () => {
    const { making, ends } = start()
    const [good, law] = making.stands
    expect([making.choice.alignment, good!.name, law!.name]).toEqual(['NG', 'Good and evil', 'Law and chaos'])
    making.stand(good!, 1)
    making.stand(law!, 1)
    expect(making.choice.alignment).toBe('LG')
    for (const _ of [1, 2, 3]) making.stand(good!, -1)
    making.begin()
    expect(ends[0]!.creatures.find((c) => c.key === 'me')!.hero!.alignment).toBe('LE')
  })
  it('knows names, and writes one letter after the other', () => {
    const { making } = start()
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
    const { making, ends } = start()
    making.set({ name: '  Mira ' })
    making.kind('hero-kind.wizard')
    making.look({ skin: '#553322', hair: '#16110f', style: 'topknot', eyes: '#3f73a6', outfit: 'leather', trim: '#c9a13b' })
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
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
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
  it('scores cost points, and there are only 20', () => {
    const { making } = start()
    // Fighter: Strength 16, and 18 with the choice of a human. 17 would cost 3 more points.
    expect([making.total('str'), making.canStep('str', 1)]).toEqual([18, false])
    making.step('dex', -1)
    expect(making.left).toBe(2)
    making.step('dex', -1)
    expect([making.left, making.canStep('str', 1)]).toEqual([3, true])
    making.step('str', 1)
    expect([making.left, making.total('str')]).toEqual([0, 19])
    making.usual()
    expect([making.left, making.total('str')]).toEqual([0, 18])
  })
  it('does not begin without a name', () => {
    const { making, ends } = start()
    making.set({ name: ' ' })
    expect(making.wrong).toContain('name')
    making.begin()
    expect(ends).toEqual([])
    making.cancel()
    expect(ends).toEqual([null])
  })
  describe('feats, skills and spells', () => {
    const shelf = (making: Making) => making.sheet.picks.find((g) => g.shelf === 'feat')!
    const feat = (making: Making, id: string) => {
      const { room, options } = shelf(making)
      const { way } = options.find((o) => o.id === `feature.${id}`)!
      making.plan(togglePick(making.made.picks, 'feat', `feature.${id}`, room, content, { way, prefer: making.things }))
      return making.made.spec.feats
    }
    it('one press on Precise Shot is enough for a human wizard, and the game begins with it', () => {
      const { making, ends } = start()
      making.kind('hero-kind.wizard')
      expect(feat(making, 'precise-shot')).toEqual(['feature.point-blank-shot', 'feature.precise-shot'])
      making.begin()
      expect(ends[0]!.creatures.find((c) => c.key === 'me')!.hero!.feats).toEqual(['feature.point-blank-shot', 'feature.precise-shot'])
    })
    it('begins only with a hero who has nothing left to choose, whatever the class', () => {
      const { making } = start()
      for (const { id } of making.kinds) {
        making.kind(id)
        const { state, ids } = making.prepared
        expect(look(state, content, (w) => isOpen(openPicks(w, ids['me']!))), id).toBe(false)
      }
      feat(making, 'toughness')
      making.empty('feats')
      expect(making.wrong).toContain('Still to choose: ')
      making.fillUp()
      expect(making.wrong).toBeNull()
    })
    it('a new feat takes the place of the oldest one, but never of one that another stands on', () => {
      const { making } = start()
      making.kind('hero-kind.wizard')
      expect(feat(making, 'point-blank-shot')).toEqual(['feature.dodge', 'feature.point-blank-shot'])
      expect(feat(making, 'rapid-shot')).toEqual(['feature.point-blank-shot', 'feature.rapid-shot'])
      expect(feat(making, 'precise-shot')).toEqual(['feature.point-blank-shot', 'feature.precise-shot'])
      // Without the first the second is not possible, either.
      feat(making, 'point-blank-shot')
      expect([making.made.spec.feats, making.made.open.feats]).toEqual([[], 2])
    })
    it('what was picked by hand stays when the scores change, and the rest follows them', () => {
      const { making } = start()
      making.kind('hero-kind.wizard')
      feat(making, 'precise-shot')
      for (const _ of [1, 2]) making.step('int', -1)
      expect(making.made.spec.feats).toEqual(['feature.point-blank-shot', 'feature.precise-shot'])
      // Intelligence 16 now: 2 skill points, 3, and 1 as a human.
      expect([Object.keys(making.made.spec.skills!).length, making.wrong]).toEqual([6, null])
      making.suggest('feats')
      expect(making.made.spec.feats).toEqual(['feature.improved-initiative', 'feature.dodge'])
      making.kind('hero-kind.fighter')
      expect([making.suggested('feats'), making.wrong]).toEqual([true, null])
    })
    it('a feat for one weapon is for the one the class carries', () => {
      const { making } = start()
      feat(making, 'weapon-focus')
      expect(making.made.open.feats).toBe(1)
      expect(feat(making, 'weapon-focus')).toContain('feature.weapon-focus:item.greatsword')
    })
    it('another spell in the book, and the slots fill themselves from it', () => {
      const { making } = start()
      making.kind('hero-kind.wizard')
      const written = () => making.sheet.spells.find((g) => g.upTo)!
      making.plan(addSpell(making.made.picks, written(), 'action.magic-missile', -1))
      expect(making.wrong).toBe('Still to choose: 1 spell.')
      making.plan(addSpell(making.made.picks, written(), 'action.grease', 1))
      const { known, prepared } = making.made.spec.spells!['class.wizard']!
      expect([known!.includes('action.grease'), prepared!.some((p) => p.spell === 'action.magic-missile'), prepared!.length, making.wrong]).toEqual([true, false, 6, null])
    })
    it('skills are put back and chosen anew', () => {
      const { making } = start()
      making.empty('skills')
      const { room } = making.sheet.skills
      // A fighter with Intelligence 10: 2 points, and 1 as a human.
      expect([making.made.open.skills, room]).toEqual([3, 3])
      making.plan(addRank(making.made.picks, 'skill.stealth', 1))
      making.fillUp()
      expect([Object.keys(making.made.spec.skills!), making.wrong]).toEqual([['stealth', 'climb', 'intimidate'], null])
      const { state, ids } = making.prepared
      // Intimidate is a skill of the class: 1 rank and 3, and Charisma 8.
      expect(look(state, content, (w) => [w.stat(ids['me']!, 'skill.intimidate').total, skillRanks(w, ids['me']!, 'climb')])).toEqual([3, 1])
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
  describe('the people they come from', () => {
    it('is that of the scene, and there is nothing to choose if the scene names no other', () => {
      const { making } = start()
      expect([making.peoples.map((it) => it.name), making.choice.ancestry, making.birth]).toEqual([['Human'], 'ancestry.human', { freeScores: 1, bonusFeats: 1, bonusSkills: 1, features: [] }])
    })
    it('can be one of several, each with its own scores, traits and body', () => {
      const { making, ends } = start({ peoples: ['human', 'dwarf'] })
      making.slide('muscle', 0.4)
      making.people('ancestry.dwarf')
      // A dwarf: Constitution and Wisdom 2 higher, Charisma 2 lower, one feat, 20 feet.
      const { scores } = making.choice
      expect([making.total('con') - scores.con, making.total('cha') - scores.cha, making.total('str') - scores.str, making.made.spec.feats!.length, making.wrong]).toEqual([2, -2, 0, 1, null])
      expect([making.shape['legs'], making.shape['muscle'], making.face]).toEqual([0.64, 0.4, 'Classic'])
      making.figure('figure.person-man')
      expect(making.shape['height']).toBeCloseTo(182 * 0.76, 0)
      making.face = making.faces[1]!
      expect(making.face).toBe(making.faces[1])
      making.begin()
      expect(ends[0]!.creatures.find((c) => c.key === 'me')!.hero).toMatchObject({ ancestry: 'ancestry.dwarf' })
      making.people('ancestry.human')
      expect([making.shape['legs'], making.shape['height'], making.shape['muscle']]).toEqual([1, 182, 0.4])
      making.people('ancestry.elf')
      expect(making.choice.ancestry).toBe('ancestry.human')
    })
    it('a trait instead of others: Dual Talent raises two scores and costs a feat and the skill points', () => {
      const { making } = start()
      making.kind('hero-kind.wizard')
      making.trait('feature.dual-talent')
      const { scores, freeScore, otherScore } = making.choice
      expect(freeScore).not.toBe(otherScore)
      expect([making.total(freeScore) - scores[freeScore], making.total(otherScore) - scores[otherScore], making.made.spec.feats!.length, making.wrong]).toEqual([2, 2, 1, null])
      // The same score twice: they change places.
      making.raise('otherScore', freeScore)
      expect([making.choice.freeScore, making.choice.otherScore]).toEqual([otherScore, freeScore])
      making.trait('feature.silver-tongued')
      expect(making.choice.traits).toEqual(['feature.silver-tongued'])
      making.trait('feature.silver-tongued')
      expect([making.choice.traits, making.made.spec.feats!.length]).toEqual([[], 2])
    })
    it('the first level brings a hit point or a skill point for the favored class', () => {
      const { making } = start()
      const hp = () => { const { state, ids } = making.prepared; return look(state, content, (w) => w.stat(ids['me']!, 'hp').total) }
      const [before, skills] = [hp(), Object.keys(making.made.spec.skills!).length]
      making.set({ favored: 'skill' })
      expect([hp() - before, Object.keys(making.made.spec.skills!).length - skills, making.wrong]).toEqual([-1, 1, null])
    })
    it('Skill Focus is for a skill they have learned', () => {
      const { making } = start()
      const shelf = making.sheet.picks.find((g) => g.shelf === 'feat')!
      making.plan(togglePick(making.made.picks, 'feat', 'feature.skill-focus', shelf.room, content, { prefer: making.things }))
      const focus = making.made.spec.feats!.find((f) => f.startsWith('feature.skill-focus'))!
      expect(Object.keys(making.made.spec.skills!)).toContain(focus.split(':')[1]!.slice('skill.'.length))
    })
  })
  it('a scene can allow only some classes', () => {
    const { making } = start(['rogue', 'cleric'])
    expect([making.kinds.map((k) => k.id), making.choice.kind]).toEqual([['hero-kind.rogue', 'hero-kind.cleric'], 'hero-kind.rogue'])
  })
})
