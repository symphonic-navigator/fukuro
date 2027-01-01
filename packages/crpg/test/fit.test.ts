import { addItem, BAG, change, equip, giveItem, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { featsFor, fitOf, kindOfWeapon, measures, passes, prepare, rankOf, SceneSchema } from '../src/index.ts'

const content = loadRules()
/** Somebody of the third level who wears only this. */
function dressed(kind: string, ...on: string[]) {
  const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [5, 5], creatures: [{ key: 'one', hero: { ...hero(kind, 3), equipment: [] }, at: [1, 1] }] }), content, { seed: 1 })
  const id = ids['one']!
  const { state: then, result } = change(state, content, (w) => on.map((item) => giveItem(w, id, { item })))
  return { state: then, id, items: result }
}
const fit = (kind: string, item: string, ...on: string[]) => { const { state, id } = dressed(kind, ...on); return fitOf(state, content, id, { spec: { item } }) }

test('armor: untrained harms, a better bonus is good, a worse one is idle', () => {
  // Rulebook: a wizard has no armor proficiency, and arcane spells fail. A rogue has light armor, a fighter all of it.
  expect(fit('wizard', 'item.chain-shirt')).toMatchObject({ level: 'unfit', wear: true })
  expect(fit('wizard', 'item.chain-shirt')!.why).toContain('Spells fail 20%')
  expect(fit('rogue', 'item.full-plate', 'item.leather')).toMatchObject({ level: 'unfit' })
  // Leather gives 2, a chain shirt 4, full plate 9.
  expect(fit('rogue', 'item.chain-shirt', 'item.leather')).toMatchObject({ level: 'good', why: 'Protects better than the Leather Armor.' })
  expect(fit('fighter', 'item.chain-shirt', 'item.full-plate')).toMatchObject({ level: 'idle', why: 'The Full Plate protects better.' })
})
test('full plate slows down: better at a price', () => {
  expect(fit('fighter', 'item.full-plate', 'item.leather')).toMatchObject({ level: 'good', mixed: true })
})
test('weapons: training counts, and only the best of the same sort is the measure', () => {
  // Rulebook: wizards know the dagger, the club, the crossbows and the staff. The greatsword is martial.
  expect(fit('wizard', 'item.greatsword')).toMatchObject({ level: 'unfit', why: 'Not trained with martial weapons: −4 to hit.' })
  expect(fit('fighter', 'item.greatsword', 'item.dagger')).toMatchObject({ level: 'good' })
  expect(fit('fighter', 'item.dagger', 'item.greatsword')).toMatchObject({ level: 'idle', why: 'The Greatsword does more.' })
  expect(fit('fighter', 'item.greatsword', 'item.greatsword')).toMatchObject({ level: 'idle' })
  // A bow is no worse because the sword in the hand does more.
  expect(fit('fighter', 'item.longbow', 'item.greatsword')).toMatchObject({ level: 'good', why: 'Brana has nothing to shoot or throw yet.'.replace('Brana', hero('fighter', 3).name) })
})
test('what helps everybody is good for everybody, and only once', () => {
  for (const kind of ['fighter', 'wizard']) expect(fit(kind, 'item.cloak-of-resistance')).toMatchObject({ level: 'good', mixed: false })
  expect(fit('wizard', 'item.cloak-of-resistance', 'item.cloak-of-resistance')).toMatchObject({ level: 'idle' })
})
test('a shield needs a free hand', () => {
  expect(fit('fighter', 'item.heavy-shield', 'item.longsword')).toMatchObject({ level: 'good' })
  expect(fit('fighter', 'item.heavy-shield', 'item.greatsword')).toMatchObject({ level: 'idle' })
})
test('what they have already is theirs', () => {
  const { state, id, items } = dressed('fighter', 'item.longsword')
  expect(fitOf(state, content, id, { item: items[0]! })).toMatchObject({ has: true })
})
test('a scroll is for whoever has the spell on a list, a potion for everybody', () => {
  const scroll = { spec: { item: 'item.scroll-of-mage-armor' } }
  const of = (kind: string) => { const { state, id } = dressed(kind); return fitOf(state, content, id, scroll) }
  expect(of('wizard')).toMatchObject({ level: 'good', wear: false })
  expect(of('fighter')).toMatchObject({ level: 'unfit', wear: false })
  const potion = 'item.potion-of-cure-light-wounds'
  expect(fit('fighter', potion)).toBeNull()
  const usable = (kind: string, item: string) => passes(content, item, fit(kind, item), 'usables')
  expect([usable('fighter', potion), usable('wizard', scroll.spec.item), usable('fighter', scroll.spec.item), usable('fighter', 'item.longsword')]).toEqual([true, true, false, false])
  const wearable = (kind: string, item: string) => passes(content, item, fit(kind, item), 'wearable')
  expect([wearable('fighter', potion), wearable('fighter', 'item.longsword'), wearable('wizard', 'item.longsword')]).toEqual([false, true, false])
})
test('the best comes first, and nothing is changed by asking', () => {
  const { state, id } = dressed('rogue', 'item.leather')
  const before = JSON.stringify(state)
  const [a, b, c] = ['item.full-plate', 'item.padded', 'item.chain-shirt'].map((item) => fitOf(state, content, id, { spec: { item } }))
  expect([rankOf(c!), rankOf(b!), rankOf(a!)]).toEqual([0, 2, 3])
  expect(JSON.stringify(state)).toBe(before)
})

// ---- weapons with a name of their own ----

const RUSTY = 'item.old-scimitar'
test('a weapon with a name of its own says what it is, one that bears the name of its kind does not', () => {
  const named = (item: string, name?: string) => kindOfWeapon(content, name === undefined ? { item } : { item, name })
  expect([named('item.heavy-mace'), named(RUSTY), named('item.chain-shirt')]).toEqual([null, null, null])
  expect(named('item.heavy-mace', 'Old Bell Clapper')).toBe('Heavy Mace')
  expect(named('item.heavy-mace', "Grandfather's Heavy Mace")).toBeNull()
  // A spear in the name of a shortspear would be no help, a word counts only as a whole.
  expect(named('item.spear', 'Wolfspear')).toBe('Spear')
  // What is of a kind says the kind, and not its usual name.
  expect(named(RUSTY, 'Widowmaker')).toBe('Scimitar')
})
test('training and feats for a kind of weapon count for everything of that kind', () => {
  // Rulebook: Weapon Focus gives +1 to hit, Weapon Specialization +2 damage, for one kind of weapon.
  const withFeats = (...feats: string[]) => {
    const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [5, 5], creatures: [{ key: 'one', hero: { ...hero('fighter', 5), feats, classes: [{ id: 'class.fighter', level: 5 }], equipment: [] }, at: [1, 1] }] }), content, { seed: 1 })
    const id = ids['one']!
    const { state: then } = change(state, content, (w) => equip(w, id, giveItem(w, id, { item: RUSTY }), 'main-hand'))
    const numbers = Object.fromEntries(measures(then, content, id).map((it) => [it.key, it.value]))
    return { state: then, id, attack: numbers['attack']!, damage: numbers['damage']! }
  }
  const plain = withFeats()
  const keen = withFeats('feature.weapon-focus:item.scimitar', 'feature.weapon-specialization:item.scimitar')
  const other = withFeats('feature.weapon-focus:item.club')
  expect([keen.attack - plain.attack, keen.damage - plain.damage, other.attack - plain.attack]).toEqual([1, 2, 0])
  expect(featsFor(keen.state, content, keen.id, RUSTY)).toEqual([{ name: 'Weapon Focus', brings: '+1 to hit' }, { name: 'Weapon Specialization', brings: '+2 damage' }])
  expect([featsFor(other.state, content, other.id, RUSTY), featsFor(keen.state, content, keen.id, 'item.club'), featsFor(keen.state, content, keen.id, 'item.chain-shirt')]).toEqual([[], [], []])
})
