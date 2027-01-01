// The story takes the camera and gives it back: watched to the end, skipped, broken, or left behind.
import { fileURLToPath } from 'node:url'
import { groundOf, openStory, prepare, SceneSchema, sequenceActions, type Sequence } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, TableCamera, type Cue } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Session } from '../src/game/session.ts'
import { Library, sequenceFaults } from '../src/story/library.ts'
import { between } from '../src/story/showing.ts'
import { Tale, type SavedTale } from '../src/story/tale.ts'
import { sequences as example } from './falling-gate/sequences.ts'

const content = rulesContent(loadDefinitions())
// The example of the cookbook, and one effect more that only the story knows.
const definitions = [...loadFolder(fileURLToPath(new URL('./falling-gate', import.meta.url))), { data: { id: 'state.alarm', summary: 'The bell has rung.', owner: 'world', kind: 'flag', start: false } },
  { data: { id: 'bark.behind-the-gate', summary: 'Somebody calls through the gate.', voice: 'character.warden', pick: 'all', lines: [{ id: 'who-is-there', text: 'Who is there?' }, { id: 'go-away', text: 'Go away!' }] } },
  { data: { id: 'settings', loot: { 'opens-after-a-fight': true } } }]
const good: Record<string, Sequence> = { 'gate-falls': { ...example['gate-falls']!, effects: [...example['gate-falls']!.effects!, { set: 'state.alarm', to: true }] } }
const { footprint, land } = new Catalog(BASE_ASSETS)
const scene = SceneSchema.parse({
  name: 'Gate', size: [16, 12], story: 'falling-gate',
  objects: [{ kind: 'door', key: 'gate', name: 'Gate', from: [8, 5], to: [10, 5], state: 'open' }],
  creatures: [{ key: 'a', hero: hero('fighter', 3), at: [4, 8] }, { key: 'w', character: 'character.warden', monster: 'creature.goblin', name: 'Warden', away: true, at: [9, 7], money: 3 }],
  spots: [{ key: 'rope', name: 'Rope', at: [5, 8], opens: 'dialogue.rope' }],
})
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }

function open(sequences: Record<string, Sequence> = good, saved?: SavedTale) {
  const story = new Library({ 'falling-gate': { definitions, sequences } }, content).find('falling-gate')!
  const prepared = prepare(scene, content, { seed: 5 })
  const camera = new TableCamera()
  camera.setBounds([16, 12])
  camera.setLimits({ near: 6, far: 30 })
  camera.look(4, 8)
  const seen = { poses: {} as Record<string, { x: number; y: number; pace: number }>, sounds: [] as unknown[], moves: [] as string[], states: {} as Readonly<Record<string, string>>, actors: [] as string[], said: [] as unknown[], views: [] as { id: string; stays?: string }[], heard: () => {} }
  const gesture = (who: string, movement: string) => { if (movement === 'gone') throw new Error('There is no movement called "gone".'); if (who === tale.creatureOf('character.warden')) return null; seen.moves.push(movement); return { seconds: 1.6, stop: () => seen.moves.push('stop') } }
  const screen = { gesture, sound: (name: string, how: object) => { seen.sounds.push([name, how]) }, setActors: (views: { id: string; label: string; stays?: string }[]) => { seen.views = views; seen.actors = views.map((v) => v.label) }, play: async (steps: Cue[][]) => { for (const cue of steps.flat()) if (cue.type === 'appear') seen.actors.push(cue.actor.label) }, roll: async () => {}, skip() {}, pose: (all: { id: string; x: number; y: number; pace: number }[]) => { seen.poses = Object.fromEntries(all.map((it) => [it.id, it])) }, setStates: (states: Readonly<Record<string, string>>) => { seen.states = states }, camera: () => camera }
  const session = new Session(content, screen as never, { scene, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story, scene, ids: prepared.ids, ground: groundOf(scene, footprint, land), content, session, screen: screen as never, leader: () => null, changed: () => {}, random: () => 0.5, sequences, saved, says: (lines, at) => { seen.said.push([lines.map((it) => it.id), at]); return { over: new Promise((done) => { seen.heard = done }), stop: () => seen.said.push('stop') } } })
  const go = async (seconds: number) => { for (let i = 0; i < seconds * 20; i++) { tale.tick(0.05); await settle() } }
  const pull = async () => {
    void tale.start()
    void tale.click(tale.hitAt(tale.spotMiddle(scene.spots[0]!)))
    for (let i = 0; i < 100 && !tale.talk; i++) await go(0.1)
    void tale.choose(tale.talk!.view.options.find((o) => o.id === 'pull')!)
    await settle()
  }
  const said = () => tale.talk?.view.lines.map((l) => l.text).join() ?? null
  /** What counts for the rest of the game. */
  const kept = () => ({ gate: tale.game.world.objects['gate'], here: tale.game.world.here, values: tale.game.story.values, open: tale.game.story.open?.node, running: tale.game.story.running })
  return { tale, camera, seen, go, pull, said, kept }
}
const with_ = (change: Partial<Sequence>): Record<string, Sequence> => ({ 'gate-falls': { ...good['gate-falls']!, ...change } })
let complained: ReturnType<typeof vi.spyOn>
beforeEach(() => { complained = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => complained.mockRestore())

it('shows what it has to show, lets the effects happen on the way, and gives the camera back', async () => {
  const { tale, camera, seen, go, pull, said, kept } = open()
  await pull()
  expect([tale.showing, tale.roaming, camera.held]).toEqual([true, false, true])
  camera.pan(5, 5)
  await go(1.55)
  expect(camera.report()).toMatchObject({ at: [9, 5], rotation: expect.closeTo(30), tilt: expect.closeTo(25), zoom: 12 })
  expect(seen.states['gate']).toBe('closed')
  expect(seen.actors).not.toContain('Warden')
  await go(0.7)
  expect(seen.actors).toContain('Warden')
  await go(2)
  // Closer than a player may go.
  expect(camera.report()).toMatchObject({ zoom: 5 })
  await go(1.1)
  expect([tale.showing, camera.held]).toEqual([false, false])
  expect(camera.report()).toMatchObject({ at: [4, 8], zoom: 26, rotation: 45 })
  expect(said()).toContain('The note was right')
  expect(kept()).toMatchObject({ gate: 'closed', values: { world: { 'state.gate-shut': true, 'state.alarm': true } }, running: null })
  expect(tale.complaint).toBeNull()
})
it('whoever skips it, at whatever moment, has the same game as whoever watched it', async () => {
  const watched = open()
  await watched.pull()
  await watched.go(8)
  for (const seconds of [0, 1, 1.8, 3]) {
    const skipped = open()
    await skipped.pull()
    await skipped.go(seconds)
    skipped.tale.skip()
    // At once, not only when everything else is done.
    expect(skipped.camera.held).toBe(false)
    await settle()
    expect(skipped.kept()).toEqual(watched.kept())
    expect(skipped.said()).toBe(watched.said())
    expect(skipped.camera.report()).toEqual(watched.camera.report())
    expect(skipped.tale.complaint).toBeNull()
    // What the show still had in mind reaches nobody any more.
    await skipped.go(5)
    expect(skipped.camera.report()).toEqual(watched.camera.report())
  }
})
it('a show that breaks off is a skip nobody asked for, with a word about it', async () => {
  const watched = open()
  await watched.pull()
  await watched.go(8)
  for (const show of [() => { throw new Error('No such model') }, async (stage) => { stage.next(); await stage.look({ on: 'character.nobody' }) }, async (stage) => { for (;;) stage.next() }] satisfies Sequence['show'][]) {
    const broken = open(with_({ show }))
    await broken.pull()
    await broken.go(0.1)
    expect(broken.kept()).toEqual(watched.kept())
    expect(broken.camera.held).toBe(false)
    expect(broken.tale.complaint).toMatch(/"gate-falls" broke off. The story goes on/)
  }
})
it('an effect that fails takes back the whole sequence, whether during the show or after it', async () => {
  const effects: Sequence['effects'] = [...good['gate-falls']!.effects!, { do: 'set-object', with: { object: 'gate', to: 'purple' } }]
  const shows: Sequence['show'][] = [() => {}, (stage) => { for (let i = 0; i < 4; i++) stage.next() }, async (stage) => { try { for (let i = 0; i < 4; i++) stage.next() } catch { await stage.wait(1) } }]
  for (const show of shows) {
    const { tale, camera, seen, go, pull, kept } = open(with_({ effects, show }))
    await pull()
    await go(1.2)
    expect(kept()).toMatchObject({ gate: 'open', values: { world: { 'state.gate-shut': true } }, running: null })
    expect(kept().here).not.toContain('character.warden')
    expect(seen.states['gate']).toBe('open')
    expect(seen.actors).not.toContain('Warden')
    expect(camera.held).toBe(false)
    expect(tale.complaint).toMatch(/went wrong, and nothing of it has happened.*purple/)
    // Nobody is stuck.
    expect(tale.roaming).toBe(true)
  }
})
it('somebody does a movement, and the show waits for its end', async () => {
  const show: Sequence['show'] = async (stage) => { await stage.move('speaker', 'curtsy'); stage.next(); await stage.wait(1) }
  const one = open(with_({ show }))
  await one.pull()
  await one.go(1.5)
  expect([one.seen.moves, one.kept().gate]).toEqual([['curtsy'], 'open'])
  await one.go(0.2)
  expect([one.seen.moves, one.kept().gate]).toEqual([['curtsy'], 'closed'])
  const skipped = open(with_({ show }))
  await skipped.pull()
  skipped.tale.skip()
  await settle()
  expect(skipped.seen.moves).toEqual(['curtsy', 'stop'])
  // Whoever cannot do it holds nobody up.
  const cannot = open(with_({ show: async (stage) => { await stage.move('character.warden', 'curtsy'); stage.next(); await stage.wait(1) } }))
  await cannot.pull()
  await cannot.go(0.1)
  expect([cannot.kept().gate, cannot.tale.complaint]).toEqual(['closed', null])
  for (const [who, movement] of [['character.nobody', 'curtsy'], ['speaker', 'gone']] as const) {
    const wrong = open(with_({ show: async (stage) => stage.move(who, movement) }))
    await wrong.pull()
    await settle()
    expect(wrong.tale.complaint).toContain(who === 'speaker' ? 'no movement called "gone"' : 'Nobody here is called "character.nobody"')
  }
})
it('somebody runs up to the party, around the wall, and stands there afterwards', async () => {
  const effects: Sequence['effects'] = [{ do: 'arrive', with: { character: 'character.warden' } }, { do: 'go-to', with: { character: 'character.warden', to: 'party' } }]
  const show: Sequence['show'] = async (stage) => { stage.next(); stage.next(); await stage.walk('character.warden', { from: [14, 2], run: true }); await stage.wait(1) }
  const one = open(with_({ effects, show }))
  await one.pull()
  await one.go(0.05)
  const warden = one.tale.creatureOf('character.warden')!
  const party = one.tale.places[one.tale.leader!]!
  const far = () => Math.hypot(one.seen.poses[warden]!.x - party.x, one.seen.poses[warden]!.y - party.y)
  // The game knows them beside the party already. The eyes see them coming.
  expect(Math.hypot(one.tale.places[warden]!.x - party.x, one.tale.places[warden]!.y - party.y)).toBeLessThan(2.5)
  expect(far()).toBeGreaterThan(8)
  expect(one.seen.poses[warden]!.pace).toBeGreaterThan(3)
  let last = far()
  for (let i = 0; i < 4; i++) { await one.go(0.3); expect(far()).toBeLessThan(last); last = far() }
  await one.go(4)
  expect(one.tale.showing).toBe(false)
  expect(one.seen.poses[warden]).toMatchObject({ x: one.tale.places[warden]!.x, y: one.tale.places[warden]!.y, pace: 0 })
  expect(one.tale.complaint).toBeNull()
  // Whoever skips it finds them at the same place.
  const skipped = open(with_({ effects, show }))
  await skipped.pull()
  await skipped.go(0.5)
  skipped.tale.skip()
  await settle()
  expect(skipped.tale.places[warden]).toEqual(one.tale.places[warden])
  // Whoever is not there holds nobody up, and a wrong name is said.
  const away = open(with_({ show: async (stage) => { await stage.walk('character.warden', { to: 'rope' }); stage.next(); await stage.wait(1) } }))
  await away.pull()
  await away.go(0.1)
  expect([away.kept().gate, away.tale.complaint]).toEqual(['closed', null])
  const wrong = open(with_({ show: async (stage) => stage.walk('character.nobody', { to: 'rope' }) }))
  await wrong.pull()
  await settle()
  expect(wrong.tale.complaint).toContain('Nobody here is called "character.nobody"')
})
it('the story sends somebody across the scene, and home again', async () => {
  const { tale } = open()
  const at = () => tale.places[tale.creatureOf('character.warden')!]
  const send = (to: string) => tale.change([{ do: 'go-to', with: { character: 'character.warden', to } }])
  // Who is not here stays away.
  expect([send('rope'), at()]).toEqual([null, undefined])
  expect(tale.change([{ do: 'arrive', with: { character: 'character.warden' } }])).toBeNull()
  const home = at()!
  expect([Math.floor(home.x), Math.floor(home.y)]).toEqual([9, 7])
  expect(send('rope')).toBeNull()
  expect(Math.hypot(at()!.x - 5.5, at()!.y - 8.5)).toBeLessThan(2)
  expect(send('home')).toBeNull()
  expect(at()).toEqual(home)
  expect(tale.game.world.sent).toBeUndefined()
})
it('somebody sits down beside a friend, stays there through a save, gets up, and walks home', async () => {
  const { tale, seen, go } = open()
  const [warden, friend] = [tale.creatureOf('character.warden')!, tale.leader!]
  const all = (...effects: [string, object][]) => tale.change(effects.map(([what, more]) => ({ do: what, with: more as Record<string, never> })))
  expect(all(['arrive', { character: 'character.warden' }])).toBeNull()
  const home = tale.places[warden]!
  const kneels = () => seen.views.find((v) => v.id === warden)?.stays
  expect(all(['go-to', { character: friend, to: [6, 9.5], facing: 90, exactly: true }], ['go-to', { character: 'character.warden', to: friend }], ['stay-in', { character: 'character.warden', movement: 'kneel' }])).toBeNull()
  expect(tale.places[friend]).toMatchObject({ x: 6.5, y: 9.5, facing: 90 })
  // Whoever looks toward greater x has smaller y at the left hand.
  expect(tale.places[warden]).toMatchObject({ x: expect.closeTo(6.5), y: expect.closeTo(9.05), facing: 90 })
  expect(kneels()).toBe('kneel')
  expect(JSON.parse(JSON.stringify(tale.game.world.staying))).toEqual({ [warden]: { movement: 'kneel', at: { x: expect.closeTo(6.5), y: expect.closeTo(9.05) } } })
  // Somebody else is put there, and whoever stood in the way makes room. Whoever stays in something does not.
  expect(all(['get-up', { character: 'character.warden' }], ['go-to', { character: friend, to: [6.5, 9.1], exactly: true }])).toBeNull()
  expect(kneels()).toBeUndefined()
  expect(Math.hypot(tale.places[warden]!.x - 6.5, tale.places[warden]!.y - 9.1)).toBeGreaterThan(0.5)
  // Home on their own feet, and there they look where they looked before.
  expect(all(['stay-in', { character: 'character.warden', movement: 'kneel' }], ['go-to', { character: 'character.warden', to: 'home', walks: true }])).toBeNull()
  expect(kneels()).toBeUndefined()
  const far = () => Math.hypot(tale.places[warden]!.x - home.x, tale.places[warden]!.y - home.y)
  const before = far()
  await go(1)
  expect(far()).toBeLessThan(before)
  expect(far()).toBeGreaterThan(0)
  await go(8)
  expect(tale.places[warden]).toEqual(home)
  expect(tale.game.world.staying).toEqual({})
})
it('the party gathers at a place and looks at somebody, and whoever kneels stays where they are', () => {
  const { tale } = open()
  const [warden, leader] = [tale.creatureOf('character.warden')!, tale.leader!]
  expect(tale.change([{ do: 'arrive', with: { character: 'character.warden' } }, { do: 'gather', with: { to: [3, 3], toward: 'character.warden' } }])).toBeNull()
  const [at, seen] = [tale.places[leader]!, tale.places[warden]!]
  expect(Math.hypot(at.x - 3.5, at.y - 3.5)).toBeLessThan(0.5)
  expect(at.facing).toBeCloseTo((Math.atan2(seen.x - at.x, seen.y - at.y) * 180) / Math.PI, 0)
  expect(tale.change([{ do: 'stay-in', with: { character: leader, movement: 'kneel' } }])).toBeNull()
  expect(tale.change([{ do: 'gather', with: { to: [12, 9] } }])).toBeNull()
  expect(tale.places[leader]).toEqual(at)
})
it('a show without an end can be skipped, and leaving the game gives the camera back', async () => {
  let signal: AbortSignal | null = null
  const endless = with_({ show: async (stage) => { signal = stage.signal; for (;;) await stage.wait(1) } })
  const one = open(endless)
  await one.pull()
  await one.go(30)
  expect([one.tale.showing, signal!.aborted]).toEqual([true, false])
  one.tale.skip()
  await settle()
  expect([one.tale.showing, signal!.aborted, one.kept().gate]).toEqual([false, true, 'closed'])
  const other = open(endless)
  await other.pull()
  other.tale.close()
  expect(other.camera.held).toBe(false)
  await settle()
  expect(other.kept().gate).toBe('open')
})
it('a game saved in the middle begins the sequence anew', async () => {
  const first = open()
  await first.pull()
  await first.go(2)
  const again = open(good, first.tale.save())
  expect(again.kept().gate).toBe('open')
  void again.tale.start()
  await settle()
  expect(again.tale.showing).toBe(true)
  await again.go(8)
  expect(again.kept().gate).toBe('closed')
  expect(again.said()).toContain('The note was right')
})
it('the effects of a sequence are checked before anybody plays it', () => {
  const faults = (sequence: Partial<Sequence>) => { const sequences = with_(sequence); return sequenceFaults(openStory(content, { definitions, words: { actions: sequenceActions(sequences) } }), sequences) }
  expect(faults({})).toEqual([])
  expect(faults({ effects: [{ set: 'state.alarms', to: true }] })).toEqual(['effect 1 of the sequence "gate-falls" speaks of "state.alarms", which does not exist.'])
  expect(faults({ effects: [{ do: 'explode', with: {} }] }).join()).toContain('"explode", which does not exist')
  expect(faults({ effects: [{ set: 'state.alarm' } as never] })).toHaveLength(1)
})
it('the camera takes the shorter way round, softly', () => {
  const a = { at: [0, 0] as [number, number], rotation: 350, tilt: 20, zoom: 10 }
  expect(between(a, { rotation: 10 }, 0.5)).toEqual({ ...a, rotation: 360 })
  expect(between(a, { at: [4, 8], zoom: 20 }, 1)).toEqual({ ...a, at: [4, 8], zoom: 20 })
  expect(between(a, { zoom: 20 }, 0.1).zoom).toBeLessThan(11)
})
it('plays a sound at its moment, and none any more once it was skipped', async () => {
  const loud = with_({ async show(stage) { await stage.wait(1); stage.sound('gong', { loud: 0.5 }); await stage.wait(1); stage.sound('gong') } })
  const [watched, skipped] = [open(loud), open(loud)]
  await watched.pull()
  await watched.go(0.5)
  expect(watched.seen.sounds).toEqual([])
  await watched.go(2)
  expect(watched.seen.sounds).toEqual([['gong', { loud: 0.5 }], ['gong', {}]])
  await skipped.pull()
  await skipped.go(1.2)
  skipped.tale.skip()
  await skipped.go(2)
  expect(skipped.seen.sounds).toEqual([['gong', { loud: 0.5 }]])
})
it('a close-up takes the whole party out of the picture', async () => {
  const one = open(with_({ show: async (stage) => { stage.hide('party'); await stage.wait(1); stage.hide('party', false); await stage.wait(1) } }))
  const seen = () => { const actors = one.seen.actors.filter((it) => it !== 'Warden'); return actors.length }
  one.tale.start()
  const all = one.tale.people.length
  await one.pull()
  await one.go(0.5)
  const away = seen()
  await one.go(1)
  expect([away, seen(), one.tale.complaint]).toEqual([0, all, null])
})
it('somebody out of sight speaks where the sequence says, and the show waits for it', async () => {
  const warden = 'character.warden'
  const effects: Sequence['effects'] = [{ do: 'arrive', with: { character: warden } }, { do: 'set-object', with: { object: 'gate', to: 'closed' } }]
  const show: Sequence['show'] = async (stage) => { stage.next(); stage.hide(warden); await stage.say('bark.behind-the-gate', { on: [9, 5], height: 4 }); stage.next(); stage.hide(warden, false); await stage.wait(1) }
  const one = open(with_({ effects, show }))
  await one.pull()
  await one.go(5)
  expect([one.seen.said, one.seen.actors.includes('Warden'), one.kept().gate]).toEqual([[[['who-is-there', 'go-away'], { x: 9, y: 5, height: 4 }]], false, 'open'])
  one.seen.heard()
  await settle()
  expect([one.seen.actors.includes('Warden'), one.kept().gate]).toEqual([true, 'closed'])
  await one.go(2)
  // Whoever skips has not heard it, so the story knows nothing of it.
  expect(one.tale.game.story.log.some((e) => e.type === 'barked')).toBe(false)
  const skipped = open(with_({ effects, show }))
  await skipped.pull()
  await skipped.go(1)
  skipped.tale.skip()
  await settle()
  expect([skipped.seen.said.at(-1), skipped.seen.actors.includes('Warden')]).toEqual(['stop', true])
  for (const name of ['bark.nothing', 'bark.behind-the-gate']) {
    const wrong = open(with_({ show: async (stage) => stage.say(name, { on: 'nowhere' }) }))
    await wrong.pull()
    await settle()
    expect(wrong.tale.complaint).toContain(name === 'bark.nothing' ? 'There is no bark.nothing' : 'Nobody and nothing here is called "nowhere"')
  }
})
it('what somebody leaves behind in a sequence opens as after a fight, before the story goes on', async () => {
  const character = 'character.warden'
  const { tale, go, pull, said } = open(with_({ effects: [{ do: 'arrive', with: { character } }, { do: 'leave-behind', with: { character } }, { fate: character, becomes: 'departed' }], show: async (stage) => { stage.next(); await stage.wait(1) } }))
  await pull()
  await go(1.2)
  expect([tale.goods?.name, said()]).toEqual(['Warden', null])
  tale.goods!.takeAll()
  tale.goods?.close()
  await settle()
  expect(tale.goods).toBeNull()
  expect(said()).toContain('The note was right')
})
