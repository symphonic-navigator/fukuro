// Help with rolls in conversations. The bonuses come from the rulebook: Guidance +1 competence, Heroism +2 morale, Eagle's Splendor +4 enhancement to Charisma.
import { addHero, addItem, BAG, change, container, equip, newGame, scriptedDice, slotsFor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import type { CheckRequest, Help, Host } from '@fukuro/story'
import { describe, expect, it } from 'vitest'
import { joinParty, storyHost, storyWorld, type HouseRules, type StoryWorld } from '../src/index.ts'

const content = loadRules()
const ON: HouseRules = { night: 'all', party: 6, help: true, rerolls: { name: 'Hero points', most: 3, begin: 1, 'each-level': 1, shared: true } }
const host: Host<StoryWorld> = storyHost(content, {}, ON)
/** Pell, a rogue with Charisma 12, talks. Dagna the cleric and Iselin the wizard stand beside. */
function setup({ clerics = 1, prepared = ['eagles-splendor'], items = [] as string[], worn = [] as string[], level = 5, wizard = [] as string[] } = {}) {
  const { state, result } = change(newGame({ seed: 1 }), content, (w) => {
    const ids = [addHero(w, hero('rogue', level)), ...Array.from({ length: clerics }, (_, i) => addHero(w, { ...hero('cleric', level), name: `Cleric ${i + 1}` })), addHero(w, hero('wizard', level))]
    ids.forEach((id) => joinParty(w, id))
    container(w, BAG)
    for (const item of items) addItem(w, { item }, { at: 'in', container: BAG })
    for (const item of worn) { const id = addItem(w, { item }, { at: 'in', container: BAG }); equip(w, ids[0]!, id, slotsFor(w, id)[0]!) }
    const prepare = (id: string, list: 'cleric' | 'wizard', spells: string[]) => { for (const book of Object.values(w.creature(id).spellbooks)) book.prepared = spells.map((spell) => ({ spell: `action.${spell}`, level: content.action(`action.${spell}`).spell!.lists[list]!, used: false })) }
    for (const id of ids.slice(1, -1)) prepare(id, 'cleric', ['guidance', 'bless', ...prepared])
    prepare(ids.at(-1)!, 'wizard', wizard)
    return ids
  })
  return { world: storyWorld(state), ids: result, roller: result[0]!, wizard: result.at(-1)! }
}
const ask = (roller: string, more: Partial<CheckRequest> = {}): CheckRequest => ({ check: 'x~aaaaaa', skill: 'bluff', dc: 21, tags: [], roller, against: null, one: false, twenty: false, attempt: 1, seed: null, ...more })
const names = (list: Help[]) => list.map((h) => h.name)
const bonus = (world: StoryWorld, check: CheckRequest) => { const it = host.outlook(world, check); if (!it.possible) throw new Error(it.because); return it.bonus }
const has = (world: StoryWorld, feature: string) => Object.values(world.game.instances).some((i) => i.feature === `feature.${feature}`)

describe('what helps', () => {
  it('is found by itself: what costs nothing is given, the rest is offered with its price', () => {
    const { world, roller, wizard } = setup({ wizard: ['heroism', 'magic-missile', 'shield'] })
    const { given, offers } = host.helps!(world, ask(roller))
    expect(given).toMatchObject([{ name: 'Guidance', gain: 1, cost: 'free', left: null, lasts: 'for this roll' }])
    expect(offers).toMatchObject([
      { name: "Eagle's Splendor", gain: 2, cost: 'rest', price: 'Level 2 spell', left: 1, lasts: 'for 5 minutes', noticed: false, drawback: false },
      { name: 'Heroism', by: wizard, gain: 2, cost: 'rest', price: 'Level 3 spell', lasts: 'for 50 minutes' },
    ])
  })
  it('only for what it is good for', () => {
    const { world, roller } = setup({ wizard: ['heroism'] })
    // Splendor does nothing for Dexterity, and none of them for a bare ability.
    expect(names(host.helps!(world, ask(roller, { skill: 'stealth' })).offers)).toEqual(['Heroism'])
    const bare = host.helps!(world, ask(roller, { skill: 'charisma' }))
    expect([names(bare.given), names(bare.offers)]).toEqual([[], ["Eagle's Splendor"]])
  })
  it('two with the same: once, by whoever has more of it left', () => {
    const { world, roller, ids } = setup({ clerics: 2, prepared: ['eagles-splendor', 'eagles-splendor'] })
    const first = world.game.creatures[ids[1]!]!
    first.spellbooks['class.cleric']!.prepared.find((p) => p.spell === 'action.eagles-splendor')!.used = true
    const { offers } = host.helps!(structuredClone(world), ask(roller))
    expect(offers).toMatchObject([{ name: "Eagle's Splendor", by: ids[2], left: 2, others: [{ name: "Eagle's Splendor", by: ids[1], gain: 2 }] }])
  })
  it('a spell before a potion of the same, and the other way round where somebody minds magic', () => {
    const { world, roller } = setup({ items: ['item.potion-of-eagles-splendor'] })
    expect(host.helps!(world, ask(roller)).offers).toMatchObject([{ cost: 'rest', others: [{ name: "Potion of Eagle's Splendor", by: null }] }])
    const quiet = host.helps!(world, ask(roller, { notices: ['magic'] }))
    expect(quiet.offers).toMatchObject([{ name: "Potion of Eagle's Splendor", cost: 'used', price: 'Used up', noticed: false }, { name: 'Guidance', noticed: true }])
    // Guidance would be noticed, so nobody gives it without being asked.
    expect(quiet.given).toEqual([])
    expect(quiet.best).toEqual([quiet.offers[0]!.id])
    expect(quiet.most).toHaveLength(2)
  })
  it('all little blessings at once are no help of their own, so they do not get past somebody who minds magic', () => {
    const { world, roller } = setup({ prepared: ['resistance'] })
    const { given, offers } = host.helps!(world, ask(roller, { notices: ['magic'] }))
    expect([given, offers.map((it) => [it.name, it.noticed])]).toEqual([[], [['Guidance', true]]])
  })
  it('an enhancement counts only with what is left of it', () => {
    // Charisma 12 and a headband of +2 is 14. Splendor makes it 16: one more.
    const { world, roller } = setup({ worn: ['item.headband-of-charisma'] })
    expect(host.helps!(world, ask(roller)).offers).toMatchObject([{ name: "Eagle's Splendor", gain: 1 }])
  })
  it('two spells that need the same slot: the second is gone once the first is chosen', () => {
    const { world, roller, wizard } = setup({ prepared: [], wizard: ['heroism', 'eagles-splendor'] })
    const all = host.helps!(world, ask(roller)).offers
    expect(names(all)).toEqual(["Eagle's Splendor", 'Heroism'])
    const chosen = host.helps!(world, ask(roller, { with: [all[0]!.id] })).offers
    expect(names(chosen)).toEqual(names(all))
    expect(world.game.creatures[wizard]!.spellbooks).toEqual(setup({ prepared: [], wizard: ['heroism', 'eagles-splendor'] }).world.game.creatures[wizard]!.spellbooks)
  })
  it('best is the cheapest choice that nothing beats', () => {
    const { world, roller } = setup({ wizard: ['heroism'] })
    const base = bonus(world, ask(roller, { help: 'none' }))
    // One of them is enough to be sure, together with Guidance.
    const sure = host.helps!(world, ask(roller, { dc: base + 1 + 3 }))
    expect(sure.best).toEqual([sure.offers[0]!.id])
    expect(host.helps!(world, ask(roller, { dc: base + 2 })).best).toEqual([])
    expect(host.helps!(world, ask(roller, { dc: base + 40 })).best).toEqual([])
    expect(host.helps!(world, ask(roller, { dc: base + 15 })).best).toHaveLength(2)
  })
  it('somebody far away, on the ground, or left at home does not help', () => {
    const { world, roller, ids } = setup()
    const at = (x: number) => ({ layer: 0, x, y: 0, height: 0, facing: 0 })
    expect(host.helps!({ ...world, places: { [ids[0]!]: at(0), [ids[1]!]: at(40), [ids[2]!]: at(1) } }, ask(roller)).offers).toEqual([])
    const down = { ...world, game: change(world.game, content, (w) => { w.applyFeature(ids[1]!, 'feature.knocked-out', { source: ids[1]! }) }).state }
    expect(host.helps!(down, ask(roller)).offers).toEqual([])
    const home = structuredClone(world)
    home.game.party.find((m) => m.creature === ids[1])!.as = 'reserve'
    expect(host.helps!(home, ask(roller)).offers).toEqual([])
  })
  it('nothing where the check forbids it, or the game does not have it', () => {
    const { world, roller } = setup()
    expect(host.helps!(world, ask(roller, { help: 'none' }))).toEqual({ given: [], offers: [], best: [], most: [] })
    const plain = storyHost(content)
    expect(plain.helps!(world, ask(roller)).offers).toEqual([])
    expect(plain.outlook(world, ask(roller))).toMatchObject({ bonus: bonus(world, ask(roller)) - 1 })
    expect(plain.again!(world, roller)).toBeNull()
  })
})

describe('the roll with help', () => {
  it('looking changes nothing, rolling pays: the slot is gone, what lasts goes on, Guidance is used up', () => {
    const { world, roller, ids } = setup({ wizard: ['heroism'] })
    const before = structuredClone(world)
    const { offers } = host.helps!(world, ask(roller))
    const wanted = offers.map((o) => o.id)
    const base = bonus(world, ask(roller, { help: 'none' }))
    expect(bonus(world, ask(roller, { with: wanted }))).toBe(base + 1 + 2 + 2)
    expect(world).toEqual(before)
    const rolled = host.check({ ...world, game: { ...world.game, dice: scriptedDice([10]) } }, ask(roller, { with: wanted }), [])
    if (rolled.status !== 'rolled') throw new Error(rolled.status)
    expect(rolled).toMatchObject({ natural: 10, bonus: base + 5, total: base + 15, helps: ['Guidance', "Eagle's Splendor", 'Heroism'] })
    expect(['guidance', 'heroism', 'eagles-splendor'].map((f) => has(rolled.world, f))).toEqual([false, true, true])
    expect(rolled.world.game.creatures[ids[1]!]!.spellbooks['class.cleric']!.prepared.find((p) => p.spell === 'action.eagles-splendor')!.used).toBe(true)
    expect(rolled.world.places).toEqual({})
    // It is there for the next one too, and not offered again.
    expect(names(host.helps!(rolled.world, ask(roller)).offers)).toEqual([])
  })
  it('what cannot be done any more stops everything before the die falls', () => {
    const { world, roller } = setup()
    expect(host.check(world, ask(roller, { with: ['nobody'] }), [])).toEqual({ status: 'refused', because: 'What was meant to help is not there any more.' })
  })
  it('says if somebody has noticed it', () => {
    const { world, roller } = setup()
    const check = ask(roller, { notices: ['magic'], seed: 3 })
    const { offers } = host.helps!(world, check)
    expect(host.check(world, { ...check, with: [offers[0]!.id] }, [])).toMatchObject({ noticed: true })
    expect(host.check(world, check, [])).not.toHaveProperty('noticed')
  })
})

describe('points for another roll', () => {
  const left = (world: StoryWorld, who: string, rules = ON) => storyHost(content, {}, rules).again!(world, who)!.left
  const own: HouseRules = { ...ON, rerolls: { ...ON.rerolls!, shared: false } }
  it('one to begin with, one for each level, never more than three', () => {
    expect([1, 2, 3, 5].map((level) => { const { world, roller } = setup({ level, prepared: [] }); return left(world, roller) })).toEqual([1, 2, 3, 3])
  })
  it('another roll takes one, from the party or from whoever rolls', () => {
    const { world, ids } = setup()
    const roll = (rules: HouseRules) => { const it = storyHost(content, {}, rules).check(world, ask(ids[0]!, { again: 1, seed: 1 }), []); if (it.status !== 'rolled') throw new Error(it.status); return it.world }
    expect(ids.slice(0, 2).map((id) => left(roll(ON), id))).toEqual([2, 2])
    expect(ids.slice(0, 2).map((id) => left(roll(own), id, own))).toEqual([2, 3])
    expect(left(host.load(host.save(roll(ON))), ids[0]!)).toBe(2)
  })
  it('the story gives them, up to the limit', () => {
    const { world, roller } = setup()
    const none = { ...world, points: { party: { left: 0, level: 5 } } }
    expect(left(host.apply(none, { do: 'reroll-point', with: {} }, null), roller)).toBe(1)
    expect(left(host.apply(none, { do: 'reroll-point', with: { count: 9 } }, null), roller)).toBe(3)
  })
})
