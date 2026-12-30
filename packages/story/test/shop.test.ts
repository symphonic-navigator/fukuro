import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkContent, createStory, defineStoryHook, termsFor, type AnyHook } from '../src/index.ts'
import { contentOf, host, world } from './helper.ts'

const TOWN = `
id: state.beaten
summary: The horned one is dead.
owner: world
kind: flag
---
id: group.gems
summary: Everything that glitters.
name: Gems
---
id: item.rope
summary: A rope.
name: Rope
price: 1
---
id: item.ruby
summary: A red stone.
name: Ruby
price: 100
groups: [group.gems]
---
id: item.horn-powder
summary: Powder of a horn.
name: Horn Powder
price: 50
---
id: character.mage
summary: Sells magic.
name: Mage
---
id: merchant.mage
summary: Sells magic, and powder once there is a horn.
character: character.mage
asks: 1.2
stock:
  - { id: rope, item: item.rope, count: 3 }
  - { id: cheap-rope, item: item.rope, price: 0.5, ratio: 0.1 }
  - { id: powder, item: item.horn-powder, count: 1, when: { state: state.beaten } }
articles:
  - { of: group.gems, ratio: 0.9 }
  - { of: item.rope, refuses: "I have enough rope." }
restock: { days: 1 }
`
const start = (yaml: string, hooks: AnyHook[] = []) => {
  const content = contentOf(yaml, hooks)
  const story = createStory({ content, host })
  return { content, story, game: story.start(world({ here: ['character.mage'] }), { seed: 1 }).game }
}

describe('a shop', () => {
  it('knows its terms, from the general to the particular', () => {
    const { story, game } = start(TOWN)
    const visit = story.shop(game, 'merchant.mage')
    if (!visit.open) throw new Error(visit.because)
    const { shop } = visit
    expect(shop.name).toBe('Mage')
    expect(shop.shelf.map((s) => s.id)).toEqual(['rope', 'cheap-rope'])
    expect(termsFor(shop, 'item.ruby')).toEqual({ asks: 1.2, ratio: 0.9, price: null, refuses: null })
    expect(termsFor(shop, 'item.horn-powder')).toMatchObject({ asks: 1.2, ratio: 0.5 })
    expect(termsFor(shop, 'item.rope').refuses).toBe('I have enough rope.')
    expect(termsFor(shop, 'item.rope', shop.shelf[1])).toMatchObject({ price: 0.5, ratio: 0.1 })
    // What is as good as money has a share of its own. An article that names one still has the last word.
    expect(shop.goods).toBe(1)
    expect(termsFor(shop, 'item.horn-powder', undefined, shop.goods).ratio).toBe(1)
    expect(termsFor(shop, 'item.ruby', undefined, shop.goods).ratio).toBe(0.9)
    expect(shop.restock).toBe(86400)
    expect(story.merchantOf('character.mage')).toBe('merchant.mage')
  })
  it('has things on the shelf that depend on the story', () => {
    const { story, game } = start(`${TOWN}`.trimEnd() + `
---
id: reaction.beaten
summary: The horned one falls.
when: { happened: found, with: { what: horn } }
effects: [{ set: state.beaten, to: true }]
`)
    const later = story.report(game, { world: game.world, events: [{ type: 'found', what: 'horn' }] }).game
    const visit = story.shop(later, 'merchant.mage')
    expect(visit.open && visit.shop.shelf.map((s) => s.id)).toEqual(['rope', 'cheap-rope', 'powder'])
  })
  it('is closed when the merchant is dead', () => {
    const { story, game } = start(TOWN)
    const dead = story.report(game, { world: game.world, events: [{ type: 'fate', character: 'character.mage', is: 'dead' }] }).game
    expect(story.shop(dead, 'merchant.mage').open).toBe(false)
  })
})

describe('a stock hook', () => {
  const hook = (writes: string[]) => defineStoryHook({
    name: 'dust', at: 'stock', doc: 'Offers powder and takes rope away.', params: z.strictObject({ price: z.number() }), writes,
    run(ctx) {
      ctx.withdraw('item.rope')
      ctx.offer({ key: 'dust', item: 'item.horn-powder', count: 2, price: ctx.params.price })
      ctx.terms('item.ruby', { refuses: 'Fake.' })
    },
  })
  const yaml = TOWN.replace('restock:', 'hooks: [{ hook: dust, params: { price: 7 } }]\nrestock:')
  it('changes the shelf and the terms', () => {
    const { story, game } = start(yaml, [hook(['item.horn-powder'])])
    const visit = story.shop(game, 'merchant.mage')
    if (!visit.open) throw new Error()
    expect(visit.shop.shelf).toEqual([{ id: 'dust:dust', item: 'item.horn-powder', count: 2, price: 7, asks: null, ratio: null, as: {} }])
    expect(termsFor(visit.shop, 'item.ruby').refuses).toBe('Fake.')
  })
  it('leaves nothing behind if it offers what it did not declare', () => {
    const { story, game } = start(yaml, [hook([])])
    const visit = story.shop(game, 'merchant.mage')
    expect(visit.open && visit.shop.shelf.map((s) => s.id)).toEqual(['rope', 'cheap-rope'])
  })
})

describe('the validator', () => {
  const codes = (yaml: string) => checkContent(contentOf(yaml)).map((p) => p.code)
  it('has nothing against a good shop', () => expect(codes(TOWN)).not.toContain('no-price'))
  it('finds things without a price', () => expect(codes(TOWN.replace('price: 50\n', ''))).toContain('no-price'))
  it('finds a shop that does not exist', () => {
    const talk = (merchant: string) => `${TOWN}
---
id: reaction.shop
summary: Opens.
when: { state: state.beaten }
effects: [{ start: trade, with: { merchant: ${merchant} } }]
`
    expect(codes(talk('merchant.mage')).filter((c) => c.startsWith('unknown'))).toEqual([])
    expect(codes(talk('merchant.nage')).filter((c) => c.startsWith('unknown'))).toHaveLength(1)
  })
  it('finds merchants that can be emptied', () => expect(codes(TOWN.replace('ratio: 0.9', 'ratio: 1.1'))).toContain('pays-too-much'))
})
