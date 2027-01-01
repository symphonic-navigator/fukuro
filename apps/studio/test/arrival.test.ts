// The screen between two places, played by hand: what comes when, and when it goes away.
import { expect, test } from 'vitest'
import { Arrival, type Outlook } from '../src/game/arrival.ts'

/** Every picture takes `gap` milliseconds, and `then` says what has happened by then. */
function world(then: (it: ReturnType<typeof start>, turn: number) => void = () => {}) {
  const it = start()
  const seen: string[] = []
  let turn = 0
  const look: Outlook = {
    async next() { it.time += it.gap; it.frames += it.draws; then(it, ++turn) },
    now: () => it.time, frames: () => (it.table ? it.frames : null), blind: () => it.blind, figures: () => ({ all: it.all, coming: it.coming }),
    fetched: () => ({ come: it.come, size: it.size }), posing: () => it.posing,
    changed: () => { const { now } = arrival; seen.push(now === null ? 'gone' : now.over ? 'fades' : now.share === null ? 'waits' : `${Math.round(now.share * 100)}%`) },
  }
  const arrival: Arrival = new Arrival(look)
  return { it, arrival, seen, turns: () => turn }
}
const start = () => ({ time: 0, gap: 16, frames: 0, draws: 1, table: true, blind: false, all: 3, coming: 0, come: 0, size: 0, posing: false })

test('where everything is there already it goes away after a few pictures', async () => {
  const { arrival, seen, turns } = world()
  await arrival.cover('Village', 'village')
  expect(arrival.now).toEqual({ place: 'village', name: 'Village', share: null, over: false })
  expect(arrival.holds).toBe(true)
  await arrival.done()
  expect(seen).toEqual(['waits', 'fades', 'gone'])
  expect(turns() * 16).toBeLessThan(1100)
})
test('it tells how much of the figures has come, and stays until the last of them', async () => {
  const { it, arrival, seen } = world((it, turn) => {
    if (turn < 5) return
    it.come = 1000 + Math.min(400, (turn - 4) * 100)
    if (turn > 8) it.coming = 0
  })
  // A thousand bytes were there before.
  Object.assign(it, { come: 1000, size: 1400, coming: 2 })
  await arrival.cover()
  await arrival.done()
  expect(seen).toEqual(['waits', '0%', '25%', '50%', '75%', '100%', 'waits', 'fades', 'gone'])
})
test('the bar never goes back when more is asked for on the way', async () => {
  const { it, arrival, seen } = world((it, turn) => {
    if (turn === 5) it.come = 50
    if (turn === 6) it.size = 200
    if (turn === 7) it.come = 150
    if (turn === 8) it.coming = 0
  })
  Object.assign(it, { size: 100, coming: 1 })
  await arrival.cover()
  await arrival.done()
  expect(seen).toEqual(['waits', '0%', '50%', '75%', 'waits', 'fades', 'gone'])
})
test('where nobody knows how large the files are, it counts figures', async () => {
  const { it, arrival, seen } = world((it, turn) => { if (turn > 4) it.coming = Math.max(0, 6 - turn) })
  Object.assign(it, { all: 4, coming: 2 })
  await arrival.cover()
  await arrival.done()
  expect(seen).toEqual(['waits', '50%', '75%', 'waits', 'fades', 'gone'])
})
test('it stays while the pictures come slowly, but on a slow machine not forever', async () => {
  const halting = world((it, turn) => { it.gap = turn < 12 ? 300 : 16 })
  await halting.arrival.settle()
  expect(halting.turns()).toBeGreaterThanOrEqual(12)
  const slow = world()
  slow.it.gap = 400
  await slow.arrival.settle()
  expect(slow.it.time).toBeGreaterThan(2500)
  expect(slow.it.time).toBeLessThan(5000)
})
test('portraits that are still being taken hold it up, but not for long', async () => {
  const quick = world((it, turn) => { it.posing = turn < 40 })
  await quick.arrival.settle()
  expect(quick.turns()).toBeGreaterThanOrEqual(40)
  const never = world()
  never.it.posing = true
  await never.arrival.settle()
  expect(never.it.time).toBeLessThan(5000)
})
test('a page over the place opens at once, and the figures come while somebody reads it', async () => {
  const { it, arrival, turns } = world()
  Object.assign(it, { coming: 2, size: 100, posing: true })
  await arrival.cover()
  await arrival.done(true)
  expect(arrival.now).toBeNull()
  expect(turns() * 16).toBeLessThan(1100)
})
test('it waits for the table, and for two pictures of it', async () => {
  const { it, arrival, turns } = world((it, turn) => { it.table = turn > 10; it.draws = turn > 20 ? 1 : 0 })
  it.table = false
  await arrival.settle()
  expect(turns()).toBeGreaterThanOrEqual(22)
})
test('a dead line does not hold the player forever, a slow one may take its time', async () => {
  const dead = world()
  Object.assign(dead.it, { gap: 100, size: 100, coming: 1 })
  expect(await dead.arrival.settle()).toBe(false)
  expect(dead.it.time).toBeLessThan(21_000)
  const slow = world((it, turn) => { it.come = turn; if (turn === 600) it.coming = 0 })
  Object.assign(slow.it, { gap: 100, size: 600, coming: 1 })
  expect(await slow.arrival.settle()).toBe(true)
  expect(slow.it.time).toBeGreaterThan(60_000)
})
test('without a picture nobody waits: the game says itself what is wrong', async () => {
  const { it, arrival, turns } = world()
  Object.assign(it, { blind: true, table: false, coming: 3 })
  expect(await arrival.settle()).toBe(true)
  expect(turns()).toBe(1)
})
test('whoever covers anew while one waits keeps the screen', async () => {
  const { it, arrival } = world((it, turn) => { if (turn > 30) it.coming = 0 })
  it.coming = 1
  await arrival.cover('Village')
  const first = arrival.done()
  await arrival.cover('Forest')
  await first
  expect(arrival.now).toMatchObject({ name: 'Forest', over: false })
  await arrival.done()
  expect(arrival.now).toBeNull()
})
