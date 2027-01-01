// Remarks in passing: the party comes into a marked area, and somebody says something.
import { readFileSync } from 'node:fs'
import { chooseCommand, groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { currentActor } from '@fukuro/rules'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { expect, it } from 'vitest'
import { Session } from '../src/game/session.ts'
import { type Line, Teller } from '../src/game/teller.ts'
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

function open(bark?: (lines: Line[]) => Line[]) {
  const { ids, state } = prepare(scene, content, { seed: 5 })
  const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const said: Line[] = []
  const tale = new Tale({ story: library.find('ford')!, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => ids['pell']!, changed: () => {}, random: () => 0.5, bark: bark ?? ((lines) => { said.push(...lines) }) })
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
it('what a conversation cuts off is said once it is over', async () => {
  const shown: string[] = []
  const waits = new Set<() => void>()
  const barker = new Teller({
    play: () => null, speaking() {}, gesture() {}, line: (line) => { if (line) shown.push(line.text) },
    wait: (_, done) => { waits.add(done); return () => waits.delete(done) },
  })
  const pass = () => { for (const done of [...waits]) { waits.delete(done); done() } }
  const { tale, ids, walk } = open((lines) => (lines.length > 0 ? (barker.add(lines), []) : barker.hush()))
  const settle = async () => { for (let i = 0; i < 20; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() } }
  await tale.start()
  await walk(14, 9)
  expect(shown).toEqual(['Did you hear that?'])
  void tale.click({ actor: ids['iselin']! } as never)
  for (let i = 0; i < 200 && !tale.talk; i++) await settle()
  expect(tale.talk).not.toBeNull()
  await settle()
  pass()
  expect(shown).toHaveLength(1)
  for (let i = 0; i < 20 && tale.talk; i++) { await tale.choose(tale.talk.view.options.at(-1)!); await settle() }
  expect(tale.talk).toBeNull()
  for (let i = 0; i < 10; i++) { await settle(); pass() }
  expect(shown).toEqual(['Did you hear that?', 'Did you hear that?', 'Two of them. Hungry, and bad at whispering.'])
})
it('what a conversation cuts off is forgotten if it turns into a fight, and said again if it does not', async () => {
  const told = [
    { id: 'character.herald', summary: 'Stands in the dark.', name: 'Herald', dialogue: 'dialogue.herald' },
    { id: 'dialogue.herald', summary: 'In the dark.', voice: 'character.herald', start: [{ to: 'who' }], nodes: [{ id: 'who', text: 'Who is there?', options: [{ id: 'us', text: 'We go.', leave: true }, { id: 'you', text: 'Your end.', summary: 'They draw.', effects: [{ hostile: 'character.herald' }], to: 'end' }] }] },
  ]
  const hall = SceneSchema.parse({ name: 'Hall', story: 'hall', size: [14, 10], creatures: [{ key: 'brana', hero: { ...hero('fighter', 6) }, at: [5, 5] }, { key: 'herald', character: 'character.herald', monster: 'creature.goblin', side: 'bystanders', at: [7, 5] }] })
  for (const answer of ['We go.', 'Your end.']) {
    const { ids, state } = prepare(hall, content, { seed: 5 })
    const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
    const session = new Session(content, screen as never, { scene: { ...hall, creatures: [] }, ids, state } as never)
    const said: string[] = []
    const held: Line[] = [{ id: 'dark', who: null, text: 'It is dark in there.' }]
    const tale: Tale = new Tale({ story: openStory(content, { definitions: told.map((data) => ({ data })) }), scene: hall, ids, ground: groundOf(hall, footprint, land), content, session, screen, leader: () => ids['brana']!, changed: () => {}, random: () => 0.5, bark: (lines) => { said.push(...lines.map((l) => l.text)); return lines.length > 0 ? [] : held.splice(0) } })
    session.subscribe(() => tale.follow())
    const until = async (done: () => boolean) => { for (let i = 0; i < 400 && !done(); i++) { tale.tick(0.1); for (let j = 0; j < 8; j++) await Promise.resolve() } }
    await tale.start()
    void tale.click(tale.hitAt(tale.middleOf(ids['herald']!)!))
    await until(() => tale.talk !== null)
    await tale.choose(tale.talk!.view.options.find((o) => o.text === answer)!)
    if (answer === 'Your end.') {
      await until(() => tale.fighting)
      expect(tale.fighting).toBe(true)
      for (let i = 0; i < 200 && !tale.outcome; i++) {
        const { state, question } = session.snapshot
        if (question) await session.reply(question.options[0]!.id)
        else await session.order(chooseCommand(state, currentActor(state.encounter!)!, content))
      }
      expect(tale.outcome).toBe('won')
      await tale.goOn()
    }
    await until(() => tale.roaming)
    for (let i = 0; i < 4; i++) await until(() => said.length > 0)
    expect(said).toEqual(answer === 'We go.' ? ['It is dark in there.'] : [])
  }
})
