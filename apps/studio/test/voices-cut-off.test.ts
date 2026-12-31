// One voice at a time: whoever is cut off by another one hears of it, or their text stays on the screen for good.
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('@fukuro/assets-heroes', () => ({ fileBytes: async (name: string) => { if (name === 'broken.mp3') throw new Error('broken'); return new ArrayBuffer(8) }, bytesOf: async () => new ArrayBuffer(8), musicFile: () => null, musicNames: () => [] }))
vi.mock('virtual:music', () => ({ default: { files: {}, notes: {} } }))
vi.mock('virtual:sounds', () => ({ default: { files: {}, notes: {}, mixes: [], voices: {}, spoken: {} } }))

const sources: { onended: (() => void) | null }[] = []
class Silent {
  state = 'running'
  currentTime = 0
  destination = {}
  async resume() {}
  async decodeAudioData() { return { getChannelData: () => new Float32Array(480), sampleRate: 48000, duration: 0.01 } }
  createGain() { return { gain: { value: 1 }, connect: (to: unknown) => to } }
  createBufferSource() {
    const it = { buffer: null, onended: null as (() => void) | null, connect: (to: unknown) => to, start() {}, stop() { this.onended?.() } }
    sources.push(it)
    return it
  }
}
vi.stubGlobal('AudioContext', Silent)
const { playFile, voiceSounds } = await import('../src/sound.ts')
const soon = () => new Promise((done) => setTimeout(done, 5))
beforeEach(() => { sources.length = 0 })

test('a line hears that a shout has cut it off, once', async () => {
  const done = vi.fn()
  playFile('line.mp3', 1, done)
  await soon()
  expect(voiceSounds()).toBe(true)
  playFile('shout.mp3', 1)
  await soon()
  expect(done.mock.calls).toEqual([[true]])
  expect(voiceSounds()).toBe(true)
  sources[1]!.onended!()
  expect(voiceSounds()).toBe(false)
})
test('a line that was cut off before it could begin hears of it too', async () => {
  const done = vi.fn()
  playFile('line.mp3', 1, done)
  playFile('shout.mp3', 1)
  await soon()
  expect(done.mock.calls).toEqual([[true]])
  expect(sources).toHaveLength(1)
  sources[0]!.onended!()
})
test('a line that comes to its end was not cut off, and one that is stopped by its owner says nothing', async () => {
  const [whole, stopped] = [vi.fn(), vi.fn()]
  playFile('line.mp3', 1, whole)
  await soon()
  sources[0]!.onended!()
  expect(whole.mock.calls).toEqual([[]])
  const stop = playFile('line.mp3', 1, stopped)
  await soon()
  stop()
  expect(stopped).not.toHaveBeenCalled()
  expect(voiceSounds()).toBe(false)
})
test('a recording that cannot be read does not keep the others waiting', async () => {
  const done = vi.fn()
  playFile('broken.mp3', 1, done)
  await soon()
  expect(done).toHaveBeenCalledOnce()
  expect(voiceSounds()).toBe(false)
})
