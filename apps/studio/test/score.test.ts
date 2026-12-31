import { begin, prepare, SceneSchema, type Throw } from '@fukuro/crpg'
import type { Cue } from '@fukuro/render'
import { change, currentActor, execute, scriptedDice, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Score } from '../src/game/score.ts'
import { Session } from '../src/game/session.ts'

const content = loadRules()
/** Brana beside an ogre, Pell on the other side of the room. Both act together; `dice` are what really falls. */
async function table(dice: number[], foe = 'creature.ogre', { more = [], left, pell = [9, 7], brana = [5, 4], frail = false }: { more?: object[]; left?: number; pell?: [number, number]; brana?: [number, number]; frail?: boolean } = {}) {
  const scene = SceneSchema.parse({ name: 'T', size: [14, 10], creatures: [{ key: 'f', hero: hero('fighter', 3), at: brana, controller: 'player' }, { key: 'r', hero: hero('rogue', 3), at: pell, controller: 'player' }, { key: 'm', monster: foe, at: [6, 4] }, ...more] })
  const begun = begin(scene, prepare(scene, content, { seed: 2 }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const them = foe.split('.')[1]!
  let state: GameState = change(begun.state, content, (w) => {
    const e = w.state.encounter!
    e.surprise = false
    e.acted = Object.keys(w.state.creatures)
    const place = (id: string) => (id === them ? 0 : w.state.creatures[id]!.side === w.state.creatures[them]!.side ? 2 : 1)
    e.order.sort((a, b) => place(a.creature) - place(b.creature))
    e.current = 0
    w.state.creatures[them]!.controller = 'player'
  }).state
  state = (execute(state, { type: 'end-turn', actor: them }, content) as { state: GameState }).state
  state = change(state, content, (w) => { w.state.creatures[them]!.controller = 'ai'; w.state.dice = scriptedDice(dice); if (frail) w.state.creatures[them]!.scores.con = 1; if (left !== undefined) w.state.creatures[them]!.damage = w.stat(them, 'hp').total - left }).state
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
  expect(score.message).toMatch(/^Brana's Trip failed\. Pell: Short Sword now works \d+% of the time instead of \d+%\.$/)
  expect(score.notes.map((n) => n.fate)).toEqual(['badly', 'well', 'open'])
  // Nobody has struck yet, and one may go on anyway.
  expect(session.real.state.encounter!.turns['pell']).toMatchObject({ standard: 1 })
  await score.play()
  expect(score.open).toBe(false)
  expect(session.real.state.encounter!.turns['pell']).toMatchObject({ standard: 0 })
})
/** An ogre with 18 hit points left, which an ordinary blow of the greatsword does not take, and a wolf in the far corner, so that the fight goes on. */
const weak = (dice: number[], pell?: [number, number]) => table(dice, 'creature.ogre', { more: [{ key: 'n', monster: 'creature.wolf', at: [12, 1] }], left: 18, ...(pell ? { pell } : {}) })
const turn = (session: Session, id: string) => session.real.state.encounter!.turns[id]
test('nobody strikes an enemy who has fallen before, and the action is kept', async () => {
  // Brana hits. The ogre is on the ground, but not dead: a blow would still be possible.
  const { session, desk, commander, score } = await weak([15, 6, 6])
  score.begin()
  commander.clickOn('ogre')
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  expect(titles(score).map((t) => t.slice(2))).toEqual(expect.arrayContaining(['pell: Walk', 'pell: Short Sword']))
  await score.play()
  expect(session.real.state.creatures['ogre']!.dead).toBe(false)
  expect(score.notes.map((n) => [n.note.command.actor, n.fate])).toEqual(expect.arrayContaining([['brana', 'well'], ['pell', 'spared']]))
  // Pell has not even set out: the walk led only there.
  expect(score.notes.find((n) => n.title === 'Walk')!.fate).toBe('spared')
  expect(turn(session, 'pell')).toBeUndefined()
  // The paper stays, and Pell can write something else.
  expect(score).toMatchObject({ open: true, broken: null, writer: { who: 'pell' } })
  expect(score.message).toMatch(/^Ogre is down already, so nobody needed Pell's Short Sword\. Nothing is spent for it\.$/)
})
test('on the same beat the second blow is spared as well, and whoever has walked there already keeps the blow', async () => {
  const beside = await weak([15, 6, 6], [7, 4])
  beside.score.begin()
  beside.commander.clickOn('ogre')
  beside.desk.select('pell')
  beside.commander.clickOn('ogre')
  await settled()
  expect(titles(beside.score)).toEqual(['0 brana: Greatsword', '0 pell: Short Sword'])
  await beside.score.play()
  expect(beside.score.notes.map((n) => n.fate)).toEqual(['well', 'spared'])
  expect(turn(beside.session, 'pell')).toBeUndefined()

  // One square is enough for Pell: a 5-foot step, so the ogre cannot strike and no action is gone.
  const away = await weak([15, 6, 6])
  away.score.onBreak = 'play'
  away.score.begin()
  away.commander.clickOn('ogre')
  away.desk.select('pell')
  away.commander.clickOn('ogre')
  await settled()
  // Brana waits until Pell is there.
  away.score.move(away.score.notes.find((n) => n.title === 'Greatsword')!.note.id, 1)
  away.score.move(away.score.notes.find((n) => n.title === 'Short Sword')!.note.id, 2)
  await away.score.play()
  expect(away.score.notes.map((n) => [n.title, n.fate])).toEqual([['Walk', 'well'], ['Greatsword', 'well'], ['Short Sword', 'spared']])
  expect(turn(away.session, 'pell')).toMatchObject({ standard: 1, move: 1, stepped: true })
  expect(away.score.open).toBe(true)
  expect(away.score.close()).toBe(true)
})
test('an enemy who is down only on paper breaks no rope: the real dice decide', async () => {
  // With a Constitution of 1 the ogre is dead at -1. On paper the first two blows leave it at 0, and Dagna's is the last.
  // Pell does one point more than expected, so on paper Brana's blow is enough by now. In truth hers misses, and Dagna still strikes.
  const { session, desk, commander, score } = await table([15, 4, 2, 15, 5], 'creature.ogre', { more: [{ key: 'n', monster: 'creature.wolf', at: [12, 1] }, { key: 'c', hero: hero('cleric', 3), at: [5, 5], controller: 'player' }], left: 19, pell: [7, 4], frail: true })
  score.begin()
  for (const who of ['pell', 'brana', 'dagna']) {
    desk.select(who)
    commander.clickOn('ogre')
  }
  await settled()
  score.notes.forEach((n, beat) => score.move(n.note.id, beat))
  expect(score.notes.map((n) => [n.note.command.actor, n.beat, n.problem])).toEqual([['pell', 0, null], ['brana', 1, null], ['dagna', 2, null]])
  await score.play()
  expect(score.broken).toBe(null)
  expect(turn(session, 'dagna')).toMatchObject({ standard: 0 })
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
test('whoever comes after a victory on paper can still be written for, in case it fails', async () => {
  // The goblin has 6 hit points. Brana hits with most of her dice, and one blow is enough. She throws a 2.
  const { session, desk, commander, score } = await table([2, 15, 4], 'creature.goblin', { pell: [7, 5] })
  score.begin()
  commander.clickOn('goblin')
  desk.select('pell')
  expect(commander.actor).toBe('pell')
  expect(score.writer).toEqual({ who: 'pell', bar: 0 })
  commander.clickOn('goblin')
  await settled()
  // Behind her blow: only there it is written for the case that she misses.
  score.move(score.notes.find((n) => n.note.command.actor === 'pell')!.note.id, 1)
  expect(score.message).toBeNull()
  expect(titles(score)).toEqual(['0 brana: Greatsword', '1 pell: Short Sword'])
  expect(score.notes.map((n) => [n.problem, n.wins])).toEqual([[null, true], [null, false]])
  // Only the first one has to work.
  expect(score.chance).toBeCloseTo(score.notes[0]!.good / 20)
  await score.play()
  expect(session.snapshot.log.filter((l) => /hits|misses/.test(l.text)).map((l) => l.text.split(' (')[0])).toEqual(['Brana misses Goblin', 'Pell hits Goblin'])
})
test('whoever is not needed after the victory does nothing', async () => {
  const { session, desk, commander, score } = await table([15, 4, 4], 'creature.goblin', { pell: [7, 5] })
  score.begin()
  commander.clickOn('goblin')
  desk.select('pell')
  commander.clickOn('goblin')
  await settled()
  score.move(score.notes.find((n) => n.note.command.actor === 'pell')!.note.id, 1)
  await score.play()
  expect(session.real.state.encounter!.winner).toBe('heroes')
  expect(score.open).toBe(false)
  expect(session.snapshot.log.some((l) => /^Pell (hits|misses)/.test(l.text))).toBe(false)
})
test('a victory that nothing can stop leaves the others their turn on paper, and says that nobody needs them', async () => {
  const { desk, commander, score } = await table([], 'creature.goblin', { left: 1, more: [{ key: 'w', hero: hero('wizard', 3), at: [3, 6], controller: 'player' }] })
  const wizard = commander.group.find((id) => id !== 'brana' && id !== 'pell')!
  score.begin()
  desk.select(wizard)
  desk.useAbility(commander.kitOf(wizard).find((a) => a.name === 'Magic Missile')!)
  while (commander.armed && commander.chosen.length < 5 && score.notes.length === 0) commander.clickOn('goblin')
  await settled()
  expect(score.notes[0]).toMatchObject({ title: 'Magic Missile', wins: true, die: null })
  desk.select('pell')
  expect(commander.actor).toBe('pell')
  commander.click({ point: { x: 9.5, y: 6.5 }, square: { x: 9, y: 6 }, actor: null, thing: null })
  await settled()
  // On its own beat the walk comes first. Behind the missiles nobody needs it.
  score.move(score.notes.find((n) => n.title === 'Walk')!.note.id, 1)
  expect(score.notes.find((n) => n.title === 'Walk')!.problem).toBe('the fight is won by then')
})
test('a save made while writing holds the real fight', async () => {
  const { session, commander, score } = await table([])
  const before = JSON.parse(session.save()).game.state
  score.begin()
  commander.clickOn('ogre')
  expect(JSON.parse(session.save()).game.state).toEqual(before)
})

/** Brana comes first in the round, then the ogre, then Pell. It is his turn. */
async function late(dice: number[], held = false) {
  const it = await table(dice)
  const { session } = it
  session.adopt(change(session.real.state, content, (w) => {
    const e = w.state.encounter!
    const places = ['brana', it.them, 'pell']
    e.order = places.map((creature, i) => ({ ...e.order.find((o) => o.creature === creature)!, initiative: 20 - i }))
    e.current = 2
    e.waiting = []
    e.turns['pell'] = structuredClone(e.turns['brana']!)
    if (held) w.applyFeature(it.them, 'feature.paralyzed', { source: 'pell', duration: { rounds: 5 } })
  }).state)
  return it
}
const bars = (score: Score) => score.notes.map((n) => `${n.beat} ${n.note.bar ?? 0} ${n.note.command.actor}: ${n.title}`)

test('at the end of the round the first ones of the next can be written in, and their turn is a new one', async () => {
  const { session, commander, desk, score } = await late([])
  const { round } = session.real.state.encounter!
  score.begin()
  expect(score.seats).toEqual([{ who: 'pell', bar: 0 }, { who: 'brana', bar: 1 }])
  expect(score.voices).toEqual(['brana', 'pell'])
  // One order ends the turn on paper.
  commander.order({ type: 'end-turn', actor: 'pell' })
  expect(score.writer).toEqual({ who: 'brana', bar: 1 })
  expect(commander.actor).toBe('brana')
  expect(session.snapshot.state.encounter!.round).toBe(round + 1)
  expect(session.snapshot.state.encounter!.turns['brana']).toMatchObject({ standard: 1, move: 1 })
  commander.clickOn('ogre')
  await settled()
  expect(score.turnTo('pell')).toBe(true)
  expect(session.snapshot.state.encounter!.round).toBe(round)
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  expect(bars(score)).toEqual(['0 0 pell: Walk', '1 0 pell: Short Sword', '2 1 brana: Greatsword'])
  expect(score.lines).toEqual([{ beat: 2, round: round + 1, turns: true, idle: [] }])
  // After Brana it is the turn of the ogre.
  score.turnTo('brana')
  commander.order({ type: 'end-turn', actor: 'brana' })
  expect(score.message).toBe('That ends the turn. Play the score first.')
  expect(session.real.state.encounter!.round).toBe(round)
})
test('the score plays on into the new round', async () => {
  const { session, commander, score, films } = await late([15, 4, 15, 4, 4])
  const { round } = session.real.state.encounter!
  score.begin()
  commander.clickOn('ogre')
  await settled()
  score.step(1)
  commander.clickOn('ogre')
  await settled()
  const seen: number[] = []
  session.subscribe(() => { if (score.playing) seen.push(score.lines.length) })
  await score.play()
  expect(score.open).toBe(false)
  expect(new Set(seen)).toEqual(new Set([1]))
  expect(session.real.state.encounter!.round).toBe(round + 1)
  expect(currentActor(session.real.state.encounter!)).toBe('brana')
  expect(session.real.state.encounter!.turns['brana']).toMatchObject({ standard: 0 })
  expect(films.flat(2).length).toBeGreaterThan(0)
})
test('an enemy who cannot act does not stand in the way', async () => {
  const { session, score, commander } = await late([], true)
  score.begin()
  // Brana, the held ogre, Pell, and Brana again: as long as nobody of the others acts.
  expect(score.seats).toEqual([{ who: 'pell', bar: 0 }, { who: 'brana', bar: 1 }])
  commander.order({ type: 'end-turn', actor: 'pell' })
  commander.order({ type: 'total-defense', actor: 'brana' })
  expect(score.seats.at(-1)).toEqual({ who: 'pell', bar: 2 })
  expect(session.snapshot.busy).toBe(false)
})
test('the player says what a broken rope means: ask, play on, or change the rest', async () => {
  for (const [how, open, asked] of [['ask', true, true], ['change', true, false], ['play', false, false]] as const) {
    const { session, commander, desk, score } = await table([2, 2, 15, 4, 4])
    score.onBreak = how
    score.begin()
    commander.arm({ kind: 'trip' })
    commander.clickOn('ogre')
    desk.select('pell')
    commander.clickOn('ogre')
    await settled()
    const strike = score.notes.at(-1)!.note.id
    await score.play()
    expect([score.open, score.broken !== null], how).toEqual([open, asked])
    if (open) expect(score.selected, how).toBe(strike)
    else expect(session.real.state.encounter!.turns['pell']).toMatchObject({ standard: 0 })
    if (asked) {
      expect(score.broken).toMatchObject({ by: { title: 'Trip' }, who: { title: 'Short Sword' } })
      score.change()
      expect(score.broken).toBeNull()
    }
  }
})
test('others offer their help, and taking it writes it in front', async () => {
  const { commander, desk, score } = await table([])
  score.begin()
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  score.ask(score.notes.at(-1)!.note.id)
  const at = score.offers!.findIndex((o) => o.title === 'Trip')
  expect(score.offers![at]).toMatchObject({ sides: 4, command: { actor: 'brana' } })
  score.accept(at)
  expect(score.offers).toBeNull()
  expect(titles(score)).toContain('0 brana: Trip')
  expect(Score.between(score.notes, score.notes.at(-1)!)).toEqual([expect.objectContaining({ helps: true, sides: 4 })])
  expect(score.chance).toBeGreaterThan(0)
})
test('behind the last hero comes the first, and the sheet says whose turn could be written as well', async () => {
  const { score, commander } = await late([])
  score.begin()
  expect(score.later).toEqual({ who: 'brana', bar: 1 })
  expect(score.roundAt(1)).toBe(score.lines.length === 0 ? 2 : null)
  expect(score.step(1)).toBe(true)
  expect(score.writer).toEqual({ who: 'brana', bar: 1 })
  // The ogre acts after Brana, so nothing can be written beyond that.
  expect(score.later).toBeNull()
  expect(score.step(1)).toBe(true)
  expect(score.writer).toEqual({ who: 'pell', bar: 0 })
  expect(score.step(-1)).toBe(true)
  expect(score.writer).toEqual({ who: 'brana', bar: 1 })
  commander.order({ type: 'total-defense', actor: 'brana' })
  expect(score.lines).toHaveLength(1)
})
test('a new round that brings something nobody has reckoned with stops the score as a broken rope does', async () => {
  const { session, commander, score } = await late([15, 4, 4])
  score.begin()
  commander.order({ type: 'total-defense', actor: 'pell' })
  score.step(1)
  commander.clickOn('ogre')
  await settled()
  expect(score.notes.map((n) => n.problem)).toEqual([null, null])
  // Whoever directs the fight lets Brana put down their sword.
  session.around = (state) => [{ type: 'stow', actor: 'brana', item: Object.keys(state.items).find((id) => { const { where } = state.items[id]!; return where.at === 'worn' && where.creature === 'brana' && where.slot === 'main-hand' })! }]
  await score.play()
  expect(score.playing).toBe(false)
  expect(score.broken).toMatchObject({ by: null, who: { title: 'Greatsword' } })
  expect(score.broken!.now.problem).not.toBeNull()
})
test('gathering: whoever comes first waits, the enemy acts, and then the sheet opens for all of them', async () => {
  const { session, score, commander, them } = await late([2, 2, 2, 2])
  // Once around: Brana has the turn, then come the ogre and Pell.
  session.adopt(change(session.real.state, content, (w) => { const e = w.state.encounter!; e.current = 0; e.turns['brana'] = structuredClone(e.turns['pell']!) }).state)
  const { round } = session.real.state.encounter!
  score.begin()
  expect(score.gathering).toEqual({ at: 'pell', waits: ['brana'], first: [them], late: [] })
  // Nothing happens before somebody has said yes.
  score.meet(true)
  expect(score.meeting).toBe(true)
  score.meet(false)
  expect(currentActor(session.real.state.encounter!)).toBe('brana')
  score.gather()
  expect(score.open).toBe(false)
  for (let i = 0; i < 100 && !score.open; i++) await settled()
  expect(score.open).toBe(true)
  expect(session.real.state.encounter!.round).toBe(round)
  expect(currentActor(session.real.state.encounter!)).toBe('pell')
  expect(score.seats.filter((s) => s.bar === 0).map((s) => s.who)).toEqual(['pell', 'brana'])
  expect(score.gathering).toBeNull()
  // Both of them have a whole turn, on one sheet, and the next round follows as long as no enemy acts.
  commander.order({ type: 'total-defense', actor: 'pell' })
  score.turnTo('brana')
  commander.order({ type: 'total-defense', actor: 'brana' })
  expect(score.notes.map((n) => [n.note.command.actor, n.beat, n.problem])).toEqual([['pell', 0, null], ['brana', 0, null]])
  // What is written is not thrown away for it.
  expect(score.gathering).toBeNull()
})

/** Brana has the turn, then come the ogre and Pell. */
async function torn(dice: number[]) {
  const it = await late(dice)
  it.session.adopt(change(it.session.real.state, content, (w) => { const e = w.state.encounter!; e.current = 0; e.turns['brana'] = structuredClone(e.turns['pell']!) }).state)
  return it
}
test('Gather can be asked for without a sheet, and also when something is written already', async () => {
  const { score, commander } = await torn([2, 2, 2, 2])
  expect(score.open).toBe(false)
  expect(score.gathering).toMatchObject({ at: 'pell', waits: ['brana'] })
  // The sheet opens for the question, and goes with it.
  score.meet(true)
  expect(score).toMatchObject({ open: true, meeting: true })
  score.meet(false)
  expect(score).toMatchObject({ open: false, meeting: false })
  // A sheet somebody writes on stays.
  score.begin()
  commander.clickOn('ogre')
  await settled()
  expect(score.gathering).toMatchObject({ at: 'pell' })
  score.meet(true)
  score.meet(false)
  expect(score.open).toBe(true)
  expect(titles(score)).toEqual(['0 brana: Greatsword'])
  // Gathering takes off what is written: nobody has done it yet.
  score.gather()
  expect(score.notes).toEqual([])
  for (let i = 0; i < 100 && !score.open; i++) await settled()
  expect(score.seats.filter((s) => s.bar === 0).map((s) => s.who)).toEqual(['pell', 'brana'])
})
test('whoever asks for Gather when it is not possible hears why', async () => {
  const { score, session } = await late([])
  expect(score.gathering).toBeNull()
  expect(score.apart).toBe('Nobody of yours acts after Pell in this round. Try it at the beginning of the next one.')
  score.meet(true)
  expect(score).toMatchObject({ open: false, meeting: false })
  expect(session.messages.all.at(-1)!.text).toBe(score.apart)
  // On the sheet it stands where the sheet speaks.
  score.begin()
  score.meet(true)
  expect(score.message).toBe(score.apart)
})
const acting = (session: Session) => currentActor(session.real.state.encounter!)
test('if the player wants it, everybody who took part ends their turn after the score', async () => {
  const { session, commander, desk, score } = await table([], 'creature.ogre')
  const { round } = session.real.state.encounter!
  score.endTurns = true
  score.begin()
  for (const who of ['brana', 'pell']) { desk.select(who); commander.order({ type: 'total-defense', actor: who }) }
  await settled()
  const ended: string[] = []
  session.watch = (command, work) => { if (command.type === 'end-turn') ended.push(command.actor!); return work() }
  await score.play()
  expect(score.open).toBe(false)
  expect(ended.slice(0, 2).sort()).toEqual(['brana', 'pell'])
  // Then the others act, and it goes on by itself until one of ours has the turn again.
  for (let i = 0; i < 100 && (session.real.busy || session.real.state.encounter!.round === round); i++) await settled()
  expect(session.real.state.encounter!.round).toBe(round + 1)
})
test('a turn that is ended already does not end twice', async () => {
  const { session } = await table([])
  session.put({ ...session.real.state, encounter: { ...session.real.state.encounter!, goOn: true } })
  const first = acting(session)!
  await session.order({ type: 'end-turn', actor: first })
  const other = acting(session)!
  const ends: string[] = []
  session.watch = (command, work) => { if (command.type === 'end-turn') ends.push(command.actor!); return work() }
  await session.finishTurns([first])
  expect([acting(session), ends]).toEqual([other, []])
})
test('whoever did not take part keeps their turn, whoever has the turn just then', async () => {
  for (const who of ['brana', 'pell']) {
    const { session, commander, desk, score } = await table([])
    const other = who === 'brana' ? 'pell' : 'brana'
    score.endTurns = true
    score.begin()
    desk.select(who)
    commander.order({ type: 'total-defense', actor: who })
    // The other one is looked at last, and does nothing.
    desk.select(other)
    await settled()
    await score.play()
    await settled()
    expect(score.open, who).toBe(false)
    expect(acting(session), who).toBe(other)
    expect(session.real.state.encounter!.turns[other] ?? { standard: 1 }, who).toMatchObject({ standard: 1 })
    expect(session.real.state.encounter!.waiting, who).not.toContain(who)
  }
})
test('without that wish nobody ends a turn, and a score that stops ends none either', async () => {
  const calm = await table([])
  expect(calm.score.endTurns).toBe(false)
  calm.score.begin()
  calm.commander.order({ type: 'total-defense', actor: 'brana' })
  await calm.score.play()
  expect(acting(calm.session)).toBe('brana')
  // The trip fails, and the player is asked.
  const { session, commander, desk, score } = await table([2, 2])
  score.endTurns = true
  score.begin()
  commander.arm({ kind: 'trip' })
  commander.clickOn('ogre')
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  await score.play()
  expect(score.broken).not.toBeNull()
  expect(session.real.state.encounter!.order.slice(session.real.state.encounter!.current).map((e) => e.creature)).toEqual(expect.arrayContaining(['brana', 'pell']))
})
test('whoever kept their action because the enemy fell keeps the turn as well', async () => {
  const { session, desk, commander, score } = await weak([15, 6, 6])
  score.endTurns = true
  score.begin()
  commander.clickOn('ogre')
  desk.select('pell')
  commander.clickOn('ogre')
  await settled()
  await score.play()
  expect(score).toMatchObject({ open: true, writer: { who: 'pell' } })
  expect(session.real.state.encounter!.order.slice(session.real.state.encounter!.current).map((e) => e.creature)).toEqual(expect.arrayContaining(['pell']))
})

test('the blow that ends the fight is seen last, even if a longer film runs beside it', async () => {
  // Brana charges past the ogre's club and misses: her run is seen before the dice. Pell stands there already and fells it on the same beat.
  const { session, rolls, films } = await table([2, 3, 19, 19, 4, 4], 'creature.ogre', { left: 8, frail: true, brana: [1, 4], pell: [8, 4] })
  const seen: string[] = []
  const [roll, play] = [rolls.push.bind(rolls), films.push.bind(films)]
  rolls.push = (lanes) => { seen.push(...lanes.map(([one]) => `${one!.who} rolls`)); return roll(lanes) }
  films.push = (steps) => { if (steps.flat().some((c) => c.type === 'posture' && c.posture === 'dead')) seen.push('the ogre falls'); return play(steps) }
  const results = await session.perform([
    { type: 'charge', actor: 'brana', target: 'ogre' },
    { type: 'attack', actor: 'pell', target: 'ogre', weapon: Object.values(session.real.state.items).find((i) => i.base === 'item.short-sword' && 'creature' in i.where && i.where.creature === 'pell')!.id },
  ])
  expect(results.map((r) => r.problem)).toEqual([null, null])
  expect(session.real.state.encounter!.winner).toBe('heroes')
  expect(seen).toEqual(['ogre rolls', 'brana rolls', 'pell rolls', 'the ogre falls'])
  expect(films.length).toBeGreaterThan(0)
  expect(session.snapshot.log.at(-1)!.text).toMatch(/fight is over/)
})
test('whoever falls in a later deed is not rolled for afterwards, while the fight goes on', async () => {
  const { session, rolls } = await table([2, 3, 19, 19, 4, 4], 'creature.ogre', { left: 8, frail: true, brana: [1, 4], pell: [8, 4], more: [{ key: 'n', monster: 'creature.wolf', at: [12, 1] }] })
  await session.perform([
    { type: 'charge', actor: 'brana', target: 'ogre' },
    { type: 'attack', actor: 'pell', target: 'ogre', weapon: Object.values(session.real.state.items).find((i) => i.base === 'item.short-sword' && 'creature' in i.where && i.where.creature === 'pell')!.id },
  ])
  expect(session.real.state.encounter!.winner).toBe(null)
  expect(session.real.state.creatures['ogre']!.dead).toBe(true)
  // The last two fall together: she strikes at it while it still stands.
  expect(rolls.map((lanes) => lanes.map(([one]) => one!.who))).toEqual([['ogre'], ['brana', 'pell']])
})
