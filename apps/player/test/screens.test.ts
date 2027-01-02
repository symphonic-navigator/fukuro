import { Calls, defineScreen, Screens } from '@fukuro/game'
import { expect, test } from 'vitest'
import { Player, type Table } from '../frame/player.ts'
import { OwnScreens } from '../frame/screens.ts'

/** A player whose game brings these screens. */
function setup(...names: string[]) {
  let own: OwnScreens
  const world = { text: null as string | null }
  const screens = new Screens(names.map((name) => defineScreen({ name, doc: name, show: () => null, ...(name === 'title' ? { scene: 'village', still: true } : {}) })), { can: (it) => own.can(it), do: (it) => own.do(it), over: () => own.over(), picture: () => own.picture(), every: () => () => {}, changed: () => {} }, new Calls(() => {}))
  const table: Table = {
    text: () => world.text, load: async (text) => { world.text = text; return true }, end: () => { world.text = null }, pause: () => {}, place: () => 'Here', before: () => null, moment: () => 'walk', say: () => {},
    begin: async () => { await own.between('intro'); world.text = 'begun' },
  }
  const player: Player = new Player(table, { list: async () => [], read: async () => '', write: async () => {}, drop: async () => {} }, '1.0.0', () => own.follow())
  own = new OwnScreens(screens, player)
  own.follow()
  return { own, player, table, screens, now: () => screens.now?.name ?? null, press: (action: 'new-game' | 'continue' | 'quit' | 'load') => screens.powers(screens.now!).do(action) }
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 5))

test('the title of the game stands instead of ours, and an intro comes before the first scene', async () => {
  const { own, player, now, press, screens } = setup('title', 'intro')
  expect([now(), own.showing]).toEqual(['title', true])
  press('new-game')
  await settled()
  expect([now(), player.playing]).toEqual(['intro', false])
  screens.powers(screens.now!).done()
  await settled()
  expect([now(), player.playing]).toEqual([null, true])
})
test('without screens of its own everything goes on with ours', async () => {
  const { own, player } = setup()
  expect(own.showing).toBe(false)
  player.newGame()
  await settled()
  expect(player.playing).toBe(true)
  player.back()
  expect([player.page, own.showing]).toEqual(['pause', false])
})
test('its own pause menu goes away with the pause, and leads to the title', async () => {
  const { own, player, now, press } = setup('title', 'pause')
  press('new-game')
  await settled()
  player.toggle()
  expect(now()).toBe('pause')
  press('continue')
  expect([now(), player.pages]).toEqual([null, []])
  player.toggle()
  own.back()
  expect([now(), player.pages]).toEqual([null, []])
  player.toggle()
  press('quit')
  await settled()
  expect([now(), player.playing]).toEqual(['title', false])
})
test('out of the credits it goes back to the title, and the title has no way out', async () => {
  const { own, now, screens } = setup('title', 'credits')
  screens.powers(screens.now!).go('credits')
  expect(now()).toBe('credits')
  own.back()
  expect(now()).toBe('title')
  own.back()
  expect(now()).toBe('title')
})
test('credits opened from our title end there', async () => {
  const { own, now, screens } = setup('credits')
  screens.open('credits')
  own.back()
  await settled()
  expect([now(), own.showing]).toEqual([null, false])
})
test('who would rather go back than make a hero is at the title again, not in the game', async () => {
  let choose!: (go: boolean) => void
  const { player, now, press, own, table } = setup('title')
  table.begin = async () => { await own.between('intro'); own.clear(); return new Promise<boolean>((resolve) => { choose = resolve }) }
  press('new-game')
  await settled()
  // While the hero is made, the title of the game stays away.
  own.follow()
  expect([now(), player.busy, player.playing]).toEqual([null, true, false])
  choose(false)
  await settled()
  expect([now(), player.busy, player.playing]).toEqual(['title', false, false])
})
test('a title of its own can offer to install the game and to start a new version, but only when that is possible', () => {
  const { own, screens } = setup('title')
  const told: string[] = []
  const powers = () => screens.powers(screens.now!)
  expect([powers().can('install'), powers().can('update')]).toEqual([false, false])
  own.outside = { install: () => true, update: () => false, tell: (what) => told.push(what) }
  expect([powers().can('install'), powers().can('update')]).toEqual([true, false])
  powers().do('install')
  powers().do('update')
  expect(told).toEqual(['install'])
})
test('a title without an intro is gone once the game has begun', async () => {
  const { own, player, now, press } = setup('title')
  press('new-game')
  await settled()
  expect([now(), own.showing, player.playing]).toEqual([null, false, true])
})

test('a picture stands in for the scene of the title where the page has sent one, and only there', async () => {
  const { own, screens } = setup('title', 'credits')
  expect(screens.picture).toBe(null)
  own.still = 'blob:title'
  expect(screens.picture).toBe('blob:title')
  screens.powers(screens.now!).go('credits')
  expect(screens.picture).toBe(null)
})
