import { expect, it } from 'vitest'
import { Fresh, TOO_SOON } from '../src/game/fresh.ts'

it('a click in the moment a turn begins is not an order, later ones are', () => {
  const fresh = new Fresh()
  fresh.seen('', 0)
  expect(fresh.tooSoon(1)).toBe(false)
  fresh.seen('1/anna', 1000)
  expect(fresh.tooSoon(1100)).toBe(true)
  expect(fresh.tooSoon(1000 + TOO_SOON)).toBe(false)
})
it('an order that is carried out does not begin the turn anew, the next one\'s turn does', () => {
  const fresh = new Fresh()
  fresh.seen('1/anna', 0)
  fresh.seen(null, 2000)
  fresh.seen('1/anna', 3000)
  expect(fresh.tooSoon(3001)).toBe(false)
  fresh.seen('1/bert', 4000)
  expect(fresh.tooSoon(4001)).toBe(true)
  fresh.seen('2/bert', 9000)
  expect(fresh.tooSoon(9001)).toBe(true)
})
