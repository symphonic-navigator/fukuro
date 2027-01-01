// Somebody with their back to the party turns around as soon as they say something to it.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import type { Content } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { parseAllDocuments } from 'yaml'
import { Session } from '../src/game/session.ts'
import { Tale, type TaleScreen } from '../src/story/tale.ts'

const STORY = `
id: character.cook
summary: Stirs the soup and has heard nobody.
name: Cook
---
id: reaction.somebody-behind-her
summary: The party has come in.
when: { happened: passed, with: { trigger: behind-her } }
effects: [{ start: dialogue.soup }]
---
id: dialogue.soup
summary: First she hums, then she hears the party.
thing: true
start: [{ to: humming }]
nodes:
  - { id: humming, text: She hums., options: [{ id: cough, text: Cough., aloud: false, to: heard }] }
  - { id: heard, voice: character.cook, text: Oh! Visitors!, to: end }
`
const content: Content = rulesContent(loadDefinitions())
const { footprint } = new Catalog(BASE_ASSETS)

it('turns around when they speak, and not before', async () => {
  const story = openStory(content, { definitions: parseAllDocuments(STORY).map((d) => ({ data: d.toJS() })) })
  const scene = SceneSchema.parse({
    name: 'kitchen', story: 'kitchen', size: [12, 12], triggers: [{ key: 'behind-her', name: 'Behind her', shapes: [{ at: [5, 7], size: [4, 2] }] }],
    creatures: [{ key: 'brana', hero: hero('fighter', 3), name: 'Brana', at: [5, 10] }, { key: 'cook', character: 'character.cook', hero: hero('rogue', 1), name: 'Cook', at: [5, 3], looks: [5, 0] }],
  })
  const { ids, state } = prepare(scene, content, { seed: 5 })
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const tale = new Tale({ story, scene, ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => ids['brana']!, changed: () => {}, random: () => 0.5 })
  session.subscribe(() => tale.follow())
  const go = async () => { for (let i = 0; i < 400 && !tale.talk; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() } }
  const turned = () => { const { x, y, facing } = tale.places[ids['cook']!]!; const to = tale.places[ids['brana']!]!; const a = (facing * Math.PI) / 180; return Math.sin(a) * (to.x - x) + Math.cos(a) * (to.y - y) > 0 }
  await tale.start()
  void tale.click({ point: { x: 5.5, y: 6.5 }, square: { x: 5, y: 6 }, actor: null, thing: null })
  await go()
  expect(tale.talk?.view.node).toBe('humming')
  expect(turned()).toBe(false)
  await tale.choose(tale.talk!.view.options[0]!)
  expect(tale.talk?.view.node).toBe('heard')
  expect(turned()).toBe(true)
})
