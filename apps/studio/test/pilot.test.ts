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
  const studio = { desk, pad: { ...IDLE_PAD }, setPad(next: object) { Object.assign(this.pad, next) }, tale: null, backstage: { combat: { banner: null } }, tray: { lanes: [] }, overture: { now: null }, session: null, commander: null, editor: { scene: {}, tool: {} }, walks: () => false }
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
  // Five places: the second hero is to the right and a little up.
  it.pilot.step(pad(true, 0.95, -0.31), 0.05)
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
  return { pilot, asked }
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
