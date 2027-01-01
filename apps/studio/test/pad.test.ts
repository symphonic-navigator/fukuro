import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { IDLE_PAD, looksSame } from '../src/pad/view.ts'
import { carries, drawn, follow, glide, settle, neighbour, reads, towards } from '../src/pad/steer.ts'

test('the pointer glides as seen on the screen, whichever way the camera looks', () => {
  // Yaw 0 looks toward smaller y: stick up means smaller y, stick right means greater x.
  const up = glide({ x: 5, y: 5 }, { x: 0, y: -1 }, 0, 1, [20, 20])
  expect([up.x, up.y]).toEqual([5, 4])
  // A quarter turn further the camera stands at greater x and looks toward smaller x.
  const turned = glide({ x: 5, y: 5 }, { x: 0, y: -1 }, Math.PI / 2, 1, [20, 20])
  expect(turned.x).toBeCloseTo(4)
  expect(turned.y).toBeCloseTo(5)
  expect(glide({ x: 1, y: 1 }, { x: -1, y: 0 }, 0, 9, [20, 20]).x).toBe(0)
})
test('the camera comes along only when the pointer leaves the middle', () => {
  expect(follow({ x: 5, y: 5 }, { x: 7, y: 5 }, 3)).toEqual({ x: 5, y: 5 })
  expect(follow({ x: 5, y: 5 }, { x: 10, y: 5 }, 3)).toEqual({ x: 7, y: 5 })
})
test('a pointer that rests settles on the creature beside it, or on the square', () => {
  const ogre = { x: 6, y: 6, reach: 1 }
  expect(settle({ x: 6.8, y: 6.3 }, [ogre], false)).toEqual({ x: 6, y: 6 })
  expect(settle({ x: 9.8, y: 6.3 }, [ogre], false)).toEqual({ x: 9.5, y: 6.5 })
  // Bursts are aimed at the corners between squares.
  expect(settle({ x: 9.8, y: 6.3 }, [ogre], true)).toEqual({ x: 10, y: 6 })
})
test('while walking around, a pointer that rests is drawn to the closest thing, and otherwise stays where it is', () => {
  const [door, lever] = [{ x: 6, y: 6, reach: 0.8 }, { x: 7, y: 6, reach: 0.8 }]
  expect(drawn({ x: 6.6, y: 6 }, [door, lever])).toBe(lever)
  expect(drawn({ x: 6.4, y: 6.1 }, [door, lever])).toBe(door)
  expect(drawn({ x: 9.83, y: 6.3 }, [door, lever])).toBeNull()
})
test('the shoulder buttons go around the targets', () => {
  expect(neighbour(['a', 'b', 'c'], 'c', 1)).toBe('a')
  expect(neighbour(['a', 'b', 'c'], 'a', -1)).toBe('c')
  expect(neighbour(['a', 'b', 'c'], null, 1)).toBe('a')
  expect(neighbour([], null, 1)).toBeNull()
})
test('the cross goes to whoever is that way on the screen, and rather straight on than to the side', () => {
  const [near, far, above] = [{ x: 60, y: 90 }, { x: 200, y: 10 }, { x: 0, y: -80 }]
  expect(towards({ x: 0, y: 0 }, [near, far, above], 'right')).toBe(far)
  expect(towards({ x: 0, y: 0 }, [near, far, above], 'up')).toBe(above)
  expect(towards({ x: 0, y: 0 }, [near, far, above], 'left')).toBeNull()
})
test('pointing around does not draw the screen anew', () => {
  const first = { ...IDLE_PAD, active: true, hud: true }
  expect(looksSame(first, { ...first, at: { x: 3, y: 4 } })).toBe(true)
})
test('a stick that was pushed for something else counts again once it rested or clearly turned', () => {
  const walking = { x: 0, y: -1 }
  expect(carries(walking, { x: 0.3, y: -0.9 })).toBe(true)
  expect(carries(walking, { x: 0, y: -0.2 })).toBe(true)
  expect(carries(walking, { x: 0, y: 0 })).toBe(false)
  expect(carries(walking, { x: 1, y: -0.2 })).toBe(false)
  expect(carries(walking, { x: 0, y: 1 })).toBe(false)
})
test('a text that leaves nothing to choose is read with either thumb', () => {
  const rest = { left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, held: new Set<string>() }
  expect(reads(rest)).toBe(0)
  expect(reads({ ...rest, right: { x: 0, y: -0.5 } })).toBe(-0.5)
  expect(reads({ ...rest, left: { x: 0.1, y: 1 } })).toBe(1)
  expect(reads({ ...rest, left: { x: 1, y: 0.3 } })).toBe(0)
  expect(reads({ ...rest, held: new Set(['up']) })).toBe(-1)
  expect(reads({ ...rest, held: new Set(['down']) })).toBe(1)
})
test('no window takes Start for itself: in a finished game it opens the menu, and the window would never hear of it', () => {
  const root = new URL('../../../', import.meta.url)
  const taken = ['apps/studio/src', 'apps/player', 'packages/ui/src', 'packages/game/src'].flatMap((dir) => readdirSync(new URL(dir, root), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.tsx') && !/node_modules|dist/.test(file)).map((file) => `${dir}/${file}`)).filter((file) => /data-ui-key=("start"|\{[^}]*'start')/.test(readFileSync(new URL(file, root), 'utf8')))
  expect(taken).toEqual([])
})
