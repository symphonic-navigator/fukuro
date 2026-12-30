// The score tries things out in a worker. The page comes to the same as without one, and orders never get lost while it is thinking.
import { aroundOf, begin, prepare, SceneSchema, storyWorld } from '@fukuro/crpg'
import { change, seededDice } from '@fukuro/rules'
import { defineScript } from '@fukuro/game/scripts'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { helper, serve, type Helper, type Line } from '../src/game/helper.ts'
import { composerOf, tasks, type Composer } from '../src/game/minds.ts'
import { contentOf, scriptsOf, type GameRules } from '../src/game/rules.ts'
import { Session } from '../src/game/session.ts'
import { itemsOfStories, Library } from '../src/story/library.ts'

const rules = { definitions: loadDefinitions(), items: { name: 'none', definitions: [] } }
const plain = rulesContent(rules.definitions)
const open: (() => void)[] = []
afterEach(() => { for (const close of open.splice(0)) close() })
/** A real line: everything that goes over it is copied, as between threads. */
async function worker(asked: string[] = [], made = tasks(), told: GameRules = rules): Promise<Helper> {
  const it = helper(() => {
    const { port1, port2 } = new MessageChannel()
    open.push(() => port1.close())
    serve(port2 as unknown as Line, Object.fromEntries(Object.entries(made).map(([name, task]) => [name, (data: any) => { asked.push(name); return (task as (data: any) => unknown)(data) }])))
    return port1 as unknown as Line
  }, told)
  while (it.state === 'starting') await new Promise((go) => setTimeout(go, 5))
  return it
}
const FOUR = ['brana', 'pell', 'dagna', 'iselin']
/** Four heroes around an ogre, a wolf far away. All of them act together. */
function table(composer?: Composer, seed = 1, content = plain, feats: string[] = []) {
  const scene = SceneSchema.parse({ name: 'T', size: [14, 10], creatures: [
    ...['fighter', 'rogue', 'cleric', 'wizard'].map((kind, i) => ({ key: kind, hero: i === 0 && feats.length > 0 ? { ...hero(kind, 3), feats: [...(hero(kind, 3).feats ?? []), ...feats] } : hero(kind, 3), at: [[5, 4], [9, 7], [5, 6], [2, 6]][i], controller: 'player' })),
    { key: 'm', monster: 'creature.ogre', at: [6, 4] }, { key: 'n', monster: 'creature.wolf', at: [12, 1] },
  ] })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const state = change(begun.state, content, (w) => {
    const e = w.state.encounter!
    e.surprise = false
    e.acted = Object.keys(w.state.creatures)
    e.order.sort((a, b) => Number(!FOUR.includes(a.creature)) - Number(!FOUR.includes(b.creature)))
    e.current = 0
    w.state.dice = seededDice(seed)
  }).state
  const session = new Session(content, { setActors() {}, async play() {}, skip() {} }, { scene, ids: prepared.ids, state, ...(composer ? { composer } : {}) })
  const commander = new Commander(session)
  const desk = new Desk(commander)
  commander.subscribe(() => desk.follow())
  return { session, commander, desk, score: session.score }
}
type Table = ReturnType<typeof table>
const settled = async ({ score }: Table) => { do await new Promise((go) => setTimeout(go, 5)); while (score.trying) }
const page = ({ score, session }: Table) => ({ notes: score.notes, lines: score.lines, seats: score.seats, chance: score.chance, message: score.message, writer: score.writer, offers: score.offers, selected: score.selected, stands: session.snapshot.state })

/** Everything one can do on the paper, one after the other. */
const STEPS: [string, (t: Table) => void][] = [
  ['open it', ({ score }) => score.begin()],
  ['a blow', ({ commander }) => commander.clickOn('ogre')],
  ['walk there and strike', ({ desk, commander }) => { desk.select('pell'); commander.clickOn('ogre') }],
  ['a trip, which goes in front', ({ desk, commander }) => { desk.select('dagna'); commander.arm({ kind: 'trip' }); commander.clickOn('ogre') }],
  ['who could help?', ({ score }) => score.ask(score.notes.find((n) => n.title === 'Short Sword')!.note.id)],
  ['take the first', ({ score }) => score.accept(0)],
  ['later', ({ score }) => score.move(score.notes[0]!.note.id, 2)],
  ['take the last one back', ({ score }) => score.undo()],
  ['off with one', ({ score }) => score.remove(score.notes.find((n) => n.title === 'Trip')!.note.id)],
]
test('the paper is the same with a worker and without, step by step', { timeout: 30_000 }, async () => {
  const asked: string[] = []
  const [here, there] = [table(), table(composerOf(await worker(asked)))]
  for (const [what, step] of STEPS) {
    for (const t of [here, there]) { step(t); await settled(t) }
    expect(page(there), what).toEqual(page(here))
    // Ways are worked out on this very map, and that is only done once.
    expect(there.session.snapshot.state.encounter!.map, what).toBe(there.session.real.state.encounter!.map)
  }
  expect(here.score.notes.length).toBeGreaterThan(2)
  // The fight goes over once. After that only the page does.
  expect(asked.filter((it) => it === 'fight')).toHaveLength(1)
  expect(asked.filter((it) => it === 'score').length).toBeGreaterThan(6)
})
test('it plays the same way, whatever breaks', { timeout: 30_000 }, async () => {
  const it = await worker()
  for (const seed of [1, 2, 3, 4]) for (const how of ['ask', 'play', 'change'] as const) {
    const ends = []
    for (const t of [table(undefined, seed), table(composerOf(it), seed)]) {
      t.score.onBreak = how
      for (const [, step] of STEPS.slice(0, 4)) { step(t); await settled(t) }
      await t.score.play()
      const { real, minds } = t.session
      ends.push({ ...page(t), open: t.score.open, broken: t.score.broken, real: real.state, log: real.log.map((l) => l.text), minds })
    }
    expect(ends[1], `${how} ${seed}`).toEqual(ends[0])
  }
})
test('whoever is faster than the worker loses nothing: every order is written for the hero it was meant for', async () => {
  const [slow, fast] = [table(composerOf(await worker())), table(composerOf(await worker()))]
  for (const t of [slow, fast]) {
    t.score.begin()
    for (const id of ['brana', 'pell', 'dagna']) {
      t.desk.select(id)
      t.commander.clickOn('ogre')
      if (t === slow) await settled(t)
      else await Promise.resolve()
    }
    expect(t.score.writer!.who).toBe('dagna')
    await settled(t)
  }
  expect(fast.score.notes.map((n) => n.note.command)).toEqual(slow.score.notes.map((n) => n.note.command))
  expect(fast.score.notes.map((n) => n.note.command.actor)).toEqual(expect.arrayContaining(['brana', 'pell', 'dagna']))
})
test('what is still being tried out can be taken back, put away and played', async () => {
  const t = table(composerOf(await worker()))
  const { score, commander, session } = t
  score.begin()
  commander.clickOn('ogre')
  expect([score.trying, score.notes.length, score.ready]).toEqual([true, 0, true])
  expect(score.undo()).toBe(true)
  await settled(t)
  expect([score.open, score.notes]).toEqual([true, []])

  commander.clickOn('ogre')
  expect(score.close()).toBe(true)
  await settled(t)
  expect([score.open, score.notes, session.snapshot.state]).toEqual([false, [], session.real.state])

  // Closed and opened again: the old order is gone, the new one counts.
  score.begin()
  commander.clickOn('ogre')
  score.close()
  score.begin()
  commander.order({ type: 'total-defense', actor: 'brana' })
  await settled(t)
  expect(score.notes.map((n) => n.note.command.type)).toEqual(['total-defense'])
  score.close()

  score.begin()
  commander.clickOn('ogre')
  await score.play()
  expect(session.real.state.encounter!.turns['brana']).toMatchObject({ standard: 0 })
})
test('if the world changes meanwhile, it is tried out again', async () => {
  const asked: string[] = []
  const t = table(composerOf(await worker(asked)))
  t.score.begin()
  t.commander.clickOn('ogre')
  t.session.adopt(change(t.session.real.state, plain, (w) => { w.state.creatures['ogre']!.damage = 5 }).state)
  await settled(t)
  expect(t.score.notes).toHaveLength(1)
  expect(asked.filter((it) => it === 'fight')).toHaveLength(2)
  expect(t.session.snapshot.state.creatures['ogre']!.damage).toBeGreaterThanOrEqual(5)
})
test('a script asks the story in the worker, and what comes back has the story around it as well', async () => {
  const stories = { tale: { definitions: [{ data: { id: 'state.alarm', summary: 'The alarm.', owner: 'world' } }] } }
  const mine = { definitions: [...rules.definitions, { data: { id: 'feature.alert', name: 'Alert', kind: 'feat', on: { 'attacks.assembling': { handler: 'by-the-story' } } }, source: 'alert.yaml' }], items: itemsOfStories(stories, rules.definitions) } as GameRules
  const heard: string[] = []
  const scriptsFor = (where: string) => scriptsOf([{ layer: 'Mine', scripts: [defineScript({ name: 'by-the-story', at: 'attacks.assembling', doc: '', run({ game }) { if (game.test({ state: 'state.alarm' })) heard.push(where) } })] }])
  const own = contentOf(mine, scriptsFor('here'))
  const it = await worker([], tasks(scriptsFor('worker'), stories), mine)
  const t = table(composerOf(it), 1, own, ['feature.alert'])
  const { game } = new Library(stories, own).find('tale')!.start(storyWorld(t.session.real.state, { ids: t.session.ids }), { seed: 1 })
  const base = new Library(stories, own).find('tale')!.report(game, { world: game.world, events: [], effects: [{ set: 'state.alarm', to: true }] }).game.world.game
  t.session.adopt(base)
  t.score.begin()
  t.commander.arm({ kind: 'full-attack', style: [] })
  t.commander.clickOn('ogre')
  await settled(t)
  expect(it.state).toBe('there')
  expect(heard).toContain('worker')
  expect(aroundOf(base)).not.toBeNull()
  expect(aroundOf(t.session.snapshot.state)!.story).toBe(aroundOf(base)!.story)
})
