import { beforeEach, expect, test, vi } from 'vitest'
import type { Stage } from '@fukuro/render'
import { Pilot } from '../src/pad/pilot.ts'
import { IDLE_PAD } from '../src/pad/view.ts'
import type { Studio } from '../src/studio.ts'

/** Just enough of a table for the keys: a wheel, a window that is open or not, and what is told to the screen. */
function table() {
  const window = { open: false }
  vi.stubGlobal('HTMLDialogElement', class {})
  vi.stubGlobal('document', { querySelector: () => (window.open ? { dataset: {}, querySelectorAll: () => [], closest: () => null, matches: () => false } : null), querySelectorAll: () => [] })
  const desk = { wheel: null as { kind: string; picked: number | null } | null, setWheel(wheel: { kind: string; picked: number | null } | null) { this.wheel = wheel }, party: ['a', 'b'], selected: 'a', selecting: '', light: null, opened: null, bestiary: { looking: null }, dim() {}, select(id: string) { this.selecting = id } }
  const studio = { recap: { fight: null, open: false, dark: false, holds: false, offered: false, now: null }, desk, pad: { ...IDLE_PAD }, setPad(next: object) { Object.assign(this.pad, next) }, tale: null, backstage: { combat: { banner: null } }, tray: { lanes: [] }, overture: { now: null }, session: null, commander: null, editor: { scene: {}, tool: {} }, walks: () => false }
  const stage = { camera: { target: { x: 0, y: 0, z: 0 }, distance: 10, look() {} }, pointing: false, setPointer() {}, toScreen: () => null }
  const pilot = new Pilot(studio as unknown as Studio, stage as unknown as Stage)
  return { pilot, desk, studio, window, stage }
}
beforeEach(() => { vi.unstubAllGlobals() })

test('a key that is only tapped leaves the wheel open, and takes nothing the mouse happens to lie on', () => {
  const { pilot, desk } = table()
  pilot.wheel('party', 'o')
  desk.setWheel({ kind: 'party', picked: 0 })
  pilot.step([], 0.05)
  pilot.keys.release('o')
  pilot.step([], 0.05)
  expect(desk.wheel).not.toBeNull()
  expect(desk.selecting).toBe('')
  // Tapped again, it closes.
  pilot.wheel('party', 'o')
  expect(desk.wheel).toBeNull()
})
test('a key that is held and let go takes what is pointed at', () => {
  const { pilot, desk } = table()
  pilot.wheel('party', 'o')
  pilot.step([], 0.4)
  desk.setWheel({ kind: 'party', picked: 1 })
  pilot.keys.release('o')
  pilot.step([], 0.05)
  expect(desk.wheel).toBeNull()
  expect(desk.selecting).toBe('b')
})
/** A controller with the right trigger held or not, and the left stick somewhere. */
const pad = (held: boolean, x = 0, y = 0) => [{ index: 0, id: 'Xbox', mapping: 'standard', connected: true, axes: [x, y, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held && i === 7, touched: false, value: held && i === 7 ? 1 : 0 })) }] as unknown as Parameters<Pilot['step']>[0]
function spinning() {
  const it = table()
  it.desk.setWheel({ kind: 'party', picked: null })
  // A button counts only after it has been seen at rest.
  it.pilot.step(pad(false), 0.05)
  it.pilot.step(pad(true), 0.05)
  // Eight places: the second hero is halfway between up and right.
  it.pilot.step(pad(true, 0.71, -0.71), 0.05)
  expect(it.desk.wheel?.picked).toBe(1)
  return it
}
test('the middle of a wheel is no choice: back there, letting go takes nothing', () => {
  const { pilot, desk } = spinning()
  for (let i = 0; i < 4; i++) pilot.step(pad(true), 0.05)
  expect(desk.wheel).toEqual({ kind: 'party', picked: null })
  pilot.step(pad(false), 0.05)
  expect(desk.wheel).toBeNull()
  expect(desk.selecting).toBe('')
})
test('a stick that springs back just before the trigger still means what it was on', () => {
  const { pilot, desk } = spinning()
  pilot.step(pad(true), 0.05)
  pilot.step(pad(false), 0.05)
  expect(desk.selecting).toBe('b')
})
test('the key that opens the wheel of weapon sets does not count as the button that closes it', () => {
  const { pilot } = table()
  pilot.wheel('sets', 'z')
  const now = pilot.keys.read(0.05)
  expect(now.held.has('b')).toBe(true)
  expect(now.pressed.has('b')).toBe(false)
})
test('whoever opened a page with a key and goes on with the mouse keeps the mouse', () => {
  const { pilot, studio, window } = table()
  window.open = true
  pilot.type({ key: 'Enter', shiftKey: false, repeat: false, target: null })
  pilot.keys.release('Enter')
  pilot.keys.clear()
  pilot.mouse()
  studio.setPad({ active: false })
  pilot.step([], 0.05)
  expect(studio.pad.active).toBe(false)
})

/** A fight above and below a bridge: the pointer of the controller, and what it points at. */
function bridge() {
  const { pilot, studio, stage } = table()
  const heights: Record<string, number | undefined> = { hero: undefined, above: 10, below: undefined }
  const places: Record<string, { x: number; y: number }> = { hero: { x: 2, y: 2 }, above: { x: 5, y: 2 }, below: { x: 5, y: 2 } }
  const creatures = { hero: { items: [], feats: [] }, above: { items: [] }, below: { items: [] } }
  const asked: { x: number; y: number; height?: number }[] = []
  const commander = {
    actor: 'hero', armed: null, chosen: [], session: { snapshot: { state: { party: [], encounter: { positions: places }, creatures } }, messages: { all: [] }, scene: { size: [12, 12] }, score: { open: false, notes: [], undo: () => false } },
    aiming: () => null, aimsAtCorner: () => false, targets: () => ['above', 'below'], targetsAcross: () => ['above', 'below'], hit: null,
    middleOf: (id: string) => ({ x: places[id]!.x + 0.5, y: places[id]!.y + 0.5, ...(heights[id] ? { height: heights[id] } : {}) }),
    hitAt(point: { x: number; y: number; height?: number }) { asked.push(point); return { point, square: { x: Math.floor(point.x), y: Math.floor(point.y) }, actor: null, thing: null } },
  }
  Object.assign(studio, { dreams: { holds: false }, commander, table: commander, mode: 'play', point(hit: never) { commander.hit = hit }, session: commander.session, settings: {} })
  Object.assign(studio.desk, { unpeek() {}, bestiary: { looking: null, foes: [] } })
  Object.assign(stage.camera, { yaw: 0, target: { x: 5.5, y: 0, z: 2.5 }, loose: false, moving: false })
  stage.toScreen = (() => ({ x: 0, y: 0 })) as never
  return { pilot, asked, studio: studio as typeof studio & { commander: typeof commander | null } }
}
test('in a fight the pointer knows the floor of whoever it goes to, above or below, and stays on it', () => {
  const { pilot, asked } = bridge()
  const press = (...buttons: number[]) => { const it = pad(false) as unknown as { buttons: { pressed: boolean; value: number }[] }[]; for (const i of buttons) Object.assign(it[0]!.buttons[i]!, { pressed: true, value: 1 }); return it as unknown as Parameters<Pilot['step']>[0] }
  pilot.step(press(), 0.05)
  // From nobody to the first one, who stands on the bridge.
  pilot.step(press(5), 0.05)
  for (let i = 0; i < 5; i++) pilot.step(press(), 0.05)
  expect(asked.at(-1)).toMatchObject({ x: 5.5, y: 2.5, height: 10 })
  // The stick moves it to the next square: it is still up there.
  pilot.step(pad(false, 1, 0), 0.2)
  for (let i = 0; i < 8; i++) pilot.step(press(), 0.05)
  expect(asked.at(-1)!.x).toBeGreaterThan(5.5)
  expect(asked.at(-1)).toMatchObject({ height: 10 })
})

/** The log is open, and the light is not in it: a new turn has led it away. */
function withLog<T extends { studio: object }>(it: T) {
  const studio = Object.assign(it.studio, { side: 'log' as 'log' | 'numbers' | null, showSide(side: 'log' | 'numbers' | null) { studio.side = side } })
  return studio
}
test('in a fight B closes the log when it has nothing else to do, and View says that it does so, too', () => {
  const it = bridge()
  const studio = withLog(it)
  const deeds = () => (it.studio as unknown as Studio).deeds!()
  expect(deeds().b?.words).toBe('Close the log')
  expect(deeds().back).toMatchObject({ words: 'Close the log' })
  expect(deeds().back?.quiet).toBeFalsy()
  deeds().b!.run!()
  expect(studio.side).toBeNull()
  expect(deeds().b?.words).toBe('')
  expect(deeds().back?.words).toBe('Combat log')
})
test('B takes back what is armed before it closes the log', () => {
  const it = bridge()
  const studio = withLog(it)
  Object.assign(it.studio.commander!, { armed: { kind: 'attack' } })
  Object.assign(it.studio.desk, { unaim: () => true })
  expect((it.studio as unknown as Studio).deeds!().b?.words).toBe('Back')
  ;(it.studio as unknown as Studio).deeds!().b!.run!()
  expect(studio.side).toBe('log')
})

/** Three of the party stand around on the road, and a blessing asks for whom it is. */
function forWhom({ offersAll = false } = {}) {
  const it = table()
  const at: Record<string, { x: number; y: number; height: number }> = { a: { x: 5, y: 5, height: 0 }, b: { x: 7, y: 5, height: 0 }, c: { x: 3, y: 5, height: 0 } }
  const steered: unknown[] = []
  const clicked: (string | null)[] = []
  const middleOf = (id: string) => at[id]!
  const tale = {
    roaming: true, leader: 'a', hit: null as { actor: string | null } | null, strike: null, armed: false, aims: true, chosen: 0, finish: offersAll ? 'For everybody' : null, inRounds: false, busy: false, walking: false, hurdle: null, disarmable: null, lines: [], sneaking: false,
    offersAll, confirm: () => { clicked.push('everybody'); tale.deed = null; tale.aims = false },
    deed: { who: 'a', ability: { key: 'guidance', name: 'Guidance' }, whom: [], count: 1, chosen: [] as string[] } as object | null,
    middleOf, targets: () => ['a', 'b', 'c'], marks: () => ['a', 'b', 'c'].map((actor) => ({ actor, point: at[actor], square: null, thing: null })), ahead: () => null,
    aim: (hit: { actor: string } | null) => (hit?.actor ? { do: tale.deed ? 'aid' : 'talk', id: hit.actor } : null), canTakeAll: () => false,
    steer: (way: unknown) => void (way && steered.push(way)), hitAt: () => ({ actor: null }), deps: { ground: { locate: () => null } },
    click: (hit: { actor: string } | null) => { clicked.push(hit?.actor ?? null); tale.deed = null; tale.aims = false },
  }
  Object.assign(it.desk, { party: ['a', 'b', 'c'], onTheRoad: true, preparing: { isThere: false }, unpeek() {}, leaveBar: () => false, next: () => void (tale.deed = null) })
  Object.assign(it.studio, { tale, settings: {}, dreams: { holds: false }, commander: { actor: null, armed: null }, editor: { scene: { size: [20, 20] } }, point: (hit: typeof tale.hit) => void (tale.hit = hit), firstHint: null })
  Object.assign(it.stage, { focus() {}, camera: { target: { x: 5, y: 0, z: 5 }, distance: 10, yaw: 0, loose: false, camera: { position: { length: () => 10 } }, look(x: number, z: number) { Object.assign(this.target, { x, z }) } } })
  const press = (...buttons: number[]) => { const one = pad(false) as unknown as { buttons: { pressed: boolean; value: number }[] }[]; for (const i of buttons) Object.assign(one[0]!.buttons[i]!, { pressed: true, value: 1 }); return one as unknown as Parameters<Pilot['step']>[0] }
  const step = (now: Parameters<Pilot['step']>[0], times = 1) => { for (let i = 0; i < times; i++) it.pilot.step(now, 0.05) }
  step(press())
  // Any button wakes the controller. This one only shows more of the screen.
  step(press(11))
  step(press(), 8)
  return { ...it, tale, steered, clicked, press, step }
}
test('while something asks for whom it is, the stick goes to somebody else and nobody walks', () => {
  const { tale, steered, clicked, press, step } = forWhom()
  expect(tale.hit?.actor).toBe('a')
  step(pad(false, 1, 0), 8)
  step(press(), 8)
  expect(steered).toEqual([])
  expect(tale.hit?.actor).toBe('b')
  // Let go far away from everybody, it still rests on somebody.
  step(pad(false, -1, 0), 40)
  step(press(), 8)
  expect(tale.hit?.actor).toBe('c')
  step(press(0))
  expect(clicked).toEqual(['c'])
  // Afterwards the stick walks again.
  step(press())
  step(pad(false, 1, 0), 2)
  expect(steered.length).toBeGreaterThan(0)
})
test('what can be for everybody means everybody at first, and A does what looks chosen', () => {
  const { tale, clicked, press, step, studio } = forWhom({ offersAll: true })
  expect([tale.hit, studio.pad.everybody]).toEqual([null, true])
  expect((studio as unknown as Studio).deeds!().a?.words).toBe('For everybody')
  step(press(0))
  expect(clicked).toEqual(['everybody'])
  step(press(), 2)
  expect(studio.pad.everybody).toBe(false)
})
for (const [by, buttons, x] of [['a trigger', [7], 0], ['a shoulder button', [5], 0], ['the stick', [], 1]] as const) test(`${by} goes from everybody to one hero, and then A means only them`, () => {
  const { tale, clicked, press, step, studio } = forWhom({ offersAll: true })
  step(x ? pad(false, x, 0) : press(...buttons), x ? 8 : 1)
  step(press(), 8)
  expect(studio.pad.everybody).toBe(false)
  const one = tale.hit!.actor
  expect(['a', 'b', 'c']).toContain(one)
  // Y still is for all of them.
  expect((studio as unknown as Studio).deeds!().y?.words).toBe('For everybody')
  step(press(0))
  expect(clicked).toEqual([one])
})
test('while something asks for whom it is, the triggers go to another hero and do not put it away', () => {
  const { tale, press, step } = forWhom()
  step(press(7))
  step(press(), 2)
  expect(tale.deed).not.toBeNull()
  expect(tale.hit?.actor).toBe('b')
  step(press(6))
  step(press(), 2)
  step(press(6))
  step(press(), 2)
  expect(tale.hit?.actor).toBe('c')
})

/** The road again after a fight. The stick press before it has turned the pointer on. */
function afterFight(press: number) {
  const it = forWhom()
  const { tale } = it
  Object.assign(tale, { deed: null, aims: false, fighting: false })
  const walks = () => { const before = it.steered.length; it.step(it.press()); it.step(pad(false, 1, 0), 3); it.step(it.press(), 2); return it.steered.length > before }
  expect(walks()).toBe(true)
  it.step(it.press(press))
  it.step(it.press())
  expect(walks()).toBe(false)
  const fight = (mouse = false) => {
    const { commander } = it.studio
    Object.assign(tale, { fighting: true, roaming: false })
    Object.assign(it.studio, { commander: null, table: { hit: null, point() {}, hitAt: () => ({ actor: null, point: null }) } })
    it.step(it.press(), 4)
    if (mouse) (it.studio.setPad({ active: false }), it.step([], 2))
    Object.assign(tale, { fighting: false })
    Object.assign(it.studio, { commander, table: null })
  }
  return { ...it, walks, fight }
}
test('B ends pointing and says so, in the words of the stick press, and the stick walks again', () => {
  const { walks, step, press, studio, desk } = afterFight(10)
  Object.assign(studio, { side: null })
  Object.assign(desk, { unaim() {} })
  const deeds = () => (studio as unknown as Studio).deeds!()
  expect([deeds().b?.words, deeds().ls?.words]).toEqual(['Move', 'Move'])
  step(press(1))
  step(press())
  expect(walks()).toBe(true)
  // It only ends it: another press does not bring the pointer back.
  expect(deeds().b?.words).toBe('')
  step(press(1))
  step(press())
  expect(walks()).toBe(true)
})
test('what B has to do otherwise comes before the end of pointing', () => {
  const it = afterFight(10)
  const { tale, walks, step, press } = it
  const studio = withLog(it)
  const words = () => (studio as unknown as Studio).deeds!().b?.words
  const b = () => { step(press(1)); step(press()) }
  Object.assign(studio, { firstHint: {}, readHint: () => void Object.assign(studio, { firstHint: null }) })
  Object.assign(it.desk, { unaim: () => Object.assign(tale, { deed: null, aims: false }) })
  Object.assign(tale, { deed: { who: 'a', ability: { key: 'guidance', name: 'Guidance' }, whom: [], count: 1, chosen: [] }, aims: true })
  step(press())
  for (const first of ['Back', 'Got it', 'Close the log']) {
    expect(words()).toBe(first)
    b()
  }
  expect(words()).toBe('Move')
  expect(walks()).toBe(false)
  b()
  expect(walks()).toBe(true)
})
test('after a fight the stick walks again, whatever it did before', () => {
  const { tale, walks, fight, step, press } = afterFight(10)
  fight()
  tale.roaming = true
  step(press())
  expect(walks()).toBe(true)
})
test('the stick also walks when what the fight has left opens first, or the fight ended with the mouse in hand', () => {
  const { tale, walks, fight, step, press } = afterFight(10)
  fight(true)
  step([], 5)
  // The window with the loot is gone.
  tale.roaming = true
  step(press(10), 1)
  step(press(), 8)
  expect(walks()).toBe(true)
})
test('a press that was still meant for the fight does not turn the pointer on', () => {
  for (const button of [10, 14]) {
    const { tale, walks, fight, step, press } = afterFight(10)
    fight()
    tale.roaming = true
    step(press())
    step(press(button))
    step(press(), 8)
    expect(walks()).toBe(true)
    // A moment later it means what it says.
    step(press(button))
    step(press())
    expect(walks()).toBe(false)
  }
})
