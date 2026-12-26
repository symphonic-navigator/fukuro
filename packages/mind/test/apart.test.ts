// The minds in a worker answer exactly like those here, and get to see nothing that isn't theirs.
import { rulesContent, type RawDefinition } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { MessageChannel } from 'node:worker_threads'
import { afterEach, expect, test } from 'vitest'
import { brainApart, brainHere, newMinds, ponder, serve, thinking, type Glance, type Line } from '../src/index.ts'
import { arena, content, type Arena } from './help.ts'

const definitions = loadDefinitions()
const open: (() => void)[] = []
afterEach(() => { for (const close of open.splice(0)) close() })
/** Two ends of a real line: everything that goes over it is copied, as between threads. */
function worker(): Line {
  const { port1, port2 } = new MessageChannel()
  open.push(() => port1.close())
  serve<{ definitions: RawDefinition[] }>(port2 as unknown as Line, (first) => rulesContent(first.definitions))
  return port1 as unknown as Line
}
const ready = async (brain: { state: string }) => { while (brain.state === 'starting') await new Promise((go) => setTimeout(go, 5)) }
const brawl = (): Arena => {
  const it = arena({ brana: { is: 'fighter:3', at: [6, 8] }, iselin: { is: 'wizard:5', at: [4, 10] }, dagna: { is: 'cleric:4', at: [5, 6] }, orc: { is: 'creature.orc', at: [14, 8] }, goblin: { is: 'creature.goblin', at: [15, 10] }, imp: { is: 'creature.imp', at: [16, 6] } })
  it.plan()
  return it
}
const glanceOf = (it: Arena, who: string, minds = it.minds): Glance => thinking(it.state, it.ids[who]!, minds, it.table).next().value as Glance

test('a worker comes to the same thoughts as the main thread, for a whole fight', async () => {
  const brain = brainApart(worker, { definitions }, brainHere(content))
  await ready(brain)
  expect(brain.state).toBe('apart')
  const it = brawl()
  for (let i = 0; i < 40 && it.state.encounter!.winner === null; i++) {
    const { creature } = it.state.encounter!.order[it.state.encounter!.current]!
    const there = await ponder(thinking(it.state, creature, it.minds, it.table), brain)
    const { thought } = it.next()
    expect(there).toEqual(thought)
  }
  expect(brain.state).toBe('apart')
  brain.close()
})
test('what goes to the worker is plain data, and nothing in it speaks of somebody it does not know of', () => {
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
test('a line that breaks, stays silent or cannot be opened changes nothing but the place', async () => {
  const it = brawl().turnOf('orc')
  const expected = it.ask('orc')
  const ask = (brain: ReturnType<typeof brainApart>) => ponder(thinking(it.state, it.ids['orc']!, it.minds, it.table), brain)
  const why: string[] = []
  const gone = (what: string) => { why.push(what) }
  const none = brainApart(() => { throw new Error('no workers here') }, {}, brainHere(content), { gone })
  expect(await ask(none)).toEqual(expected)
  // It opens and then never answers.
  const silent: Line = { onmessage: null, postMessage(message) { if ('open' in (message as object)) queueMicrotask(() => silent.onmessage!({ data: { ready: true } })) } }
  const waits = brainApart(() => silent, {}, brainHere(content), { patience: 20, gone })
  await ready(waits)
  expect(await ask(waits)).toEqual(expected)
  // It breaks while somebody waits.
  const frail: Line = { onmessage: null, onerror: null, postMessage(message) { queueMicrotask(() => ('open' in (message as object) ? frail.onmessage!({ data: { ready: true } }) : frail.onerror!({ message: 'out of memory' }))) } }
  const breaks = brainApart(() => frail, {}, brainHere(content), { gone })
  await ready(breaks)
  expect(await ask(breaks)).toEqual(expected)
  expect([none.state, waits.state, breaks.state]).toEqual(['gone', 'gone', 'gone'])
  expect(why).toEqual(['Error: no workers here', 'no answer for 20 ms', 'out of memory'])
})
