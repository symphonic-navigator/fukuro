import { loadRules } from '@fukuro/rules-data/node'
import { ITEM_ART, isGlyph } from '@fukuro/ui'
import { expect, test } from 'vitest'
import { Desk, type Held } from '../src/game/desk.ts'
import { Messages } from '../src/game/messages.ts'
import { artOf, auraOf, glyphOfSlot, qualityOf, signOf } from '../src/game/item-looks.ts'
import { sheetOfThing } from '../src/gui/things.ts'
const content = loadRules()

test('every item of the rules has a picture of its own', () => {
  // Scrolls and wands come one for each spell, and share a picture. A note looks like a scroll.
  const picture = ({ id, tags, note }: { id: string; tags: string[]; note?: boolean | undefined }) => (note ? 'scroll' : undefined) ?? tags.find((t) => t === 'scroll' || t === 'wand') ?? id.slice('item.'.length)
  const missing = content.ofKind('item').filter((i) => artOf(i.id, content) !== picture(i)).map((i) => i.id)
  expect(missing).toEqual([])
})
test('an item nobody has drawn gets the picture of the closest thing', () => {
  const like = (base: string, id: string) => ({ ...content, has: () => true, item: () => ({ ...content.item(base), id }) }) as unknown as typeof content
  expect(artOf('item.moon-hammer', like('item.warhammer', 'item.moon-hammer'))).toBe('warhammer')
  expect(artOf('item.robe-of-stars', like('item.cloak-of-resistance', 'item.robe-of-stars'))).toBe('cloak-of-resistance')
  // Whatever belongs to a thing in the world looks like a key.
  expect(artOf('item.small-key', like('item.brass-key', 'item.small-key'))).toBe('brass-key')
  // A drink looks like the one that does the same.
  const drink = Object.assign(Object.create(Object.getPrototypeOf(content)), content, { item: () => ({ ...content.item('item.grandmothers-bitter'), id: 'item.grog' }), has: () => true }) as typeof content
  expect(artOf('item.grog', drink)).toBe('grandmothers-bitter')
  expect(artOf('item.not-in-the-rules', content)).toBe('bag')
  expect(content.slots.filter((it) => !it.glyph || !isGlyph(it.glyph))).toEqual([])
  expect(glyphOfSlot('neck', content)).toBe('necklace')
  expect(ITEM_ART.bag).toBeDefined()
})
test('magic shows as an aura, and the frame says how good a thing is', () => {
  const sword = { base: 'item.longsword' }
  expect([auraOf(sword), qualityOf(sword, content)]).toEqual([null, 'plain'])
  expect(qualityOf({ ...sword, masterwork: true }, content)).toBe('fine')
  expect([auraOf({ ...sword, enhancement: 1 }), qualityOf({ ...sword, enhancement: 1 }, content)]).toEqual(['magic', 'magic'])
  expect(auraOf({ ...sword, enhancement: 1, properties: ['feature.bane:undead'] })).toBe('bane')
  expect(qualityOf({ ...sword, enhancement: 2, properties: ['feature.flaming'] }, content)).toBe('great')
  expect(qualityOf({ base: 'item.ring-of-protection' }, content)).toBe('magic')
})
test('an item in the hand lands only where a window takes it', () => {
  const session = { snapshot: { state: { creatures: {}, encounter: null, party: [] }, busy: false }, score: { open: false }, bars: {}, messages: new Messages(() => {}) }
  const desk = new Desk({ session, actor: null, upNext: null, group: [] } as never)
  const landed: string[] = []
  desk.itemPlaces.set('worn', { problem: (held, to) => (to === 'worn:head' ? 'does not go there' : null), put: (_held, to) => landed.push(to) })
  const held: Held = { item: { base: 'item.longsword' }, id: 'a', count: 1, from: 'bag' }
  desk.hold(held)
  expect(['worn:main-hand', 'worn:head', 'bag', 'shop:1'].map((to) => desk.welcomes(to))).toEqual([true, false, false, false])
  desk.putDown(held, 'worn:head')
  expect(desk.complaint).toMatch(/does not go there/)
  desk.putDown(held, null)
  desk.putDown(held, 'shop:1')
  desk.putDown(held, 'worn:main-hand')
  expect([landed, desk.held]).toEqual([['worn:main-hand'], null])
})

test('a click only shows a thing, and pointing elsewhere comes back to it', () => {
  const session = { snapshot: { state: { creatures: {}, encounter: null, party: [] }, busy: false }, score: { open: false }, bars: {}, messages: new Messages(() => {}) }
  const desk = new Desk({ session, actor: null, upNext: null, group: [] } as never)
  desk.glance('staff')
  expect([desk.does('click', 'staff'), desk.does('finger', 'staff'), desk.does('twice', 'staff')]).toEqual([false, false, false])
  desk.mark('staff')
  desk.glance('dagger')
  expect(desk.chosen).toBe('dagger')
  desk.glance(null)
  expect(desk.chosen).toBe('staff')
  expect([desk.does('click', 'staff'), desk.does('finger', 'staff'), desk.does('twice', 'staff'), desk.does('twice', 'dagger')]).toEqual([false, true, true, false])
  // A controller says on the screen what its button does, and does it.
  desk.choose('dagger')
  expect([desk.marked, desk.does('button', 'dagger'), desk.does('button', 'staff')]).toEqual([null, true, false])
})
test('a scroll and a wand carry the sign of their spell', () => {
  expect(['item.scroll-of-fireball', 'item.wand-of-sleep', 'item.longsword', 'item.potion-of-haste', 'item.gone'].map((id) => signOf(id, content))).toEqual(['fireball', 'sleep', null, null, null])
})
test('the card of a weapon with a name of its own says what it is, and whose feats are for it', () => {
  const line = (base: string, name: string | null = null) => sheetOfThing({ base, name }, content, null).line
  expect([line('item.heavy-mace'), line('item.heavy-mace', 'Old Bell Clapper')]).toEqual(['Simple one-handed weapon', 'Heavy Mace, simple one-handed weapon'])
})
