// Which hint is due on the road.
import { expect, test, vi } from 'vitest'

vi.mock('../src/ui/people.tsx', () => ({ personOf: () => null }))
vi.mock('../src/studio.ts', () => ({}))
const { dueHint, momentsNow } = await import('../src/game/first-hints.ts')

const road = ({ can = true, roaming = true, read = ['walking'] }) => ({
  mode: 'play', paused: false, settings: { hints: true }, hintsRead: read, backstage: { code: { hints: [] } },
  desk: { page: null, preparing: { isThere: can }, bestiary: {} }, session: { snapshot: { state: { party: [], creatures: {} } } },
  tale: { roaming, fighting: false, signs: [], around: [] },
}) as never

test('whoever can get the party ready is told how, once', () => {
  expect(dueHint(road({}))?.id).toBe('get-ready')
  expect(dueHint(road({ read: ['walking', 'get-ready'] }))).toBeNull()
})
test('where nobody has anything to prepare, nobody hears of it', () => expect(momentsNow(road({ can: false })).has('prepare')).toBe(false))
test('it waits while the card is open or somebody talks', () => expect(momentsNow(road({ roaming: false })).has('prepare')).toBe(false))
