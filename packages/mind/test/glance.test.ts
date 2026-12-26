// What somebody takes along to think is their own picture, and it can be sent to another thread.
import { expect, test } from 'vitest'
import { newMinds, thinking, type Glance } from '../src/index.ts'
import { arena, type Arena } from './help.ts'

const glanceOf = (it: Arena, who: string, minds = it.minds): Glance => thinking(it.state, it.ids[who]!, minds, it.table).next().value as Glance

test('a glance is plain data, and nothing in it speaks of somebody it does not know of', () => {
  const it = arena({ brana: { is: 'fighter:3', at: [3, 10] }, vesna: { is: 'rogue:3', at: [22, 18] }, orc: { is: 'creature.orc', at: [8, 10] } })
  // Vesna can't be seen, and has never been.
  const { state } = it
  state.instances['unseen'] = { id: 'unseen', feature: 'feature.invisible', bearer: { kind: 'creature', id: it.ids['vesna']! }, source: it.ids['vesna']!, ends: [], state: {} }
  const seen = glanceOf(it, 'orc', newMinds())
  expect(seen.foes).toEqual([it.ids['brana']])
  expect(structuredClone(seen)).toEqual(seen)
  expect(JSON.stringify(seen.state)).not.toContain(it.ids['vesna'])
  expect(JSON.stringify(seen.state)).not.toContain('Vesna')
  // Nor does it hold what the sheet of a stranger says, or how the dice will fall.
  expect(seen.state.creatures[it.ids['brana']!]).toMatchObject({ feats: [], progressions: [], resources: {} })
  expect(seen.state.dice).not.toEqual(state.dice)
})
