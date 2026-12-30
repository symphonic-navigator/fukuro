// Who does the talking when a companion goes first, walks alone, or has left the main character behind.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema, travel, type Journey } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Session } from '../src/game/session.ts'
import { Tale, type TaleOptions } from '../src/story/tale.ts'

const content = loadRules()
const { footprint, land } = new Catalog(BASE_ASSETS)
const mayor = { key: 'lenna', character: 'character.lenna', side: 'bystanders', hero: hero('cleric', 1), name: 'Lenna' }
const yard = SceneSchema.parse({
  name: 'Yard', size: [40, 12], passages: [{ key: 'out', name: 'Out', at: [2, 10], to: 'field' }], spots: [{ key: 'grate', name: 'The grate', at: [20, 9], opens: 'dialogue.grate' }],
  creatures: [{ key: 'ada', hero: hero('wizard', 3), name: 'Ada', at: [2, 5] }, { key: 'pell', character: 'character.pell', hero: hero('rogue', 3), name: 'Pell', side: 'heroes', at: [2, 7] }, { ...mayor, at: [30, 5] }],
})
const field = SceneSchema.parse({ name: 'Field', size: [14, 10], creatures: [{ ...mayor, key: 'olga', character: 'character.olga', name: 'Olga', at: [9, 5] }] })
const talk = (id: string, voice: string | null) => ({
  id: `dialogue.${id}`, summary: 'Somebody is asked.', ...(voice === null ? { thing: true } : { voice: `character.${voice}` }), start: [{ to: 'well' }],
  nodes: [{ id: 'well~aaaaa1', text: 'Well?', options: [{ id: `report~${id === 'grate' ? 'bbbbb3' : id === 'olga' ? 'bbbbb2' : 'bbbbb1'}`, text: 'Pell lifted the grate.', check: { skill: 'diplomacy', dc: 10, success: 'end', failure: 'end' } }, { id: `pick~${id === 'grate' ? 'ccccc3' : id === 'olga' ? 'ccccc2' : 'ccccc1'}`, text: 'Pick the lock.', aloud: false, summary: 'Somebody picks the lock.', check: { skill: 'disable-device', dc: 10, success: 'end', failure: 'end' } }, { id: 'bye~aaaaa3', text: 'Bye.', leave: true }] }],
})
const told = [
  { id: 'character.pell', summary: 'Comes along.', name: 'Pell', dialogue: 'dialogue.pell' }, { id: 'character.lenna', summary: 'The mayor.', name: 'Lenna', dialogue: 'dialogue.lenna' }, { id: 'character.olga', summary: 'Lives in the field.', name: 'Olga', dialogue: 'dialogue.olga' },
  talk('lenna', 'lenna'), talk('olga', 'olga'), talk('grate', null),
]
function open(settings: object = { 'who-talks': 'main', 'who-rolls': 'speaker' }) {
  const scenes = { yard, field } as Record<string, typeof yard>
  const nodes = (d: object, i: number) => JSON.parse(JSON.stringify(d).replaceAll('~aaaaa', `~aaaa${'bcdefghi'[i]}`)) as object
  const story = openStory(content, { definitions: [{ id: 'settings', ...settings }, ...told.map(nodes)].map((data) => ({ data })) })
  const all = { tale: null as unknown as Tale }
  let led = ''
  const start = (place: string, { ids, state }: { ids: Record<string, string>; state: unknown }, more: Partial<TaleOptions> = {}) => {
    const scene = scenes[place]!
    const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
    const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
    const go = async (journey: Journey) => {
      const there = scenes[journey.to]!
      const { game, deps } = all.tale
      const world = travel(game.world, deps, { ...deps, scene: there, ground: groundOf(there, footprint, land) }, journey, game.story.fates)
      all.tale.close()
      start(journey.to, { ids: world.ids, state: world.game }, { arrived: { game: { ...game, world }, from: place } })
      return null
    }
    const tale = all.tale = new Tale({ story, scene, ids, ground: groundOf(scene, footprint, land), content, session, screen: screen as never, leader: () => led, changed() {}, random: () => 0.5, place, travel: go, ...more } as unknown as TaleOptions)
    session.subscribe(() => tale.follow())
    void tale.start()
  }
  const begin = prepare(yard, content, { seed: 2 })
  led = begin.ids['pell']!
  start('yard', begin)
  const { ids } = begin
  const until = async (done: () => boolean, seconds = 40) => { for (let i = 0; i < seconds * 10 && !done(); i++) { all.tale.tick(0.1); for (let j = 0; j < 8; j++) await Promise.resolve() } }
  const click = async (who: string) => { let over = false; void all.tale.click({ actor: who, point: null, thing: null } as never).then(() => { over = true }); await until(() => over) }
  const far = (a: string, b: string) => Math.hypot(all.tale.places[a]!.x - all.tale.places[b]!.x, all.tale.places[a]!.y - all.tale.places[b]!.y)
  return { all, ids, until, click, far, get tale() { return all.tale } }
}

test('a companion goes first, and the main character walks up and speaks and rolls', async () => {
  const t = open()
  expect(t.tale.leader).toBe(t.ids['pell'])
  await t.click(t.ids['lenna']!)
  expect(t.tale.creatureOf(t.tale.talk!.speaker)).toBe(t.ids['ada'])
  expect(t.far(t.ids['ada']!, t.ids['lenna']!)).toBeLessThan(4)
  expect(t.tale.creatureOf(t.tale.talk!.view.options[0]!.check!.roller)).toBe(t.ids['ada'])
  await t.tale.choose(t.tale.talk!.view.options[0]!)
  await t.until(() => !t.tale.talk)
  // Whoever was selected still is.
  expect(t.tale.leader).toBe(t.ids['pell'])
})
test('nothing changes for a game that has not asked for it', async () => {
  const t = open({ 'who-rolls': 'speaker' })
  await t.click(t.ids['lenna']!)
  expect(t.tale.creatureOf(t.tale.talk!.speaker)).toBe(t.ids['pell'])
})
test('split up: the one who is selected walks there and is in the picture, the main character speaks from where they are', async () => {
  const t = open()
  t.tale.split()
  await t.click(t.ids['lenna']!)
  expect(t.tale.creatureOf(t.tale.talk!.speaker)).toBe(t.ids['ada'])
  expect(t.tale.places[t.ids['ada']!]).toMatchObject({ x: 2.5, y: 5.5 })
  expect(t.tale.inFront(t.ids['ada']!)).toBe(t.ids['pell'])
})
test('a thing is looked at by the main character too', async () => {
  const t = open()
  let over = false
  void t.tale.click(t.tale.hitAt({ x: 20.5, y: 9.5, height: 0 } as never)).then(() => { over = true })
  await t.until(() => over)
  expect(t.tale.creatureOf(t.tale.talk!.speaker)).toBe(t.ids['ada'])
})
test('the main character waits in another scene: nobody begins a conversation, and the game says why', async () => {
  const t = open()
  t.tale.split()
  let over = false
  void t.tale.click(t.tale.hitAt(t.tale.passages[0]!.at)).then(() => { over = true })
  await t.until(() => over || t.tale.asking !== null)
  await t.tale.answer('yes')
  await t.until(() => t.tale.scene.name === 'Field')
  expect(t.tale.scene.name).toBe('Field')
  const olga = t.tale.creatureOf('character.olga')!
  await t.click(olga)
  expect(t.tale.talk).toBeNull()
  expect(t.tale.complaint).toBe('Ada does the talking, and is not here')
})
test('by skill the main character persuades, and the best one of those who are there does the rest', async () => {
  const t = open({ 'who-talks': 'main', 'who-rolls': 'by-skill' })
  await t.click(t.ids['lenna']!)
  const [persuade, pick] = t.tale.talk!.view.options
  expect(t.tale.creatureOf(persuade!.check!.roller)).toBe(t.ids['ada'])
  expect(t.tale.creatureOf(pick!.check!.roller)).toBe(t.ids['pell'])
  await t.tale.choose(pick!)
  await t.until(() => !t.tale.talk)
  expect(t.tale.game.story.log.find((e) => e.type === 'check')).toMatchObject({ roller: 'character.pell' })
})
