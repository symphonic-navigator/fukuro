// The tavern as a player meets it: walking, talking, rolling, fighting, saving.
import { readFileSync } from 'node:fs'
import { chooseCommand, groundOf, kit, openStory, prepare, SceneSchema, type Scene, type Throw } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type ActorView, type Cue, type Pose } from '@fukuro/render'
import { award, change, currentActor, look, progressOf, saveGame } from '@fukuro/rules'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { withGameSettings } from '@fukuro/story'
import { loadFolder } from '@fukuro/story/node'
import { describe, expect, it } from 'vitest'
import { Session, readSave } from '../src/game/session.ts'
import { companionsOf } from '../src/gui/companions.ts'
import { talkOf } from '../src/gui/talk.ts'
import { readScene } from '../src/scene-file.ts'
import { angleFor } from '../src/story/closeup.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'
import { readSavedTale, Tale, turnsOf, type Said, type SavedTale, type TaleOptions, type TaleScreen } from '../src/story/tale.ts'

const definitions = loadDefinitions()
const folders = { tavern: { definitions: withGameSettings(loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname), { falling: 'injured' }) } }
const content = rulesContent(definitions, itemsOfStories(folders, definitions))
const library = new Library(folders, content)
const read = readScene(readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8'), content)
if (!read.ok) throw new Error(read.problem)
const tavern = read.scene
const plain = openStory(content, { definitions: [] })
/** The same tavern in a game where the loot opens by itself. */
const looting = openStory(content, { definitions: withGameSettings(folders.tavern.definitions, { loot: { 'opens-after-a-fight': true } }) })
const { footprint, land } = new Catalog(BASE_ASSETS)

function open({ saved, state, leader = null, scene = tavern, linger, tell, haste, more = {} }: { more?: Partial<TaleOptions>; haste?: number; tell?: TaleOptions['tell']; saved?: SavedTale; state?: Session['snapshot']['state']; leader?: string | null; scene?: Scene; linger?: number } = {}) {
  const prepared = prepare(scene, content, { seed: 5 })
  const seen = { actors: [] as ActorView[], throws: [] as Throw[], cues: [] as Cue[], poses: [] as Pose[], states: {} as Record<string, string> }
  let tale: Tale | null = null
  const screen: TaleScreen = {
    setActors: (views) => { seen.actors = views }, play: async (steps) => { seen.cues.push(...steps.flat()) }, roll: async (throws) => { seen.throws.push(...throws) }, skip() {}, pose: (poses) => { seen.poses = poses }, setStates: (states) => { seen.states = { ...states } },
  }
  const session = new Session(content, { ...screen, setActors: (views: ActorView[]) => { seen.actors = [...views, ...(tale?.watchers() ?? [])] }, roll: undefined } as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: state ?? prepared.state } as never)
  const story = tale = new Tale({ story: scene.story ? library.find(scene.story)! : plain, scene, ids: prepared.ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => leader, changed: () => {}, random: () => 0.5, saved, ...(linger === undefined ? {} : { linger }), ...(tell ? { tell } : {}), ...(haste ? { haste: () => haste } : {}), ...more })
  session.subscribe(() => story.follow())
  return { tale: story, session, seen, ids: prepared.ids }
}
type Game = ReturnType<typeof open>
/** Time goes by until something is done. */
async function while_(tale: Tale, work: Promise<unknown>): Promise<void> {
  let done = false
  void work.then(() => { done = true })
  for (let i = 0; i < 2000 && !done; i++) {
    tale.tick(0.1)
    for (let j = 0; j < 5; j++) await Promise.resolve()
  }
  expect(done).toBe(true)
}
const far = ({ tale }: Game, a: string, b: string) => Math.hypot(tale.places[a]!.x - tale.places[b]!.x, tale.places[a]!.y - tale.places[b]!.y)
const clickOn = ({ tale }: Game, id: string) => while_(tale, tale.click(tale.hitAt(tale.middleOf(id)!)))
const clickSpot = ({ tale }: Game, key: string) => while_(tale, tale.click(tale.hitAt(tale.spotMiddle(tale.scene.spots.find((s) => s.key === key)!))))
const clickAt = ({ tale }: Game, x: number, y: number, height = 0) => while_(tale, tale.click(tale.hitAt({ x, y, height })))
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
  it('the small map knows what the large one knows, and is not worked out in every picture', async () => {
    const game = open()
    const { tale, ids } = game
    await game.tale.start()
    tale.tick(1)
    const first = tale.landAround!
    expect(first.marks.filter((it) => it.kind === 'hero').map((it) => it.key)).toContain(ids['pell'])
    expect(first.map.size).toEqual(tavern.size)
    // Nothing has changed.
    tale.tick(1.1)
    expect(tale.landAround).toBe(first)
    // A waypoint is new on it, but not at once.
    tale.showMap()
    tale.map!.point(tale.places[ids['pell']!]!.x, tale.places[ids['pell']!]!.y)
    tale.togglePin()
    tale.showMap(false)
    const now = tale.landAround!
    tale.tick(1.1)
    expect(tale.landAround!.marks.some((it) => it.kind === 'pin')).toBe(true)
    expect(now).toBe(first)
    expect(tale.standing(ids['pell']!)).toMatchObject({ x: tale.places[ids['pell']!]!.x, facing: tale.places[ids['pell']!]!.facing })
    expect(tale.standing('nobody')).toBeNull()
  })
  it('a click on the innkeeper walks there and begins to talk', async () => {
    const game = open()
    await game.tale.start()
    const { tale, ids } = game
    expect(game.seen.actors.map((a) => a.label)).toEqual(['Pell', 'Brana', 'Dagna', 'Iselin', 'Hedda', 'Odo', 'Crumb'])
    await clickOn(game, ids['hedda']!)
    // Across the counter.
    expect(far(game, ids['pell']!, ids['hedda']!)).toBeLessThan(3)
    expect(tale.places[ids['pell']!]!.y).toBeGreaterThan(3.5)
    expect(tale.talk!.view.voice).toBe('character.innkeeper')
    expect(tale.lines.map((l) => [l.name, l.who])).toEqual([['Hedda', ids['hedda']], ['Odo', ids['odo']]])
    expect(tale.roaming).toBe(false)
    // Odo pulls a face over the water, and Hedda does not. It ends with the conversation.
    expect([tale.moodOf(ids['odo']!), tale.moodOf(ids['hedda']!)]).toEqual(['grim', undefined])
    await tale.leave()
    expect(tale.roaming).toBe(true)
    expect(tale.moodOf(ids['odo']!)).toBeUndefined()
  })
  it('whoever sneaks is shown crouched, and stands up to talk', async () => {
    const game = open()
    const { tale, ids, seen } = game
    await tale.start()
    const low = () => { tale.tick(0.1); return seen.poses.filter((it) => it.sneaks).map((it) => it.id) }
    expect(low()).toEqual([])
    tale.sneak()
    expect(low()).toContain(ids['pell'])
    expect(low()).not.toContain(ids['hedda'])
    await clickOn(game, ids['hedda']!)
    expect(tale.sneaking).toBe(true)
    expect(low()).toEqual([])
    await tale.leave()
    expect(low()).toContain(ids['pell'])
    tale.sneak()
    expect(low()).toEqual([])
  })
  it('between talks and fights the party can dress, and the story keeps it', async () => {
    const game = open()
    const { tale, ids, session, seen } = game
    const pell = ids['pell']!
    const { id: shirt } = Object.values(session.snapshot.state.items).find((i) => i.base === 'item.chain-shirt' && i.where.at === 'worn' && i.where.creature === pell)!
    const armor = () => session.snapshot.state.items[shirt]!
    await tale.start()
    const { game: before } = tale.game.world
    expect(tale.dress({ type: 'stow', actor: pell, item: armor().id })).toBeNull()
    expect(armor().where).toEqual({ at: 'in', container: 'bag' })
    expect(tale.game.world.game.items[armor().id]!.where.at).toBe('in')
    expect(seen.actors.find((a) => a.id === pell)!.look['armor']).toBe('none')
    expect(tale.dress({ type: 'stow', actor: pell, item: armor().id })).toBe('is not worn')
    // And back to how it was, for whoever takes a change back.
    const { game: now } = tale.game.world
    expect(tale.restore(before)).toBeNull()
    expect([armor().where.at, tale.game.world.game.items[shirt]!.where.at]).toEqual(['worn', 'worn'])
    tale.restore(now)
    await clickOn(game, ids['hedda']!)
    expect(tale.dress({ type: 'equip', actor: pell, item: armor().id, slot: 'armor' })).toBe('not now')
  })
  it('a hero heals somebody while nobody fights: the skill waits for a click on whom it is meant for', async () => {
    const game = open()
    const { tale, ids, session, seen } = game
    const [dagna, brana] = [ids['dagna']!, ids['brana']!]
    await tale.start()
    session.put(change(session.snapshot.state, content, (w) => { w.state.creatures[brana]!.damage = 15 }).state)
    tale.follow()
    const cure = kit(session.snapshot.state, content, dagna).find((a) => a.name === 'Cure Light Wounds')!
    expect(tale.begin(dagna, cure)).toBeNull()
    expect([tale.isReady(cure), tale.targets()[0], tale.hint()?.title]).toEqual([true, brana, 'Cure Light Wounds'])
    // The same thing once more, or Escape, puts it away.
    tale.begin(dagna, cure)
    expect(tale.deed).toBeNull()
    tale.begin(dagna, cure)
    expect([tale.cancel(), tale.deed, tale.cancel()]).toEqual([true, null, false])
    tale.begin(dagna, cure)
    // Whoever is no hero does not count, and nobody walks to them instead.
    await clickOn(game, ids['hedda']!)
    expect([tale.talk, tale.complaint]).toEqual([null, 'Not one of the party'])
    await clickOn(game, brana)
    expect(tale.deed).toBeNull()
    // 1d8 + 3 at the third level.
    const left = session.snapshot.state.creatures[brana]!.damage
    expect(left).toBeGreaterThanOrEqual(15 - 11)
    expect(left).toBeLessThanOrEqual(15 - 4)
    expect([tale.game.world.game.creatures[brana]!.damage, seen.cues.length > 0]).toEqual([left, true])
  })
  it('what only guards says so on the road, and an attack waits for somebody to click on', async () => {
    const { tale, ids, session } = open()
    const brana = ids['brana']!
    await tale.start()
    const all = kit(session.snapshot.state, content, brana)
    const attack = all.find((a) => a.shortcut.kind === 'attack')!
    expect(tale.begin(brana, all.find((a) => a.name === 'Total defense')!)).toBe('only in a fight')
    expect([tale.begin(brana, attack), tale.armed, tale.isReady(attack)]).toEqual([null, true, true])
    tale.cancel()
    expect(tale.armed).toBe(false)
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
  it('what the hero answers is said aloud, and what follows waits for it', async () => {
    const [said, after]: [string[], (boolean | undefined)[]] = [[], []]
    let heard = true
    const game = open({ tell: (_, waits) => after.push(waits), more: { answer: (line) => { said.push(`${line.who}: ${line.text}`); return heard } } })
    await game.tale.start()
    await clickOn(game, game.ids['hedda']!)
    const answers = () => game.tale.talk!.view.options.filter((o) => o.state === 'open' && !o.check && !o.leave && o.id !== 'continue')
    while (answers().length === 0) await game.tale.choose(game.tale.talk!.view.options[0]!)
    expect(said).toEqual([])
    const first = answers()[0]!
    await game.tale.choose(first)
    expect(said).toEqual([`${game.ids['pell']}: ${first.text}`])
    expect(after.at(-1)).toBe(true)
    expect([game.tale.isHero(game.ids['pell']!), game.tale.isHero(game.ids['hedda']!)]).toEqual([true, false])
    // Nobody has recorded it: everything is as if there were no voice.
    heard = false
    while (answers().length === 0) await game.tale.choose(game.tale.talk!.view.options[0]!)
    await game.tale.choose(answers()[0]!)
    expect([said.length, after.at(-1)]).toEqual([2, false])
  })
  it('whoever is selected goes first and speaks', async () => {
    const game = open({ leader: 'dagna' })
    await game.tale.start()
    await clickOn(game, game.ids['odo']!)
    expect(game.tale.talk!.speaker).toBe('dagna')
    expect(far(game, 'dagna', game.ids['odo']!)).toBeLessThan(1.7)
  })
  it('nobody stands on somebody else', async () => {
    const game = open()
    await game.tale.start()
    for (const at of [{ x: 3, y: 5 }, { x: 16, y: 11 }, { x: 8, y: 6 }]) {
      await clickAt(game, at.x, at.y)
      for (let i = 0; i < 60; i++) game.tale.tick(0.1)
    }
    const { people } = game.tale
    for (const a of people) for (const b of people) if (a < b) expect(far(game, a, b), `${a} ${b}`).toBeGreaterThan(0.6)
  })
})
describe('talking', () => {
  it('is not offered with somebody no conversation leads to, who may still have remarks', () => {
    const silent = folders.tavern.definitions.map((d) => ((d.data as { id?: string }).id === 'character.dog' ? { ...d, data: { id: 'character.dog', name: 'Crumb' } } : d))
    const [talkative, quiet] = [open(), open({ more: { story: openStory(content, { definitions: silent }) } })]
    const aimed = ({ tale, ids }: Game) => tale.aim(tale.hitAt(tale.middleOf(ids['crumb']!)!))?.do
    expect([aimed(talkative), aimed(quiet)]).toEqual(['talk', 'walk'])
  })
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
    // The log takes it apart, and everything comes to the same.
    const [line, ...more] = game.session.snapshot.log.filter((l) => l.roll)
    expect(more).toEqual([])
    expect(line!.roll).toEqual({ natural, total: natural + best.bonus!, goal: 14, against: 'DC', good })
    expect(line!.details[0]!.parts.length).toBeGreaterThan(1)
    expect(natural + line!.details[0]!.parts.reduce((sum, p) => sum + (p.counts ? p.value : 0), 0)).toBe(line!.roll!.total)
  })
  it('without a sausage the dog keeps her secret, and the straw can be searched all the same', async () => {
    const game = open()
    await game.tale.start()
    expect(game.tale.spots.map((s) => s.key)).toEqual(['straw', 'cellar-door'])
    await clickSpot(game, 'straw')
    await say(game, 'dig')
    expect(game.tale.news.at(-1)).toMatchObject({ title: 'Received', text: 'Cellar key' })
  })
})
describe('what changes hands in a conversation', () => {
  /** Hedda gives a sausage, and says something after it. `more`: what else the answer brings. */
  const withHedda = async (more: object[] = [], leaving: object[] = []) => {
    const definitions = folders.tavern.definitions.map((d) => ({ ...d, data: structuredClone(d.data) }))
    const all = definitions.flatMap(({ data }) => (data as { nodes?: { options?: { id: string; leave?: boolean; effects?: object[] }[] }[] }).nodes ?? []).flatMap((node) => node.options ?? [])
    all.find((o) => o.id.startsWith('get-sausage'))!.effects!.push(...more)
    all.find((o) => o.id.startsWith('bye'))!.effects = leaving
    const game = open({ more: { story: openStory(content, { definitions }) } })
    await game.tale.start()
    await clickOn(game, game.ids['hedda']!)
    return game
  }
  const told = ({ tale }: Game) => tale.news.filter((n) => n.kind === 'item').map((n) => [n.title, n.text])

  it('is told at once, while they still talk, and not a second time when they part', async () => {
    const game = await withHedda()
    await say(game, 'get-sausage')
    expect(game.tale.talk).not.toBeNull()
    expect(told(game)).toEqual([['Received', 'Smoked sausage']])
    await say(game, 'bye')
    expect(game.tale.talk).toBeNull()
    expect(told(game)).toEqual([['Received', 'Smoked sausage']])
  })
  it('counts money as well, both ways', async () => {
    const game = await withHedda([{ do: 'earn', with: { gold: 5 } }], [{ do: 'pay', with: { gold: 2 } }])
    await say(game, 'get-sausage')
    expect(told(game)).toEqual([['Received', 'Smoked sausage, 5 gp']])
    await say(game, 'bye')
    expect(told(game)).toEqual([['Received', 'Smoked sausage, 5 gp'], ['Paid', '2 gp']])
    // What is gained has its picture, and by that goes first.
    expect(game.tale.news.filter((n) => n.kind === 'item').map((n) => n.pictures.map((it) => it.art))).toEqual([[expect.any(String), 'coins'], []])
  })
  it('tells both halves of what is taken back while they part', async () => {
    const game = await withHedda([], [{ take: 'item.sausage', count: 1 }])
    await say(game, 'get-sausage', 'bye')
    expect(told(game)).toEqual([['Received', 'Smoked sausage'], ['Given away', 'Smoked sausage']])
  })
  it('a blessing that is worth a night is told at once, in the words of the story, and only once', async () => {
    const game = await withHedda([{ do: 'renew', with: { words: 'The blessing of the sausage' } }], [{ do: 'renew' }])
    const rests = () => game.tale.news.filter((n) => n.kind === 'rested').map((n) => [n.title, n.text])
    await say(game, 'get-sausage')
    expect(game.tale.talk).not.toBeNull()
    expect(rests()).toEqual([['The blessing of the sausage', 'The party is rested']])
    await say(game, 'bye')
    expect(rests()).toEqual([['The blessing of the sausage', 'The party is rested'], ['', 'The party is rested']])
  })
  it('tells at once how much a drink has healed, and nothing if nobody was hurt', async () => {
    const heal = { do: 'heal', with: { dice: '1d1+2', party: true } }
    const game = await withHedda([heal], [heal])
    const healed = () => game.tale.news.filter((n) => n.kind === 'healed').map((n) => [n.title, n.text])
    const main = game.tale.game.world.game.party[0]!.creature
    const { world } = game.tale.game
    game.tale.game = { ...game.tale.game, world: { ...world, game: { ...world.game, creatures: { ...world.game.creatures, [main]: { ...world.game.creatures[main]!, damage: 3 } } } } }
    game.tale.talk = { ...game.tale.talk!, draft: { ...game.tale.talk!.draft, world: game.tale.game.world }, base: game.tale.game }
    await say(game, 'get-sausage')
    expect(healed()).toEqual([['Healed', `${game.tale.nameOf(main)} +3`]])
    await say(game, 'bye')
    expect(healed()).toHaveLength(1)
  })
  it('says what is given away', async () => {
    const game = await withHedda()
    await say(game, 'get-sausage', 'bye')
    await clickOn(game, game.ids['crumb']!)
    await say(game, 'give-sausage')
    expect(told(game)).toEqual([['Received', 'Smoked sausage'], ['Given away', 'Smoked sausage']])
  })
})
it('a key that opens a door is gone, not given away', async () => {
  const game = open()
  await game.tale.start()
  await clickSpot(game, 'straw')
  await say(game, 'dig')
  await clickSpot(game, 'cellar-door')
  await say(game, 'use-key')
  expect(game.tale.news).toContainEqual(expect.objectContaining({ title: 'Gone', text: 'Cellar key' }))
})
describe('trying out rolls', () => {
  const goodOf = (tale: Tale, name: string) => Math.round(tale.talk!.view.options.find((o) => o.id.startsWith(name))!.check!.chance! * 20)
  /** In front of Odo, with the answer that needs a roll. */
  async function before() {
    const game = open({ leader: 'pell' })
    await game.tale.start()
    await clickOn(game, 'hedda')
    await say(game, 'ask-cellar', 'promise', 'bye')
    await clickOn(game, 'odo')
    await say(game, 'ask-key')
    return game
  }
  const natural = ({ seen }: Game) => seen.throws.at(-1)!.natural
  const nodeOf = ({ tale }: Game) => tale.talk?.view.node.split('~')[0]

  it('a 1 and a 20 lead down both paths, from the same answer', async () => {
    const game = await before()
    const { tale } = game
    const [answers, said] = [tale.talk!.view.options.map((o) => o.id), tale.lines.length]
    const ahead = tale.rollsAhead.find((r) => r.option.startsWith('see-through'))!
    expect([ahead.title, ahead.faces]).toEqual(['Sense Motive', 'm'.repeat(20 - goodOf(tale, 'see-through')) + 'h'.repeat(goodOf(tale, 'see-through'))])
    expect([tale.mayUnroll, tale.arrange(1)]).toEqual([false, null])
    await tale.choose(tale.talk!.view.options.find((o) => o.id.startsWith('see-through'))!)
    expect([natural(game), nodeOf(game), tale.arrangedIn.arranged]).toEqual([1, 'looks-away', undefined])

    expect([tale.mayUnroll, tale.unroll(), tale.mayUnroll]).toEqual([true, null, false])
    expect([tale.talk!.view.options.map((o) => o.id), tale.lines.length]).toEqual([answers, said])
    expect(tale.arrange(20)).toBeNull()
    await tale.choose(tale.talk!.view.options.find((o) => o.id.startsWith('see-through'))!)
    expect([natural(game), nodeOf(game)]).toEqual([20, 'caught'])
  })
  it('goes back also when the conversation is over, with everything that came of it', async () => {
    const game = await before()
    const { tale } = game
    const lean = () => tale.now.world.game.creatures['pell']!.leanings['leaning.good-and-evil']?.value ?? 0
    tale.arrange(1)
    await say(game, 'press-odo')
    await tale.leave()
    expect([tale.talk, lean()]).toEqual([null, -10])
    expect(tale.unroll()).toBeNull()
    expect([nodeOf(game) === undefined, lean(), tale.roaming]).toEqual([false, 0, false])
    await say(game, 'press-odo')
    expect(lean()).toBe(-10)
  })
  it('a wish made while walking around holds for the next conversation, and one for every roll stays', async () => {
    const game = open({ leader: 'pell' })
    await game.tale.start()
    expect(game.tale.arrange(3, true)).toBeNull()
    await clickSpot(game, 'cellar-door')
    await game.tale.choose(game.tale.talk!.view.options.find((o) => o.id.startsWith('kick-door'))!)
    expect([natural(game), game.tale.arrangedIn.arranged]).toEqual([3, { natural: 3, side: 'heroes', keep: true }])
    game.tale.arrange(null)
    expect(game.tale.arrangedIn.arranged).toBeUndefined()
  })
})
describe('what the player settles on the road', () => {
  it('who plays a hero, and a standing answer, stay settled while the world goes on', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    tale.session.setPolicy(ids['brana']!, 'opportunity', 'yes')
    tale.session.setController(ids['pell']!, 'ai')
    // More than a round goes by.
    for (let i = 0; i < 100; i++) tale.tick(0.1)
    await clickOn(game, ids['hedda']!)
    const { creatures } = tale.session.real.state
    expect([creatures[ids['brana']!]!.policies['opportunity'], creatures[ids['pell']!]!.controller]).toEqual(['yes', 'ai'])
  })
})
describe('good and evil', () => {
  it('whoever threatens Odo comes closer to evil, and everybody hears of it', async () => {
    const game = open({ leader: 'pell' })
    await clickOn(game, 'hedda')
    await say(game, 'ask-cellar', 'promise', 'bye')
    await clickOn(game, 'odo')
    await say(game, 'ask-key', 'press-odo')
    const { creatures } = game.tale.now.world.game
    expect([creatures['pell']!.leanings['leaning.good-and-evil']?.value, creatures['brana']!.leanings]).toEqual([-10, {}])
    if (game.tale.talk) { game.tale.talk.view.options.some((o) => o.id.startsWith('no-beer')) && await say(game, 'no-beer') }
    expect(game.tale.news.filter((n) => n.kind === 'leaning').map((n) => [n.title, n.text])).toEqual([['Closer to evil', 'Pell']])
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
describe('the window of a conversation', () => {
  const page = (tale: Tale) => talkOf({ tale } as never)
  it('gets plain data: who speaks, what was said, who could roll and how well', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    await clickOn(game, ids['hedda']!)
    const { data } = page(tale)
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
    expect(data.speaker).toEqual({ id: ids['hedda'], name: 'Hedda', speaks: true, regards: [expect.objectContaining({ step: 'Getting along' })] })
    expect([data.count, data.question, data.busy]).toEqual([tale.lines.length, null, false])
    expect(data.answers.map((it) => it.id)).toEqual(tale.talk!.view.options.map((it) => it.id))
  })
  it('changes hands, answers, and does nothing for an answer that is not there', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    await clickSpot(game, 'cellar-door')
    const kick = () => page(tale).data.answers.find((it) => it.id.startsWith('kick-door'))!
    // Brana has Strength 18, Pell 10. A locked door of good wood holds up to 18: Brana needs a 14, Pell an 18.
    expect(kick()).toMatchObject({ skill: 'Strength', chance: '35%', odds: { roller: 'Brana' }, by: { name: 'Brana', bonus: '+4' } })
    expect(kick().rollers[0]).toMatchObject({ who: ids['brana'], chosen: true })
    const { orders, data: { moment } } = page(tale)
    orders.hand(kick().id, kick().rollers.find((it) => it.who === ids['pell'])!.id)
    expect(kick()).toMatchObject({ chance: '15%', odds: { roller: 'Pell' }, by: { name: 'Pell', bonus: '+0' } })
    orders.say('nothing-like-that')
    expect(page(tale).data.moment).toBe(moment)
    // A door is kicked, not talked to.
    expect(kick().deed).toBe(true)
    orders.say(kick().id)
    expect(tale.lines.at(-1)).toMatchObject({ kind: 'mine', deed: true })
    expect(page(tale).data.turns.at(-1)!.lines.at(-1)).toMatchObject({ deed: true })
  })
  it('shows what the last answer has done to people, and does not tell it twice', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    await clickOn(game, ids['hedda']!)
    const { data } = page(tale)
    expect(data.reactions).toEqual([])
    expect(data.speaker!.regards).toEqual([{ id: 'state.liking', name: 'Liking', value: null, min: 0, max: 0, step: 'Getting along', good: null, steps: [] }])
    const pick = async (name: string) => { await tale.choose(tale.talk!.view.options.find((o) => o.id.startsWith(name))!) }
    for (const name of ['continue', 'ask-cellar', 'promise']) await pick(name)
    const { reactions } = page(tale).data
    expect(reactions.map((it) => [it.id, it.name, it.lines.map((l) => [l.text, l.by, l.good, l.was, l.now?.value]), it.deeds])).toEqual([
      [ids['hedda'], 'Hedda', [['Liking', '+8', true, 0, 8]], [{ name: 'Helping', good: true }]],
      [ids['odo'], 'Odo', [['Liking', '+3', true, 0, 3]], [{ name: 'Helping', good: true }]],
    ])
    await pick('continue')
    expect(page(tale).data.reactions).toEqual([])
    await pick('bye')
    expect(tale.news.filter((it) => it.kind === 'leaning')).toEqual([])
  })
  it('the page about people tells who thinks what of whom, and why', async () => {
    const game = open()
    const { tale, ids } = game
    await tale.start()
    // Nobody of the party has opinions here, and nobody else has been moved yet.
    expect(tale.hasCompanions).toBe(false)
    await clickOn(game, ids['hedda']!)
    for (const name of ['continue', 'ask-cellar', 'promise', 'continue', 'bye']) await tale.choose(tale.talk!.view.options.find((o) => o.id.startsWith(name))!)
    expect(tale.hasCompanions).toBe(true)
    const { data } = companionsOf({ tale }, [])
    expect(JSON.parse(JSON.stringify(data))).toEqual(data)
    expect([data.you.name, data.values, data.shared]).toEqual(['Pell', [{ id: 'state.liking', name: 'Liking' }], []])
    expect(data.people.map((it) => it.name).sort()).toEqual(['Hedda', 'Odo'])
    const [hedda, odo] = ['character.innkeeper', 'character.regular'].map((key) => data.people.find((it) => it.key === key)!)
    expect(hedda).toMatchObject({ id: ids['hedda'], gone: null, learned: [{ name: 'Helping', good: true }] })
    // 22 is what she thought of Odo when the story began, and 8 is what a promise is worth to her.
    expect(hedda!.regards.map((it) => [it.toward, it.now.value, it.now.step])).toEqual([[null, 8, 'Getting along'], ['character.regular', 22, 'Friend']])
    expect(odo!.regards.map((it) => [it.toward, it.now.value])).toEqual([[null, 3], ['character.innkeeper', 44]])
    expect(hedda!.memories.map((it) => [it.toward, it.by, it.deeds.map((d) => d.name)])).toEqual([[null, '+8', ['Helping']], ['character.regular', '+22', []]])
  })
  it('reads each line once', async () => {
    const game = open()
    await game.tale.start()
    await clickOn(game, game.ids['hedda']!)
    const { orders, data } = page(game.tale)
    expect(orders.unread()).toBe(data.turns[0]!.lines[0]!.id)
    expect(orders.unread()).toBeNull()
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
    expect(session.snapshot.log.map((l) => l.text)).toContain('Done: Get rid of the rats')
    expect(session.snapshot.state.encounter).toBeNull()
    // Everybody has learned the same from it, and the screen says how much.
    const { party, creatures } = tale.game.world.game
    const gained = party.map((m) => creatures[m.creature]!.experience - 3000)
    expect(gained[0]).toBeGreaterThan(0)
    // What the rats had with them lies there, and the screen says so.
    expect(session.snapshot.log.map((l) => l.text).filter((l) => l.startsWith('Left behind'))).toEqual(['Left behind: Pepper and 2 × Rat tail'])
    expect(new Set(gained).size).toBe(1)
    expect(session.snapshot.log.filter((l) => l.text.startsWith('Experience: ')).length).toBeGreaterThan(0)
  })
  describe('in a game where the loot opens by itself', () => {
    const won = async (more: Partial<TaleOptions> = {}) => {
      const game = open({ more: { story: looting, ending: () => ({ title: 'Victory', sub: '' }), ...more } })
      await toTheRats(game)
      await say(game, 'fight-rats')
      await win(game)
      await game.tale.goOn()
      return game
    }
    it('everything the rats had shows in one window, and the conversation waits until it is closed', async () => {
      const { tale, session } = await won()
      expect(tale.talk).toBeNull()
      expect(tale.roaming).toBe(false)
      tale.tick(0.1)
      expect(tale.goods!.name).toBe('What they left behind')
      expect(tale.goods!.lines('there').map((l) => [l.name, l.count]).sort()).toEqual([['Pepper', 1], ['Rat tail', 2]])
      expect(session.snapshot.log.some((l) => l.text.startsWith('Left behind'))).toBe(false)
      tale.goods!.together()
      await new Promise((done) => setTimeout(done))
      expect(tale.goods).toBeNull()
      expect(tale.talk!.view.lines[0]!.text).toContain('Barrels')
      expect(tale.piles.map((p) => p.state)).toEqual(['looted', 'looted'])
    })
    it('it waits for the words about the victory, and what nobody takes stays there', async () => {
      const [said, now] = [[] as string[], { cheers: true }]
      const { tale } = await won({ ended: (_, { title }) => { said.push(title) }, cheers: () => now.cheers })
      for (let i = 0; i < 50; i++) tale.tick(0.1)
      expect([said, tale.goods, tale.roaming]).toEqual([['Victory'], null, false])
      now.cheers = false
      tale.tick(0.1)
      tale.goods!.leave()
      await new Promise((done) => setTimeout(done))
      // The words have been there already: the conversation does not repeat them.
      expect(tale.lines.map((l) => l.text).join()).toMatch(/Barrels/)
      expect(tale.lines.map((l) => l.text).join()).not.toMatch(/Victory/)
      expect(tale.piles.some((p) => p.state === 'full')).toBe(true)
    })
  })
  it('whoever lies there after a won fight gets up with an injury, and the screen says so', async () => {
    const game = open()
    const { tale, session, ids } = game
    await toTheRats(game)
    await say(game, 'fight-rats')
    expect(session.real.state.encounter!.partyCanDie).toBe(false)
    const [pell, rat] = [ids['pell']!, Object.keys(session.real.state.encounter!.positions).find((id) => !tale.game.world.game.party.some((m) => m.creature === id))!]
    const { state } = change(session.real.state, content, (w) => { w.damage({ target: pell, source: rat, parts: [{ amount: 300, type: 'piercing', label: 'test' }] }) })
    session.put({ ...state, encounter: { ...state.encounter!, winner: 'heroes', outcome: 'victory' } })
    tale.follow()
    await tale.goOn()
    expect(look(tale.game.world.game, content, (w) => [w.isUp(pell), w.hp(pell), w.has(pell, 'feature.injured')])).toEqual([true, 1, true])
    expect(tale.game.story.fates).toEqual({})
    expect(tale.news.filter((n) => n.kind === 'injury').map((n) => n.text)).toEqual(['Pell'])
  })
  it('whoever lies on the ground in a saved game gets up, and the screen shows it', () => {
    const { tale, session, ids, seen } = open()
    const pell = ids['pell']!
    session.put(change(session.real.state, content, (w) => { w.applyFeature(pell, 'feature.prone', { source: pell }) }).state)
    for (let i = 0; i < 80; i++) tale.tick(0.1)
    expect(look(tale.game.world.game, content, (w) => w.has(pell, 'feature.prone'))).toBe(false)
    expect(seen.cues).toContainEqual({ type: 'posture', who: pell, posture: 'standing' })
  })
  it('the end of a fight stands in the conversation that follows, and in the log', async () => {
    const ended: unknown[] = []
    const game = open({ more: { ending: (outcome, rounds) => ({ title: outcome === 'won' ? 'Victory' : 'Away', sub: `After ${rounds} rounds` }), ended: (...all) => { ended.push(all) } } })
    const { tale, session } = game
    await toTheRats(game)
    await say(game, 'fight-rats')
    await win(game)
    const { round } = session.real.state.encounter!
    await tale.goOn()
    const at = tale.lines.findIndex((l) => l.text === `Victory. After ${round} rounds.`)
    expect(tale.lines[at]).toMatchObject({ kind: 'aside' })
    expect(tale.lines[at + 1]!.text).toContain('Barrels')
    expect(ended).toEqual([])
    expect(session.snapshot.log.filter((l) => l.kind === 'message').map((l) => l.text)).toContain(`Victory. After ${round} rounds`)
  })
  it('nobody talks into the victory: first its words, then the conversation', async () => {
    const [ended, now] = [[] as string[], { cheers: true }]
    const game = open({ more: { ending: () => ({ title: 'Victory', sub: '' }), ended: (_, { title }) => { ended.push(title) }, cheers: () => now.cheers } })
    const { tale } = game
    await toTheRats(game)
    await say(game, 'fight-rats')
    await win(game)
    await tale.goOn()
    for (let i = 0; i < 20; i++) tale.tick(0.1)
    expect([ended, tale.talk, tale.roaming]).toEqual([['Victory'], null, false])
    now.cheers = false
    tale.tick(0.1)
    await new Promise((done) => setTimeout(done))
    expect(tale.talk!.view.lines[0]!.text).toContain('Barrels')
    expect(tale.lines.map((l) => l.text).join()).not.toContain('Victory')
  })
  it('a won fight ends by itself, a lost one waits for a decision', async () => {
    const game = open({ linger: 0 })
    const { tale, session } = game
    await toTheRats(game)
    await say(game, 'fight-rats')
    await win(game)
    // While the game is paused, no time goes by and nothing happens.
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(tale.fighting).toBe(true)
    tale.tick(0.1)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(tale.fighting).toBe(false)
    expect(tale.talk!.view.lines[0]!.text).toContain('Barrels')
    expect(session.real.state.encounter).toBeNull()
    const lost = open({ linger: 0 })
    await toTheRats(lost)
    await say(lost, 'fight-rats')
    const { state } = lost.session.real
    lost.session.put({ ...state, encounter: { ...state.encounter!, winner: 'monsters' } })
    lost.tale.tick(0.1)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect([lost.tale.fighting, lost.tale.outcome]).toEqual([true, 'lost'])
  })
  it('a save from the moment after the victory goes on with the story', async () => {
    const game = open()
    await toTheRats(game)
    await say(game, 'fight-rats')
    await win(game)
    const saved = readSave(game.session.save(undefined, { tale: game.tale.save() }), content)
    if (!saved.ok) throw new Error(saved.problems[0])
    const later = open({ saved: readSavedTale(saved.tale)!, state: saved.state, linger: 0 })
    await later.tale.start()
    expect([later.tale.fighting, later.tale.outcome]).toEqual([true, 'won'])
    later.tale.tick(0.1)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(later.tale.fighting).toBe(false)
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
  it('a save from after a fight that could not begin begins it, and the story goes on with it', async () => {
    const game = open()
    await toTheRats(game)
    await say(game, 'fight-rats')
    // As it was when the conversation had asked for the fight and nobody had come to it. Only the fight itself makes an enemy of the rat.
    const { entry, ...kept } = game.tale.save()
    const before = JSON.parse(entry!.story) as { story: { hostile: string[] } }
    before.story.hostile = []
    const stuck = { ...kept, story: JSON.stringify(before), fighting: false }
    const later = open({ saved: readSavedTale(stuck)!, state: game.tale.game.world.game })
    expect(later.tale.game.story.running?.start).toBe('fight')
    await later.tale.start()
    expect(later.tale.fighting).toBe(true)
    await win(later)
    expect(later.tale.outcome).toBe('won')
  })
  describe('fight again', () => {
    /** Two rounds later all heroes lie there, and the enemies have moved. */
    async function lose(game: Game) {
      const { session, tale } = game
      for (let i = 0; i < 400 && session.snapshot.state.encounter!.round < 3 && !tale.outcome; i++) {
        const { state, question } = session.snapshot
        if (question) { await session.reply(question.options[0]!.id); continue }
        await session.order({ type: 'end-turn', actor: currentActor(state.encounter!)! })
      }
      const { state } = session.real
      const beaten = change(state, content, (w) => { for (const { creature } of w.state.party) Object.assign(w.creature(creature), { damage: 200, dead: true }) }).state
      session.put({ ...beaten, encounter: { ...beaten.encounter!, winner: 'monsters' } })
      session.redraw()
      expect(tale.outcome).toBe('lost')
      expect(game.seen.actors.filter((a) => a.ours).every((a) => a.posture === 'dead')).toBe(true)
    }
    /** What there is before anybody has acted. The dice are new, and with them who comes first. */
    const beginning = ({ tale, session }: Game) => {
      const { creatures, items, instances, zones, encounter } = session.real.state
      const { game: _, ...world } = tale.game.world
      return structuredClone({ creatures, items, instances, zones, at: encounter!.positions, round: encounter!.round, things: encounter!.fixtures, world })
    }
    it('everybody is on their feet, on the screen and in the rules, and nothing is left of the fight before', async () => {
      const game = open()
      await toTheRats(game)
      await say(game, 'fight-rats')
      const before = beginning(game)
      await lose(game)
      void game.tale.again()
      // At once, and not only after somebody has acted.
      expect(game.seen.actors.map((a) => [a.label, a.posture])).toEqual(game.seen.actors.map((a) => [a.label, 'standing']))
      expect(game.seen.actors.filter((a) => a.ours)).toHaveLength(4)
      expect(beginning(game)).toEqual(before)
      expect([game.tale.fighting, game.tale.outcome]).toEqual([true, null])
    })
    it('after a save in the middle of the fight, too', async () => {
      const game = open()
      await toTheRats(game)
      await say(game, 'fight-rats')
      const before = beginning(game)
      await lose(game)
      const saved = readSave(game.session.save(undefined, { tale: game.tale.save() }), content)
      if (!saved.ok) throw new Error(saved.problems[0])
      const later = open({ saved: readSavedTale(saved.tale)!, state: saved.state })
      await later.tale.start()
      expect(later.tale.outcome).toBe('lost')
      void later.tale.again()
      expect(beginning(later)).toEqual(before)
    })
  })
  it('going back after a fight that the story began by itself keeps a level taken before it', async () => {
    const { state } = prepare(tavern, content, { seed: 5 })
    const id = state.party[0]!.creature
    const { level, next } = look(state, content, (w) => progressOf(w, id))
    const { tale } = open({ state: change(state, content, (w) => { w.creature(id).experience = next! }).state })
    await tale.start()
    while (tale.talk) await tale.leave()
    const now = () => look(tale.game.world.game, content, (w) => progressOf(w, id).level)
    expect(tale.dress({ type: 'level-up', actor: id, into: state.creatures[id]!.progressions[0]!.id })).toBeNull()
    expect(now()).toBe(level + 1)
    expect(tale.change([{ hostile: 'character.regular' }])).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(tale.fighting).toBe(true)
    await tale.back()
    expect(tale.roaming).toBe(true)
    expect(now()).toBe(level + 1)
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

describe('a scene without a story', () => {
  const cellar = SceneSchema.parse({
    name: 'Two floors', size: [16, 12], floors: [{ at: [4, 6], size: [8, 12], height: 10 }], stairs: [{ from: [14, 6], to: [8, 6], bottom: 0, top: 10 }],
    walls: [{ asset: 'wall.stone', from: [10.5, 0], to: [10.5, 2] }], objects: [
      { kind: 'trapdoor', key: 'hatch', at: [3, 6], size: [2, 2], height: 10 }, { kind: 'lever', key: 'lever', at: [14, 2], does: [{ set: 'hatch', to: 'open' }] },
    ], links: [{ kind: 'ladder', from: [3, 6, 0], to: [3, 4.4, 10], through: 'hatch' }],
    creatures: [
      { key: 'brana', hero: hero('fighter', 5), at: [14, 9] }, { key: 'pell', hero: hero('rogue', 5), at: [14, 10] }, { key: 'gob', monster: 'creature.goblin', as: 'neutral', at: [2, 2], height: 10 },
    ],
  })
  it('is walked through all the same: up the stairs, with everybody', async () => {
    const game = open({ scene: cellar })
    await game.tale.start()
    await clickAt(game, 5, 9, 10)
    expect(game.tale.places[game.ids['brana']!]!.height).toBe(10)
    for (let i = 0; i < 40; i++) game.tale.tick(0.1)
    expect(game.tale.places[game.ids['pell']!]!.height).toBe(10)
    expect(game.seen.poses.find((p) => p.id === game.ids['brana'])!.height).toBe(10)
  })
  it('a lever opens the hatch, and there is a choice of what to do with it', async () => {
    const game = open({ scene: cellar })
    const { tale, ids } = game
    await tale.start()
    await clickAt(game, 14, 2)
    expect(game.seen.states['hatch']).toBe('open')
    await clickAt(game, 3, 6, 10)
    expect(tale.offer!.uses).toEqual(['jump', 'close'])
    tale.use(tale.offer!.object, 'jump')
    expect(tale.places[ids['brana']!]!.height).toBe(0)
    expect(tale.offer).toBeNull()
  })
  it('says who can go up a level, and lets them do it between the fights', async () => {
    const { state } = prepare(cellar, content, { seed: 5 })
    const id = state.party[0]!.creature
    const { level, next } = look(state, content, (w) => progressOf(w, id))
    const game = open({ scene: cellar, state: change(state, content, (w) => { w.creature(id).experience = next! - 1 }).state })
    const { tale } = game
    await tale.start()
    expect(tale.news).toEqual([])
    expect(tale.dress({ type: 'level-up', actor: id, into: state.creatures[id]!.progressions[0]!.id })).toMatch(/not enough experience/)
    const { game: before } = tale.game.world
    tale.game = { ...tale.game, world: { ...tale.game.world, game: change(before, content, (w) => award(w, { reason: 'story', each: 1 })).state } }
    tale.session.put(tale.game.world.game)
    tale.showJournal(false)
    expect(tale.news.map((n) => [n.kind, n.text])).toEqual([['experience', '+1'], ['level', tale.nameOf(id)]])
    // The player hears of it as soon as nothing else is going on.
    expect(tale.rises.waiting).toEqual([id])
    expect(tale.dress({ type: 'level-up', actor: id, into: state.creatures[id]!.progressions[0]!.id })).toBeNull()
    expect(look(tale.game.world.game, content, (w) => progressOf(w, id))).toMatchObject({ level: level + 1, ready: 0 })
  })
  it('a click on an enemy begins the fight where everybody stands, and afterwards one walks on', async () => {
    const ended: unknown[] = []
    const game = open({ scene: cellar, more: { ending: (outcome, rounds) => ({ title: outcome, sub: `${rounds > 0}` }), ended: (...all) => { ended.push(all) } } })
    const { tale, session, ids } = game
    await tale.start()
    await clickAt(game, 6, 9, 10)
    tale.arm()
    await clickOn(game, ids['gob']!)
    expect(tale.fighting).toBe(true)
    const { positions } = session.snapshot.state.encounter!
    expect(positions[ids['gob']!]!.layer).toBe(positions[ids['brana']!]!.layer)
    expect(positions[ids['gob']!]!.layer).not.toBe(0)
    await win(game)
    expect(tale.outcome).toBe('won')
    await tale.goOn()
    expect(tale.roaming).toBe(true)
    // Nobody begins to talk, so the screen says it.
    expect(ended).toEqual([['won', { title: 'won', sub: 'true' }]])
    expect(tale.places[ids['brana']!]!.height).toBe(10)
    await clickAt(game, 13, 9)
    expect(tale.places[ids['brana']!]!.height).toBe(0)
  })
  it('a save in the middle of a step goes on there', async () => {
    const game = open({ scene: cellar })
    await game.tale.start()
    void game.tale.click(game.tale.hitAt({ x: 5, y: 9, height: 10 }))
    for (let i = 0; i < 50; i++) game.tale.tick(0.1)
    const id = game.ids['brana']!
    const halfway = game.tale.places[id]!
    expect(halfway.height).toBeGreaterThan(1)
    const saved = readSave(game.session.save(undefined, { tale: game.tale.save() }), content)
    if (!saved.ok) throw new Error(saved.problems[0])
    const later = open({ scene: cellar, saved: readSavedTale(saved.tale)!, state: saved.state })
    await later.tale.start()
    expect(later.tale.places[id]!.x).toBeCloseTo(halfway.x)
    expect(later.tale.places[id]!.height).toBeCloseTo(halfway.height)
  })
  it('with a controller, what is in front can be used, and nothing on another floor', async () => {
    const game = open({ scene: cellar })
    await game.tale.start()
    expect(game.tale.ahead()).toBeNull()
    await clickAt(game, 13, 2)
    // A click beside the lever: it is within reach, below and not on the upper floor.
    expect(game.tale.ahead()!.thing).toEqual({ kind: 'object', index: 1 })
    await clickAt(game, 3, 8, 0)
    expect(game.tale.ahead()?.thing ?? null).toBeNull()
  })
  it('by hand, with a stick', async () => {
    const game = open({ scene: cellar })
    await game.tale.start()
    const id = game.ids['brana']!
    const before = game.tale.places[id]!
    game.tale.steer([0, -1])
    // Two squares in a second.
    for (let i = 0; i < 10; i++) game.tale.tick(0.1)
    expect(before.y - game.tale.places[id]!.y).toBeCloseTo(2, 1)
    game.tale.steer(null)
    for (let i = 0; i < 10; i++) game.tale.tick(0.1)
    expect(before.y - game.tale.places[id]!.y).toBeCloseTo(2, 1)
  })
})

describe('round by round', () => {
  const field = SceneSchema.parse({ name: 'field', size: [60, 12], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 6] }] })
  const seconds = (game: ReturnType<typeof open>, n: number) => { for (let i = 0; i < n * 10; i++) game.tale.tick(0.1) }
  it('says once for every try that nobody gets any further, by hand and by a click', async () => {
    const game = open({ scene: field })
    await game.tale.start()
    const id = game.ids['brana']!
    game.tale.setRounds()
    game.tale.steer([1, 0])
    seconds(game, 2)
    expect([game.tale.halts, game.tale.leftOf(id) > 0]).toEqual([0, true])
    // Two moves of 30 feet are 12 squares, at two squares in a second.
    seconds(game, 8)
    expect([game.tale.halts, game.tale.leftOf(id)]).toEqual([1, 0])
    game.tale.steer(null)
    seconds(game, 1)
    expect(game.tale.halts).toBe(1)
    game.tale.steer([1, 0])
    seconds(game, 1)
    expect(game.tale.halts).toBe(2)
    game.tale.steer(null)
    void clickAt(game, 30, 6)
    seconds(game, 1)
    expect(game.tale.halts).toBe(3)
    game.tale.endRound()
    game.tale.steer([1, 0])
    seconds(game, 1)
    expect(game.tale.halts).toBe(3)
  })
  it('says nothing while time runs', async () => {
    const game = open({ scene: field })
    await game.tale.start()
    game.tale.steer([1, 0])
    seconds(game, 10)
    expect(game.tale.halts).toBe(0)
  })
})

describe('walking faster, as the player likes', () => {
  const field = (...more: object[]) => SceneSchema.parse({ name: 'field', size: [60, 12], creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 6] }, ...more] })
  async function walked(scene: Scene, haste: number, seconds: number) {
    const game = open({ scene, haste })
    await game.tale.start()
    const id = game.ids['brana']!
    const from = game.tale.places[id]!.x
    game.tale.steer([1, 0])
    for (let i = 0; i < seconds * 10; i++) game.tale.tick(0.1)
    return { game, id, far: game.tale.places[id]!.x - from }
  }
  it('twice as fast is four squares in a second, after a moment to get going', async () => {
    const [two, three] = [await walked(field(), 2, 2), await walked(field(), 2, 3)]
    expect(three.far - two.far).toBeCloseTo(4, 1)
    expect(three.game.seen.poses.find((p) => p.id === three.id)!.pace).toBeCloseTo(4, 1)
  })
  it('with an enemy in sight the party is back to two squares in a second before they are noticed', async () => {
    // 60 feet are 12 squares: the goblin notices them at x = 28.
    const { game, id } = await walked(field({ key: 'gob', monster: 'creature.goblin', at: [40, 6] }), 3, 1)
    let [before, pace] = [game.tale.places[id]!.x, 0]
    for (let i = 0; i < 200 && !game.tale.fighting; i++) {
      game.tale.tick(0.1)
      const now = game.tale.places[id]!.x
      if (now > before) [before, pace] = [now, now - before]
    }
    expect(game.tale.fighting).toBe(true)
    expect(pace).toBeCloseTo(0.2, 2)
    expect(before).toBeLessThan(29.5)
  })
})

describe('the map and the way to a quest', () => {
  async function withQuest(): Promise<Game> {
    const game = open()
    await game.tale.start()
    await clickOn(game, game.ids['hedda']!)
    await say(game, 'ask-cellar', 'promise', 'bye')
    return game
  }
  it('shows the way to the quest, until one is there or does not want it', async () => {
    const { tale, ids } = await withQuest()
    const pointer = tale.pointer!
    expect(pointer).toMatchObject({ who: ids['pell'], goal: { quest: 'quest.dry-cellar', name: 'Cellar door' } })
    // The door is to the right.
    expect(pointer.toward[0]).toBeGreaterThan(0.7)
    tale.followQuest(null)
    expect([tale.pointer, tale.following]).toEqual([null, null])
    tale.followQuest('quest.dry-cellar')
    expect(tale.pointer!.left).toBeCloseTo(pointer.left)
  })
  it('leads to a waypoint of the player until they are there, and then to the quest again', async () => {
    const { tale } = await withQuest()
    tale.showMap()
    tale.map!.point(tale.places[tale.leader!]!.x - 3, tale.places[tale.leader!]!.y)
    tale.togglePin()
    expect([tale.map!.chosen?.kind, tale.pinHere?.id, tale.followedPin?.id, tale.following]).toEqual(['pin', 'pin:1', 'pin:1', null])
    await while_(tale, tale.goOnMap())
    expect([tale.followedPin, tale.pointer?.goal.quest, tale.game.world.pins.length]).toEqual([null, 'quest.dry-cellar', 1])
    tale.showMap()
    tale.map!.show('pin:1')
    tale.followMark()
    expect(tale.followedPin?.id).toBe('pin:1')
    tale.togglePin()
    expect([tale.pinHere, tale.game.world.pins, tale.following?.quest]).toEqual([null, [], 'quest.dry-cellar'])
  })
  it('says of several things that are open the one the arrow leads to', async () => {
    const { tale } = await withQuest()
    const [quest] = tale.journal.filter((q) => q.quest === 'quest.dry-cellar')
    expect(tale.nextStep(quest!)).toBe('Get the cellar open')
    const near = { ...quest!, quest: 'quest.near', name: 'Near', main: false, partOf: quest!.quest, objectives: [{ id: 'chat', text: 'Talk to Hedda', status: 'open' as const, optional: false, where: ['character.innkeeper'] }] }
    const far = { ...quest!, objectives: quest!.objectives.map((o) => ({ ...o })) }
    let journal = [far, { ...near, quest: 'quest.first', objectives: [{ ...near.objectives[0]!, id: 'none', text: 'Think', where: [] }] }, near]
    Object.defineProperty(tale, 'journal', { get: () => journal })
    tale.followQuest(quest!.quest)
    expect(tale.pointer!.goal.objective).toBe('chat')
    expect(tale.nextStep(far)).toBe('Talk to Hedda')
    // Done, and the arrow has not looked again yet.
    journal = [far, { ...near, objectives: [{ ...near.objectives[0]!, status: 'done' as never }] }]
    expect(tale.nextStep(far)).toBe('Get the cellar open')
  })
  it('everybody stands still while the map is open, and walks to what is picked', async () => {
    const { tale, ids } = await withQuest()
    tale.showMap()
    expect(tale.roaming).toBe(false)
    expect(tale.pointer).toBeNull()
    const map = tale.map!
    // The goal of the quest is picked from the beginning.
    expect(map.chosen).toMatchObject({ kind: 'goal', name: 'Cellar door' })
    map.choose(map.marks.find((m) => m.key === 'hearth')!)
    await while_(tale, tale.goOnMap())
    expect(tale.map).toBeNull()
    const { x, y } = tale.places[ids['pell']!]!
    expect(Math.hypot(x - 17.4, y - 1.5)).toBeLessThan(3)
  })
  it('a part of the followed quest is followed as well, and one press lets go of both', async () => {
    const { tale } = await withQuest()
    const [quest] = tale.journal
    const part = { ...quest!, quest: 'quest.part', partOf: quest!.quest }
    Object.defineProperty(tale, 'journal', { get: () => [quest, part] })
    tale.followQuest(quest!.quest)
    tale.showMap()
    const map = tale.map!
    map.choose({ ...map.chosen!, quest: 'quest.part' })
    expect(tale.follows('quest.part')).toBe(true)
    tale.followMark()
    expect(tale.following).toBeNull()
  })
  it('walks to somebody who was picked on the map and talks to them', async () => {
    const { tale } = await withQuest()
    tale.showMap()
    const map = tale.map!
    // The goal that is picked already is a spot of the story.
    expect(tale.mapDeed).toMatchObject({ do: 'open', spot: { key: 'cellar-door' } })
    map.choose(map.marks.find((m) => m.key === 'hearth')!)
    expect(tale.mapDeed).toBeNull()
    map.choose(map.marks.find((m) => m.kind === 'person' && m.name === 'Hedda')!)
    expect(tale.mapDeed).toMatchObject({ do: 'talk', character: 'character.innkeeper' })
    await while_(tale, tale.goOnMap())
    expect(tale.map).toBeNull()
    expect(tale.talk).not.toBeNull()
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

describe('who says what', () => {
  const line = (id: number, kind: Said['kind'], name: string, text = 'x'): Said => ({ id, kind, name, who: name || null, text })
  it('names somebody once, however many paragraphs they need, and again after every interruption', () => {
    const turns = turnsOf([line(1, 'said', 'Hedda'), line(2, 'said', 'Hedda'), line(3, 'aside', ''), line(4, 'said', 'Hedda'), line(5, 'mine', 'Brana'), line(6, 'said', 'Hedda')])
    expect(turns.map((t) => t.map((l) => l.id))).toEqual([[1, 2], [3], [4], [5], [6]])
  })
  it('keeps two rolls of the same hero apart, because one may fail', () => {
    expect(turnsOf([line(1, 'roll', 'Brana'), line(2, 'roll', 'Brana')])).toHaveLength(2)
  })
})

describe('looking around', () => {
  const near = (x: number, y: number, more = {}) => SceneSchema.parse({ name: 'test', size: [40, 12], creatures: [{ key: 'ada', hero: hero('fighter', 1), at: [4, 5] }], objects: [{ key: 'box', kind: 'chest', asset: 'prop.crate', at: [x, y], name: 'Old box', items: [{ item: 'item.dagger' }], ...more }], secrets: [{ key: 'nook', name: 'A nook', at: [x, y], dc: 60, range: 0 }] })
  const names = ({ tale }: Game) => { tale.tick(0.1); return tale.around.map((it) => [it.id, it.name, it.note]) }
  it('names a chest the party has seen, and none that is hidden', () => {
    expect(names(open({ scene: near(7, 5) }))).toEqual([['box', 'Old box', 'Open']])
    expect(names(open({ scene: near(7, 5, { hidden: 'nook' }) }))).toEqual([])
  })
})
