import { expect, test } from 'vitest'
import { aimOf, BELOW_WORDS, frameAll, frameBelow, inPicture, TableCamera, type Cue, type Limits, type Place } from '../src/index.ts'

const degrees = (n: number) => (n * Math.PI) / 180
const LIMITS: Limits = { near: 6, far: 40, pitch: { near: degrees(20), far: degrees(50) } }
const lens = (aspect = 16 / 9, yaw = 45) => ({ fov: degrees(28), aspect, yaw: degrees(yaw) })
const tilt = (zoom: number) => degrees(20 + (30 * (zoom - 6)) / 34)
const at = (x: number, y: number): Place => ({ x, y, tall: 1.2 })

test('somebody close by: the camera stays where it is', () => {
  expect(frameAll([at(20, 20), at(22, 20)], 19, LIMITS, tilt(19), lens())).toEqual({ at: { x: 20, y: 20 }, zoom: 19 })
})
test('farther away it moves over first, and keeps its distance', () => {
  const { at: middle, zoom } = frameAll([at(20, 20), at(29, 20)], 19, LIMITS, tilt(19), lens())
  expect(zoom).toBe(19)
  expect(middle.x).toBeGreaterThan(20)
  expect(middle.x).toBeLessThanOrEqual(24.5)
})
test('whatever the shape of the window and the side it is seen from, both are in the picture', () => {
  for (const aspect of [9 / 16, 4 / 3, 16 / 10, 16 / 9, 2.44, 32 / 9]) for (const yaw of [0, 45, 90, 200, 315]) for (const [dx, dy] of [[12, 0], [0, 12], [-9, 9], [5, -11]] as const) {
    const both: [Place, Place] = [at(30, 30), at(30 + dx, 30 + dy)]
    const found = frameAll(both, 12, LIMITS, tilt(12), lens(aspect, yaw))
    // A phone held upright is too narrow for some of it: then the middle between them.
    if (aspect < 1 && found.zoom === 40) continue
    for (const place of both) expect(inPicture(place, found.at, found.zoom, tilt(found.zoom), lens(aspect, yaw)), `${aspect} ${yaw} ${dx},${dy}`).toBe(true)
  }
})
test('too far for any camera: the middle between them, and no farther back than allowed', () => {
  expect(frameAll([at(0, 0), at(80, 0)], 12, LIMITS, tilt(12), lens())).toEqual({ at: { x: 40, y: 0 }, zoom: 40 })
})
test('it comes back to where the player had it, unless they have changed it meanwhile', () => {
  const camera = new TableCamera()
  camera.setBounds([90, 90])
  camera.setPicture(1600, 900, { left: 0, right: 0, top: 0, bottom: 0 })
  camera.setLimits(LIMITS)
  camera.zoom(10 / camera.distance)
  camera.include([at(30, 30), at(50, 30)])
  expect(camera.distance).toBeGreaterThan(10)
  expect(camera.away).toBe(true)
  camera.comeBack()
  expect(camera.distance).toBeCloseTo(10)
  camera.include([at(30, 30), at(50, 30)])
  camera.zoom(0.9)
  const chosen = camera.distance
  camera.comeBack()
  expect(camera.distance).toBe(chosen)
})
test('a spell is followed to where it lands, before it flies', () => {
  const film: Cue[][] = [
    [{ type: 'cast', who: 'imp', color: '#f00' }],
    [{ type: 'projectile', from: 'imp', to: { x: 9, y: 4 }, look: 'orb', color: '#f00' }],
    [{ type: 'burst', squares: ['8,3', '9,3', '8,4'], color: '#f00' }],
    [{ type: 'strike', who: 'rat', target: 'liz', style: 'bite' }],
  ]
  const first = aimOf(film, 0)!
  expect(first.who).toEqual(['imp'])
  expect(first.at).toContainEqual({ x: 9, y: 4 })
  expect(first.at).toContainEqual({ x: 9.5, y: 4.5 })
  expect(first.at).not.toContain('liz')
  expect(aimOf(film, 2)).toBeNull()
  expect(aimOf(film, 3)).toEqual({ who: ['rat'], at: ['liz'] })
})
test('a spell on oneself aims at nobody else', () => {
  expect(aimOf([[{ type: 'cast', who: 'liz', color: '#fff' }], [{ type: 'flash', who: 'liz', color: '#fff' }]], 0)).toEqual({ who: ['liz'], at: [] })
})
test('what somebody finds lies below the words, from every side, and the finder is there too if they are near', () => {
  for (const yaw of [0, 45, 90, 200, 315]) for (const height of [0, 2]) {
    const [seen, low] = [lens(2.44, yaw), { ...at(30, 30), height, tall: 0 }]
    const ahead = (n: number) => at(30 - n * Math.sin(seen.yaw), 30 - n * Math.cos(seen.yaw))
    const { at: middle, both } = frameBelow(low, ahead(4), 19, tilt(19), seen)
    expect(both).toBe(true)
    // Whoever stands nearer to the camera is under the actions.
    expect(frameBelow(low, ahead(-6), 19, tilt(19), seen).both).toBe(false)
    for (const [bottom, there] of [[BELOW_WORDS + 0.01, true], [BELOW_WORDS - 0.01, false]] as const) expect(inPicture(low, middle, 19, tilt(19), seen, { side: 0.9, top: 0.9, bottom }), `${yaw} ${height}`).toBe(there)
    expect(frameBelow(low, at(60, 60), 19, tilt(19), seen).both).toBe(false)
  }
})
