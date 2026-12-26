// The tavern as a player meets it: walking, talking, rolling, fighting, saving.
import { readFileSync } from 'node:fs'
import { battleMap, chooseCommand, prepare, squaresApart, type Throw } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type ActorView, type Cue } from '@fukuro/render'
import { currentActor, saveGame } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { describe, expect, it } from 'vitest'
import { Session, readSave } from '../src/game/session.ts'
import { readScene } from '../src/scene-file.ts'
import { angleFor } from '../src/story/closeup.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { readSavedTale, Tale, type SavedTale, type TaleOptions, type TaleScreen } from '../src/story/tale.ts'

const definitions = loadDefinitions()
const folders = { tavern: { definitions: loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname) } }
const content = rulesContent(definitions, itemsOfStories(folders, definitions))
const library = new Library(folders, content)
const read = readScene(readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const { scene } = read
const { footprint, land } = new Catalog(BASE_ASSETS)

function open({ saved, state, leader = null, linger, tell }: { tell?: TaleOptions['tell']; saved?: SavedTale; state?: Session['snapshot']['state']; leader?: string | null; linger?: number } = {}) {
  const prepared = prepare(scene, content, { seed: 5 })
  const seen = { actors: [] as ActorView[], throws: [] as Throw[], cues: [] as Cue[] }
  let tale: Tale | null = null
  const screen: TaleScreen = {
    setActors: (views) => { seen.actors = views }, play: async (steps) => { seen.cues.push(...steps.flat()) }, roll: async (throws) => { seen.throws.push(...throws) }, skip() {}, halt() {}, where: () => null,
  }
  const session = new Session(content, { ...screen, setActors: (views: ActorView[]) => { seen.actors = [...views, ...(tale?.watchers() ?? [])] }, roll: undefined } as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: state ?? prepared.state } as never)
  const story = tale = new Tale({ story: library.find('tavern')!, scene, ids: prepared.ids, map: battleMap(scene, footprint, land), content, session, screen, leader: () => leader, changed: () => {}, random: () => 0.5, saved, ...(linger === undefined ? {} : { linger }), ...(tell ? { tell } : {}) })
  session.subscribe(() => story.follow())
  return { tale: story, session, seen, ids: prepared.ids }
}
type Game = ReturnType<typeof open>
const clickOn = ({ tale }: Game, id: string) => tale.click(tale.hitAt(tale.middleOf(id)!))
const clickSpot = ({ tale }: Game, key: string) => tale.click({ ...tale.hitAt(tale.spotMiddle(scene.spots.find((s) => s.key === key)!)) })
async function say({ tale }: Game, ...options: string[]) {
  const on = async () => { while (tale.talk?.view.options[0]?.id === 'continue') await tale.choose(tale.talk.view.options[0]) }
  await on()
  for (const name of options) {
    const { options: all } = tale.talk!.view
    const option = all.find((o) => o.id.split('~')[0] === name)
    if (!option) throw new Error(`no ${name}, only ${all.map((o) => o.id).join()}`)
    await tale.choose(option)
    await on()
  }
}
async function win({ session, tale }: Game) {
  for (let i = 0; i < 400 && !tale.outcome; i++) {
    const { state, question } = session.snapshot
    if (question) { await session.reply(question.options[0]!.id); continue }
    await session.order(chooseCommand(state, currentActor(state.encounter!)!, content))
  }
}

describe('walking through the tavern', () => {
  it('a click on the innkeeper walks there and begins to talk', async () => {
    const game = open()
    await game.tale.start()
    const { tale, ids } = game
    expect(game.seen.actors.map((a) => a.label)).toEqual(['Pell', 'Brana', 'Dagna', 'Iselin', 'Hedda', 'Odo', 'Crumb'])
    await clickOn(game, ids['hedda']!)
    expect(squaresApart(tale.places[ids['pell']!]!, tale.places[ids['hedda']!]!)).toBe(2)
    expect(tale.talk!.view.voice).toBe('character.innkeeper')
    expect(tale.lines.map((l) => [l.name, l.who])).toEqual([['Hedda', ids['hedda']], ['Odo', ids['odo']]])
    expect(tale.roaming).toBe(false)
    await tale.leave()
    expect(tale.roaming).toBe(true)
  })
  it('every line is handed over with its permanent name, to be read aloud', async () => {
    const told: string[][] = []
    const game = open({ tell: (lines) => told.push(lines.map((l) => `${l.who ?? 'narrator'}: ${l.id}`)) })
    await game.tale.start()
    await clickOn(game, game.ids['hedda']!)
    expect(told.at(-1)!.length).toBeGreaterThan(0)
    expect(told.at(-1)![0]).toMatch(new RegExp(`^${game.ids['hedda']}: .+~[a-z0-9]+$`))
    await game.tale.leave()
    expect(told.at(-1)).toEqual([])
  })
  it('whoever is selected goes first and speaks', async () => {
    const game = open({ leader: 'dagna' })
    await game.tale.start()
    await clickOn(game, game.ids['odo']!)
    expect(game.tale.talk!.speaker).toBe('dagna')
    expect(squaresApart(game.tale.places['dagna']!, game.tale.places[game.ids['odo']!]!)).toBe(1)
  })
  it('nobody stands on somebody else', async () => {
    const game = open()
    await game.tale.start()
    for (const at of [{ x: 3, y: 5 }, { x: 16, y: 11 }, { x: 8, y: 6 }]) await game.tale.click(game.tale.hitAt(at))
    const places = game.tale.people.map((id) => JSON.stringify(game.tale.places[id]))
    expect(new Set(places).size).toBe(places.length)
  })
})
describe('talking', () => {
  it('the die falls before the answer, with the numbers of the rules', async () => {
    const game = open()
    const { tale, seen, ids } = game
    await tale.start()
    await clickOn(game, ids['hedda']!)
    await say(game, 'ask-cellar', 'promise', 'bye')
    expect(tale.news.map((n) => n.title)).toContain('New in the journal')
    expect(tale.journal).toMatchObject([{ name: 'The Dry Cellar', status: 'active' }])
    await clickOn(game, ids['odo']!)
    await say(game, 'ask-key')
    const option = tale.talk!.view.options.find((o) => o.id.startsWith('see-through'))!
    // Pell, rogue 3 with the wisdom of a 12: whatever the sheet says, the die shows the same.
    const best = tale.rollers(option.check!)[0]!
    const coats = tale.coatsOf(option, best.roller)!
    expect(coats.at(-1)!.faces.replaceAll('m', '')).toHaveLength(Math.round(best.chance! * 20))
    await tale.choose(option, best.roller)
    expect(seen.throws).toMatchObject([{ goal: 14, bonus: best.bonus, who: best.roller }])
    const [{ natural, good }] = seen.throws as [Throw]
    expect(good).toBe(natural + best.bonus! >= 14)
    expect(tale.lines.find((l) => l.kind === 'roll')).toMatchObject({ good, who: best.roller })
  })
  it('without a sausage the dog keeps her secret, and the straw can be searched all the same', async () => {
    const game = open()
    await game.tale.start()
    expect(game.tale.spots.map((s) => s.key)).toEqual(['straw', 'cellar-door'])
    await clickSpot(game, 'straw')
    await say(game, 'dig')
    expect(game.tale.news.at(-1)).toMatchObject({ title: 'You have now', text: 'Cellar key' })
  })
})
describe('breaking in', () => {
  it('is a matter of strength, and has consequences', async () => {
    const game = open()
    const { tale, seen, ids } = game
    await tale.start()
    await clickSpot(game, 'cellar-door')
    const kick = tale.talk!.view.options.find((o) => o.id.startsWith('kick-door'))!
    expect(tale.skillName(kick.check!.skill)).toBe('Strength')
    // Brana has Strength 18, Pell 10. A locked door of good wood holds up to 18.
    const best = tale.rollers(kick.check!)[0]!
    expect([tale.creatureOf(best.roller), best.chance]).toEqual([ids['brana'], 7 / 20])
    tale.setRoller(kick, best.roller)
    await tale.choose(kick)
    expect(seen.throws.at(-1)).toMatchObject({ title: 'Strength', goal: 18, bonus: 4 })
    // The door on the screen looks like the door in the story.
    expect(tale.parts).toEqual(seen.throws.at(-1)!.good ? { 'cellar-door': 'broken' } : {})
  })
})
describe('from a conversation into a fight', () => {
  const toTheRats = async (game: Game) => {
    if (game.seen.actors.length === 0 || !game.tale.journal.length) await game.tale.start()
    await clickSpot(game, 'straw')
    await say(game, 'dig')
    await clickSpot(game, 'cellar-door')
    await say(game, 'use-key')
  }
  it('the rats come while one still talks, and everybody fights where they stand', async () => {
    const game = open()
    const { tale, session, seen, ids } = game
    await tale.start()
    await clickOn(game, ids['hedda']!)
    await say(game, 'ask-cellar', 'promise', 'bye')
    await toTheRats(game)
    expect(seen.cues.filter((c) => c.type === 'appear')).toHaveLength(2)
    const before = tale.places
    await say(game, 'fight-rats')
    expect(tale.fighting).toBe(true)
    expect(Object.keys(session.snapshot.state.encounter!.positions)).toHaveLength(6)
    expect(tale.watchers().map((a) => a.label)).toEqual(['Hedda', 'Odo', 'Crumb'])
    expect(before[ids['brana']!]).toBeDefined()
    await win(game)
    expect(tale.outcome).toBe('won')
    await tale.goOn()
    // The conversation goes on behind the door.
    expect(tale.talk!.view.lines[0]!.text).toContain('Barrels')
    await tale.leave()
    expect(tale.news.map((n) => n.text)).toContain('Get rid of the rats')
    expect(session.snapshot.state.encounter).toBeNull()
  })
  it('a won fight ends by itself, a lost one waits for a decision', async () => {
    const game = open({ linger: 0 })
    const { tale, session } = game
    await toTheRats(game)
    await say(game, 'fight-rats')
    await win(game)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(tale.fighting).toBe(false)
    expect(tale.talk!.view.lines[0]!.text).toContain('Barrels')
    expect(session.real.state.encounter).toBeNull()
    const lost = open({ linger: 0 })
    await toTheRats(lost)
    await say(lost, 'fight-rats')
    const { state } = lost.session.real
    lost.session.put({ ...state, encounter: { ...state.encounter!, winner: 'monsters' } })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect([lost.tale.fighting, lost.tale.outcome]).toEqual([true, 'lost'])
  })
  it('a save in the middle of the fight goes on there, and one can go back to before it', async () => {
    const game = open()
    await toTheRats(game)
    await say(game, 'fight-rats')
    const saved = readSave(game.session.save(undefined, { tale: game.tale.save() }), content)
    if (!saved.ok) throw new Error(saved.problems[0])
    const later = open({ saved: readSavedTale(saved.tale)!, state: saved.state })
    await later.tale.start()
    expect(later.tale.fighting).toBe(true)
    later.tale.outcome = 'lost'
    await later.tale.back()
    expect(later.tale.roaming).toBe(true)
    expect(later.tale.spots.map((s) => s.key)).toContain('cellar-door')
    expect(later.tale.people.map((id) => later.tale.nameOf(id))).not.toContain('Fat rat')
  })
  it('what a score hopes for decides nothing, and a fight can end in the middle of one', async () => {
    const game = open()
    const { tale, session } = game
    const { score } = session
    await toTheRats(game)
    await say(game, 'fight-rats')
    let last = ''
    for (let i = 0; i < 400 && !tale.outcome; i++) {
      const { state, question } = session.snapshot
      if (question) { await session.reply(question.options[0]!.id); continue }
      const command = chooseCommand(state, currentActor(state.encounter!)!, content)
      if (command.type !== 'end-turn') score.begin()
      last = score.open ? 'score' : 'order'
      await session.order(command)
      if (!score.open) continue
      expect(tale.outcome).toBeNull()
      expect(JSON.parse(session.save()).game.state).toEqual(JSON.parse(saveGame(state)).state)
      if (score.ready) await score.play()
      score.close()
    }
    expect([tale.outcome, last]).toEqual(['won', 'score'])
    await tale.goOn()
    expect(score.open).toBe(false)
    expect(tale.talk!.view.lines[0]!.text).toContain('Barrels')
  })
  it('a score that is still open is put away when the story takes the fight back', async () => {
    const game = open()
    await toTheRats(game)
    await say(game, 'fight-rats')
    const { session, tale } = game
    for (let i = 0; i < 40 && !session.score.open; i++) {
      session.score.begin()
      if (!session.score.open) await session.order({ type: 'end-turn', actor: currentActor(session.real.state.encounter!)! })
    }
    expect(session.score.open).toBe(true)
    await tale.back()
    expect(session.score.open).toBe(false)
    expect(tale.roaming).toBe(true)
  })
  it('whoever is attacked defends themselves', async () => {
    const game = open()
    await game.tale.start()
    game.tale.arm()
    await clickOn(game, game.ids['odo']!)
    expect(game.tale.fighting).toBe(true)
    expect(game.session.snapshot.state.creatures[game.ids['odo']!]!.side).toBe('monsters')
  })
})

describe('the camera of a conversation', () => {
  it('sees both from the side, from where it is anyway', () => {
    // Two people beside each other on the x axis: seen from the front or from the back.
    expect(angleFor([0, Math.PI], 0.3, { x: 5, y: 5 }, 6, new Set())).toBeCloseTo(0)
    expect(angleFor([0, Math.PI], 3, { x: 5, y: 5 }, 6, new Set())).toBeCloseTo(Math.PI)
  })
  it('does not look through a wall', () => {
    const wall = new Set(Array.from({ length: 20 }, (_, x) => `${x},8`))
    expect(Math.cos(angleFor([0, Math.PI], 0.3, { x: 5, y: 5 }, 6, wall))).toBeCloseTo(-1)
  })
})
