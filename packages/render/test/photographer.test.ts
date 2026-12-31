import { afterEach, expect, test, vi } from 'vitest'
import { Catalog } from '../src/index.ts'
import { Photographer } from '../src/photo.ts'

afterEach(() => { vi.useRealTimers() })

test('the camera is not put away while the next picture is being taken', async () => {
  vi.useFakeTimers()
  let ready = () => {}
  const photographer = new Photographer(new Catalog(), () => new Promise((resolve) => { ready = resolve }))
  const close = vi.spyOn(photographer, 'close')
  const nothing = { asset: 'prop.nobody-made-this' }
  await photographer.take(nothing, undefined, true)
  await vi.advanceTimersByTimeAsync(7000)
  // This one takes longer than what is left of the rest.
  const slow = photographer.take(nothing)
  await vi.advanceTimersByTimeAsync(20000)
  expect(close).not.toHaveBeenCalled()
  ready()
  await slow
  await vi.advanceTimersByTimeAsync(7000)
  expect(close).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(2000)
  expect(close).toHaveBeenCalledOnce()
})
