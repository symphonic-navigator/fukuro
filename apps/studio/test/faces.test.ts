import { expect, test } from 'vitest'
import type { Look, Wish } from '@fukuro/render'
import { creatureShot, Faces, roomFor, shotOf, sitterOf } from '../src/faces.ts'

const look: Look = { asset: 'figure.person-woman', skin: '#d9a07a', hair: '#442211', style: 'braid', clothes: 'plate', weapon: 'greatsword', size: 2, calm: true }
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))
/** Photos that are ready when the test says so. */
function camera() {
  const taken: { wish: Wish; done: (picture: string | null) => void }[] = []
  let told = 0
  const faces = new Faces(() => ({ of: (wish) => new Promise((done) => taken.push({ wish, done })) }), () => { told++ })
  return { faces, taken, told: () => told }
}

test('only what a photo shows makes a new one', () => {
  expect(sitterOf(look)).toEqual({ asset: 'figure.person-woman', skin: '#d9a07a', hair: '#442211', style: 'braid', clothes: 'plate' })
  expect(sitterOf({ ...look, weapon: 'dagger', size: 1 })).toEqual(sitterOf(look))
  expect(sitterOf({ ...look, hair: '#ffffff' })).not.toEqual(sitterOf(look))
  expect(sitterOf(look, 'grim')).toMatchObject({ expression: 'grim' })
})
test('whoever has no face to photograph is drawn', () => {
  expect(sitterOf({ asset: 'figure.dire-rat' })).toBeNull()
})
test('a creature with a figure of its own shows its head in small places and all of it in large ones, and people and those with a drawn face are not', () => {
  const adder = { asset: 'figure.adder', size: 0.4, calm: true, color: '#553311' }
  expect(creatureShot(adder)).toEqual({ look: { asset: 'figure.adder', color: '#553311' }, pixels: 256, head: true })
  expect(creatureShot(adder, false, true)).toEqual({ look: { asset: 'figure.adder', color: '#553311' }, pixels: 256 })
  expect(creatureShot({ asset: 'figure.humanoid', weapon: 'sword' })).toBeNull()
  expect(creatureShot(look)).toBeNull()
})
test('a figure of its own that says it has a face is photographed like a person', () => {
  const mine = { asset: 'figure.captain', size: 1.1, coat: '#223344' }
  expect(sitterOf(mine, 'grim', undefined, true)).toEqual({ asset: 'figure.captain', coat: '#223344', expression: 'grim' })
  expect(creatureShot(mine, true)).toBeNull()
})
test('a halo and horns show in the eyes and above the head, and get room for it', () => {
  expect(sitterOf(look, 'calm', 'halo')).toMatchObject({ grown: 'halo', iris: 'plain', eyeGlow: 'glowing' })
  expect(sitterOf(look, 'calm', 'horns')).toMatchObject({ grown: 'horns', iris: 'plain', eyeGlow: 'glowing' })
  expect(shotOf({}, roomFor(look, 'horns')).zoom).toBeLessThan(shotOf({}, roomFor(look)).zoom)
  // So do the ears of an animal.
  expect(roomFor({ ...look, ears: 'cat' })).toBeLessThan(roomFor(look))
})
test('without wishes the camera and the lamp stand where they usually do', () => {
  expect(shotOf({})).toMatchObject({ turn: 20, tilt: 0, zoom: 1, light: { around: 35, behind: 45 } })
  expect(shotOf({ turn: -30, light: { behind: 80 } })).toMatchObject({ turn: -30, light: { around: 35, behind: 80 } })
})
test('a photo is taken once, and everybody hears when it is there', async () => {
  const { faces, taken, told } = camera()
  const wish: Wish = { look: sitterOf(look)! }
  expect([faces.find('a', wish), faces.find('b', wish)]).toEqual([undefined, undefined])
  expect(taken).toHaveLength(1)
  taken[0]!.done('one')
  await settled()
  expect([faces.find('a', wish), told()]).toEqual(['one', 1])
})
test('nobody loses their face while the next photo is taken, and the next one is taken early', async () => {
  const { faces, taken } = camera()
  const [calm, hurt]: Wish[] = [{ look: sitterOf(look)! }, { look: sitterOf(look, 'hurt')! }]
  faces.find('a', calm!, hurt)
  expect(taken).toHaveLength(1)
  taken[0]!.done('calm')
  await settled()
  faces.find('a', calm!, hurt)
  expect(taken.map((it) => it.wish)).toEqual([calm, hurt])
  // Before it is there, the calm face stays. For somebody else there is none yet.
  expect([faces.find('a', hurt!), faces.find('b', hurt!)]).toEqual(['calm', undefined])
  taken[1]!.done('hurt')
  await settled()
  expect(faces.find('a', hurt!)).toBe('hurt')
})
test('a photo that cannot be taken is not tried again and again', async () => {
  const { faces, taken } = camera()
  const wish: Wish = { look: sitterOf(look)! }
  faces.find('a', wish)
  taken[0]!.done(null)
  await settled()
  expect([faces.find('a', wish), taken.length]).toEqual([undefined, 1])
})
