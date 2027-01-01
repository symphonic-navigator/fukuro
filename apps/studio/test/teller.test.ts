import { expect, test, vi } from 'vitest'

vi.mock('@fukuro/assets-heroes', () => ({ lineFile: (id: string, voice?: string | null) => (id.startsWith('mute') ? null : `line-${id}${voice ? `.${voice}` : ''}.mp3`) }))
const { Teller } = await import('../src/game/teller.ts')

function open(silent = false) {
  const seen = { log: [] as string[], speaking: null as string | null, end: () => {} }
  const teller = new Teller({
    play: (file, done) => { if (silent) return null; seen.log.push(file); seen.end = done; return () => seen.log.push('stop') },
    wait: (seconds, done) => { seen.log.push(`wait ${seconds.toFixed(2)}`); seen.end = done; return () => seen.log.push('forget') },
    speaking: (who) => { seen.speaking = who },
    gesture: (who, movement) => { seen.log.push(`${who} does ${movement}`) },
  })
  return { teller, seen }
}
const lines = [{ id: 'come-in', who: 'hedda', text: 'Come in.' }, { id: 'water', who: 'odo', text: 'Water.' }]

test('lines come one after the other, and whoever speaks is known', () => {
  const { teller, seen } = open()
  teller.tell(lines)
  expect(seen).toMatchObject({ log: ['line-come-in.mp3'], speaking: 'hedda' })
  seen.end()
  expect(seen.speaking).toBeNull()
  seen.end()
  expect(seen.log).toEqual(['line-come-in.mp3', 'wait 0.35', 'line-water.mp3'])
  expect(seen.speaking).toBe('odo')
  seen.end()
  expect(seen.speaking).toBeNull()
})
test('a choice cuts off what is being said', () => {
  const { teller, seen } = open()
  teller.tell(lines)
  const late = seen.end
  teller.tell([{ id: 'fine', who: null, text: 'Fine.' }])
  expect(seen.log).toEqual(['line-come-in.mp3', 'stop', 'line-fine.mp3'])
  late()
  expect(seen.log).toHaveLength(3)
  teller.hush()
  expect(seen.log.at(-1)).toBe('stop')
})
test('a line that nobody has recorded, or nobody can hear, takes as long as reading it', () => {
  const { teller, seen } = open()
  teller.tell([{ id: 'mute', who: 'hedda', text: 'x'.repeat(30) }])
  expect(seen).toMatchObject({ log: ['wait 2.00'], speaking: 'hedda' })
  const quiet = open(true)
  quiet.teller.tell(lines)
  expect(quiet.seen.log).toEqual(['wait 0.53'])
})
test('whoever plays a line hears its text too, for the lips', () => {
  const play = vi.fn(() => () => {})
  new Teller({ play, wait: () => () => {}, speaking: () => {}, gesture: () => {} }).tell(lines)
  expect(play).toHaveBeenCalledWith('line-come-in.mp3', expect.any(Function), 'hedda', 'Come in.')
})
test('a line can let the others wait for it', () => {
  const { teller, seen } = open()
  teller.tell([lines[0]!, { ...lines[1]!, pause: 2 }])
  seen.end()
  expect(seen.log).toEqual(['line-come-in.mp3', 'wait 2.00'])
})
test('whoever does something begins together with the line', () => {
  const { teller, seen } = open()
  teller.tell([lines[0]!, { ...lines[1]!, gestures: { odo: 'curtsy', hedda: 'bow' } }])
  expect(seen.log).toEqual(['line-come-in.mp3'])
  seen.end()
  seen.end()
  expect(seen.log.slice(2)).toEqual(['odo does curtsy', 'hedda does bow', 'line-water.mp3'])
})
test('remarks wait for each other, and stand as text for a while', () => {
  const seen = { log: [] as string[], end: () => {} }
  const teller = new Teller({
    play: () => null, wait: (seconds, done) => { seen.log.push(`wait ${seconds.toFixed(2)}`); seen.end = done; return () => {} }, speaking() {}, gesture() {},
    line: (line) => { seen.log.push(line?.id ?? '-') }, least: 3,
  })
  teller.add([lines[0]!])
  teller.add([lines[1]!])
  for (let i = 0; i < 3; i++) seen.end()
  teller.add([lines[0]!])
  expect(seen.log).toEqual(['come-in', 'wait 3.00', '-', 'wait 0.35', 'water', 'wait 3.00', '-', 'come-in', 'wait 3.00'])
})
test('a line waits while something larger stands on the screen', () => {
  const [log, ends]: [string[], (() => void)[]] = [[], []]
  let covered = true
  const teller = new Teller({ play: (file) => (log.push(file), () => {}), wait: (_, done) => (ends.push(done), () => {}), speaking: () => {}, gesture: () => {}, covered: () => covered })
  teller.add(lines)
  ends.shift()!()
  expect(log).toEqual([])
  covered = false
  ends.shift()!()
  expect(log).toEqual(['line-come-in.mp3'])
})
test('the answer of the hero is heard first, in the voice of the hero, and what follows waits for it', () => {
  const seen = { log: [] as string[], end: () => {} }
  const teller = new Teller({
    play: (file, done) => { seen.log.push(file); seen.end = done; return () => seen.log.push('stop') }, wait: (_, done) => { seen.end = done; return () => {} }, speaking() {}, gesture() {},
    voice: (who) => (who === 'pell' ? 'hero-man' : null),
  })
  expect(teller.begin({ id: 'mute-one', who: 'pell', text: 'Hm.' })).toBe(false)
  expect(teller.begin({ id: 'why', who: 'pell', text: 'Why?' })).toBe(true)
  teller.add(lines)
  expect(seen.log).toEqual(['line-why.hero-man.mp3'])
  seen.end()
  seen.end()
  expect(seen.log).toEqual(['line-why.hero-man.mp3', 'line-come-in.mp3'])
})
test('a line that somebody else cuts off can still be read, and the others follow', () => {
  const seen = { log: [] as string[], speaking: null as string | null, end: (_cut?: boolean) => {} }
  const teller = new Teller({
    play: (file, done) => { seen.log.push(file); seen.end = done; return () => seen.log.push('stop') },
    wait: (seconds, done) => { seen.log.push(`wait ${seconds.toFixed(2)}`); seen.end = () => done(); return () => seen.log.push('forget') },
    speaking: (who) => { seen.speaking = who }, gesture() {}, line: (line) => { seen.log.push(line?.id ?? '-') }, least: 3,
  })
  teller.add(lines)
  seen.end(true)
  expect(seen.speaking).toBeNull()
  expect(seen.log).toEqual(['come-in', 'line-come-in.mp3', 'wait 3.00'])
  seen.end()
  seen.end()
  expect(seen.log.slice(3)).toEqual(['-', 'wait 0.35', 'water', 'line-water.mp3'])
  // Whatever hushes the teller also ends the reading.
  seen.end(true)
  teller.hush()
  expect(seen.log.slice(7)).toEqual(['wait 3.00', 'forget', '-'])
})
test('whoever is hushed gives back what nobody has heard, and a line with a pause never comes back alone', () => {
  const { teller, seen } = open()
  const look = { id: 'look', who: 'odo', text: 'Somebody should have a look at...' }
  const it = { id: 'it', who: 'odo', text: '...it.', pause: 2 }
  teller.add([...lines, look, it])
  const again = (line: object) => ({ ...line, again: true })
  expect(teller.hush()).toEqual([again(lines[0]!), lines[1], look, it])
  expect(teller.hush()).toEqual([])
  teller.add([...lines, look, it])
  seen.end()
  // Between two lines: the first one has been heard.
  expect(teller.hush()).toEqual([lines[1], look, it])
  teller.add([look, it])
  seen.end()
  expect(teller.hush()).toEqual([again(look), it])
  teller.add([look, it])
  seen.end()
  seen.end()
  expect(teller.hush()).toEqual([again(look), again(it)])
  teller.add([look, it])
  seen.end()
  seen.end()
  seen.end()
  expect(teller.hush()).toEqual([])
})
test('whoever has said more than a word or two does not begin again, and nobody begins a third time', () => {
  let now = 0
  const teller = new Teller({ play: () => () => {}, wait: () => () => {}, speaking() {}, gesture() {}, now: () => now })
  const look = { id: 'look', who: 'odo', text: 'Somebody should have a look at...' }
  const it = { id: 'it', who: 'odo', text: '...it.', pause: 2 }
  teller.add(lines)
  now += 2
  expect(teller.hush()).toEqual([lines[1]])
  teller.add(lines)
  now += 0.5
  const rest = teller.hush()
  expect(rest.map((l) => l.id)).toEqual(['come-in', 'water'])
  teller.add(rest)
  expect(teller.hush()).toEqual([lines[1]])
  // The end of a joke needs its beginning, once. After that it stays away with it.
  teller.add([look, it, ...lines])
  now += 2
  const joke = teller.hush()
  expect(joke.map((l) => l.id)).toEqual(['look', 'it', 'come-in', 'water'])
  teller.add(joke)
  now += 2
  expect(teller.hush()).toEqual(lines)
})
test('whoever stays behind says nothing more, but the one who is speaking finishes', () => {
  const { teller, seen } = open()
  teller.add([...lines, { id: 'fine', who: null, text: 'Fine.' }])
  teller.only((who) => who === null)
  expect(seen.log).toEqual(['line-come-in.mp3'])
  seen.end()
  seen.end()
  expect(seen.log.at(-1)).toBe('line-fine.mp3')
})
test('whoever waits for the lines hears when the last one is said, or cut off', async () => {
  const { teller, seen } = open()
  let over = 0
  void teller.telling(lines).then(() => over++)
  seen.end()
  seen.end()
  await Promise.resolve()
  expect(over).toBe(0)
  seen.end()
  await Promise.resolve()
  expect(over).toBe(1)
  void teller.telling(lines).then(() => over++)
  teller.hush()
  await Promise.resolve()
  expect(over).toBe(2)
  await teller.telling([])
})
