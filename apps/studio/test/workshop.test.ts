import { basis, momentsOf } from '@fukuro/movement'
import { expect, test } from 'vitest'
import { EVERY, movementFiles } from '../movements-plugin.ts'
import type { MovementFiles, Scope } from '../src/movements.ts'
import { Workshop, type Draft, type WorkshopWays } from '../src/workshop.ts'

const every = movementFiles(EVERY).every
/** A folder that lives in memory. */
function shop(files: MovementFiles = { every, game: {} }, kept: Draft | null = null) {
  const folder = { every: { ...files.every }, game: files.game && { ...files.game } } as { every: Record<string, string>; game: Record<string, string> | null }
  const seen = { draft: kept, shown: 0, stored: [] as string[] }
  const ways: WorkshopWays = {
    list: async () => structuredClone(folder),
    store: async (scope: Scope, name: string, text: string | null) => {
      const place = scope === 'every' ? folder.every : folder.game!
      if (text === null) delete place[name]
      else place[name] = text
      seen.stored.push(`${scope}/${name}${text === null ? ' gone' : ''}`)
      return `movements/${name}.yaml`
    },
    keep: (draft) => { seen.draft = draft && structuredClone(draft) }, recall: () => seen.draft, show: () => { seen.shown++ },
  }
  return { ws: new Workshop(ways), folder, seen, ways }
}

test('it opens with the movements of the engine, and nothing is to be saved', async () => {
  const { ws } = shop()
  await ws.open(null)
  expect(Object.keys(ws.all)).toContain('walk')
  expect(ws.dirty).toBe(false)
  expect(await ws.save()).toEqual({ ok: true, text: 'Nothing has changed.' })
})
test('one pull at a slider is one step back', async () => {
  const { ws } = shop()
  await ws.open(null)
  ws.pick('curtsy')
  ws.go(0.8)
  const was = ws.value('chest.lean')
  for (const value of [10, 15, 20]) ws.slide('chest.lean', value)
  ws.release()
  ws.slide('chest.lean', 30)
  ws.release()
  expect(ws.value('chest.lean')).toBeCloseTo(30)
  ws.undo()
  expect(ws.value('chest.lean')).toBeCloseTo(20)
  ws.undo()
  expect(ws.value('chest.lean')).toBeCloseTo(was)
  expect(ws.dirty).toBe(false)
  ws.redo()
  expect(ws.dirty).toBe(true)
})
test('a copy for this game follows its original, moves a tail, and only it is written', async () => {
  const { ws, folder, seen } = shop()
  await ws.open(null)
  ws.pick('walk')
  ws.duplicate({ name: 'Walk with a tail', follows: true, needs: ['tail'], scope: 'game' })
  expect([ws.id, ws.part]).toEqual(['walk-with-a-tail', 'tail'])
  ws.give('everybody', 'walk')
  expect((await ws.save()).ok).toBe(true)
  expect(seen.stored.sort()).toEqual(['game/uses', 'game/walk-with-a-tail'])
  expect(folder.game!['walk-with-a-tail']).toContain('follows: walk')
  expect(ws.dirty).toBe(false)
  expect(seen.draft).toBeNull()
  expect(seen.shown).toBe(1)
})
test('what was not saved is there again after the page was loaded anew, and saves like before', async () => {
  const one = shop()
  await one.ws.open(null)
  one.ws.pick('curtsy')
  one.ws.note('The knee looks stiff', 'me')
  one.ws.duplicate({ name: 'Deep curtsy', follows: true, needs: [], scope: 'game' })
  const two = shop(undefined, one.seen.draft)
  await two.ws.open(null)
  expect(two.ws.all['curtsy']!.notes).toHaveLength(1)
  expect(two.ws.changed('walk')).toBe(false)
  two.ws.pick('deep-curtsy')
  two.ws.give('everybody', 'idle')
  await two.ws.save()
  expect(two.seen.stored.sort()).toEqual(['every/curtsy', 'game/deep-curtsy', 'game/uses'])
})
test('if somebody changed the same file meanwhile, both are kept', async () => {
  const one = shop()
  await one.ws.open(null)
  one.ws.pick('curtsy')
  one.ws.set({ name: 'My curtsy' })
  const two = shop({ every: { ...every, curtsy: every['curtsy']!.replace(/^name: .*$/m, 'name: Their curtsy') }, game: {} }, one.seen.draft)
  await two.ws.open(null)
  expect(two.ws.all['curtsy']!.name).toBe('Their curtsy')
  expect(two.ws.all['curtsy-draft']!.name).toBe('My curtsy, not saved')
})
test('whoever used a movement that is deleted does what they did before, and its followers stand alone', async () => {
  const { ws, seen } = shop({ every, game: { mine: 'name: Mine\nfollows: walk\n', uses: 'Odo: { walk: mine }\n' } })
  await ws.open(null)
  ws.pick('mine')
  ws.remove()
  expect(ws.state.uses).toEqual({})
  expect(ws.id).toBe('walk')
  await ws.save()
  expect(seen.stored.sort()).toEqual(['game/mine gone', 'game/uses'])
})
test('a new one stands and breathes, and can be told apart', async () => {
  const { ws } = shop()
  await ws.open(null)
  ws.begin('Wave', 'game')
  expect(ws.id).toBe('wave')
  expect(basis(ws.all, 'wave')).toMatchObject({ seconds: 3, loop: true })
  expect(ws.state.scopes['wave']).toBe('game')
  expect(momentsOf(ws.all, 'wave', 'chest')).toEqual([0, 1.5, 3])
})
test('time stops at the end for a moment, or begins anew', async () => {
  const { ws } = shop()
  await ws.open(null)
  ws.pick('curtsy')
  const { seconds } = ws.basis
  ws.tick(seconds + 0.3)
  expect(ws.t).toBeGreaterThan(seconds)
  ws.tick(0.5)
  expect(ws.t).toBe(0)
  ws.speed = 0.5
  ws.tick(0.4)
  expect(ws.t).toBeCloseTo(0.2)
})
