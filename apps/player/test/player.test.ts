import { expect, test } from 'vitest'
import { EVERY, Player, type Moment, type Saves, type Table } from '../frame/player.ts'
import { Clerk, type Around } from '../shell/clerk.ts'
import { memoryStore } from '../shell/store.ts'
import type { Ask } from '../wire.ts'

/** The real clerk of the shell, so both halves are tried together. */
function setup(version = '0.1.0', store = memoryStore()) {
  let clock = 0
  const clerk = new Clerk({ store, files: new Set(), built: version, now: () => new Date(++clock * 1000).toISOString() } as unknown as Around)
  const ask = (it: Ask) => clerk.answer(it) as Promise<any>
  const saves: Saves = { list: () => ask({ do: 'saves.list' }), read: (slot, older) => ask({ do: 'saves.read', slot, ...(older ? { older } : {}) }), write: (slot, about, text) => ask({ do: 'saves.write', slot, about, text }), drop: (slot) => ask({ do: 'saves.drop', slot }) }
  const world = { now: null as string | null, paused: false, moment: 'walk' as Moment, said: [] as string[] }
  const table: Table = {
    text: () => world.now, load: async (text) => { if (text === 'bad') { world.said.push('cannot be read'); return false } world.now = text; return true }, begin: () => { world.now = 'start' }, end: () => { world.now = null },
    pause: (on) => { world.paused = on }, place: () => 'The Landing', before: () => (world.moment === 'fight' ? `before ${world.now}` : null), moment: () => world.moment, say: (text) => { world.said.push(text) },
  }
  const player = new Player(table, saves, version, () => {})
  return { player, world, saves, store, clerk }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 5))

test('one step back at a time, and never out of the game', async () => {
  const { player, world } = setup()
  player.back()
  expect(player.pages).toEqual(['title'])
  player.newGame()
  await settled()
  expect([player.playing, player.pages, world.paused]).toEqual([true, [], false])
  player.back()
  expect([player.pages, world.paused]).toEqual([['pause'], true])
  player.open('options')
  player.back()
  expect(player.pages).toEqual(['pause'])
  player.back()
  expect([player.pages, world.paused]).toEqual([[], false])
})
test('the menu button leads straight back into the game from anywhere', async () => {
  const { player, world } = setup()
  player.newGame()
  await settled()
  player.toggle()
  player.open('options')
  player.toggle()
  expect([player.pages, world.paused]).toEqual([[], false])
})
test('leaving saves, and Continue goes on from there', async () => {
  const { player, world } = setup()
  player.newGame()
  await settled()
  world.now = 'by the river'
  await player.leave()
  expect([player.playing, player.page, world.now]).toEqual([false, 'title', null])
  expect(player.latest).toMatchObject({ kind: 'auto', place: 'The Landing' })
  await player.resume()
  expect([world.now, player.playing]).toEqual(['by the river', true])
})
test('it asks only if something would be lost', async () => {
  const { player, world } = setup()
  player.newGame()
  await settled()
  player.save('One')
  await settled()
  player.newGame()
  await settled()
  expect(player.question).toBeNull()
  world.now = 'farther'
  player.toggle()
  player.newGame()
  expect(player.question?.title).toBe('Begin a new game?')
  expect(world.now).toBe('farther')
  await player.agree(player.question!.act)
  expect(world.now).toBe('start')
})
test('a save by name closes the window and leads back into the game', async () => {
  const { player, world } = setup()
  player.newGame()
  await settled()
  const open = () => { player.toggle(); player.open('saves') }
  open()
  player.save('Door')
  await settled()
  expect([player.pages, world.paused, world.said.at(-1)]).toEqual([[], false, 'Saved as "Door".'])
  world.now = 'behind the door'
  open()
  player.save('Door')
  await settled()
  expect(player.pages).toEqual(['pause', 'saves', 'confirm'])
  await player.agree(player.question!.act)
  expect([player.pages, world.paused]).toEqual([[], false])
})
test('a save that fails leaves the window open and says so', async () => {
  const { player, world, saves } = setup()
  player.newGame()
  await settled()
  player.toggle()
  player.open('saves')
  saves.write = () => Promise.reject(new Error('No room.'))
  player.save('Door')
  await settled()
  expect([player.pages, world.paused, world.said.at(-1)]).toEqual([['pause', 'saves'], true, 'Not saved. No room.'])
})
test('a save that takes its time closes nothing that was opened meanwhile', async () => {
  const { player } = setup()
  player.newGame()
  await settled()
  player.toggle()
  player.open('saves')
  player.save('Door')
  player.back()
  player.open('options')
  await settled()
  expect(player.pages).toEqual(['pause', 'options'])
})
test('a name that exists is not overwritten without asking', async () => {
  const { player, world, saves } = setup()
  player.newGame()
  await settled()
  player.save('Door')
  await settled()
  world.now = 'behind the door'
  player.save('Door')
  expect(await saves.read(player.saves[0]!.slot)).toBe('start')
  await player.agree(player.question!.act)
  expect(player.saves).toHaveLength(1)
  expect(await saves.read(player.saves[0]!.slot)).toBe('behind the door')
})
test('saves by itself before and after a fight, now and then, and in the background', async () => {
  const { player, world, saves } = setup()
  const last = () => saves.read(player.saves.find((s) => s.slot !== 'auto-fight')!.slot)
  player.newGame()
  await settled()
  world.now = 'the first blow'
  world.moment = 'fight'
  player.tick(1)
  await settled()
  expect(await last()).toBe('the first blow')
  // And how it was before, in a place of its own that no later one takes.
  expect(await saves.read('auto-fight')).toBe('before the first blow')
  world.now = 'after the fight'
  world.moment = 'walk'
  player.tick(1)
  await settled()
  expect(await last()).toBe('after the fight')
  world.now = 'later'
  player.tick(EVERY - 1)
  await settled()
  expect(await last()).toBe('after the fight')
  player.tick(1)
  await settled()
  expect(await last()).toBe('later')
  world.now = 'hidden'
  await player.hide(true)
  expect([await last(), world.paused]).toEqual(['hidden', true])
  await player.hide(false)
  expect(world.paused).toBe(false)
})
test('the automatic save before the last one is still there, and each of them is told', async () => {
  const { player, world, saves } = setup()
  player.newGame()
  await settled()
  for (const now of ['one', 'two', 'three']) { world.now = now; await player.auto() }
  expect(await Promise.all(player.saves.map((s) => saves.read(s.slot)))).toEqual(['three', 'two'])
  expect(player.kept).toBe(3)
  // Nothing new, nothing told.
  await player.auto()
  expect(player.kept).toBe(3)
})
test('the copy from before an update stays', async () => {
  const before = setup('0.1.0')
  before.player.newGame()
  await settled()
  before.player.save('Old')
  await settled()
  const { player, world, saves } = setup('0.2.0', before.store)
  await player.refresh()
  const [{ slot }] = player.saves as unknown as [{ slot: string }]
  await player.load(slot)
  world.now = 'written by 0.2.0'
  player.save('Old')
  await player.agree(player.question!.act)
  expect(player.saves[0]).toMatchObject({ version: '0.2.0', older: '0.1.0' })
  expect(await saves.read(slot, true)).toBe('start')
  // Saving again keeps the copy from the old version, not the one from a minute ago.
  world.now = 'again'
  player.save('Old')
  await player.agree(player.question!.act)
  expect(await saves.read(slot, true)).toBe('start')
})
test('a save that cannot be read leaves everything as it was', async () => {
  const { player, world } = setup()
  player.newGame()
  await settled()
  await player.bringIn('bad')
  expect([world.now, player.playing, player.busy]).toEqual(['start', true, false])
})
