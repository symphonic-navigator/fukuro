import { expect, it } from 'vitest'
import { Tempo } from '../src/tempo.ts'

const run = (tempo: Tempo, seconds: number) => { let gone = 0; for (let t = 0; t < seconds - 1e-9; t += 1 / 60) gone += tempo.step(1 / 60); return gone }

it('goes as usual as long as nobody holds it', () => {
  expect(run(new Tempo(), 1)).toBeCloseTo(1)
})
it('slows down softly, stays slow until somebody lets go, and comes back softly', () => {
  const tempo = new Tempo()
  const go = tempo.hold(0.2)
  tempo.step(1 / 60)
  expect(tempo.now).toBeGreaterThan(0.5)
  run(tempo, 0.4)
  expect(tempo.now).toBe(0.2)
  run(tempo, 60)
  expect(tempo.now).toBe(0.2)
  go()
  tempo.step(1 / 60)
  expect(tempo.now).toBeLessThan(0.6)
  run(tempo, 0.4)
  expect(tempo.now).toBe(1)
})
it('of several the slowest counts, and each lets go only of its own', () => {
  const tempo = new Tempo()
  const [one, two] = [tempo.hold(0.5), tempo.hold(0.1)]
  run(tempo, 1)
  expect(tempo.now).toBe(0.1)
  two()
  two()
  run(tempo, 1)
  expect(tempo.now).toBe(0.5)
  one()
  expect(tempo.held).toBe(false)
})
it('follows a pace that is asked for to the point, and leaves it softly', () => {
  const tempo = new Tempo()
  let pace = 0.3
  const go = tempo.hold(() => pace)
  expect(tempo.step(1)).toBeCloseTo(0.3)
  pace = 0.05
  expect(tempo.step(1)).toBeCloseTo(0.05)
  go()
  tempo.step(1 / 60)
  expect(tempo.now).toBeLessThan(0.5)
})
it('is free at once when all is skipped, and whoever lets go later changes nothing', () => {
  const tempo = new Tempo()
  const old = tempo.hold(0.1)
  run(tempo, 1)
  tempo.free()
  expect(tempo.now).toBe(1)
  const next = tempo.hold(0.5)
  old()
  run(tempo, 1)
  expect(tempo.now).toBe(0.5)
  next()
})
