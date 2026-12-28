// The page of gear: what it is given and what its orders do. It knows no more than a page of a game.
import { prepare, SceneSchema } from '@fukuro/crpg'
import { addItem, change, execute, placeFor, type AnyCommand } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { Desk } from '../src/game/desk.ts'
import { Session } from '../src/game/session.ts'
import { gearOf, triedOn } from '../src/gui/gear.ts'
import type { Studio } from '../src/studio.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
/** A fighter on the road with these things in the bag. */
function packed(...things: string[]) {
  const scene = SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'fighter', hero: hero('fighter', 3), at: [1, 1] }] })
  const { state, ids } = prepare(scene, content, { seed: 1 })
  const who = ids['fighter']!
  const session = new Session(content, quiet, { scene, ids, state: change(state, content, (w) => { for (const item of things) addItem(w, { item }, placeFor(w, who)) }).state })
  const desk = new Desk(new Commander(session))
  desk.select(who)
  const dress = (command: AnyCommand) => { const done = execute(session.snapshot.state, command, content); if (done.status === 'done') session.put(done.state); return done.status === 'rejected' ? done.reason : null }
  const studio = { desk, session, commander: desk.commander, dress, pad: { active: false } } as unknown as Studio
  const page = () => gearOf(studio)
  const find = (name: string) => page().data.bag.find((it) => it.name === name)!
  const at = (place: string) => page().data.places.find((it) => it.id === place)!
  return { studio, desk, page, find, at, who }
}

test('everything on the page is plain data, in the order the game gives its places', () => {
  const { page, find, desk } = packed('item.cloak-of-resistance')
  desk.mark(find('Cloak of Resistance').id)
  const { data } = page()
  expect(JSON.parse(JSON.stringify(data))).toEqual(data)
  expect(data.places.map((it) => it.id)).toEqual([...content.slots].sort((a, b) => a.order - b.order).map((it) => it.id.replace('slot.', '')))
  expect(data.about!.name).toBe('Cloak of Resistance')
})
test('what is looked at is tried on, and the numbers move before anything is done', () => {
  const { page, find, at, desk, studio } = packed('item.cloak-of-resistance')
  const cloak = find('Cloak of Resistance')
  desk.mark(cloak.id)
  // A cloak of resistance +1 adds 1 to every save.
  expect(page().data.numbers.filter((it) => it.change === 'up').map((it) => it.id)).toEqual(['save.fort', 'save.ref', 'save.will'])
  expect(triedOn(studio).trying).toBe('Cloak of Resistance')
  expect(at('cloak').thing).toBeNull()
  page().orders.act('use')
  expect([at('cloak').thing!.name, at('cloak').thing!.kind, page().data.numbers.some((it) => it.change)]).toEqual(['Cloak of Resistance', cloak.kind, false])
  // The same press takes it off.
  page().orders.press(cloak.id, 'button')
  expect([at('cloak').thing, find('Cloak of Resistance').id]).toEqual([null, cloak.id])
})
test('an empty place says what would fit, and an unknown order does nothing', () => {
  const { page, find, desk } = packed('item.cloak-of-resistance')
  desk.choose('slot:cloak')
  expect(page().data.empty).toMatchObject({ fits: ['Cloak of Resistance'], takes: [find('Cloak of Resistance').id] })
  page().orders.act('nonsense')
  page().orders.press('nobody', 'button')
  expect(page().data.bag.map((it) => it.name)).toContain('Cloak of Resistance')
})
test('only one kind shows if the player wants that, and the rest is still there', () => {
  const { page } = packed('item.cloak-of-resistance', 'item.longsword')
  page().orders.sift('weapons')
  const { bag, sifting } = page().data
  expect(sifting.kind).toBe('weapons')
  expect(bag.filter((it) => !it.out).every((it) => it.kind === 'weapons')).toBe(true)
  expect(bag.some((it) => it.out)).toBe(true)
})
