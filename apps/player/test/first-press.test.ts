import { expect, test } from 'vitest'
import { FirstPress } from '../frame/first-press.ts'

/** A browser that allows sound once `allowed` is set. */
function setup(allowed: boolean) {
  const world = { allowed, asked: 0, changes: 0, said: [] as string[] }
  const first = new FirstPress(async () => { world.asked++; return world.allowed }, () => { world.changes++ }, (text) => { world.said.push(text) })
  return { world, first }
}

test('where sound is allowed the title waits for nobody', async () => {
  const { first } = setup(true)
  await first.begin(true)
  expect(first.waits).toBe(false)
})
test('whoever has turned the sound off need not press anything', async () => {
  const { world, first } = setup(false)
  await first.begin(false)
  expect([first.waits, world.asked]).toEqual([false, 0])
})
test('the first press lets the sound begin, and the next ones are for the title', async () => {
  const { world, first } = setup(false)
  await first.begin(true)
  expect(first.waits).toBe(true)
  world.allowed = true
  await first.press()
  await first.press()
  expect([first.waits, world.changes, world.asked, world.said]).toEqual([false, 1, 2, []])
})
test('a press that the browser does not count leads on all the same, and says what is missing', async () => {
  const { world, first } = setup(false)
  await first.begin(true)
  await first.press()
  expect(first.waits).toBe(false)
  expect(world.said).toEqual(['Your browser wants a click or a key before it plays any sound.'])
})
