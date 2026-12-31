// Traps in the Studio: nothing is seen before somebody has noticed it, then they stop and are asked, and the best of them disarms it.
import { readFileSync } from 'node:fs'
import { change, currentActor, execute, scriptedDice, setTries } from '@fukuro/rules'
import { begin, groundOf, openStory, prepare, SceneSchema, SceneTrapSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog, type Hit } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { describe, expect, it } from 'vitest'
import { groundsOf } from '../src/game/grounds.ts'
import { Editor } from '../src/editor.ts'
import { readScene, writeScene, type ReadScene } from '../src/scene-file.ts'
import { thingsToPlace } from '../src/things.ts'
import { Commander } from '../src/game/commander.ts'
import { Session } from '../src/game/session.ts'
import { taleKey } from '../src/story/keys.ts'
import { Tale } from '../src/story/tale.ts'

const content = rulesContent(loadDefinitions())
const { footprint } = new Catalog(BASE_ASSETS)
const party = [{ key: 'brana', hero: hero('fighter', 3), at: [2, 3] }, { key: 'pell', hero: hero('rogue', 3), at: [1, 4] }]
const wall = { traps: [{ key: 'trap', trap: 'trap.pit', at: [8, 4], size: [2, 8], notice: -20 }] }
function open(raw: object = wall, settings: object[] = []) {
  const scene = SceneSchema.parse({ name: 'A trap', size: [18, 8], creatures: party, ...raw })
  const prepared = prepare(scene, content, { seed: 5 })
  const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, { ...screen, roll: undefined } as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story: openStory(content, { definitions: settings.map((it) => ({ data: { id: 'settings', ...it } })) }), scene, ids: prepared.ids, ground: groundOf(scene, footprint), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5 })
  const game = (edit: (w: Parameters<Parameters<typeof change>[2]>[0]) => void) => { const state = change(tale.game.world.game, content, edit).state; tale.game = { ...tale.game, world: { ...tale.game.world, game: state } }; session.put(state) }
  return { tale, session, game, id: (key: string) => prepared.ids[key]!, is: () => tale.game.world.game.zones['trap']!.trap!.is, dice: (...n: number[]) => { const state = { ...tale.game.world.game, dice: scriptedDice(n, 3) }; tale.game = { ...tale.game, world: { ...tale.game.world, game: state } }; session.put(state) } }
}
const flush = async () => { for (let j = 0; j < 8; j++) await Promise.resolve() }
async function wait(tale: Tale, seconds: number) { for (let t = 0; t < seconds; t += 0.1) { tale.tick(0.1); await flush() } }
const click = (tale: Tale, x: number, y: number) => void tale.click(tale.hitAt({ x, y }))
const painted = (tale: Tale) => tale.overlays().ground?.map((g) => g.look) ?? []

describe('on the road', () => {
  it('shows nothing of a trap nobody has found', async () => {
    const { tale } = open({ traps: [{ ...wall.traps[0]!, notice: 90 }] })
    await tale.start()
    expect([painted(tale), tale.overlays().squares?.zone]).toEqual([[], undefined])
    tale.point(tale.hitAt({ x: 8, y: 4 }))
    expect(tale.hint()).toBeNull()
  })
  it('they stop when one notices it, and going on leads up to it, not through', async () => {
    const { tale, id, is } = open()
    await tale.start()
    click(tale, 15, 4)
    await wait(tale, 3)
    expect(tale.hurdle).toMatchObject({ found: true, perils: [{ name: 'Pit Trap' }] })
    expect(painted(tale)).toEqual(['trap'])
    void tale.goThrough()
    await wait(tale, 5)
    expect([is(), tale.hurdle?.found, tale.places[id('brana')]!.x < 7]).toEqual(['armed', undefined, true])
    void tale.goThrough()
    await wait(tale, 3)
    expect(is()).toBe('sprung')
  })
  it('noticing another on the way to the first stops them as well, and going on is still disarming the first', async () => {
    const { traps, ...hall } = (readScene(readFileSync(new URL('../../../scenes/hall-of-old-tricks.yaml', import.meta.url), 'utf8'), content) as Extract<ReadScene, { ok: true }>).scene
    const { tale, dice } = open({ ...hall, traps: traps.map((t) => ({ ...t, notice: t.key === 'pit' ? -20 : 90 })) })
    const armed = (key: string) => tale.game.world.game.zones[key]!.trap!.is
    await tale.start()
    click(tale, 11, 6)
    await wait(tale, 2)
    expect(tale.hurdle).toMatchObject({ found: true, perils: [{ zone: 'pit' }] })
    // The next one is easy to see from here.
    tale.game.world.game.secrets['blade']!.dc = -20
    void tale.disarm('pit')
    await wait(tale, 4)
    expect([tale.hurdle?.found, tale.hurdle?.perils[0]?.zone, tale.hurdle?.aim?.do]).toEqual([true, 'blade', 'trap'])
    dice(20, 20, 20)
    void tale.goThrough()
    await wait(tale, 6)
    expect([armed('pit'), tale.hurdle]).toEqual(['disarmed', null])
    dice(20, 20, 20)
    void tale.disarm('blade')
    await wait(tale, 9)
    expect([armed('blade'), tale.hurdle]).toEqual(['disarmed', null])
  })
  it('the best of them goes there and disarms it, by the button, the key or a click on it', async () => {
    for (const how of ['button', 'key', 'click']) {
      const { tale, game, dice, id, is } = open()
      await tale.start()
      if (how === 'click') game((w) => { w.state.secrets['trap']!.found = id('pell') })
      else { click(tale, 15, 4); await wait(tale, 3); expect(tale.disarmable).toMatchObject({ key: 'trap', who: id('pell') }) }
      dice(20, 20, 20)
      if (how === 'button') void tale.disarm('trap')
      if (how === 'key') taleKey({} as never, tale, { key: 'x', code: '', repeat: false, shiftKey: false, target: null } as never)
      if (how === 'click') {
        tale.point(tale.hitAt({ x: 8, y: 4 }))
        expect(tale.hint()).toMatchObject({ title: 'Pit Trap', lines: [expect.stringMatching(/^Disarm: .+, \d+%$/), expect.stringContaining('Goes off')] })
        click(tale, 8, 4)
      }
      await wait(tale, 6)
      expect([how, is(), tale.hurdle]).toEqual([how, 'disarmed', null])
    }
  })
  it('whoever has tried it is not sent again in games with one try, and the question says why', async () => {
    const { tale, game, id, is, dice } = open(wall, [{ tries: 'once' }])
    game((w) => { setTries(w, 'once') })
    await tale.start()
    click(tale, 15, 4)
    await wait(tale, 3)
    const { bonus, dc } = tale.disarmable!
    expect(tale.disarmTried).toEqual([])
    dice(dc - bonus - 1)
    void tale.disarm('trap')
    await wait(tale, 6)
    expect(is()).toBe('armed')
    click(tale, 15, 4)
    await wait(tale, 5)
    expect([tale.hurdle?.perils[0]?.zone, tale.disarmable, tale.disarmTried]).toEqual(['trap', null, [`${tale.nameOf(id('pell'))} has tried it already`]])
  })
  it('a chest with a known trap says so, and asks before it is opened', async () => {
    const { tale, game, id, is } = open({ objects: [{ kind: 'chest', key: 'box', at: [6.5, 3.5], state: 'closed' }], traps: [{ key: 'trap', trap: 'trap.arrow', guards: 'box', notice: 90 }] })
    await tale.start()
    game((w) => { w.state.secrets['trap']!.found = id('pell') })
    expect(painted(tale)).toEqual(['trap'])
    tale.point(tale.hitAt({ x: 6.5, y: 3.5 }))
    expect(tale.hint()!.lines).toContain('On it: Arrow Trap')
    click(tale, 6.5, 3.5)
    await wait(tale, 3)
    expect([is(), tale.guarded, tale.hurdle?.perils[0]?.name]).toEqual(['armed', true, 'Arrow Trap'])
    await wait(tale, 1)
    await tale.goThrough()
    await wait(tale, 1)
    expect([is(), tale.game.world.objects['box'], tale.hurdle]).toEqual(['sprung', 'open', null])
  })
})

describe('in a fight', () => {
  const fight = (known: boolean, first: string) => {
    const scene = SceneSchema.parse({ name: 'A trap', size: [18, 8], begins: 'fight', creatures: [...party, { key: 'orc', monster: 'creature.orc', at: [16, 4] }], traps: [{ key: 'trap', trap: 'trap.arrow', at: [3.5, 4.5], size: [1, 1], notice: 90 }] })
    const ready = prepare(scene, content, { seed: 1 })
    const begun = begin(scene, ready, content, footprint)
    if (!begun.ok) throw new Error(begun.reason)
    let { state } = change(begun.state, content, (w) => { if (known) w.state.secrets['trap']!.found = ready.ids['pell']! })
    for (let who = currentActor(state.encounter!); who !== ready.ids[first]; who = currentActor(state.encounter!)) {
      const done = execute(state, { type: 'end-turn', actor: who! }, content)
      if (done.status !== 'done') throw new Error(done.status)
      state = done.state
    }
    const session = new Session(content, { setActors() {}, async play() {}, skip() {} }, { scene, ids: ready.ids, state })
    const commander = new Commander(session)
    const { x, y } = Object.values(state.zones['trap']!.squares).map((s) => { const [x, y] = s.split(',').map(Number); return { x: x!, y: y! } })[0]!
    return { session, commander, hit: { actor: null, point: { x: x + 0.5, y: y + 0.5 }, square: { x, y }, thing: null } }
  }
  it('is neither painted nor told while nobody knows of it', () => {
    const { commander, session, hit } = fight(false, 'brana')
    commander.point(hit)
    expect(groundsOf(session.snapshot.shown, content)).toEqual({ views: [], zones: [] })
    expect(JSON.stringify(commander.hint() ?? '')).not.toContain('Trap')
    expect(commander.commandAt(hit)?.type).toBe('move')
  })
  it('whoever stands beside it and can disarms it with a click, and it says how likely that is', () => {
    const { commander, hit } = fight(true, 'brana')
    expect(commander.commandAt(hit)?.type).toBe('move')
    const pell = fight(true, 'pell')
    pell.session.adopt(change(pell.session.snapshot.state, content, (w) => { const id = pell.commander.actor!; const { encounter } = w.state; encounter!.positions[id] = { x: hit.square.x - 1, y: hit.square.y, layer: 0 } }).state)
    pell.commander.point(hit)
    expect(pell.commander.commandAt(hit)).toMatchObject({ type: 'disarm-trap', trap: 'trap' })
    expect(pell.commander.hint()).toMatchObject({ title: 'Arrow Trap', lines: [expect.stringMatching(/^Disarm: \d+%$/), expect.anything()] })
  })
})

describe('in the editor', () => {
  const editor = () => new Editor(content, new Catalog(BASE_ASSETS), SceneSchema.parse({ name: 'T', size: [12, 10], creatures: party, objects: [{ kind: 'chest', key: 'box', at: [6.5, 6.5] }, { kind: 'lever', key: 'lever', at: [9.5, 6.5], does: [{ set: 'pit', to: 'disarmed' }] }] }))
  const at = (x: number, y: number): Hit => ({ point: { x, y }, square: { x: Math.floor(x), y: Math.floor(y) }, actor: null, thing: null })
  const drag = (it: Editor, from: [number, number], to: [number, number]) => { it.press(at(...from), null); it.point(at(...to)); it.release() }
  it('a trap is drawn in whole squares, a click takes one square, and a click on a chest guards it', () => {
    const it = editor()
    it.use({ type: 'trap', trap: 'trap.pit' })
    drag(it, [2.3, 2.4], [3.6, 3.7])
    expect(it.scene.traps).toMatchObject([{ key: 'pit', trap: 'trap.pit', at: [3, 3], size: [2, 2] }])
    expect(it.selection).toEqual({ kind: 'trap', index: 0 })
    expect(it.overlays(false)).toMatchObject({ ground: [{ look: 'trap', squares: ['2,2', '3,2', '2,3', '3,3'] }] })
    it.use({ type: 'trap', trap: 'trap.arrow' })
    drag(it, [8.2, 2.2], [8.2, 2.2])
    it.use({ type: 'trap', trap: 'trap.arrow' })
    drag(it, [6.5, 6.5], [6.5, 6.5])
    expect(it.scene.traps.slice(1)).toMatchObject([{ key: 'arrow', at: [8.5, 2.5], size: [1, 1] }, { key: 'arrow-2', guards: 'box' }])
    const read = readScene(writeScene(it.scene), content)
    expect(read.ok && read.scene.traps).toEqual(it.scene.traps)
  })
  it('it moves by whole squares with what it hits, and goes with the chest it guards', () => {
    const it = editor()
    it.edit((s) => { s.traps = [SceneTrapSchema.parse({ key: 'pit', trap: 'trap.pit', at: [3, 3], size: [2, 2], area: { squares: ['5,5'] } }), SceneTrapSchema.parse({ key: 'arrow', trap: 'trap.arrow', guards: 'box' })] })
    it.use({ type: 'select' })
    drag(it, [2.5, 2.5], [3.8, 2.6])
    expect(it.scene.traps[0]).toMatchObject({ at: [4, 3], area: { squares: ['6,5'] } })
    it.choose([{ kind: 'object', index: 0 }])
    it.remove()
    expect(it.scene.traps.map((t) => t.key)).toEqual(['pit'])
    it.choose([{ kind: 'trap', index: 0 }])
    it.remove()
    expect([it.scene.traps, it.scene.objects[0]]).toMatchObject([[], { does: [] }])
  })
  it('is offered with everything else that can be placed', () => {
    const offered = thingsToPlace({ content, catalog: new Catalog(BASE_ASSETS), story: null, level: 1 }).filter((it) => it.group === 'Traps')
    expect(offered.map((it) => it.name)).toContain('Pit Trap')
  })
})
