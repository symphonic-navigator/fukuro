import { begin, prepare, SceneSchema, type Scene } from '@fukuro/crpg'
import { Catalog, type ActorView, type Cue } from '@fukuro/render'
import { currentActor, look, optionsFor, whyNot, type AnyCommand } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { HERO_ASSETS } from '@fukuro/assets-heroes'
import { expect, test } from 'vitest'
import { readSave, Session, type Screen } from '../src/game/session.ts'
import { lookOf } from '../src/game/looks.ts'

const content = loadRules()
const { footprint } = new Catalog(BASE_ASSETS)
class Quiet implements Screen {
  actors: ActorView[] = []
  cues: Cue[] = []
  setActors(views: ActorView[]): void { this.actors = views }
  async play(steps: Cue[][]): Promise<void> { this.cues.push(...steps.flat()) }
  skip(): void {}
}
const scene = (more: Partial<Scene> = {}): Scene => SceneSchema.parse({
  name: 'Test', size: [14, 12],
  creatures: [
    { key: 'a', hero: hero('fighter', 3), at: [2, 4], controller: 'ai' }, { key: 'b', hero: hero('wizard', 3), at: [1, 6], controller: 'ai' },
    { key: 'c', monster: 'creature.ogre', at: [9, 4] }, { key: 'd', monster: 'creature.goblin', at: [9, 8] },
  ], ...more,
})
const open = (s: Scene, seed = 4) => {
  const prepared = prepare(s, content, { seed })
  const begun = begin(s, prepared, content, footprint)
  if (!begun.ok) throw new Error(begun.reason)
  const screen = new Quiet()
  return { screen, session: new Session(content, screen, { scene: s, ids: prepared.ids, state: begun.state, events: begun.events }) }
}

test('two sides played by the AI fight to the end, on the screen and in the log', async () => {
  for (const seed of [1, 2, 3]) {
    const { screen, session } = open(scene(), seed)
    await session.start()
    const { state, log, busy } = session.snapshot
    expect(state.encounter!.winner).not.toBeNull()
    expect(busy).toBe(false)
    expect(log.at(-1)!.text).toContain('The fight is over')
    expect(new Set(log.map((l) => l.seq)).size).toBe(log.length)
    for (const cue of screen.cues) if ('who' in cue) expect(state.creatures[cue.who] ?? 'gone', JSON.stringify(cue)).toBeDefined()
    const dead = Object.values(state.creatures).filter((c) => c.dead).map((c) => c.id)
    for (const id of dead) expect(screen.actors.find((a) => a.id === id)?.posture).toBe('dead')
  }
})
test('the last moving cue of a creature ends where the rules say it stands', async () => {
  const { screen, session } = open(scene(), 9)
  await session.start()
  const last = new Map(screen.cues.flatMap((c) => (c.type === 'move' ? [[c.who, c.to] as const] : [])))
  const { positions } = session.snapshot.state.encounter!
  for (const [id, to] of last) expect(to).toEqual({ x: positions[id]!.x, y: positions[id]!.y })
})

test('the stage hears who is one of the party', async () => {
  const { screen, session } = open(scene())
  await session.start()
  const { party } = session.snapshot.state
  expect(screen.actors.filter((it) => it.ours).map((it) => it.id).sort()).toEqual(party.map((it) => it.creature).sort())
  expect(screen.actors.filter((it) => !it.ours)).toHaveLength(2)
})

/** A hero walks past an enemy played by hand, so a question comes up. */
const provoking = async () => {
  const s = scene({ creatures: [
    { key: 'a', hero: hero('fighter', 3), at: [4, 4], controller: 'player' },
    { key: 'c', monster: 'creature.ogre', at: [6, 4], controller: 'player' },
  ] })
  for (let seed = 1; seed < 60; seed++) {
    const { session, screen } = open(s, seed)
    await session.start()
    // Both have to have acted, or the ogre is flat-footed and may not strike.
    if (currentActor(session.snapshot.state.encounter!) !== 'ogre') continue
    await session.order({ type: 'end-turn', actor: 'ogre' })
    const { state } = session.snapshot
    const move = look(state, content, (w) => optionsFor(w, 'brana').moves.find((m) => m.provokes))!
    await session.order({ type: 'move', actor: 'brana', path: move.path })
    if (session.snapshot.question) return { session, screen, s }
  }
  throw new Error('no question came up')
}
test('a question stops the fight, survives saving, and the answer is told only once', async () => {
  const { session, screen } = await provoking()
  const { question, log } = session.snapshot
  expect(question).toMatchObject({ kind: 'reaction', decider: 'ogre', offers: [{ who: 'ogre', reaction: 'reaction.opportunity' }] })
  const strike = question!.offers![0]!.id
  const refused = session.snapshot.state
  await session.order({ type: 'end-turn', actor: 'brana' } as AnyCommand)
  expect(session.snapshot.state).toBe(refused)

  const saved = readSave(session.save(), content)
  if (!saved.ok) throw new Error(saved.problems.join())
  const again = new Session(content, new Quiet(), saved)
  await again.start()
  expect(again.snapshot.question).toEqual(question)

  const played = screen.cues.length
  await session.reply(strike)
  await again.reply(strike)
  expect(again.snapshot.state).toEqual(session.snapshot.state)
  const texts = session.snapshot.log.slice(log.length).map((l) => l.text)
  expect(texts.filter((t) => t.includes('takes the opening'))).toHaveLength(1)
  expect(screen.cues.slice(played).filter((c) => c.type === 'strike')).toHaveLength(1)
  expect(again.snapshot.log.map((l) => l.text)).toEqual(session.snapshot.log.map((l) => l.text))
})
test('"never" holds from then on, and can be taken back', async () => {
  const { session } = await provoking()
  // While the question is open: it counts from the next time on, and this one can still be answered.
  session.setReaction('ogre', 'reaction.opportunity', { mode: 'never' })
  expect(session.snapshot.question!.offers).toHaveLength(1)
  await session.reply(session.snapshot.question!.options[0]!.id)
  expect(session.snapshot.log.filter((l) => l.text.includes('takes the opening'))).toHaveLength(1)
  expect(session.snapshot.state.creatures['ogre']!.reactions).toEqual({ 'reaction.opportunity': { mode: 'never' } })
  session.setReaction('ogre', 'reaction.opportunity', null)
  expect(session.snapshot.state.creatures['ogre']!.reactions).toEqual({})
})
test('handing a creature to the AI in its turn lets it act at once', async () => {
  const { session } = await provoking()
  await session.reply('no')
  const actor = currentActor(session.snapshot.state.encounter!)!
  for (const id of ['brana', 'ogre']) session.setController(id, 'ai')
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(session.snapshot.state.encounter!.winner).not.toBeNull()
  expect(actor).toBeTruthy()
})
test('an impossible order changes nothing and says why', async () => {
  const { session } = open(scene({ creatures: scene().creatures.map((c) => ({ ...c, controller: 'player' as const })) }))
  await session.start()
  const { state } = session.snapshot
  const actor = currentActor(state.encounter!)!
  const wrong: AnyCommand = { type: 'stand-up', actor }
  expect(whyNot(state, wrong, content)).not.toBeNull()
  await session.order(wrong)
  expect(session.snapshot.state).toBe(state)
  expect(session.snapshot.notice).toContain('Not possible')
})
test('files that are no saves are refused politely', () => {
  for (const text of ['', '{}', 'null', '{"format":"fukuro-studio-save"}']) expect(readSave(text, content).ok).toBe(false)
})
test('every monster has a figure, and what it wears shows', () => {
  const catalog = new Catalog(BASE_ASSETS, HERO_ASSETS)
  const s = scene({ creatures: [
    ...content.ofKind('creature').map((c, i) => ({ key: `m${i}`, monster: c.id, at: [0, 0] as [number, number] })),
    { key: 'x', monster: 'creature.ogre', at: [0, 0], name: 'Armored', equipment: [{ item: 'item.full-plate' }, { item: 'item.longsword', properties: ['feature.flaming'] }, { item: 'item.heavy-shield' }] },
  ] })
  const { state, ids } = prepare(s, content)
  look(state, content, (w) => {
    for (const id of Object.values(ids)) expect(catalog.get(lookOf(w, id).asset, 'figure'), id).toBeDefined()
    expect(lookOf(w, ids['x']!)).toMatchObject({ armor: 'heavy', weapon: 'sword', weaponGlow: '#ff8a3a', shield: 'heater', hat: 'helmet' })
  })
})
test('a walk over many squares is one cue, so that the figure can round its corners', async () => {
  const { session, screen } = open(scene({ creatures: [
    { key: 'a', hero: hero('fighter', 3), at: [1, 1], controller: 'player' }, { key: 'c', monster: 'creature.ogre', at: [9, 6], controller: 'player' },
  ] }), 3)
  await session.start()
  if (currentActor(session.snapshot.state.encounter!) === 'ogre') await session.order({ type: 'end-turn', actor: 'ogre' })
  const move = look(session.snapshot.state, content, (w) => optionsFor(w, 'brana').moves.find((m) => m.path.length === 3))!
  screen.cues.length = 0
  await session.order({ type: 'move', actor: 'brana', path: move.path })
  const at = move.path.map(({ x, y }) => ({ x, y }))
  expect(screen.cues.filter((c) => c.type === 'move')).toMatchObject([{ who: 'brana', to: at[2], through: at.slice(0, 2) }])
})
test('the log keeps quiet until the die lies, and says the same in the end', async () => {
  const s = scene()
  const plain = open(s, 8)
  await plain.session.start()
  const { session, screen } = open(s, 8)
  let rolls = 0
  Object.assign(screen, { async roll(throws: { natural: number; bonus: number }[]) {
    rolls += throws.length
    const { natural } = throws[0]!
    // Whatever stands in the log now is older than this throw.
    before.push([session.snapshot.log.length, natural])
    await Promise.resolve()
  } })
  const before: [number, number][] = []
  await session.start()
  expect(rolls).toBeGreaterThan(5)
  const { log } = session.snapshot
  for (const [length, natural] of before) expect(log[length]!.text).toMatch(new RegExp(`\\b${natural}\\b`))
  expect(log.map((l) => l.text)).toEqual(plain.session.snapshot.log.map((l) => l.text))
})
test('skipping ends all dice and films of one action, and nothing is lost', async () => {
  const s = scene()
  const plain = open(s, 6)
  await plain.session.start()
  const { session, screen } = open(s, 6)
  const rolled: number[] = []
  Object.assign(screen, { async roll() {
    rolled.push(session.snapshot.log.length)
    session.skip()
  } })
  screen.cues = []
  await session.start()
  expect(rolled.length).toBeGreaterThan(0)
  expect(session.snapshot.log.map((l) => l.text)).toEqual(plain.session.snapshot.log.map((l) => l.text))
  expect(screen.actors).toEqual(plain.screen.actors)
  expect(screen.cues.some((c) => c.type === 'strike')).toBe(false)
})
test('those whom nobody leads have a plan before they act, and a saved fight keeps it', async () => {
  const s = scene({ creatures: [{ key: 'a', hero: hero('fighter', 3), at: [2, 4] }, { key: 'c', monster: 'creature.ogre', at: [9, 4] }] as Scene['creatures'] })
  const { session } = open(s, 4)
  await session.start()
  const ogre = session.ids['c']!
  if (session.snapshot.question) await session.reply('no')
  expect(session.minds!.by[ogre]!.intention).toMatchObject({ what: { key: expect.any(String) } })
  const saved = readSave(session.save(), content)
  if (!saved.ok) throw new Error('unreadable')
  expect(saved.minds).toEqual(session.minds)
  expect(new Session(content, new Quiet(), saved).minds).toEqual(session.minds)
  // A save from before there were minds.
  const old = JSON.parse(session.save()) as Record<string, unknown>
  delete old['minds']
  expect(readSave(JSON.stringify(old), content)).toMatchObject({ ok: true, minds: null })
})
test('a coward without a way out begs, and the player decides', async () => {
  const s = scene({ size: [6, 6], creatures: [{ key: 'a', hero: hero('fighter', 5), at: [1, 1] }, { key: 'c', monster: 'creature.orc', at: [0, 0], traits: ['trait.coward'], values: { courage: 0 } }, { key: 'd', monster: 'creature.orc', at: [3, 3], traits: ['trait.coward'], values: { courage: 0 } }] as Scene['creatures'] })
  const { session } = open(s, 4)
  await session.start()
  const hero1 = session.ids['a']!
  let asked = 0
  for (let i = 0; i < 40 && session.real.state.encounter!.winner === null; i++) {
    const { question, state } = session.real
    if (question?.kind === 'mercy') { asked++; expect(question.options.map((o) => o.id)).toEqual(['spare', 'refuse']); await session.reply('spare') }
    else if (question) await session.reply(question.options.at(-1)!.id)
    else {
      const target = Object.keys(state.encounter!.positions).find((id) => id !== hero1)!
      await session.order({ type: 'attack', actor: hero1, target, weapon: Object.values(state.items).find((it) => it.where.at === 'worn' && it.where.creature === hero1 && it.where.slot === 'main-hand')!.id })
      if (session.real.state === state) await session.order({ type: 'end-turn', actor: hero1 })
    }
  }
  expect(asked).toBeGreaterThan(0)
  expect(session.real.state.encounter!.winner).toBe('heroes')
  expect(session.real.log.map((l) => l.text).join('\n')).toMatch(/begs for mercy, and is spared/)
})

test('whoever tries out a fight says what the next roll of the party shows', async () => {
  const screen = new Quiet()
  const thrown: { who: string; natural: number }[] = []
  Object.assign(screen, { roll: async (...lanes: { who: string; natural: number }[][]) => { thrown.push(...lanes.flat()) } })
  const s = scene({ creatures: [{ key: 'a', hero: hero('fighter', 3), at: [7, 4] }, { key: 'c', monster: 'creature.goblin', at: [8, 4] }].map((c) => ({ ...c, controller: 'player' })) } as never)
  const prepared = prepare(s, content, { seed: 4 })
  const begun = begin(s, prepared, content, footprint)
  if (!begun.ok) throw new Error(begun.reason)
  const session = new Session(content, screen, { scene: s, ids: prepared.ids, state: begun.state })
  await session.start()
  const acting = () => currentActor(session.snapshot.state.encounter!)!
  const { a, c } = prepared.ids as { a: string; c: string }
  while (acting() !== a) await session.order({ type: 'end-turn', actor: acting() })
  expect(session.arrange(1)).toBeNull()
  await session.order({ type: 'attack', actor: a, target: c })
  expect([session.snapshot.notice, thrown.find((t) => t.who === a)?.natural, session.snapshot.state.arranged]).toEqual([null, 1, undefined])
})

/** A wall with a way around its lower end. Pell stands before an orc on the right of it. */
const divided = async (mira: [number, number], runs = true) => {
  const { session } = open(scene({
    size: [60, 20], walls: [{ asset: 'wall.brick', from: [30.5, 0], to: [30.5, 18], thickness: 1 }] as Scene['walls'],
    creatures: SceneSchema.parse({ name: 'x', size: [60, 20], creatures: [{ key: 'mira', name: 'Mira', hero: hero('fighter', 3), at: mira }, { key: 'pell', name: 'Pell', hero: hero('rogue', 3), at: [38, 2] }, { key: 'orc', monster: 'creature.orc', at: [40, 2] }] }).creatures,
  }))
  session.around = () => []
  session.runs = runs
  const of = (key: string) => session.ids[key]!
  const before = session.snapshot.state.encounter!.positions[of('mira')]
  void session.start()
  for (let i = 0; i < 2000 && session.snapshot.state.encounter!.round < 2 && session.snapshot.state.encounter!.winner === null; i++) {
    const { state, busy, question } = session.snapshot
    const actor = currentActor(state.encounter!)
    if (!busy && !question && actor === of('mira')) await new Promise((next) => setTimeout(next, 5))
    const now = session.snapshot
    if (!now.busy && now.question) await session.reply(now.question.options[0]!.id)
    else if (!now.busy && currentActor(now.state.encounter!) === actor && actor !== of('orc')) await session.order({ type: 'end-turn', actor: actor! })
    else await new Promise((next) => setTimeout(next, 1))
  }
  return { moved: JSON.stringify(session.snapshot.state.encounter!.positions[of('mira')]) !== JSON.stringify(before), said: session.snapshot.log.some((l) => l.text === 'Mira is cut off from the fight, and runs there.') }
}
test('a hero who is far from the fight runs there and says why, unless the player leads them', async () => {
  expect(await divided([16, 2])).toEqual({ moved: true, said: true })
  expect(await divided([16, 2], false)).toEqual({ moved: false, said: false })
})
test('a hero the player has led in this fight never runs by themselves again, not even after loading', async () => {
  const cutOff = scene({
    size: [60, 20], walls: [{ asset: 'wall.brick', from: [30.5, 0], to: [30.5, 18], thickness: 1 }] as Scene['walls'],
    creatures: SceneSchema.parse({ name: 'x', size: [60, 20], creatures: [{ key: 'mira', hero: hero('fighter', 3), at: [16, 2] }, { key: 'pell', hero: hero('rogue', 3), at: [38, 2] }, { key: 'orc', monster: 'creature.orc', at: [40, 2] }] }).creatures,
  })
  const { session } = open(cutOff)
  const mira = session.ids.mira!
  session.around = () => []
  session.runs = false
  await session.start()
  const acting = () => currentActor(session.snapshot.state.encounter!)!
  for (let i = 0; i < 20 && acting() !== mira; i++) {
    if (session.snapshot.question) await session.reply(session.snapshot.question.options[0]!.id)
    else await session.order({ type: 'end-turn', actor: acting() })
  }
  expect(acting()).toBe(mira)
  session.runs = true
  expect(session.runsThere(session.real.state, mira)).toBe(true)
  const { x, y, layer } = session.real.state.encounter!.positions[mira]!
  await session.order({ type: 'move', actor: mira, path: [{ x: x - 1, y, layer }] })
  expect(session.runsThere(session.real.state, mira)).toBe(false)
  const saved = readSave(session.save(), content)
  if (!saved.ok) throw new Error(saved.problems.join())
  const again = new Session(content, new Quiet(), saved)
  again.around = () => []
  expect(again.runsThere(again.real.state, mira)).toBe(false)
  // "Let them run" means everybody.
  again.hold(true)
  again.setRuns(true)
  expect(again.runsThere(again.real.state, mira)).toBe(true)
})
