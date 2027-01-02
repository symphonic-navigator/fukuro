import { afterEach, expect, test, vi } from 'vitest'
import { Catalog } from '../src/index.ts'
import { Photographer } from '../src/photo.ts'
import type { FigureAsset } from '../src/index.ts'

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

test('whoever waits for a face in vain can say why', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const lost = { id: 'figure.lost', name: 'Lost', group: 'figure', loading: () => Promise.reject(new Error('the line is dead')), build: () => { throw new Error('nobody may sit there instead') } } as unknown as FigureAsset
  const photographer = new Photographer(new Catalog([lost]))
  const face = { turn: 0, tilt: 0, zoom: 1, light: {}, high: 100 } as never
  expect(await photographer.take({ look: { asset: 'figure.lost' }, face }, undefined, true)).toBeNull()
  expect(photographer.trouble).toBe('files')
  expect(String(warn.mock.calls[0]![1])).toContain('the line is dead')
  warn.mockRestore()
  photographer.close()
})
