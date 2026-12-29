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
  const desk = { wheel: null as { kind: string; picked: number | null } | null, setWheel(wheel: { kind: string; picked: number | null } | null) { this.wheel = wheel }, party: ['a', 'b'], selected: 'a', selecting: '', light: null, opened: null, dim() {}, select(id: string) { this.selecting = id } }
  const studio = { desk, pad: { ...IDLE_PAD }, setPad(next: object) { Object.assign(this.pad, next) }, tale: null, session: null, commander: null, editor: { scene: {}, tool: {} }, walks: () => false }
  const stage = { camera: { target: { x: 0, y: 0, z: 0 } }, pointing: false }
  const pilot = new Pilot(studio as unknown as Studio, stage as unknown as Stage)
  return { pilot, desk, studio, window }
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
