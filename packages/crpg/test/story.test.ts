// Real heroes in a story: numbers come from the rulebook, not from the code.
import { describe, expect, it } from 'vitest'
import { addHero, buildContent, change, CORE, defineHandler, execute, look, removeItem, scriptedDice, type HeroSpec } from '@fukuro/rules'
import { HANDLERS, rulesPack } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { checkStory, createStory, type CheckRequest, type Game, type Step, type Story } from '@fukuro/story'
import { loadProject } from '@fukuro/story/node'
import { afterFight, joinParty, playOut, storyHost, storyWorld, type StoryWorld } from '../src/index.ts'
import { casts, host, party, rules } from '../examples/tollgate/host.ts'

const folder = new URL('../examples/tollgate', import.meta.url).pathname
const { content } = await loadProject(folder)
const story: Story<StoryWorld> = createStory({ content, host })
const WARDEN = 'character.warden'
const ask = (more: Partial<CheckRequest> = {}): CheckRequest => ({ check: 'x~xxxxxx', skill: 'diplomacy', dc: 15, tags: [], roller: 'pell', against: WARDEN, one: false, twenty: false, attempt: 1, seed: null, ...more })
const start = (world: StoryWorld, seed = 1): Game<StoryWorld> => story.start(world, { seed }).game
const say = (step: Step<StoryWorld>, ...options: string[]): Step<StoryWorld> => options.reduce((s, name) => {
  if (s.status !== 'talking') throw new Error(`cannot say ${name}: ${JSON.stringify(s.status)}`)
  return story.choose(s.talk, s.talk.view.options.find((o) => o.id.split('~')[0] === name)!.id)
}, step)
const over = (step: Step<StoryWorld>): Game<StoryWorld> => {
  if (step.status !== 'ended' && step.status !== 'paused') throw new Error(`still ${step.status}`)
  return step.commit.game
}
const isOpen = (game: Game<StoryWorld>) => Object.values(game.story.values).some((v) => v['state.bridge-open'] === true)
/** Offers to win any check before it is rolled. */
const ASK = defineHandler({
  name: 'ask-first', on: 'check.before', doc: 'For this test.',
  run(ctx, event) { if (ctx.askYesNo('ask-first', ctx.self, 'Win without a roll?')) event.automatic = true },
})
const order = ['carried', 'stored', 'equipped']
const byWhere = (a: { where: string }, b: { where: string }) => order.indexOf(a.where) - order.indexOf(b.where)
const swords = (world: StoryWorld) => host.holdings(world).filter((h) => h.item === 'item.greatsword').sort(byWhere).map((h) => [h.where, h.count])
const count = (world: StoryWorld, item: string) => host.holdings(world).filter((h) => h.item === item).reduce((n, h) => n + h.count, 0)

describe('real heroes', () => {
  it('the tollgate is proven with three parties', () => {
    const report = checkStory(content, { host, casts })
    expect(report.problems).toEqual([])
    expect(report.quests.map((q) => q.verdict)).toEqual(['proven', 'proven', 'proven'])
    expect(report.playthroughs.every((p) => p.ok)).toBe(true)
  })
  it('texts know their names and pronouns', () => {
    const named = (pronoun?: 'she') => {
      const { state, result } = change(casts.blunt.game, rules, (w) => addHero(w, { ...hero('fighter', 1), name: 'Mira', ...(pronoun ? { pronoun } : {}) }))
      return { ...casts.blunt, game: state, id: result }
    }
    const [she, they] = [named('she'), named()]
    expect(host.person!(she, she.id)).toEqual({ name: 'Mira', pronoun: 'she' })
    expect(host.person!(they, they.id)).toEqual({ name: 'Mira' })
    expect([host.fact(she, 'pronoun', she.id), host.fact(they, 'pronoun', they.id)]).toEqual(['she', 'they'])
    expect(host.person!(she, 'character.nobody')).toEqual({})
    // It survives a save.
    expect(host.person!(host.load(host.save(she)), she.id)).toEqual({ name: 'Mira', pronoun: 'she' })
  })
  it('their own skills decide', () => {
    // Pell, rogue 3: Bluff 3 ranks, +3 class skill, Charisma 12 after the ancestry: +1.
    expect(host.outlook(casts.smooth, ask({ skill: 'bluff', dc: 14 }))).toEqual({ possible: true, bonus: 7, chance: 14 / 20 })
    // Dagna, dwarf: Diplomacy without ranks, Charisma 15 - 2: +1. Brana: Charisma 8.
    expect(host.outlook(casts.smooth, ask({ roller: 'dagna' }))).toMatchObject({ bonus: 1 })
    expect(host.outlook(casts.blunt, ask({ roller: 'brana' }))).toMatchObject({ bonus: -1, chance: 5 / 20 })
    // Nobody without training knows more than common knowledge.
    expect(host.outlook(casts.blunt, ask({ roller: 'brana', skill: 'knowledge-history' }))).toEqual({ possible: false, because: 'needs training in Knowledge (History)' })
  })
  it('a bare ability decides where no skill fits', () => {
    // Brana: Strength 16 + 2 for being human: +4. Against 18 that is a 14 or better.
    expect(host.outlook(casts.blunt, ask({ roller: 'brana', skill: 'strength', dc: 18, against: null }))).toEqual({ possible: true, bonus: 4, chance: 7 / 20 })
    expect(host.check({ ...casts.blunt, game: { ...casts.blunt.game, dice: scriptedDice([14]) } }, ask({ roller: 'brana', skill: 'strength', dc: 18, against: null }), [])).toMatchObject({ status: 'rolled', total: 18, success: true })
    expect(host.vocabulary.skills).toContain('strength')
    expect([...host.vocabulary.kinds!['talking']!].sort()).toEqual(['bluff', 'diplomacy', 'intimidate'])
    expect(host.vocabulary.kinds!['knowledge']).toHaveLength(10)
    expect(host.vocabulary.kinds!['ability-check']).toHaveLength(6)
  })
  it('a natural 20 and a natural 1 decide where the story gave them an outcome of their own', () => {
    // Brana has Strength 18, so +4: DC 25 is out of reach without a natural 20, and DC 4 cannot fail without a natural 1.
    const roll = (natural: number, more: Partial<CheckRequest>) => host.check({ ...casts.blunt, game: { ...casts.blunt.game, dice: scriptedDice([natural]) } }, ask({ roller: 'brana', skill: 'strength', against: null, ...more }), [])
    expect(roll(20, { dc: 25 })).toMatchObject({ natural: 20, success: false })
    expect(roll(20, { dc: 25, twenty: true })).toMatchObject({ natural: 20, total: 24, success: true })
    expect(roll(1, { dc: 4 })).toMatchObject({ natural: 1, success: true })
    expect(roll(1, { dc: 4, one: true })).toMatchObject({ natural: 1, total: 5, success: false })
    const chance = (more: Partial<CheckRequest>) => { const it = host.outlook(casts.blunt, ask({ roller: 'brana', skill: 'strength', against: null, ...more })); return it.possible && it.chance }
    expect([chance({ dc: 25 }), chance({ dc: 25, twenty: true }), chance({ dc: 4 }), chance({ dc: 4, one: true })]).toEqual([0, 0.05, 1, 0.95])
  })
  it('a feature that helps only in dialogues shows in the chance and in the roll', () => {
    const tongue = { data: { id: 'feature.silver-tongue', name: 'Silver Tongue', text: '+2 on Bluff in dialogues.', kind: 'feat', tags: ['dialogue'], modifiers: [{ stat: 'skill.all', value: 2, when: { all: [{ tag: 'skill.bluff' }, { tag: 'dialogue' }] } }] } }
    const own = buildContent([CORE, rulesPack([...loadDefinitions(), tongue])])
    const spec: HeroSpec = { ...hero('rogue', 3), feats: [...(hero('rogue', 3).feats ?? []), 'feature.silver-tongue'] }
    const { state } = change({ ...casts.smooth.game, creatures: {}, items: {}, instances: {}, party: [], dice: scriptedDice([10]) }, own, (w) => joinParty(w, addHero(w, spec)))
    const world: StoryWorld = storyWorld(state)
    const mine = storyHost(own)
    expect(mine.outlook(world, ask({ skill: 'bluff', against: null }))).toMatchObject({ bonus: 9 })
    expect(mine.check(world, ask({ skill: 'bluff', against: null }), [])).toMatchObject({ status: 'rolled', natural: 10, total: 19, success: true })
  })
  it('a roll that asks something first goes on with the answer', () => {
    const lucky = { data: { id: 'feature.lucky', name: 'Lucky', text: 'Once more.', kind: 'feat', on: { 'check.before': { handler: 'ask-first' } } } }
    const own = buildContent([CORE, { ...rulesPack([...loadDefinitions(), lucky]), handlers: [...HANDLERS, ASK] }])
    const spec: HeroSpec = { ...hero('rogue', 3), feats: [...(hero('rogue', 3).feats ?? []), 'feature.lucky'] }
    const { state } = change({ ...casts.smooth.game, creatures: {}, items: {}, instances: {}, party: [] }, own, (w) => joinParty(w, addHero(w, spec)))
    const world: StoryWorld = storyWorld(state, { here: [WARDEN] })
    const theirs: Story<StoryWorld> = createStory({ content, host: storyHost(own) })
    const first = theirs.talk(theirs.start(world, { seed: 1 }).game, { with: WARDEN })
    if (first.status !== 'talking') throw new Error(first.status)
    const asked = theirs.choose(first.talk, first.talk.view.options.find((o) => o.id.startsWith('bluff'))!.id)
    if (asked.status !== 'question') throw new Error(asked.status)
    expect([asked.question.text, asked.question.options.length]).toEqual(['Win without a roll?', 2])
    const won = theirs.answer(asked.talk, asked.question.options[0]!.id)
    expect(won.status === 'talking' && won.talk.view.lines.map((l) => l.text)).toEqual(['Fine. Go. But quietly.'])
  })
  it('fixed dice give the same result after loading, and leave those of the fights alone', () => {
    const roll = (world: StoryWorld) => host.check(world, ask({ seed: 99 }), [])
    const once = roll(casts.smooth)
    const again = roll(host.load(host.save(casts.smooth)))
    expect(once).toEqual(again)
    expect(once.status === 'rolled' && once.world.game.dice).toEqual(casts.smooth.game.dice)
  })
})

describe('the world of the rules', () => {
  it('items of the story lie in the bags of the heroes', () => {
    const world = host.give(casts.blunt, 'item.sealed-letter', 1)
    expect(Object.values(world.game.items).find((i) => i.base === 'item.sealed-letter')?.where).toEqual({ at: 'in', container: 'bag' })
    const game = over(say(story.talk(start(world), { with: WARDEN }), 'show-letter', 'continue'))
    expect([count(game.world, 'item.sealed-letter'), Object.values(game.world.game.items).some((i) => i.base === 'item.sealed-letter')]).toEqual([0, false])
  })
  it('gives real potions, to the one party that has a rogue', () => {
    const before = count(casts.smooth, 'item.potion-of-cure-light-wounds')
    const game = over(say(story.talk(start(casts.smooth), { with: WARDEN }), 'know-the-trade', 'continue'))
    expect(count(game.world, 'item.potion-of-cure-light-wounds')).toBe(before + 1)
    const blunt = story.talk(start(casts.blunt), { with: WARDEN })
    expect(blunt.status === 'talking' && blunt.talk.view.options.map((o) => o.id.split('~')[0])).not.toContain('know-the-trade')
  })
  it('sees what is worn, what is carried, and what is at home; and takes in that order', () => {
    // Brana wears her greatsword already.
    let world = host.give(host.give(casts.blunt, 'item.greatsword', 1), 'item.greatsword', 2, 'stored')
    expect(swords(world)).toEqual([['carried', 1], ['stored', 2], ['equipped', 1]])
    world = host.take(world, 'item.greatsword', 2)
    expect(swords(world)).toEqual([['stored', 1], ['equipped', 1]])
    expect(count(host.take(world, 'item.greatsword', 2), 'item.greatsword')).toBe(0)
  })
  it('knows the facts of a sheet', () => {
    const fact = (name: string, who = 'pell') => host.fact(casts.smooth, name, who)
    expect([fact('level'), fact('class'), fact('ancestry'), fact('alignment'), fact('path')]).toEqual([3, ['rogue'], 'halfling', 'CN', []])
    expect(fact('trained')).toEqual(expect.arrayContaining(['bluff', 'stealth']))
    expect(fact('trained')).not.toContain('diplomacy')
    expect(fact('feature')).toContain('weapon-finesse')
    expect(fact('level', 'character.nobody')).toBeNull()
  })
  it('lets time pass by the clock of the rules', () => {
    const later = host.apply(casts.smooth, { do: 'advance-clock', with: { hours: 1 } }, null)
    // A round is 6 seconds.
    expect([later.game.clock - casts.smooth.game.clock, host.clock(later)]).toEqual([600, 3600])
    expect(host.clock(host.apply(later, { do: 'rest', with: {} }, null))).toBe(9 * 3600)
  })
  describe('somebody arms themselves out of the bag', () => {
    const two = party(3, 'rogue', 'cleric')
    const [first, second] = two.game.party.map((m) => m.creature) as [string, string]
    const worn = (world: StoryWorld, who: string, slot: string) => Object.values(world.game.items).find((i) => i.where.at === 'worn' && i.where.creature === who && i.where.slot === slot)
    const hands = (world: StoryWorld, who: string) => ['main-hand', 'off-hand'].map((slot) => worn(world, who, slot)?.base ?? null)
    // The cleric has nothing in hand, and nothing of theirs lies in the bag.
    const bare = { ...two, game: change(two.game, rules, (w) => { for (const it of w.worn(second)) if (it.where.at === 'worn' && it.where.slot.endsWith('hand')) removeItem(w, it.id) }).state }
    const arm = (world: StoryWorld) => host.apply(world, { do: 'arm', with: { character: second } }, null)
    const having = (...items: string[]) => items.reduce((world, item) => host.give(world, item, 1), bare as StoryWorld)
    it('with the best weapon and shield they are trained with', () => {
      expect(hands(bare, second)).toEqual([null, null])
      // Heavy mace 1d8 and light mace 1d6 are simple weapons; a greatsword is a martial one.
      expect(hands(arm(having('item.light-mace', 'item.heavy-mace', 'item.greatsword', 'item.buckler')), second)).toEqual(['item.heavy-mace', 'item.buckler'])
      expect(hands(arm(having('item.greatsword')), second)).not.toContain('item.greatsword')
    })
    it('and leaves alone what they hold already, and what others wear', () => {
      const holding = arm(having('item.light-mace'))
      expect(hands(arm(host.give(holding, 'item.heavy-mace', 1)), second)).toEqual(['item.light-mace', null])
      const others = host.apply(having('item.light-mace'), { do: 'equip', with: { item: 'item.light-mace', character: first } }, null)
      expect(hands(arm(others), first)[0]).toBe('item.light-mace')
      expect(hands(arm(others), second)[0]).not.toBe('item.light-mace')
    })
    it('and nobody outside of the party', () => {
      expect(() => host.apply(casts.blunt, { do: 'arm', with: { character: WARDEN } }, null)).toThrow('does not belong to the party')
    })
  })
  it('somebody puts on what the party has, wherever it is, and what was there goes into the bag', () => {
    const wears = (world: StoryWorld, who: string) => host.fact(world, 'wears', who) as string[]
    const put = (world: StoryWorld, item: string, character?: string) => host.apply(world, { do: 'equip', with: { item, ...(character ? { character } : {}) } }, null)
    const two = party(3, 'rogue', 'cleric')
    const [first, second] = two.game.party.map((m) => m.creature) as [string, string]
    const before = wears(two, second)
    expect(before).not.toContain('full-plate')
    const given = host.give(two, 'item.full-plate', 1)
    // Without a character it is the main one.
    expect(wears(put(given, 'item.full-plate'), first)).toContain('full-plate')
    const on = put(given, 'item.full-plate', second)
    expect(wears(on, second)).toContain('full-plate')
    // Nothing is lost by it, and nothing doubled.
    expect(Object.keys(on.game.items).sort()).toEqual(Object.keys(given.game.items).sort())
    const armor = before.find((b) => rules.item(`item.${b}`).slot === 'armor')!
    expect(Object.values(on.game.items).some((i) => i.base === `item.${armor}` && i.where.at === 'in' && i.where.container === 'bag')).toBe(true)
    // From somebody else's back, and only once.
    const moved = put(on, 'item.full-plate', first)
    expect([wears(moved, first).includes('full-plate'), wears(moved, second).includes('full-plate')]).toEqual([true, false])
    expect(put(moved, 'item.full-plate', first)).toBe(moved)
    // Nobody has it, or it is nothing to wear.
    expect(put(two, 'item.full-plate', second)).toBe(two)
    const potion = host.give(two, 'item.potion-of-haste', 1)
    expect(wears(put(potion, 'item.potion-of-haste', second), second)).toEqual(before)
    expect(() => put(casts.blunt, 'item.greatsword', WARDEN)).toThrow('does not belong to the party')
  })
  it('bestows a feature for a time, or until the next night', () => {
    const id = casts.smooth.game.party[0]!.creature
    const has = (world: StoryWorld) => look(world.game, rules, (w) => w.has(id, 'feature.light'))
    const later = (world: StoryWorld, hours: number) => host.apply(world, { do: 'advance-clock', with: { hours } }, null)
    const day = host.apply(casts.smooth, { do: 'bestow', with: { feature: 'feature.light', hours: 24 } }, null)
    // Without a character it is the main one. A night of eight hours is not the end of it.
    expect([has(casts.smooth), has(day), has(host.apply(day, { do: 'rest', with: {} }, null)), has(later(day, 23)), has(later(day, 24))]).toEqual([false, true, true, true, false])
    const night = host.apply(casts.smooth, { do: 'bestow', with: { feature: 'feature.light', 'until-rest': true } }, id)
    expect([has(later(night, 30)), has(host.apply(night, { do: 'rest', with: {} }, null))]).toEqual([true, false])
    expect(() => host.apply(casts.smooth, { do: 'bestow', with: { feature: 'feature.lihgt' } }, null)).toThrow('feature.lihgt')
  })
  it('heals who is hurt, and each of them only once a day', () => {
    const two = party(3, 'rogue', 'cleric')
    const [first, second] = two.game.party.map((m) => m.creature) as [string, string]
    const mark = 'feature.guidance'
    const wound = (world: StoryWorld, who: string, by: number): StoryWorld => ({ ...world, game: change(world.game, rules, (w) => { w.creature(who).damage = by }).state })
    const hurt = (world: StoryWorld) => [first, second].map((who) => host.fact(world, 'hurt', who) as number)
    const drink = (world: StoryWorld) => host.apply(world, { do: 'heal', with: { dice: '1d1+3', party: true, once: mark, hours: 24 } }, null)
    const once = drink(wound(two, first, 10))
    expect([hurt(two), hurt(once)]).toEqual([[0, 0], [6, 0]])
    // Whoever was unhurt has not used it up.
    const both = drink(wound(once, second, 10))
    expect(hurt(both)).toEqual([6, 6])
    expect(drink(both)).toEqual(both)
    expect(hurt(drink(host.apply(both, { do: 'advance-clock', with: { hours: 24 } }, null)))).toEqual([2, 2])
    // Never more than what is missing, and without "party" only the main one.
    const few = host.apply(wound(wound(two, first, 2), second, 2), { do: 'heal', with: { dice: '2d8' } }, null)
    expect(hurt(few)).toEqual([0, 2])
    expect(() => host.apply(two, { do: 'heal', with: { dice: '2d8', once: 'feature.gudiance' } }, null)).toThrow('feature.gudiance')
  })
  it('wounds, but nobody falls by it', () => {
    const two = party(3, 'rogue', 'cleric')
    const ids = two.game.party.map((m) => m.creature)
    const lost = (world: StoryWorld) => ids.map((who) => host.fact(world, 'hurt', who) as number)
    const wound = (world: StoryWorld, more: Record<string, number | boolean>) => host.apply(world, { do: 'wound', with: more }, null)
    expect(lost(wound(two, { points: 3 }))).toEqual([3, 0])
    expect(lost(wound(wound(two, { points: 3 }), { points: 2, party: true }))).toEqual([5, 2])
    const nearly = wound(two, { points: 999, party: true })
    change(nearly.game, rules, (w) => { expect(ids.map((who) => w.hp(who))).toEqual([1, 1]) })
  })
  it('somebody joins, leaves and comes back', () => {
    let world = host.apply(casts.blunt, { do: 'join', with: { character: WARDEN } }, null)
    expect([host.party(world).present, world.here, world.game.creatures['warden']!.side]).toEqual([['brana', WARDEN], [], 'heroes'])
    world = host.apply(world, { do: 'part', with: { character: WARDEN } }, null)
    expect([host.party(world).present, world.here]).toEqual([['brana'], [WARDEN]])
    expect(host.here(host.apply(world, { do: 'walk-off', with: { character: WARDEN } }, null))).toEqual(['brana'])
  })
  it('creatures follow their fates', () => {
    const isUp = (world: StoryWorld) => look(world.game, rules, (w) => w.isUp('warden') && Boolean(w.rule('warden', 'can-act')))
    const out = host.setFate(casts.blunt, WARDEN, 'unconscious')
    expect([isUp(casts.blunt), isUp(out), host.witnesses(out, 'brana')]).toEqual([true, false, []])
    expect(isUp(host.setFate(out, WARDEN, 'alive'))).toBe(true)
    const dead = host.setFate(casts.blunt, WARDEN, 'dead')
    expect([dead.game.creatures['warden']!.dead, isUp(host.setFate(dead, WARDEN, 'alive'))]).toEqual([true, true])
  })
})

describe('good and evil in a story', () => {
  const NAME = 'good-and-evil'
  const two = party(3, 'rogue', 'cleric')
  const values = (world: StoryWorld) => world.game.party.map((m) => host.fact(world, NAME, m.creature))
  it('whoever talks is moved, or somebody by name, or everybody', () => {
    const lean = (more: Record<string, string | boolean>, who: string | null) => values(host.apply(two, { do: 'lean', with: { [NAME]: -10, ...more } }, who))
    const [first, second] = two.game.party.map((m) => m.creature) as [string, string]
    // Pell is chaotic neutral, Dagna lawful good: she begins at 60.
    expect(lean({}, second)).toEqual([0, 50])
    expect(lean({}, null)).toEqual([-10, 60])
    expect(lean({ character: first }, second)).toEqual([-10, 60])
    expect(lean({ party: true }, null)).toEqual([-10, 50])
    expect(lean({ character: 'character.nobody' }, second)).toEqual([0, 60])
  })
  it('is read as a number, as an average and as good or evil', () => {
    const who = two.game.party[0]!.creature
    const world = host.apply(two, { do: 'lean', with: { [NAME]: -60 } }, who)
    expect([host.fact(world, NAME, who), host.fact(world, `party-${NAME}`, who)]).toEqual([-60, 0])
    expect(String(host.fact(world, 'alignment', who))).toContain('E')
  })
  it('a wrong name is found before anybody plays', () => {
    expect(Object.keys(host.vocabulary.effects['lean']!.params)).toEqual([`${NAME}?`, 'law-and-chaos?', 'character?', 'party?'])
    expect(host.vocabulary.facts['alignment']!.from).toEqual([NAME, 'law-and-chaos'])
  })
})

describe('words of a game', () => {
  it('read and change the rules', () => {
    const host = storyHost(rules, {
      facts: { wounded: { kind: 'flag', doc: 'Below half of the hit points.', read: (w, who) => w.hp(who) * 2 < w.stat(who, 'hp').total } },
      effects: { bless: { params: {}, doc: 'A blessing until the next rest.', run: (w, params, who) => { if (who) w.applyFeature(who, 'feature.bless', { source: who, ends: [{ on: 'rest' }] }) } } },
    })
    const world = casts.smooth
    const hurt = { ...world, game: change(world.game, rules, (w) => { w.creature('pell').damage = w.hp('pell') - 1 }).state }
    expect([world, hurt].map((w) => host.fact(w, 'wounded', 'pell'))).toEqual([false, true])
    const blessed = host.apply(world, { do: 'bless', with: {} }, 'pell')
    expect([world, blessed, host.apply(blessed, { do: 'rest', with: {} }, null)].map((w) => (host.fact(w, 'feature', 'pell') as string[]).includes('bless'))).toEqual([false, true, false])
    expect(host.vocabulary.effects['bless']).toEqual({ params: {}, doc: 'A blessing until the next rest.' })
  })
})

describe('facts that are asked again and again', () => {
  it('are worked out once, until something in the game changes', () => {
    let read = 0
    const host = storyHost(rules, { facts: { bruises: { kind: 'number', doc: 'For this test.', read: (w, who) => { read += 1; return w.creature(who).damage } } } })
    const world = casts.smooth
    // Another place in the story, the same game.
    expect([host.fact(world, 'bruises', 'pell'), host.fact({ ...world, here: [WARDEN] }, 'bruises', 'pell'), read]).toEqual([0, 0, 1])
    const hurt = { ...world, game: change(world.game, rules, (w) => { w.creature('pell').damage = 3 }).state }
    expect([host.fact(hurt, 'bruises', 'pell'), host.fact(world, 'bruises', 'pell'), read]).toEqual([3, 0, 2])
  })
})

describe('a fight that a dialogue starts', () => {
  it('is fought by the rules, and the story hears who fell', () => {
    // Level 5 against one orc: the fighter wins.
    const strong = party(5, 'fighter')
    const paused = over(say(story.talk(start(strong), { with: WARDEN }), 'attack-warden'))
    const { action, game } = story.next(paused)
    expect(action).toMatchObject({ start: 'fight', with: { against: WARDEN } })
    expect(game.world.game.creatures['warden']!.side).toBe('monsters')

    const map = { width: 10, height: 10, walls: [], obstacles: [], difficult: [] }
    const begun = execute(game.world.game, { type: 'start-combat', map, positions: { brana: { x: 2, y: 2, layer: 0 }, warden: { x: 6, y: 2, layer: 0 } }, unaware: [] }, rules)
    if (begun.status !== 'done') throw new Error(JSON.stringify(begun))
    const { state: fought } = playOut(begun.state, rules)
    const after = afterFight(game.world, fought, rules)
    expect(after.events.at(-1)).toEqual({ type: 'action', action: 'fight', outcome: 'won' })
    const reported = story.report(game, after)
    expect(reported.game.story.fates[WARDEN]?.is).toBe(fought.creatures['warden']!.dead ? 'dead' : 'unconscious')
    const end = over(say(story.resume(reported.game)!, 'continue'))
    expect(isOpen(end)).toBe(true)
  })
})
