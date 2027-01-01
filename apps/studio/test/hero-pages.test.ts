// The pages of a hero and of gear: what they are given and what their orders do. They know no more than a page of a game.
import { begin, prepare, SceneSchema, stacksOf } from '@fukuro/crpg'
import { addHero, addItem, change, execute, levelUp, look, newGame, placeFor, type AnyCommand, type HeroSpec } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { expect, test, vi } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { openLevel, whoChooses, whoRises } from '../src/game/rises.ts'
import { signOf } from '../src/gui/screen.ts'
import { learnedOf } from '../src/game/learned.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { gearOf, triedOn } from '../src/gui/gear.ts'
import { heroPageOf, masterOf } from '../src/gui/hero.ts'
import { groundsPageOf } from '../src/gui/grounds.ts'
import { featsOf } from '../src/gui/feats.ts'
import { potionsOf } from '../src/gui/potions.ts'
import type { Studio } from '../src/studio.ts'
import type { Hero } from '@fukuro/game'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
/** A fighter on the road with these things in the bag. */
function packed(...things: string[]) {
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'fighter', hero: hero('fighter', 3), at: [1, 1] }] })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  const who = ids['fighter']!
  const session = new Session(content, quiet, { scene, ids, state: change(state, content, (w) => { for (const item of things) addItem(w, { item }, placeFor(w, who)) }).state })
  const desk = new Desk(new Commander(session))
  desk.select(who)
  const dress = (command: AnyCommand) => { const done = execute(session.snapshot.state, command, content); if (done.status === 'done') session.put(done.state); return done.status === 'rejected' ? done.reason : null }
  const studio = { desk, session, commander: desk.commander, dress, pad: { active: false } } as unknown as Studio
  const page = () => gearOf(studio)
  const find = (name: string) => page().data.bag.find((it) => it.name === name)!
  const at = (place: string) => page().data.places.find((it) => it.id === place)!
  return { studio, session, desk, page, find, at, who }
}

test('everything on the page is plain data, in the order the game gives its places', () => {
  const { page, find, desk } = packed('item.cloak-of-resistance')
  desk.mark(find('Cloak of Resistance').id)
  const { data } = page()
  expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  expect(data.places.map((it) => it.id)).toEqual([...content.slots].sort((a, b) => a.order - b.order).map((it) => it.id.replace('slot.', '')))
  expect(data.about!.name).toBe('Cloak of Resistance')
})
test('what is looked at is tried on, and the numbers move before anything is done', () => {
  const { page, find, at, desk, studio } = packed('item.cloak-of-resistance')
  const cloak = find('Cloak of Resistance')
  desk.mark(cloak.id)
  // A cloak of resistance +1 adds 1 to every save.
  expect(page().data.numbers.filter((it) => it.change === 'up').map((it) => it.id)).toEqual(['save.fort', 'save.ref', 'save.will'])
  expect(triedOn(studio).trying).toBe('Cloak of Resistance')
  expect(at('cloak').thing).toBeNull()
  page().orders.act('use')
  expect([at('cloak').thing!.name, at('cloak').thing!.kind, page().data.numbers.some((it) => it.change)]).toEqual(['Cloak of Resistance', cloak.kind, false])
  // The same press takes it off.
  page().orders.press(cloak.id, 'button')
  expect([at('cloak').thing, find('Cloak of Resistance').id]).toEqual([null, cloak.id])
})
test('the bag shows what is for sale as goods, whoever has marked it', () => {
  const { page, find, desk, studio } = packed('item.greataxe', 'item.salt')
  const keys = stacksOf({ content }, Object.values(studio.session!.snapshot.state.items)).filter((s) => ['Greataxe', 'Salt'].includes(s.name)).map((s) => s.key)
  Object.assign(studio, { tale: { sale: keys, goodsDeps: { content }, game: { world: { fresh: [find('Salt').id] } }, keeps: () => null, fighting: false, purse: { money: '0 gp', now: 0, most: null } } })
  desk.sift('goods')
  expect(page().data.sifting.kind).toBe('goods')
  expect(page().data.bag.filter((it) => !it.out).map((it) => it.name).sort()).toEqual(['Greataxe', 'Salt'])
  expect(page().data.bag.filter((it) => it.isNew).map((it) => it.name)).toEqual(['Salt'])
  desk.mark(find('Salt').id)
  expect(page().data.about!.line).toBe('Trade goods')
})
test('an empty place says what would fit, and an unknown order does nothing', () => {
  const { page, find, desk } = packed('item.cloak-of-resistance')
  desk.choose('slot:cloak')
  expect(page().data.empty).toMatchObject({ fits: ['Cloak of Resistance'], takes: [find('Cloak of Resistance').id] })
  page().orders.act('nonsense')
  page().orders.press('nobody', 'button')
  expect(page().data.bag.map((it) => it.name)).toContain('Cloak of Resistance')
})
test('only one kind shows if the player wants that, and the rest is still there', () => {
  const { page } = packed('item.cloak-of-resistance', 'item.longsword')
  page().orders.sift('weapons')
  const { bag, sifting } = page().data
  expect(sifting.kind).toBe('weapons')
  expect(bag.filter((it) => !it.out).every((it) => it.kind === 'weapons')).toBe(true)
  expect(bag.some((it) => it.out)).toBe(true)
})
test('the page of a hero opens a number into its parts, and settles who decides', () => {
  const { studio, session, desk, who } = packed()
  const hero = { id: who, name: 'Brana', effects: [] } as never
  const page = () => heroPageOf(studio, hero)
  const { data } = page()
  expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  expect([data.about.id, data.computer, data.progress!.level]).toEqual(['hp', false, 3])
  // Every part that counts is shown, and together they are the number.
  desk.choose('attack')
  const { about } = page().data
  expect(about.parts.filter((it) => it.counts).reduce((sum, it) => sum + Number(it.value.replace('\u2212', '-')), 0)).toBe(Number(about.value.replace('\u2212', '-')))
  page().orders.leaveToComputer(true)
  expect([page().data.computer, session.snapshot.state.creatures[who]!.controller]).toEqual([true, 'ai'])
  page().orders.openReactions()
  expect([desk.page, desk.everybody]).toEqual(['reactions', false])
  page().orders.openLevels()
  expect(desk.page).toBe('level')
})

test('the page of grounds shows what they have met, begins with the first one, and reads what is chosen', () => {
  const { studio, session, desk } = packed()
  const page = () => groundsPageOf(studio).data
  expect([desk.hasMetGround, page()]).toEqual([false, { grounds: [], now: null }])
  session.put({ ...session.snapshot.state, groundsMet: ['ground.oil', 'ground.fire'] })
  expect([desk.hasMetGround, page().now, page().grounds.map((it) => [it.name, it.glyph, it.sign])]).toEqual([true, 'ground.fire', [['Fire', 'flame', null], ['Oil', 'puddle', null]]])
  desk.open('grounds')
  desk.choose('ground.oil')
  expect(page().now).toBe('ground.oil')
})

// ---- weapon sets ----

/** A controller points first and presses then. */
function press(desk: Desk, page: () => ReturnType<typeof gearOf>, id: string) { desk.choose(id); page().orders.press(id, 'button') }

test('a press in the bag puts a piece into the set in use, and the same press takes it out again', () => {
  const { page, find, desk } = packed('item.heavy-shield')
  const inUse = () => page().data.sets!.all.find((it) => it.held)!
  const shield = find('Heavy Shield')
  expect([shield.deed, shield.ready]).toEqual(['Into set I', null])
  press(desk, page, shield.id)
  expect(inUse().places.find((it) => it.id.endsWith('off-hand'))!.thing!.name).toBe('Heavy Shield')
  // It stays in the bag to be seen, and says where it belongs.
  expect(find('Heavy Shield')).toMatchObject({ deed: 'Out of set I', ready: { mine: true, sets: [{ name: 'I', held: true }] } })
  press(desk, page, shield.id)
  expect(inUse().places.find((it) => it.id.endsWith('off-hand'))!.thing).toBeNull()
  expect(find('Heavy Shield').ready).toBeNull()
})
test('one piece in several sets, changed on the page, and back to the start with one press', () => {
  const { page, find, desk, who, session } = packed('item.heavy-shield', 'item.shortbow')
  const start = page().data.sets!.all.map((it) => it.words)
  expect(page().data.sets!.reset).toBeNull()
  press(desk, page, find('Heavy Shield').id)
  page().orders.nextSet()
  expect(page().data.sets!.all.map((it) => it.held)).toEqual([false, true, false, false])
  press(desk, page, find('Heavy Shield').id)
  expect(find('Heavy Shield').ready!.sets.map((it) => it.name)).toEqual(['I', 'II'])
  expect(Object.values(session.snapshot.state.items).filter((it) => it.base === 'item.heavy-shield')).toHaveLength(1)
  expect(page().data.sets!.reset).toBe('Reset')
  page().orders.resetSets()
  expect(page().data.sets!.all.map((it) => it.words)).toEqual(start)
  expect([page().data.sets!.all[0]!.held, page().data.sets!.reset, session.snapshot.state.creatures[who]!.id]).toEqual([true, null, who])
})
test('what is in a set cannot be marked and says why, and one order puts a better piece into all of them', () => {
  const { page, find, desk } = packed('item.heavy-shield', 'item.light-shield')
  const [heavy, light] = [find('Heavy Shield').id, find('Light Shield').id]
  press(desk, page, heavy)
  page().orders.takeSet(2)
  press(desk, page, heavy)
  page().orders.mark(heavy, true)
  expect(page().data.marked).toBe(0)
  desk.mark(light)
  expect(page().data.sets!.everywhere).toBe('In all sets')
  page().orders.everywhere(light)
  const ask = page().data.setsAsk!
  expect(ask.rows.find((it) => it.id === heavy)!.words).toBe('Instead of the Heavy Shield: sets I and III')
  page().orders.answerSets(heavy)
  expect(page().data.setsAsk).toBeNull()
  expect(find('Light Shield').ready!.sets.map((it) => it.name)).toEqual(['I', 'III'])
  expect(find('Heavy Shield').ready).toBeNull()
  // Into one set only: it asks whether the others want it as well.
  press(desk, page, heavy)
  expect(page().data.setsAsk!.rows.map((it) => it.words)).toEqual(['Only in set III', 'Also in I, instead of the Light Shield'])
  page().orders.answerSets('here')
  expect(find('Light Shield').ready!.sets.map((it) => it.name)).toEqual(['I'])

})
test('a game that allows one set has no sets on the page', () => {
  const { page, find, session } = packed('item.heavy-shield')
  session.put({ ...session.snapshot.state, weaponSets: 1 })
  expect(page().data.sets).toBeNull()
  expect(find('Heavy Shield').deed).not.toContain('set')
})
/** Two fighters in a fight, and the first one has the turn. */
async function fighting(...things: string[]) {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [{ key: 'a', hero: hero('fighter', 3), at: [2, 2] }, { key: 'b', hero: hero('fighter', 3), at: [2, 4] }, { key: 'orc', monster: 'creature.orc', at: [12, 9] }] })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const [who, other] = [prepared.ids['a']!, prepared.ids['b']!]
  const { state } = change(begun.state, content, (w) => {
    for (const item of things) addItem(w, { item }, { at: 'in', container: 'bag' })
    const { encounter } = w.state
    encounter!.order = [who, other, prepared.ids['orc']!].map((creature, i) => ({ creature, initiative: 20 - i }))
    encounter!.current = 0
    encounter!.turns[who] = { ...structuredClone(Object.values(encounter!.turns)[0]!), standard: 1, move: 1 }
  })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  const desk = new Desk(new Commander(session))
  desk.select(who)
  const dress = (command: AnyCommand) => { const done = execute(session.snapshot.state, command, content); if (done.status === 'done') session.put(done.state); return done.status === 'rejected' ? done.reason : null }
  const studio = { desk, session, commander: desk.commander, dress, pad: { active: false } } as unknown as Studio
  const page = () => gearOf(studio)
  return { studio, session, desk, page, find: (name: string) => page().data.bag.find((it) => it.name === name)!, who, other }
}
test('in a fight the page says whether the action is spent, and with everything back as it was it is not', async () => {
  const { page, find, desk, session, who } = await fighting('item.heavy-shield')
  const moves = () => session.snapshot.state.encounter!.turns[who]!.move
  expect([page().data.sets!.turn!.spent, page().data.sets!.reset, moves()]).toEqual([false, null, 1])
  press(desk, page, find('Heavy Shield').id)
  expect([page().data.sets!.turn!.spent, page().data.sets!.reset, moves()]).toEqual([true, 'Reset, action back', 0])
  // More changes in the same go cost nothing, another set in use as well.
  page().orders.nextSet()
  press(desk, page, find('Heavy Shield').id)
  expect(moves()).toBe(0)
  page().orders.resetSets()
  expect([page().data.sets!.turn!.spent, page().data.sets!.reset, page().data.sets!.all[0]!.held, moves()]).toEqual([false, null, true, 1])
})
test('a piece in the sets of somebody else is asked for first', async () => {
  const { page, find, desk, other, who } = await fighting('item.heavy-shield')
  const shield = find('Heavy Shield').id
  desk.select(other)
  page().orders.answerSets(null)
  expect(page().data.sets).not.toBeNull()
  desk.select(who)
  press(desk, page, shield)
  desk.select(other)
  // It is in the hand of the first one: their figure has it, not the bag of the second.
  expect(page().data.bag.some((it) => it.id === shield)).toBe(false)
  desk.select(who)
  page().orders.nextSet()
  desk.select(other)
  expect(find('Heavy Shield')).toMatchObject({ ready: { mine: false, who, sets: [{ name: 'I' }] } })
  press(desk, page, shield)
  expect(page().data.setsAsk!.rows.map((it) => it.id)).toEqual(['take', 'leave'])
  page().orders.answerSets('leave')
  expect([page().data.setsAsk, find('Heavy Shield').ready!.who]).toEqual([null, who])
})

// ---- potions and scrolls ----

/** The same page while a story is played: whoever drinks does it at once. */
function onTheRoad(...things: string[]) {
  const all = packed(...things)
  const used: string[] = []
  const road = { aims: false, lookAt() {}, problemOf: (_: string, a: { problem: string | null }) => a.problem, begin: (who: string, a: { name: string }) => { used.push(`${who}: ${a.name}`); return null } }
  Object.assign(all.desk, { road })
  all.desk.open('gear')
  return { ...all, road, used }
}

test('a press on a potion drinks it, and the bag stays open for the next one', () => {
  const { page, find, desk, used, who } = onTheRoad('item.potion-of-cure-light-wounds', 'item.potion-of-haste')
  const potion = find('Potion of Cure Light Wounds')
  expect([potion.deed, potion.problem]).toEqual(['Drink it', null])
  press(desk, page, potion.id)
  expect([used, desk.page, desk.complaint]).toEqual([[`${who}: Potion of Cure Light Wounds`], 'gear', null])
  // The big button of the card is the same deed, and it is there only once.
  desk.mark(find('Potion of Haste').id)
  expect(page().data.acts.filter((it) => it.words === 'Drink it').map((it) => it.id)).toEqual(['use'])
  page().orders.act('use')
  expect([used.length, desk.page]).toEqual([2, 'gear'])
})
test('what has to be aimed gives the world back', () => {
  const { page, find, desk, road } = onTheRoad('item.potion-of-haste')
  road.aims = true
  press(desk, page, find('Potion of Haste').id)
  expect(desk.page).toBeNull()
})
test('whoever cannot read a scroll is told why, and nothing is used', () => {
  const { page, find, desk, used } = onTheRoad('item.scroll-of-lightning-bolt')
  const scroll = find('Scroll of Lightning Bolt')
  expect(scroll.deed).toBe('Use it')
  expect(scroll.problem).not.toBeNull()
  press(desk, page, scroll.id)
  expect([used, desk.page]).toEqual([[], 'gear'])
  expect(desk.complaint).toContain(scroll.problem!)
})
test('what is only carried still cannot be worn', () => {
  const { page, find, desk, used } = onTheRoad('item.salt')
  press(desk, page, find('Salt').id)
  expect([used, find('Salt').problem]).toEqual([[], 'nothing to wear'])
})

// ---- the page of potions ----

const named = (studio: Studio) => potionsOf(studio).data.chapters.flatMap((it) => it.things.map((t) => `${t.count} ${t.name}`))
test('the page of potions has one line for each sort, and nothing that is read, worn or aimed', () => {
  const { studio } = onTheRoad('item.potion-of-haste', 'item.potion-of-cure-light-wounds', 'item.potion-of-haste', 'item.scroll-of-lightning-bolt', 'item.greataxe')
  const { data } = potionsOf(studio)
  expect(named(studio)).toEqual(['1 Potion of Cure Light Wounds', '2 Potion of Haste'])
  expect([data.now, data.about!.name, data.costs]).toEqual(['item.potion-of-cure-light-wounds', 'Potion of Cure Light Wounds', []])
  expect(JSON.parse(JSON.stringify(data))).toEqual(data)
})
test('on the road a press drinks, and the page stays open for the next one', () => {
  const { studio, desk, used, who } = onTheRoad('item.potion-of-haste')
  desk.open('potions')
  potionsOf(studio).orders.use('item.potion-of-haste')
  potionsOf(studio).orders.use('item.nonsense')
  expect([used, desk.page]).toEqual([[`${who}: Potion of Haste`], 'potions'])
})
test('without a potion the page is empty and says nothing wrong', () => {
  const { studio } = onTheRoad('item.greataxe')
  expect(potionsOf(studio).data).toEqual({ chapters: [], now: null, about: null, costs: [] })
})
test('in a fight it costs the action, and the page gives the fight back', async () => {
  const { studio, session, desk } = await fighting('item.potion-of-cure-light-wounds')
  desk.open('potions')
  expect(potionsOf(studio).data.costs).toEqual(['Takes a standard action.'])
  potionsOf(studio).orders.use('item.potion-of-cure-light-wounds')
  await vi.waitFor(() => expect(Object.values(session.snapshot.state.items).some((it) => it.base === 'item.potion-of-cure-light-wounds')).toBe(false))
  expect([desk.page, desk.complaint]).toEqual([null, null])
})
test('while somebody else has the turn one can read, but not drink', async () => {
  const { studio, session, desk } = await fighting('item.potion-of-cure-light-wounds')
  session.put(change(session.snapshot.state, content, (w) => { w.state.encounter!.current = 2 }).state)
  desk.open('potions')
  expect(potionsOf(studio).data.chapters[0]!.things[0]!.problem).toBe('it is not their turn')
  potionsOf(studio).orders.use('item.potion-of-cure-light-wounds')
  expect([desk.page, desk.complaint]).toEqual(['potions', 'Not possible: it is not their turn.'])
})
test('a potion is as strong as whoever made it, not as whoever drinks it', () => {
  const { studio } = onTheRoad('item.potion-of-cure-light-wounds')
  // A fighter of level 3 drinks what somebody of level 1 has brewed: 1d8 + 1.
  expect(potionsOf(studio).data.about!.facts).toEqual([{ name: 'Heals', value: '2 to 9, 5 on average' }])
})

test('the page of feats tells feats from what class, species and background bring, and where each comes from', () => {
  const ranger: HeroSpec = {
    name: 'Lina', ancestry: 'ancestry.human', background: 'background.hunter', scores: { str: 14, dex: 16, con: 14, int: 10, wis: 12, cha: 8 }, feats: ['feature.point-blank-shot', 'feature.weapon-focus:item.longbow'],
    classes: [{ id: 'class.ranger', level: 2, choices: { 'favored-enemy': ['feature.favored-enemy:undead'], 'combat-style': ['feature.style-archery-precise-shot'] } }],
  }
  const { state, result: id } = change(newGame({ fingerprint: content.fingerprint }), content, (w) => addHero(w, ranger))
  const groups = learnedOf(state, content, id)
  const from = (title: string) => Object.fromEntries(groups.find((it) => it.title === title)!.list.map((it) => [it.name, it.from]))
  // The combat style itself is not told a second time beside its feat.
  expect(from('Feats')).toEqual({ 'Point-Blank Shot': 'Chosen as a feat', 'Weapon Focus (Longbow)': 'Chosen as a feat', 'Precise Shot': 'Ranger, level 2: Combat Style' })
  expect(from('Class')).toMatchObject({ Track: 'Ranger, level 1', 'Favored Enemy (Undead)': 'Ranger, level 1: Favored Enemy' })
  expect(from('Background')).toEqual({ [content.feature('feature.background-hunter').name]: 'Hunter' })
  expect(groups.map((it) => it.title)).not.toContain('More')
})
test('the page of feats shows what is looked at, or the first', () => {
  const { studio, desk } = packed()
  desk.open('feats')
  const { data } = featsOf(studio)
  expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  expect(data.about).toEqual(data.chapters[0]!.feats[0])
  const other = data.chapters.at(-1)!.feats.at(-1)!
  desk.choose(other.id)
  expect(featsOf(studio).data.about).toEqual(other)
})

test('an animal says whom it goes with, its master shows it, and a press leads from one to the other', () => {
  // A ranger of level 4 has an animal companion: Core Rulebook, Hunter's Bond.
  const ranger = hero('ranger', 4)
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'ranger', hero: { ...ranger, feats: [...(ranger.feats ?? []), 'feature.bond-wolf'] }, at: [1, 1] }, { key: 'fighter', hero: hero('fighter', 3), at: [3, 1] }] })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  const session = new Session(content, quiet, { scene, ids, state })
  const desk = new Desk(new Commander(session))
  const studio = { desk, session, commander: desk.commander, tale: null } as unknown as Studio
  const [ranger4, fighter] = [ids['ranger']!, ids['fighter']!]
  const wolf = Object.values(state.creatures).find((it) => it.link?.to === ranger4)!.id
  expect(desk.party).toEqual([ranger4, wolf, fighter])
  const page = (id: string) => { desk.select(id); return heroPageOf(studio, { id, effects: [], goesWith: masterOf(session.snapshot.shown, id) } as unknown as Hero) }
  expect(page(wolf).data.hero.goesWith).toEqual({ id: ranger4, name: state.creatures[ranger4]!.name })
  expect(page(fighter).data).toMatchObject({ companions: [], hero: { goesWith: null } })
  const master = page(ranger4)
  expect(master.data.companions).toMatchObject([{ id: wolf, what: expect.stringContaining('Animal Companion') }])
  master.orders.show(wolf)
  expect(desk.selected).toBe(wolf)
  page(wolf).orders.show(ranger4)
  expect(desk.selected).toBe(ranger4)
})

test('the page of an animal leads to what is still to be chosen for it, and its master only goes up levels', () => {
  const open = rulesContent(loadDefinitions().map((it) => ((it.data as { id: string }).id === 'class.animal-companion' ? { ...it, data: { ...(it.data as object), choices: { trick: { at: [1], from: ['feature.dodge', 'feature.power-attack'] } } } } : it)))
  const ranger = hero('ranger', 4)
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'ranger', hero: { ...ranger, feats: [...(ranger.feats ?? []), 'feature.bond-wolf'] }, at: [1, 1] }] })
  const { state, ids } = prepare(scene, open, { seed: 1 })
  const wolf = Object.values(state.creatures).find((it) => it.link?.to === ids['ranger'])!.id
  const session = new Session(open, quiet, { scene, ids, state: { ...state, party: [{ creature: ids['ranger']!, as: 'active' }] } })
  const desk = new Desk(new Commander(session))
  const studio = { desk, session, commander: desk.commander, tale: null } as unknown as Studio
  const page = (id: string) => heroPageOf(studio, { id, effects: [], goesWith: null } as unknown as Hero)
  expect([page(wolf).data.choosing, page(wolf).data.progress, page(ids['ranger']!).data.choosing]).toEqual(['something is still to be chosen', null, null])
  page(wolf).orders.openLevels()
  expect(desk.page).toBe('level')
  // On the road the sign for a new level leads to the animal too, once its master has nothing left to take.
  const road = { ...studio, tale: { roaming: true, fighting: false } } as unknown as Studio
  expect([whoRises(road), whoChooses(road)]).toEqual([[], [wolf]])
  desk.select(ids['ranger']!)
  expect([openLevel(road), desk.selected, desk.page]).toEqual([true, wolf, 'level'])
  session.put(change(session.snapshot.state, open, (w) => levelUp(w, wolf, { choices: { 'class.animal-companion': { trick: ['feature.dodge'] } } })).state)
  expect(page(wolf).data.choosing).toBeNull()
  expect(whoChooses(road)).toEqual([])
  // A level waits for the master, and the animal goes along: both have the sign, and both lead to the level of the master.
  const sign = (id: string) => look(session.snapshot.state, open, (w) => signOf(w, id))
  expect([sign(wolf), page(wolf).data.goesUpWith]).toEqual([{ growth: null, rises: false }, null])
  session.put(change(session.snapshot.state, open, (w) => { w.creature(ids['ranger']!).experience = 99_999 }).state)
  expect([sign(wolf).rises, sign(ids['ranger']!).rises, page(wolf).data.goesUpWith]).toEqual([true, true, { id: ids['ranger'], name: ranger.name }])
  expect([whoRises(road), openLevel(road), desk.selected]).toEqual([[ids['ranger']], true, ids['ranger']])
  desk.select(wolf)
  page(wolf).orders.openLevels()
  expect([desk.selected, desk.page]).toEqual([ids['ranger'], 'level'])
})

test('whether a thing suits the hero stands on the thing and on its card, in the words of the rules', () => {
  // Rulebook: a cloak of resistance +1 adds 1 to every save. Padded armor gives 1, less than any armor a fighter begins with.
  const { page, find, desk, who, session } = packed('item.cloak-of-resistance', 'item.padded', 'item.scroll-of-mage-armor', 'item.salt')
  expect(['Cloak of Resistance', 'Padded Armor', 'Salt'].map((name) => find(name).fit?.level ?? null)).toEqual(['good', 'idle', null])
  desk.mark(find('Cloak of Resistance').id)
  const { name } = session.snapshot.state.creatures[who]!
  expect(page().data.about!.verdict).toMatchObject({ level: 'good', mixed: false, title: `Better for ${name}`, party: [{ id: who, on: true, level: 'good' }] })
})
test('the filter Wearable shows only what suits, the best first, and says how much it hides', () => {
  const { page, desk } = packed('item.padded', 'item.cloak-of-resistance', 'item.salt', 'item.potion-of-cure-light-wounds')
  const all = page().data
  expect([all.sifting.hidden, all.sifting.filters.map((it) => [it.id, it.first])]).toEqual([0, [['usables', true], ['wearable', false]]])
  page().orders.nextKind(1)
  const { bag, sifting } = page().data
  expect([desk.kind, sifting.kind]).toEqual(['wearable', 'wearable'])
  // What is better comes before what only fits.
  const good = bag.filter((it) => it.fit?.level === 'good').map((it) => it.name)
  expect(good).toContain('Cloak of Resistance')
  expect([bag.slice(0, good.length).map((it) => it.name), bag.at(-1)!.name]).toEqual([good, 'Padded Armor'])
  expect(bag.length + sifting.hidden).toBe(all.bag.length)
  expect(bag.length).toBe(sifting.filters.find((it) => it.id === 'wearable')!.count)
  expect(bag.every((it) => it.fit?.level !== 'unfit' && !it.out)).toBe(true)
})
test('the filter Usables shows potions, and scrolls only to whoever has the spell', () => {
  const { page } = packed('item.padded', 'item.scroll-of-mage-armor', 'item.potion-of-cure-light-wounds')
  page().orders.nextKind(-1)
  expect(page().data.bag.map((it) => it.name)).toEqual(['Potion of Cure Light Wounds'])
  page().orders.sift(null)
  expect(page().data.sifting.hidden).toBe(0)
})
test('a game can keep to itself what suits whom, and the filters stay', () => {
  const { page, find, desk, studio } = packed('item.cloak-of-resistance')
  Object.assign(studio, { tale: { story: { content: { settings: { 'show-fit': false } } }, sale: [], goodsDeps: { content }, game: { world: { fresh: [] } }, keeps: () => null, fighting: false, purse: { money: '0 gp', now: 0, most: null } } })
  desk.mark(find('Cloak of Resistance').id)
  expect([find('Cloak of Resistance').fit, page().data.about!.verdict]).toEqual([null, null])
  expect(page().data.sifting.filters.find((it) => it.id === 'wearable')!.count).toBeGreaterThan(0)
})
