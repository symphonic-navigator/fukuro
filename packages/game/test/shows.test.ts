import { SceneSchema } from '@fukuro/crpg'
import { Guest } from '@fukuro/render'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Mesh } from 'three/webgpu'
import { closeness } from '../src/passing-storm.ts'
import { PASSING_STORM, Calls, defineCode, defineShow, openCode, Shows, type GameView, type Person, type Show, type ShowStage, type Wanted } from '../src/index.ts'

const person = (id: string, change: Partial<Person> = {}): Person => ({ id, key: id, character: null, name: id, side: 'monsters', mine: false, hp: 10, maxHp: 10, health: 1, up: true, marks: {}, ...change })
const view = (change: Partial<GameView> = {}): GameView => ({ scene: 'Hall', mode: 'calm', round: null, turn: null, hour: 12, day: 1, people: [person('boss')], state: () => undefined, ...change })
const want = (show: string, given: Wanted['with'] = {}): Wanted => ({ key: '0', show, with: given })

function open(show: Show, { calm = false, playing = () => null as { track: string; time: number } | null } = {}) {
  const guests: Guest[] = []
  const problems: string[] = []
  const camera = { held: 0, at: { at: [0, 0] as [number, number], rotation: 45, tilt: 48, zoom: 20 } }
  const calls = new Calls((text) => problems.push(text))
  const said: unknown[] = []
  let changes = 0
  const weather = { lightning: 0, inside: false }
  const sky: unknown[] = []
  const shows = new Shows([show], {
    banner: (title, options) => { said.push([title, options]) },
    guest: () => { const guest: Guest = new Guest({ left: () => guests.splice(guests.indexOf(guest), 1), lights: () => true }); guests.push(guest); return guest },
    quality: () => 'high', lightning: () => weather.lightning, inside: () => weather.inside, strike: (bolt) => { sky.push(bolt); return sky.length < 3 }, sound: (...all) => { sky.push(all) }, scene: () => SceneSchema.parse({ name: 'Hall', size: [20, 16] }),
    camera: () => ({ push: () => { camera.held++; return () => { camera.held-- } }, put: (shot) => Object.assign(camera.at, shot), shown: () => structuredClone(camera.at) }),
    place: (name) => (name === 'boss' ? { x: 4, y: 6, height: 0 } : null),
    audio: async () => null, track: () => null, file: () => null, playing, tempos: { march: { bpm: 120, first: 1 } }, calm: () => calm, changed: () => { changes++ },
  }, calls)
  const go = async (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 0.05) { for (const guest of [...guests]) guest.step(0.05, t); await Promise.resolve(); await Promise.resolve() } }
  return { shows, guests, problems, camera, go, calls, said, weather, sky, changes: () => changes }
}
let complained: ReturnType<typeof vi.spyOn>
beforeEach(() => { complained = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => complained.mockRestore())

test('a show runs as long as it is wanted, and takes everything along when it goes', async () => {
  let stage!: ShowStage
  const { shows, guests, camera, go } = open(defineShow({
    name: 'fire', doc: '', params: { height: { kind: 'number', doc: 'How high', default: 3 } },
    run(it) {
      stage = it
      it.group.add(new Mesh())
      it.dim(0.2)
      void it.camera.look({ on: 'boss', zoom: 9 }, 1)
      void it.music.take('march')
      it.look('hand-drawn')
    },
  }))
  shows.follow([want('fire')], view())
  expect(stage.with).toEqual({ height: 3 })
  await go(1.2)
  expect(camera).toMatchObject({ held: 1, at: { at: [4, 6], zoom: 9, tilt: 48 } })
  expect([shows.music, shows.look, guests[0]!.state.house, shows.names]).toEqual([true, 'hand-drawn', 0.2, ['fire']])
  shows.follow([], view())
  expect([shows.music, shows.look, guests.length, camera.held, stage.signal.aborted, stage.group.parent]).toEqual([false, null, 0, 0, true, null])
})
test('a show with a sky of its own sees the lightning of the weather', async () => {
  const seen: number[] = []
  const { shows, go, weather } = open({ name: 'sky', doc: '', run(stage) { stage.every(() => { seen.push(stage.lightning) }) } })
  shows.follow([want('sky')], view())
  await go(0.05)
  weather.lightning = 0.7
  await go(0.05)
  expect(seen).toEqual([0, 0.7])
})
test('an ambient script lets it strike, plays sounds, and holds beds only for as long as it runs', async () => {
  let stage!: ShowStage
  const { shows, sky, weather } = open({ name: 'storm', doc: '', run(it) { stage = it } })
  shows.follow([want('storm')], view())
  expect(stage.strike({ distance: 0.2 })).toBe(true)
  stage.play('bell', { at: 'boss', loud: 0.5 })
  expect(stage.strike()).toBe(false)
  expect(sky).toEqual([{ distance: 0.2 }, ['bell', { at: 'boss', loud: 0.5 }], {}])
  weather.inside = true
  expect(stage.inside).toBe(true)
  stage.bed('rain', { loud: 0.6, outside: true })
  stage.bed('owl', 0)
  expect(shows.beds).toEqual({ rain: { loud: 0.6, outside: true }, owl: { loud: 0 } })
  stage.bed('owl', null)
  expect(shows.beds).toEqual({ rain: { loud: 0.6, outside: true } })
  shows.follow([], view())
  expect(shows.beds).toEqual({})
  stage.strike()
  stage.bed('rain', 1)
  stage.play('bell')
  expect([sky.length, shows.beds]).toEqual([3, {}])
})
test('it waits some time between two numbers, another one each time', async () => {
  const rung: number[] = []
  const { shows, go } = open({ name: 'bell', doc: '', async run(stage) {
    let now = 0
    stage.every((dt) => { now += dt })
    for (let last = 0; ; last = now) { await stage.wait(2, 5); rung.push(now - last) }
  } })
  shows.follow([want('bell')], view())
  await go(120)
  expect(rung.length).toBeGreaterThan(20)
  expect(Math.min(...rung)).toBeGreaterThan(1.9)
  expect(Math.max(...rung)).toBeLessThan(5.2)
  expect(new Set(rung.map((it) => it.toFixed(1))).size).toBeGreaterThan(8)
})
test('a live show goes on when somebody turns a parameter, any other begins anew', () => {
  const [begun, stages]: [string[], ShowStage[]] = [[], []]
  const params = { loud: { kind: 'number', doc: '', default: 1 } } as const
  const run = (name: string) => (stage: ShowStage) => { begun.push(name); stages.push(stage) }
  for (const it of [{ name: 'live', doc: '', params, live: true, run: run('live') }, { name: 'plain', doc: '', params, run: run('plain') }] as Show[]) {
    const { shows } = open(it)
    shows.follow([want(it.name)], view())
    shows.follow([want(it.name, { loud: 0.3 })], view())
  }
  expect(begun).toEqual(['live', 'plain', 'plain'])
  expect(stages.map((it) => it.with['loud'])).toEqual([0.3, 1, 0.3])
})
test('the storm of the engine comes closer and moves on, and the rain with it', async () => {
  expect([closeness(0, 100, 50), closeness(50, 100, 50), closeness(120, 100, 50), closeness(200, 100, 50)]).toEqual([0, 1, 0, 1])
  const { shows, go, sky, problems } = open(PASSING_STORM)
  shows.follow([want('passing-storm', { minutes: 6, pause: 1, rain: 'drizzle', loud: 1 })], view())
  const rain: number[] = []
  for (let i = 0; i < 40; i++) { await go(9); rain.push(shows.beds['drizzle']!.loud) }
  expect(Math.max(...rain)).toBeGreaterThan(0.95)
  expect(Math.min(...rain)).toBeCloseTo(0.2)
  const far = sky.map((it) => (it as { distance: number }).distance)
  expect(far.length).toBeGreaterThan(6)
  expect(Math.min(...far)).toBeLessThan(0.4)
  expect(problems).toEqual([])
})
test('every game has that storm, and may say it anew', () => {
  const mine = defineShow({ name: 'passing-storm', doc: 'Mine', run() {} })
  expect(openCode(defineCode(() => ({}))).shows).toEqual([PASSING_STORM])
  expect(openCode(defineCode(() => ({ shows: [mine] }))).shows).toEqual([mine])
})
test('it hears what happens in the game', () => {
  const heard: unknown[] = []
  const { shows } = open({ name: 'ears', doc: '', run(stage) {
    stage.on('fight', () => heard.push('fight'))
    stage.on('round', ({ round }) => heard.push(`round ${round}`))
    stage.on('turn', ({ who }) => heard.push(`turn ${who?.name}`))
    stage.on('health', ({ who, before }) => heard.push(`${who.name} ${before} to ${who.health}`))
    stage.on('down', ({ who }) => heard.push(`${who.name} down`))
    stage.on('peace', () => heard.push('peace'))
    stage.on('cue', (cue) => heard.push(cue.type))
  } })
  const all = [want('ears')]
  shows.follow(all, view())
  shows.follow(all, view({ mode: 'fight', round: 1, turn: 'boss' }))
  shows.cue({ type: 'hurt', who: 'boss' })
  shows.follow(all, view({ mode: 'fight', round: 2, turn: 'boss', people: [person('boss', { health: 0.4 })] }))
  shows.follow(all, view({ people: [person('boss', { health: 0, up: false })] }))
  expect(heard).toEqual(['fight', 'round 1', 'turn boss', 'hurt', 'round 2', 'boss 1 to 0.4', 'turn undefined', 'boss 0.4 to 0', 'boss down', 'peace'])
})
test('one that begins in the middle of a fight, as after loading, hears of it', () => {
  let fights = 0
  const { shows } = open({ name: 'ears', doc: '', run: (stage) => { stage.on('fight', () => fights++) } })
  shows.follow([want('ears')], view({ mode: 'fight', round: 3 }))
  shows.follow([want('ears')], view({ mode: 'fight', round: 3 }))
  expect(fights).toBe(1)
})
test('without a recording the beat goes on: bpm counts, and loops do not disturb it', async () => {
  const beats: number[] = []
  let time = 0
  const { shows, go } = open({ name: 'drum', doc: '', async run(stage) {
    stage.on('beat', ({ beat }) => beats.push(beat))
    const take = await stage.music.take('song', { from: 0.5, loop: [1, 2], tempo: { bpm: 120, first: 1 } })
    stage.every(() => { time = take.time })
  } })
  shows.follow([want('drum')], view())
  await go(3.12)
  // Two beats a second, the first one after half a second.
  expect(beats).toEqual([0, 1, 2, 3, 4, 5])
  expect(time).toBeGreaterThanOrEqual(1)
  expect(time).toBeLessThan(2)
})
test('the beat of the music of the scene is there too, if the game knows its tempo', async () => {
  let at = 0
  const beats: string[] = []
  const { shows, go } = open({ name: 'drum', doc: '', run: (stage) => { stage.on('beat', ({ beat, bar, of }) => beats.push(`${beat} ${bar} ${of}`)) } }, { playing: () => ({ track: 'march', time: at }) })
  shows.follow([want('drum')], view())
  for (at of [0, 1.01, 1.2, 1.55, 3.05]) await go(0.05)
  expect(beats).toEqual(['0 0 0', '1 0 1', '4 1 0'])
})
test('a mistake ends the show and nothing else, wherever it happens', async () => {
  const late = { name: 'bad', doc: '', run(stage: ShowStage) { stage.dim(0); stage.every(() => { throw new Error('oh') }) } }
  const first = open(late)
  first.shows.follow([want('bad')], view())
  await first.go(0.1)
  expect([first.guests.length, first.problems]).toEqual([0, ['The show "bad" broke off: oh']])
  expect(first.calls.notes.get('the show "bad"')).toMatchObject({ failed: 'oh' })
  first.shows.follow([want('bad')], view())
  expect(first.guests).toHaveLength(0)
  const second = open({ name: 'bad', doc: '', async run(stage) { await stage.wait(0.1); await stage.camera.look({ on: 'nobody' }) } })
  second.shows.follow([want('bad')], view())
  await second.go(0.3)
  expect(second.problems).toEqual(['The show "bad" broke off: nobody and nothing here is called "nobody"'])
  const third = open({ name: 'bad', doc: '', run() { throw new Error('at once') } })
  third.shows.follow([want('bad')], view())
  expect([third.guests.length, third.problems]).toEqual([0, ['The show "bad" broke off: at once']])
})
test('one that ended by itself begins again only after it was not wanted', () => {
  let runs = 0
  const { shows } = open({ name: 'once', doc: '', run(stage) { runs++; stage.end() } })
  shows.follow([want('once')], view())
  shows.follow([want('once')], view())
  expect(runs).toBe(1)
  shows.follow([], view())
  shows.follow([want('once')], view())
  expect(runs).toBe(2)
})
test('in a pause its time stands still, and on a new stage it learns how long it had run', async () => {
  const seen: string[] = []
  let time = 0
  const { shows, go } = open({ name: 'clock', doc: '', run(stage) {
    seen.push(`ran ${stage.ran.toFixed(1)}`)
    stage.on('pause', () => seen.push('pause'))
    stage.on('resume', () => seen.push('resume'))
    stage.every((dt) => { time += dt })
  } })
  shows.follow([want('clock')], view())
  await go(1)
  shows.pause(true)
  await go(5)
  shows.pause(false)
  await go(0.5)
  expect(time).toBeCloseTo(1.5)
  shows.rebuild()
  shows.follow([want('clock')], view())
  expect(seen).toEqual(['ran 0.0', 'pause', 'resume', 'ran 1.5'])
})
test('whoever asks for less motion gets no shaking and hardly a flash, and nobody gets a strobe', () => {
  const flashes = (calm: boolean) => {
    const { shows, guests } = open({ name: 'bang', doc: '', run(stage) { stage.shake(1, 1); stage.flash('#ffffff', 1, 1) } }, { calm })
    shows.follow([want('bang')], view())
    return guests[0]!.state
  }
  expect(flashes(false)).toMatchObject({ shake: 1, flash: { level: 1 } })
  expect(flashes(true)).toMatchObject({ shake: 0, flash: { level: 0.2 } })
  const guest = new Guest({ left() {}, lights: () => true })
  guest.flash('#ffffff', 1, 0.1)
  guest.step(0.2, 0)
  guest.flash('#ffffff', 1, 0.1)
  expect(guest.state.flash.level).toBe(0)
  guest.step(0.4, 0)
  guest.flash('#ffffff', 1, 0.1)
  expect(guest.state.flash.level).toBe(1)
})
test('the code of a game is opened without ever throwing, and says what is wrong', () => {
  expect(openCode(undefined).looks.map((it) => it.name)).toEqual(['hand-drawn'])
  expect(openCode(undefined).problems).toEqual([])
  expect(openCode({}).problems).toEqual(['code/index.ts: it has to export defineCode(…) as its default.'])
  expect(openCode(defineCode(() => { throw new Error('no') })).problems).toEqual(['code/index.ts: no'])
  const show = { name: 'a', doc: '', run() {} }
  const code = openCode(defineCode(() => ({ shows: [show, show], screens: [{ name: 'title', doc: '', shows: [{ show: 'b' }], look: 'c' }], later: [] }) as never))
  expect(code.problems).toEqual([
    'code/index.ts: this engine does not know "later". It knows: assets, shows, panels, looks, grounds, screens, parts, lines, fights, hints, tempos, css.',
    'code: there are two shows "a".', 'code: the screen "title" wants the show "b", which is not there.', 'code: the screen "title" wants the look "c", which is not there.',
  ])
})
test('it can color the edge of the picture and say something large, until it ends', () => {
  let stage!: ShowStage
  const { shows, said, problems } = open({ name: 'storm', doc: '', run: (it) => { stage = it; it.edge('#1e8c3a', 3); it.banner('The storm is here', { sub: 'Hold on' }) } })
  shows.follow([want('storm')], view())
  expect([shows.edge, said]).toEqual([{ color: '#1e8c3a', strength: 1 }, [['The storm is here', { sub: 'Hold on' }]]])
  stage.edge(null)
  expect(shows.edge).toBeNull()
  stage.edge('none')
  expect(shows.edge).toMatchObject({ color: 'none' })
  expect(() => stage.edge('green')).toThrow(/no color/)
  shows.follow([], view())
  expect([shows.edge, problems]).toEqual([null, []])
})
