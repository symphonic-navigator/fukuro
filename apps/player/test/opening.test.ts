import { expect, test } from 'vitest'
import { whenDrawn } from '../frame/drawn.ts'
import { readText } from '../shell/opening.ts'

const parts = (...all: Uint8Array[]) => new Response(new ReadableStream({ start(to) { for (const it of all) to.enqueue(it); to.close() } }))

test('tells how much of a file has come, and does not break a letter in two', async () => {
  const bytes = new TextEncoder().encode('Füchse')
  const heard: number[] = []
  // The cut goes through the "ü".
  expect(await readText(parts(bytes.slice(0, 2), bytes.slice(2)), (more) => heard.push(more))).toBe('Füchse')
  expect(heard).toEqual([2, 5])
})
test('a file without a body is empty', async () => {
  expect(await readText(new Response(null), () => {})).toBe('')
})

/** Runs the pictures by hand. */
function screen() {
  const waiting: (() => void)[] = []
  return { next: (then: () => void) => void waiting.push(then), async turn() { for (const then of waiting.splice(0)) then(); await Promise.resolve(); await Promise.resolve() } }
}
test('the game is on the screen once the table has drawn twice', async () => {
  const studio = { stage: null as { frames: number } | null, guard: { ok: true }, unable: false }
  const { next, turn } = screen()
  let drawn = false
  void whenDrawn(studio, next).then(() => { drawn = true })
  await turn()
  // The first picture takes the longest: everything is handed to the graphics chip.
  studio.stage = { frames: 1 }
  await turn()
  expect(drawn).toBe(false)
  studio.stage = { frames: 2 }
  await turn()
  expect(drawn).toBe(true)
})
test('without a picture nobody waits: the game says itself what is wrong', async () => {
  for (const wrong of [{ guard: { ok: false }, unable: false }, { guard: { ok: true }, unable: true }]) {
    const { next, turn } = screen()
    let drawn = false
    void whenDrawn({ stage: null, ...wrong }, next).then(() => { drawn = true })
    await turn()
    expect(drawn).toBe(true)
  }
})
