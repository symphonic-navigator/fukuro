// Time stands still while the player reads a page or holds a wheel open: nobody finds the party meanwhile, and no enemy acts.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { begin, groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { readsNow } from '../src/game/book.ts'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { Tale } from '../src/story/tale.ts'

const content = rulesContent(loadDefinitions())
const { footprint, land } = new Catalog(BASE_ASSETS)
const silent = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {} }
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }

/** A hero on a meadow, and an orc whose round leads straight to them. */
function road() {
  const scene = SceneSchema.parse({
    name: 'Meadow', size: [60, 20], creatures: [{ key: 'mira', hero: hero('fighter', 3, 'Mira'), at: [4, 10] }, { key: 'orc', monster: 'creature.orc', at: [50, 10] }],
    patrols: [{ key: 'round', who: ['orc'], points: [{ at: [50, 10] }, { at: [6, 10] }] }],
  })
  const { ids, state } = prepare(scene, content, { seed: 5 })
  const session = new Session(content, silent, { scene: { ...scene, creatures: [] }, ids, state })
  const desk = new Desk(new Commander(session))
  const poses: { id: string; pace: number; at?: unknown }[][] = []
  const studio = { tale: null as Tale | null, desk, session, making: null, choosingNow: null }
  const tale = new Tale({
    story: openStory(content, { definitions: [] }), scene, ids, ground: groundOf(scene, footprint, land), content, session, leader: () => ids['mira']!, changed() {},
    screen: { ...silent, pose: (all: never) => { poses.push(all) }, setStates() {} } as never, holds: () => readsNow(studio) !== null,
  })
  studio.tale = tale
  desk.road = tale
  session.subscribe(() => { tale.follow(); desk.follow() })
  const pass = async (seconds: number) => { for (let i = 0; i < seconds * 10 && !tale.fighting; i++) { tale.tick(0.1); await settle() } }
  return { tale, desk, session, studio, poses, ids, pass, orc: () => tale.places[ids['orc']!]!.x }
}
test('a patrol does not walk into somebody who chooses a level, and what they chose is still there', async () => {
  const { tale, desk, pass, orc, ids, poses } = road()
  await tale.start()
  await pass(2)
  const before = orc()
  expect(before).toBeLessThan(50)
  desk.open('level')
  desk.plan(ids['mira']!, { into: 'class.fighter' })
  await pass(60)
  expect([tale.fighting, orc()]).toEqual([false, before])
  // Nobody treads on the spot.
  expect(poses.at(-1)!.every((it) => it.pace === 0)).toBe(true)
  desk.close()
  await pass(60)
  expect(tale.fighting).toBe(true)
  expect(desk.plans.get(ids['mira']!)).toEqual({ into: 'class.fighter' })
})
test('every page and every wheel stops the time, and nothing that hides them does', async () => {
  const { tale, desk, studio } = road()
  await tale.start()
  expect(readsNow(studio)).toBeNull()
  for (const page of ['hero', 'level', 'portrait', 'reactions', 'gear', 'potions', 'skills', 'feats', 'spells', 'formation', 'preparations', 'bestiary', 'library', 'grounds', 'companions']) {
    desk.open(page)
    expect(readsNow(studio)).toBe(`page: ${page}`)
  }
  desk.close()
  tale.showJournal(true)
  expect(readsNow(studio)).toBe('page: journal')
  tale.showJournal(false)
  tale.showMap(true)
  expect(readsNow(studio)).toBe('page: map')
  tale.showMap(false)
  for (const kind of ['party', 'orders', 'formation', 'menu', 'sets'] as const) {
    desk.setWheel({ kind, picked: null })
    expect(readsNow(studio)).toBe(`wheel: ${kind}`)
  }
  desk.setWheel(null)
  // The end of a fight hides the page and goes on by itself. Waiting for the page would be waiting forever.
  desk.open('gear')
  tale.outcome = 'won'
  expect(readsNow(studio)).toBeNull()
})
test('in a fight no enemy begins anything while the player reads, and afterwards it goes on', async () => {
  const scene = SceneSchema.parse({ name: 'Test', size: [14, 12], creatures: [{ key: 'a', hero: hero('fighter', 5), at: [2, 4] }, { key: 'c', monster: 'creature.orc', at: [10, 4] }] })
  const prepared = prepare(scene, content, { seed: 4 })
  const begun = begin(scene, prepared, content, footprint)
  if (!begun.ok) throw new Error(begun.reason)
  const session = new Session(content, silent, { scene, ids: prepared.ids, state: begun.state })
  let reads = false
  session.holds = () => reads
  await session.start()
  const turn = () => session.real.state.encounter!
  // To the turn of the hero, whoever begins.
  const mine = prepared.ids['a']!
  reads = true
  const { round } = turn()
  await session.order({ type: 'end-turn', actor: mine })
  await settle()
  const held = session.real.state
  const orc = held.encounter!.positions[prepared.ids['c']!]
  expect(session.real.busy).toBe(false)
  await settle()
  expect(session.real.state).toBe(held)
  reads = false
  session.goOn()
  await expect.poll(() => turn().round > round || turn().positions[prepared.ids['c']!] !== orc).toBe(true)
})
