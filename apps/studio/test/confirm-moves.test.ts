// A move in a fight goes at once, unless something bad may come of it. Then it says what, and the second press goes.
import { begin, prepare, SceneSchema, type SceneCreature } from '@fukuro/crpg'
import type { Hit } from '@fukuro/render'
import { change, currentActor } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { describe, expect, test } from 'vitest'
import { Commander, type Confirms } from '../src/game/commander.ts'
import { Session } from '../src/game/session.ts'
import { settingsFrom } from '../src/settings.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
const at = (x: number, y: number, actor: string | null = null): Hit => ({ point: { x: x + 0.5, y: y + 0.5 }, square: { x, y }, actor, thing: null })
const later = () => new Promise((resolve) => setTimeout(resolve, 420))
/** Brana has the turn, and everybody is played by hand. */
async function table(creatures: Omit<SceneCreature, 'key'>[], confirms?: Confirms) {
  const scene = SceneSchema.parse({ name: 'T', size: [20, 12], creatures: creatures.map((c, i) => ({ controller: 'player', ...c, key: `k${i}` })) })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = change(begun.state, content, (w) => { w.state.encounter!.acted = Object.keys(w.state.creatures) })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== 'brana') await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  const commander = new Commander(session)
  if (confirms) commander.confirms = confirms
  const settled = async () => { for (let i = 0; i < 6; i++) { await new Promise((resolve) => setTimeout(resolve, 20)); if (session.snapshot.question) await session.reply('no') } }
  return { session, commander, settled, click: async (hit: Hit) => { commander.click(hit); await settled() }, place: () => { const { x, y } = session.snapshot.state.encounter!.positions['brana']!; return [x, y] } }
}
const brana = (x: number, y: number) => ({ hero: hero('fighter', 3), at: [x, y] as [number, number] })
const foe = (kind: string, x: number, y: number) => ({ monster: `creature.${kind}`, at: [x, y] as [number, number] })

describe('by itself', () => {
  test('a move goes at once if nothing can happen', async () => {
    const { commander, click, place } = await table([brana(1, 3), foe('orc', 12, 3)])
    await click(at(4, 3))
    expect([commander.waitsForYes, place()]).toEqual([null, [4, 3]])
  })
  test('so does a move to the side of one enemy, and a 5-foot step away from one', async () => {
    const near = await table([brana(1, 3), foe('orc', 5, 3)])
    await near.click(at(4, 3))
    expect(near.place()).toEqual([4, 3])
    const step = await table([brana(4, 3), foe('orc', 5, 3)])
    await step.click(at(3, 3))
    expect(step.place()).toEqual([3, 3])
  })
  test('it asks if somebody may strike on the way, and a double click is no yes', async () => {
    const { commander, click, place } = await table([brana(4, 3), foe('orc', 5, 3)])
    commander.click(at(1, 3))
    await click(at(1, 3))
    expect(place()).toEqual([4, 3])
    expect(commander.waitsForYes).toEqual({ danger: true, why: 'Orc may strike first', deed: 'to move', by: 'place' })
    await later()
    await click(at(1, 3))
    expect([commander.waitsForYes, place()]).toEqual([null, [1, 3]])
  })
  test('it asks if the move ends between two enemies', async () => {
    const { commander, click, place } = await table([brana(3, 3), foe('orc', 4, 2), foe('wolf', 4, 4)])
    commander.point(at(4, 3))
    expect(commander.hint()).toMatchObject({ warning: 'Wants a second press', team: expect.arrayContaining([expect.objectContaining({ kind: 'threat' })]) })
    await click(at(4, 3))
    expect(place()).toEqual([3, 3])
    expect(commander.waitsForYes).toMatchObject({ danger: true, why: expect.stringMatching(/^Flanked there by (Orc and Wolf|Wolf and Orc)$/) })
  })
  test('Enter or a button is a yes as well, wherever the pointer is', async () => {
    const { commander, settled, click, place } = await table([brana(4, 3), foe('orc', 5, 3)])
    await click(at(1, 3))
    commander.point(null)
    await later()
    commander.confirm()
    await settled()
    expect(place()).toEqual([1, 3])
  })
  test('whoever takes something else in hand, or steps back, has not said yes', async () => {
    const { commander, click, place } = await table([brana(4, 3), foe('orc', 5, 3)])
    await click(at(1, 3))
    commander.arm({ kind: 'charge' })
    expect(commander.waitsForYes).toBeNull()
    commander.arm(null)
    await click(at(1, 3))
    expect([commander.cancel(), commander.waitsForYes, place()]).toEqual([true, null, [4, 3]])
  })
  test('the first tap of a finger asks, and the second one is the yes', async () => {
    const { commander, click, place } = await table([brana(4, 3), foe('orc', 5, 3)])
    commander.point(at(1, 3))
    commander.ask(at(1, 3))
    expect(commander.waitsForYes).toMatchObject({ danger: true })
    await later()
    await click(at(1, 3))
    expect(place()).toEqual([1, 3])
    const calm = await table([brana(1, 3), foe('orc', 12, 3)])
    calm.commander.ask(at(4, 3))
    expect(calm.commander.waitsForYes).toBeNull()
  })
  test('it gives away nobody the hero cannot see', async () => {
    const { session, commander, click, place } = await table([brana(3, 3), foe('orc', 4, 2), foe('wolf', 4, 4)])
    session.put(change(session.snapshot.state, content, (w) => { w.applyFeature('wolf', 'feature.invisible', { source: 'wolf' }) }).state)
    commander.point(at(4, 3))
    expect(commander.hint()!.warning).toBeUndefined()
    await click(at(4, 3))
    expect(place()).toEqual([4, 3])
  })
  test('a charge past somebody who may strike asks too', async () => {
    const { commander, click } = await table([brana(1, 3), foe('wolf', 4, 4), foe('orc', 8, 3)])
    commander.arm({ kind: 'charge' })
    await click(at(8, 3, 'orc'))
    expect(commander.waitsForYes).toMatchObject({ why: expect.stringContaining('Wolf may strike first'), deed: 'to charge' })
  })
  test('it asks before the place where a spell is about to fall', async () => {
    const { session, commander, click, place } = await table([brana(1, 3), { hero: hero('wizard', 5), at: [1, 10], side: 'monsters' } as never, foe('orc', 15, 10)])
    const casting = { type: 'cast', actor: 'iselin', book: 'wizard', spell: 'action.fireball', level: 3, at: { x: 6, y: 4, layer: 0 } }
    session.put(change(session.snapshot.state, content, (w) => { w.state.encounter!.casting['iselin'] = casting as never }).state)
    expect(commander.work).toMatchObject([{ action: 'action.fireball' }])
    await click(at(5, 3))
    expect(place()).toEqual([1, 3])
    expect(commander.waitsForYes).toMatchObject({ danger: true, why: 'Fireball will strike there' })
  })
})
test('switched off, nobody asks, neither for strikes nor for fire, but the words beside the pointer still warn', async () => {
  const { session, commander, click, place } = await table([brana(4, 3), foe('orc', 5, 3)], 'off')
  session.put(change(session.snapshot.state, content, (w) => { w.ground.lay('ground.fire', ['1,3']) }).state)
  commander.point(at(1, 3))
  expect(commander.hint()).toMatchObject({ openings: ['orc'], warning: expect.stringMatching(/^Leads through Fire\. About \d+ fire damage to Brana$/) })
  await click(at(1, 3))
  expect([commander.waitsForYes, place()]).toEqual([null, [1, 3]])
})
test('a plain step that is safe never asks, also with "always"', async () => {
  const { click, place } = await table([brana(1, 3), foe('orc', 12, 3)], 'always')
  await click(at(4, 3))
  expect(place()).toEqual([4, 3])
})
test('it is "auto" for everybody, also for those who had the old switch', () => {
  expect(settingsFrom({}).confirms).toBe('auto')
  expect(settingsFrom({ asksToWalk: true } as never).confirms).toBe('auto')
  expect(settingsFrom({ confirms: 'never' } as never).confirms).toBe('auto')
  expect(settingsFrom({ confirms: 'off' }).confirms).toBe('off')
})
