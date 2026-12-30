// A fight with a plan, as the player meets it: reinforcements, words, goals, and a story that hears of it.
import { defineFightScript, sentenceText, groundOf, openStory, prepare, SceneSchema, type FightScript } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type Hit } from '@fukuro/render'
import { currentActor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { readSave, Session } from '../src/game/session.ts'
import { readSavedTale, Tale, type SavedTale, type TaleScreen } from '../src/story/tale.ts'

const content = loadRules()
const plain = openStory(content, { definitions: [] })
const { footprint, land } = new Catalog(BASE_ASSETS)
const yard = (more: object) => SceneSchema.parse({
  name: 'Yard', size: [24, 16], begins: 'fight',
  creatures: [{ key: 'ann', hero: hero('fighter', 5), at: [3, 8] }, { key: 'orc', monster: 'creature.orc', at: [20, 8] }, { key: 'late', monster: 'creature.orc', name: 'Late', at: [20, 12], away: true }],
  places: [{ key: 'gate', means: ['work'], at: [22.5, 12.5] }, { key: 'crate', means: ['shoot'], at: [6.5, 3.5], shown: 'never' }], ...more,
})
function open(scene: ReturnType<typeof yard>, { scripts, saved, beginning = {} }: { scripts?: FightScript[]; saved?: SavedTale; beginning?: object } = {}) {
  const prepared = prepare(scene, content, { seed: 5 })
  const states: Record<string, string>[] = []
  const screen: TaleScreen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates: (now) => { states.push({ ...now }) } }
  const session = new Session(content, screen, { scene, ids: prepared.ids, state: prepared.state, ...beginning })
  const tale: Tale = new Tale({ story: plain, scene, ids: prepared.ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5, saved, ...(scripts ? { scripts } : {}) })
  session.subscribe(() => tale.follow())
  return { tale, session, ids: prepared.ids, states }
}
/** The heroes wait, round after round. */
async function wait({ session, tale }: ReturnType<typeof open>, until: () => boolean) {
  for (let i = 0; i < 400 && !tale.outcome && !until(); i++) {
    await new Promise((done) => setTimeout(done))
    const { state, question, busy } = session.snapshot
    if (busy) continue
    if (question) await session.reply(question.options[0]!.id)
    else if (state.creatures[currentActor(state.encounter!)!]!.controller === 'player') await session.order({ type: 'end-turn', actor: currentActor(state.encounter!)! })
  }
}
const siege = () => yard({ fights: [{ key: 'siege', events: [{ key: 'wave', when: { round: 2 }, do: [{ enter: ['late'], at: 'gate' }, { say: 'The gate opens!' }, { who: 'late', say: 'Here I am.' }, { effects: [{ do: 'earn', with: { gold: 7 } }] }] }], goals: [{ when: { after: 3 }, then: 'won', text: 'Hold out for three rounds' }] }] })

it('a scene that begins with a fight and has a plan goes straight into it', async () => {
  const game = open(siege())
  await game.tale.start()
  expect(game.tale.fighting).toBe(true)
  expect(game.tale.goals).toEqual([{ text: 'Hold out for three rounds', then: 'won', left: 3 }])
  expect(game.tale.placesSeen.map((p) => p.key)).toEqual(['gate'])
})
it('those who come, their words, the goal and the story: everything reaches the player', async () => {
  const game = open(siege())
  const { tale, session, ids } = game
  const gold = () => session.real.state.containers['bag']?.money ?? 0
  await tale.start()
  const before = gold()
  await wait(game, () => session.real.state.encounter!.round >= 2)
  await wait(game, () => session.real.state.encounter!.positions[ids['late']!] !== undefined)
  expect(session.real.state.encounter!.positions[ids['late']!]).toBeDefined()
  expect(session.snapshot.log.map((l) => l.text)).toEqual(expect.arrayContaining(['The gate opens!', 'Late: “Here I am.”']))
  expect(tale.news).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'said', text: 'The gate opens!' })]))
  // Money counts in copper pieces.
  expect(tale.complaint).toBeNull()
  expect(gold() - before).toBe(700)
  await wait(game, () => false)
  expect(tale.outcome).toBe('won')
  expect(session.real.state.encounter!.round).toBe(4)
  await tale.goOn()
  expect(tale.roaming).toBe(true)
  expect((tale.game.world.game.containers['bag']?.money ?? 0) - before).toBe(700)
})
it('a saved fight remembers what has happened already', async () => {
  const game = open(siege())
  await game.tale.start()
  await wait(game, () => game.session.real.state.encounter!.positions[game.ids['late']!] !== undefined)
  const text = game.session.save(undefined, { tale: game.tale.save() })
  const read = readSave(text, content)
  if (!read.ok) throw new Error(read.problems.join())
  const again = open(read.scene as never, { saved: readSavedTale(read.tale)!, beginning: read })
  await again.tale.start()
  void again.session.start()
  await wait(again, () => false)
  expect(again.tale.outcome).toBe('won')
  expect(again.session.snapshot.log.filter((l) => l.text === 'The gate opens!')).toHaveLength(1)
})
it('a script of the game leads somebody, and one that fails says so once', async () => {
  const stay = defineFightScript({ name: 'stay', doc: 'Does nothing.', params: {}, orders: ({ me }) => ({ command: { type: 'end-turn', actor: me } }) })
  const breaks = defineFightScript({ name: 'breaks', doc: 'Fails.', params: {}, orders: () => { throw new Error('oh') } })
  const game = open(yard({ fights: [{ key: 'f', orders: [{ who: 'orc', script: 'stay' }, { who: 'orc', script: 'breaks' }], goals: [{ when: { after: 3 }, then: 'parted' }] }] }), { scripts: [stay, breaks] })
  await game.tale.start()
  const at = JSON.stringify(game.session.real.state.encounter!.positions[game.ids['orc']!])
  await wait(game, () => false)
  expect(game.tale.outcome).toBe('parted')
  expect(JSON.stringify(game.session.real.state.encounter!.positions[game.ids['orc']!])).toBe(at)
  expect(game.session.snapshot.log.filter((l) => l.text.includes('breaks'))).toHaveLength(1)
})

const pointing = (x: number, y: number, object?: number): Hit => ({ point: { x, y }, square: { x: Math.floor(x), y: Math.floor(y) }, actor: null, thing: object === undefined ? null : { kind: 'object', index: object } })
const settled = () => new Promise((done) => setTimeout(done, 20))
/** The hero's turn, with everybody led by hand. */
async function handled(more: object) {
  const game = open(yard({ creatures: [{ key: 'ann', hero: hero('fighter', 5), at: [3, 8] }, { key: 'orc', monster: 'creature.orc', at: [20, 8], controller: 'player' }], ...more }))
  await game.tale.start()
  await settled()
  const { session } = game
  if (currentActor(session.real.state.encounter!) !== game.ids['ann']) await session.order({ type: 'end-turn', actor: currentActor(session.real.state.encounter!)! })
  return { ...game, commander: new Commander(session) }
}
it('a click on a barrel strikes it, from afar after a walk; the picture shows rubble', async () => {
  const { commander, session, tale, states } = await handled({ objects: [{ kind: 'barrel', key: 'oil', name: 'Oil', at: [6.5, 8.5], breaks: { ac: 3, hp: 1, hardness: 0, action: 'action.barrel-of-fire-oil' } }] })
  const hit = pointing(6.5, 8.5)
  commander.point(hit)
  expect(commander.intent(hit)).toMatchObject({ command: { type: 'move' }, then: { type: 'smash', thing: 'oil' } })
  // AC 3 can only be missed with a 1.
  expect(commander.hint()).toMatchObject({ title: 'Break: Oil', chance: 95 })
  expect([...commander.overlays().squares!.area!].length).toBeGreaterThan(8)
  commander.click(hit)
  await settled()
  await settled()
  const { fixtures } = session.real.state.encounter!
  if (fixtures['oil']!.state === 'broken') expect(states.at(-1)).toMatchObject({ oil: 'broken' })
  expect(session.snapshot.log.some((l) => l.text.includes('the oil'))).toBe(true)
  expect(tale.fighting).toBe(true)
})
it('a click on a lever goes there and pulls it; the square beside it is still for walking', async () => {
  const { commander, session } = await handled({ objects: [{ kind: 'lever', key: 'gate-lever', name: 'Lever', asset: 'prop.lever', at: [5.5, 8.5], does: [] }] })
  expect(commander.intent(pointing(5.5, 8.5))).toMatchObject({ command: { type: 'move' } })
  const hit = pointing(5.5, 8.5, 0)
  commander.point(hit)
  expect(commander.hint()!.title).toBe('Pull: Lever')
  commander.click(hit)
  await settled()
  await settled()
  expect(session.real.state.encounter!.fixtures['gate-lever']!.state).toBe('down')
})
it('work that takes rounds is seen by everybody, with the place where it will strike', async () => {
  const { commander, session, ids } = await handled({ objects: [{ kind: 'device', key: 'engine', name: 'Engine', asset: 'prop.catapult', at: [4.5, 9.5], cost: '1-round', action: 'action.catapult-stone', target: [20.5, 8.5, 0] }] })
  commander.click(pointing(4.5, 9.5, 0))
  await settled()
  expect(session.snapshot.notice).toBeNull()
  expect(commander.work).toMatchObject([{ who: ids['ann'], thing: 'engine', left: 1, of: 1 }])
  expect(commander.work[0]!.squares).toContain('20,8')
  expect([...commander.overlays().squares!.danger!]).toContain('20,8')
})
it('without permission nobody reads thoughts; with it one reads what and whom, and silence where nobody thinks', async () => {
  const crowd = { creatures: [{ key: 'ann', hero: hero('fighter', 5), at: [3, 8] }, { key: 'orc', monster: 'creature.orc', at: [8, 8] }, { key: 'bones', monster: 'creature.skeleton', at: [9, 11] }] }
  const [dumb, reading] = [open(yard(crowd)), open(yard({ ...crowd, 'mind-reading': 1 }))]
  await dumb.tale.start()
  await reading.tale.start()
  await settled()
  expect(dumb.tale.thoughts).toEqual({})
  // They do think, whether somebody listens or not.
  expect(dumb.session.minds!.by[dumb.ids['orc']!]!.intention).not.toBeNull()
  const { thoughts } = reading.tale
  expect(thoughts[reading.ids['bones']!]).toEqual({ now: null, old: null })
  expect(sentenceText(thoughts[reading.ids['orc']!]!.now!)).toMatch(/!$/)
  expect(thoughts[reading.ids['ann']!]).toBeUndefined()
  expect(JSON.stringify(thoughts)).not.toContain('Brana')
})

describe('what waits for the last enemy to fall happens, though the fight is over with the same blow', () => {
  const plan = (when: object, more: object = {}) => yard({
    creatures: [{ key: 'ann', hero: hero('fighter', 5), at: [3, 8] }, { key: 'orc', monster: 'creature.orc', at: [20, 8] }, { key: 'other', monster: 'creature.orc', at: [20, 12] }],
    objects: [{ kind: 'door', key: 'door', name: 'Door', asset: 'door.wood', from: [12, 2], to: [12, 3] }],
    fights: [{ key: 'last', events: [{ key: 'quiet', when, do: [{ say: 'It is quiet.' }, { who: 'orc', say: 'I say nothing any more.' }, { set: 'door', to: 'open' }, { effects: [{ do: 'earn', with: { gold: 7 } }] }] }], ...more }],
  })
  const beat = async (when: object) => {
    const game = open(plan(when))
    const { tale, session, ids } = game
    await tale.start()
    await wait(game, () => session.snapshot.state.creatures[currentActor(session.snapshot.state.encounter!)!]!.controller === 'player')
    for (const key of ['orc', 'other']) while (!session.real.state.creatures[ids[key]!]!.dead) await session.order({ type: 'fall', actor: ids[key]!, feet: 200 })
    for (let i = 0; i < 200 && !tale.outcome; i++) { await new Promise((done) => setTimeout(done)); tale.follow() }
    expect(tale.outcome).toBe('won')
    await tale.goOn()
    expect(tale.complaint).toBeNull()
    return { tale, texts: session.snapshot.log.map((l) => l.text) }
  }
  it('words, things and the story: once each, and nobody speaks who has fallen', async () => {
    const { tale, texts } = await beat({ fallen: ['orc', 'other'] })
    expect(texts.filter((t) => t === 'It is quiet.')).toHaveLength(1)
    expect(texts.some((t) => t.includes('nothing any more'))).toBe(false)
    expect(tale.game.world.objects['door']).toBe('open')
    expect(tale.game.world.game.containers['bag']?.money).toBe(700)
  })
  it('nothing happens that has not come true', async () => {
    const { tale, texts } = await beat({ round: 9 })
    expect(texts).not.toContain('It is quiet.')
    expect(tale.game.world.objects['door']).toBe('closed')
  })
})
