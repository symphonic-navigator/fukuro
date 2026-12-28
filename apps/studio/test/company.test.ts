// Nights and companions as a player meets them: the window, the night, and what the story makes of it.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { change, type Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { bookKey } from '../src/game/book.ts'
import { taleKey } from '../src/story/keys.ts'
import { Tale, type TaleScreen } from '../src/story/tale.ts'

const ROAD = `
id: character.pell
summary: Would rather stay at the fire.
name: Pell
---
id: character.runa
summary: Waits at home and has something to say.
name: Runa
dialogue: dialogue.runa
---
id: state.nights
summary: How often the party has slept.
owner: world
kind: number
---
id: state.sworn
summary: Pell has sworn to come along.
owner: world
kind: flag
---
id: reaction.night
summary: Every night counts.
when: { happened: rested, with: { camp: fire } }
again: true
effects: [{ change: state.nights, by: 1 }]
---
id: contribution.sworn
summary: Pell keeps the word given.
when: { state: state.sworn }
preflight: { on: swap, with: character.pell, forbid: Pell has sworn to come along. }
---
id: dialogue.runa
summary: Says good evening.
voice: character.runa
start: [{ to: hello }]
nodes: [{ id: hello, text: Good evening., to: end }]
`
const definitions = loadDefinitions()
const content: Content = rulesContent(definitions)
const { footprint } = new Catalog(BASE_ASSETS)
function open(more: Record<string, unknown> = {}, text = ROAD) {
  const folder = { definitions: parseAllDocuments(text).map((d) => ({ data: d.toJS() })) }
  const story = openStory(content, folder)
  const scene = SceneSchema.parse({
    name: 'road', story: 'road', size: [30, 12], camps: [{ key: 'fire', name: 'The fire', at: [5, 5] }], creatures: [
      { key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [3, 5] }, { key: 'pell', character: 'character.pell', side: 'heroes', hero: hero('rogue', 3), name: 'Pell', at: [3, 7] },
      { key: 'runa', character: 'character.runa', side: 'heroes', hero: hero('cleric', 3), name: 'Runa', reserve: true, at: [7, 5] }, { key: 'ossi', hero: hero('wizard', 3), name: 'Ossi', reserve: true, at: [5, 8] },
    ], ...more,
  })
  const prepared = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5 })
  session.subscribe(() => tale.follow())
  return { tale, session, ids: prepared.ids }
}
async function while_(tale: Tale, work: Promise<unknown>) {
  let done = false
  void work.then(() => { done = true })
  for (let i = 0; i < 2000 && !done; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() }
  expect(done).toBe(true)
}
const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve() }
/** The book has the letters first, as in Table.tsx. */
const press = (tale: Tale, key: string) => bookKey({ tale, desk: { page: null, spells: { isThere: false }, preparing: { isThere: false } } as never }, key) || taleKey({} as never, tale, { key, code: '', repeat: false, shiftKey: false, target: null } as never)
const as = (tale: Tale, id: string) => tale.game.world.game.party.find((m) => m.creature === id)!.as
const value = (tale: Tale, id: string) => tale.game.story.values['world']?.[id]
function hurt({ tale, session }: ReturnType<typeof open>, id: string, damage: number) {
  tale.game = { ...tale.game, world: { ...tale.game.world, game: change(tale.game.world.game, content, (w) => { w.creature(id).damage = damage }).state } }
  session.put(tale.game.world.game)
}

describe('the company', () => {
  it('opens at the fire, and those at home are to be seen there', async () => {
    const { tale, ids } = open()
    await tale.start()
    expect(tale.places[ids['runa']!]).toBeDefined()
    const { at } = tale.camps[0]!
    expect(tale.hint()).toBeNull()
    tale.point(tale.hitAt(at))
    expect(tale.hint()?.title).toBe('The fire')
    await while_(tale, tale.click(tale.hitAt(at)))
    expect(tale.company).toBe(true)
    expect(tale.roaming).toBe(false)
    expect(tale.roster.map((c) => c.as)).toEqual(['active', 'active', 'reserve', 'reserve'])
    press(tale, 'escape')
    expect(tale.company).toBe(false)
    expect(tale.roaming).toBe(true)
  })
  it('talks to somebody at home who has something to say, and opens for somebody who has not', async () => {
    const { tale, ids } = open()
    await tale.start()
    expect(tale.aim(tale.hitAt(tale.middleOf(ids['runa']!)!))).toMatchObject({ do: 'talk', id: ids['runa'] })
    expect(tale.aim(tale.hitAt(tale.middleOf(ids['ossi']!)!))).toMatchObject({ do: 'company', name: 'Ossi' })
  })
  it('changes places, unless the story says no', async () => {
    const { tale, ids } = open()
    await tale.start()
    press(tale, 'n')
    expect(tale.company).toBe(true)
    tale.swap(ids['runa']!)
    await settle()
    expect(as(tale, ids['runa']!)).toBe('active')
    tale.swap(ids['runa']!)
    await settle()
    expect(as(tale, ids['runa']!)).toBe('reserve')
    tale.game = { ...tale.game, story: { ...tale.game.story, values: { ...tale.game.story.values, world: { ...tale.game.story.values['world'], 'state.sworn': true } } } }
    tale.swap(ids['pell']!)
    expect(as(tale, ids['pell']!)).toBe('active')
    expect(tale.complaint).toBe('Pell has sworn to come along.')
  })
  it('changes nobody away from a camp', async () => {
    const { tale, ids } = open({ camps: [{ key: 'fire', name: 'The fire', at: [25, 5] }] })
    await tale.start()
    press(tale, 'n')
    expect(tale.swapProblem).toBe('only at a camp: The fire')
    tale.swap(ids['runa']!)
    expect(as(tale, ids['runa']!)).toBe('reserve')
  })
})

describe('a night', () => {
  it('heals, is shown, and the story hears of every one', async () => {
    const game = open()
    const { tale, ids, session } = game
    await tale.start()
    hurt(game, ids['brana']!, 7)
    for (const nights of [1, 2]) {
      press(tale, 'n')
      tale.rest()
      expect(tale.company).toBe(false)
      expect(tale.roaming).toBe(false)
      expect(tale.night).toHaveLength(2)
      expect(tale.night!.find((m) => m.id === ids['brana'])!.healed).toBe(nights === 1 ? 7 : 0)
      expect(session.snapshot.state.creatures[ids['brana']!]!.damage).toBe(0)
      press(tale, 'enter')
      await settle()
      expect(tale.night).toBeNull()
      expect(tale.roaming).toBe(true)
      expect(value(tale, 'state.nights')).toBe(nights)
    }
  })
  it('goes to the camp and back where a scene wants that', async () => {
    const { tale, ids } = open({ rest: 'camps', camps: [{ key: 'fire', name: 'The fire', at: [25, 5] }] })
    await tale.start()
    const before = { ...tale.places[ids['brana']!]! }
    press(tale, 'n')
    expect(tale.restProblem).toBe('only at a camp: The fire')
    expect(tale.mayVisit).toBe(true)
    tale.visit(true)
    expect(tale.visiting).toBe(true)
    expect(tale.places[ids['brana']!]!.x).toBeGreaterThan(20)
    expect(tale.restProblem).toBeNull()
    tale.rest()
    press(tale, ' ')
    await settle()
    press(tale, 'n')
    tale.visit(false)
    expect(tale.company).toBe(false)
    expect(tale.places[ids['brana']!]).toMatchObject({ x: before.x, y: before.y })
  })
})
