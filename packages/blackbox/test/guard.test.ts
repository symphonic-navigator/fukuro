import { describe, expect, it } from 'vitest'
import { PictureGuard } from '../src/index.ts'

function make() {
  const told: string[] = []
  const guard = new PictureGuard({ changed: () => told.push(guard.state), rebuild: () => told.push('rebuild'), ended: (how, times) => told.push(`${how} ${times}`) })
  /** Lets time go by in steps of a tenth of a second. */
  const wait = (seconds: number) => { for (let i = 0; i < Math.round(seconds * 10); i++) guard.tick(0.1) }
  return { guard, told, wait }
}
describe('a lost picture', () => {
  it('waits a moment, builds the picture anew, and trusts it once it has held', () => {
    const { guard, told, wait } = make()
    expect(guard.ok).toBe(true)
    guard.lost()
    expect(guard.ok).toBe(false)
    wait(0.9)
    expect(told).toEqual(['lost'])
    wait(0.2)
    expect(told).toEqual(['lost', 'building', 'rebuild'])
    guard.built()
    expect(guard.ok).toBe(true)
    expect(told).toEqual(['lost', 'building', 'rebuild', 'ok'])
    wait(3)
    expect(told.at(-1)).toBe('back 1')
  })
  it('hears of one loss once, however many pictures were lost with it', () => {
    const { guard, told } = make()
    guard.lost()
    guard.lost()
    expect(told).toEqual(['lost'])
  })
  it('gives up after three losses in a row', () => {
    const { guard, told, wait } = make()
    for (let i = 0; i < 3; i++) {
      guard.lost()
      wait(1.1)
      if (i < 2) guard.built()
    }
    expect(guard.state).toBe('broken')
    expect(told.filter((t) => t === 'rebuild')).toHaveLength(2)
    expect(told.at(-1)).toBe('broken 3')
    // Whatever comes later changes nothing any more.
    guard.lost()
    guard.built()
    wait(20)
    expect(guard.state).toBe('broken')
  })
  it('counts a new loss after a long good time from the beginning', () => {
    const { guard, wait } = make()
    for (let i = 0; i < 5; i++) {
      guard.lost()
      wait(1.1)
      guard.built()
      wait(30)
    }
    expect(guard.ok).toBe(true)
  })
  it('tries again when the picture cannot be built', () => {
    const { guard, told, wait } = make()
    guard.lost()
    wait(1.1)
    guard.failed()
    expect(guard.state).toBe('lost')
    wait(1.1)
    guard.built()
    expect(guard.ok).toBe(true)
    expect(told.filter((t) => t === 'rebuild')).toHaveLength(2)
  })
})
