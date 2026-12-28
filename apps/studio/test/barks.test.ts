// Remarks in passing: the party comes into a marked area, and somebody says something.
import { readFileSync } from 'node:fs'
import { groundOf, prepare } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { expect, it } from 'vitest'
import { Session } from '../src/game/session.ts'
import type { Line } from '../src/game/teller.ts'
import { readScene } from '../src/scene-file.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { Tale } from '../src/story/tale.ts'

const definitions = loadDefinitions()
const folders = { ford: { definitions: loadFolder(new URL('../../../stories/ford', import.meta.url).pathname) } }
const content = rulesContent(definitions, itemsOfStories(folders, definitions))
const library = new Library(folders, content)
const read = readScene(readFileSync(new URL('../../../scenes/fire-at-the-ford.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const { scene } = read
const { footprint, land } = new Catalog(BASE_ASSETS)

function open() {
  const { ids, state } = prepare(scene, content, { seed: 5 })
  const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const said: Line[] = []
  const tale = new Tale({ story: library.find('ford')!, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => ids['pell']!, changed: () => {}, random: () => 0.5, bark: (lines) => { said.push(...lines) } })
  session.subscribe(() => tale.follow())
  const walk = async (x: number, y: number) => {
    void tale.click(tale.hitAt({ x, y, height: 0 }))
    for (let i = 0; i < 300; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() }
  }
  return { tale, ids, said, walk }
}

it('halfway to the wolves two of them say something, once', async () => {
  const { tale, ids, said, walk } = open()
  await tale.start()
  await walk(14, 9)
  expect(said.map(({ who, text }) => [who, text])).toEqual([[ids['pell'], 'Did you hear that?'], [ids['brana'], 'Two of them. Hungry, and bad at whispering.']])
  await walk(9, 12)
  await walk(14, 9)
  expect(said).toHaveLength(2)
})
it('a reaction of the story listens to an area as well, and may stay silent', async () => {
  const { tale, said, walk } = open()
  await tale.start()
  await walk(7.5, 10.5)
  expect(tale.game.story.log.filter((e) => e.type === 'passed').map((e) => e['trigger'])).toEqual(['fireside'])
  expect(said).toEqual([])
})
