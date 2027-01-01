import { expect, test } from 'vitest'
import { patiently, readBytes, readText } from '../shell/opening.ts'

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
test('tells how much of a model has come, and gives all of it', async () => {
  const heard: number[] = []
  const all = await readBytes(parts(new Uint8Array([1, 2]), new Uint8Array([3, 4, 5])), (come) => heard.push(come))
  expect([...new Uint8Array(all)]).toEqual([1, 2, 3, 4, 5])
  expect(heard).toEqual([2, 5])
})
test('a line that stumbles is tried again, but not forever, and not for what is gone', async () => {
  const waits: number[] = []
  const wait = async (seconds: number) => { waits.push(seconds) }
  let calls = 0
  const failing = (times: number) => async () => { if (++calls <= times) throw new Error('offline'); return 'here' }
  expect(await patiently(failing(2), () => false, wait)).toBe('here')
  expect(waits).toEqual([1, 2])
  calls = 0
  await expect(patiently(failing(9), () => false, wait)).rejects.toThrow('offline')
  expect(calls).toBe(3)
  calls = 0
  await expect(patiently(failing(9), () => true, wait)).rejects.toThrow('offline')
  expect(calls).toBe(1)
})
