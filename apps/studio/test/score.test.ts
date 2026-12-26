import { begin, prepare, SceneSchema, type Throw } from '@fukuro/crpg'
import type { Cue } from '@fukuro/render'
import { change, currentActor, execute, scriptedDice, type GameState } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Score } from '../src/game/score.ts'
import { Session } from '../src/game/session.ts'

const content = loadRules()
/** Brana beside an ogre, Pell on the other side of the room. Both act together; `dice` are what really falls. */
async function table(dice: number[], foe = 'creature.ogre') {
  const scene = SceneSchema.parse({ name: 'T', size: [14, 10], creatures: [{ key: 'f', hero: hero('fighter', 3), at: [5, 4], controller: 'player' }, { key: 'r', hero: hero('rogue', 3), at: [9, 7], controller: 'player' }, { key: 'm', monster: foe, at: [6, 4] }] })
  const begun = begin(scene, prepare(scene, content, { seed: 2 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const them = foe.split('.')[1]!
  let state: GameState = change(begun.state, content, (w) => {
    const e = w.state.encounter!
    e.surprise = false
    e.acted = Object.keys(w.state.creatures)
    e.order.sort((a, b) => Number(b.creature === them) - Number(a.creature === them))
    e.current = 0
    w.state.creatures[them]!.controller = 'player'
  }).state
  state = (execute(state, { type: 'end-turn', actor: them }, content) as { state: GameState }).state
  state = change(state, content, (w) => { w.state.creatures[them]!.controller = 'ai'; w.state.dice = scriptedDice(dice) }).state
  const films: Cue[][][] = []
  const rolls: Throw[][][] = []
  const screen = { setActors() {}, async play(steps: Cue[][]) { films.push(steps) }, skip() {}, async roll(...lanes: Throw[][]) { rolls.push(lanes) } }
  const session = new Session(content, screen, { scene, ids: prepare(scene, content, { seed: 2 }).ids, state })
  await session.start()
  const commander = new Commander(session)
  const desk = new Desk(commander)
  commander.subscribe(() => desk.follow())
  films.length = 0
  return { session, commander, desk, score: session.score, films, rolls, them }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 20))
const titles = (score: Score) => score.notes.map((n) => `${n.beat} ${n.note.command.actor}: ${n.title}`)

test('orders become notes, and the screen shows how things would stand', async () => {
  const { session, commander, desk, score } = await table([])
  const real = JSON.stringify(session.real.state)
  score.begin()
  commander.arm({ kind: 'trip' })
  commander.clickOn('ogre')
  // Pell takes over on the paper, walks there and strikes: one click, two notes.
  desk.select('pell')
  expect(commander.actor).toBe('pell')
  commander.clickOn('ogre')
  await settled()
  expect(titles(score)).toEqual(['0 brana: Trip', '0 pell: Walk', '1 pell: Short Sword'])
  expect(Object.values(session.snapshot.state.instances).some((i) => i.feature === 'feature.prone')).toBe(true)
  expect(JSON.stringify(session.real.state)).toBe(real)
  // The strike has two sources; the line between the heroes is the one worth drawing.
  const strike = score.notes.at(-1)!
  expect(Score.between(score.notes, strike)).toEqual([expect.objectContaining({ helps: true, note: expect.objectContaining({ title: 'Trip' }) })])
})
test('a score is played beat by beat, and deeds of one beat are one film', async () => {
  // Tripping gives the ogre a strike first, which misses. Then the trip, the short sword, and its damage.
  const { session, commander, desk, score, films, rolls } = await table([2, 15, 14, 4, 4])
  score.begin()
  commander.arm({ kind: 'trip' })
  commander.clickOn('ogre')
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  // The page stays as it was written while the fight changes under it.
  const pages: string[] = []
  session.subscribe(() => { if (score.playing) pages.push(score.notes.map((n) => `${n.title} ${n.links.filter((l) => l.helps).length}`).join()) })
  await score.play()
  expect(new Set(pages)).toEqual(new Set(['Trip 0,Walk 0,Short Sword 2']))
  expect(score.open).toBe(false)
  const beats = films.filter((f) => f.length > 0)
  expect(beats[0]!.flat().map((c) => c.type)).toContain('move')
  expect(beats[0]!.flat().some((c) => 'who' in c && c.who === 'ogre')).toBe(true)
  expect(rolls.every((lanes) => lanes.length === 1)).toBe(true)
  expect(session.snapshot.log.map((l) => l.text).join(' ')).toMatch(/Pell hits|Pell scores/)
  expect(session.snapshot.busy).toBe(false)
  expect(currentActor(session.real.state.encounter!)).toBe('pell')
})
test('a failed trip breaks the melody: the score stops and tells what is lost', async () => {
  const { session, commander, desk, score } = await table([2, 2])
  score.begin()
  commander.arm({ kind: 'trip' })
  commander.clickOn('ogre')
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  await score.play()
  expect(score.open).toBe(true)
  expect(score.playing).toBe(false)
  expect(score.message).toMatch(/^Brana's Trip failed\. Pell: Short Sword has \d+ good sides instead of \d+\.$/)
  expect(score.notes.map((n) => n.fate)).toEqual(['badly', 'well', 'open'])
  // Nobody has struck yet, and one may go on anyway.
  expect(session.real.state.encounter!.turns['pell']).toMatchObject({ standard: 1 })
  await score.play()
  expect(score.open).toBe(false)
  expect(session.real.state.encounter!.turns['pell']).toMatchObject({ standard: 0 })
})
test('notes can be moved, removed and taken back', async () => {
  const { commander, desk, score } = await table([])
  score.begin()
  commander.clickOn('ogre')
  desk.select('pell')
  commander.click({ point: { x: 9.5, y: 6.5 }, square: { x: 9, y: 6 }, actor: null, thing: null })
  expect(titles(score)).toEqual(['0 brana: Greatsword', '0 pell: Walk'])
  const [, walk] = score.notes
  score.move(walk!.note.id, 2)
  expect(titles(score)).toEqual(['0 brana: Greatsword', '2 pell: Walk'])
  expect(score.undo()).toBe(true)
  expect(titles(score)).toEqual(['0 brana: Greatsword'])
  commander.order({ type: 'end-turn', actor: 'pell' })
  expect(score.message).toBe('That ends the turn. Play the score first.')
  score.close()
  expect(score.notes).toEqual([])
})
test('a victory on paper is no victory', async () => {
  const { session, commander, score } = await table([], 'creature.goblin')
  score.begin()
  commander.clickOn('goblin')
  await settled()
  expect(score.notes[0]!.wins).toBe(true)
  expect(session.snapshot.state.encounter!.winner).toBeNull()
  expect(commander.actor).toBe('brana')
})
test('a save made while writing holds the real fight', async () => {
  const { session, commander, score } = await table([])
  const before = JSON.parse(session.save()).game.state
  score.begin()
  commander.clickOn('ogre')
  expect(JSON.parse(session.save()).game.state).toEqual(before)
})
