import { EARS, TAIL, WINGS } from '@fukuro/movement'
import { Box3, type Object3D, SphereGeometry, Vector3 } from 'three/webgpu'
import { expect, test } from 'vitest'
import { EAR_KINDS, extrasOf, TAIL_KINDS, WING_KINDS } from '../src/extras.ts'

const joints = { Hips: [0, 0.98, 0], Spine: [0, 1.3, -0.01], Head: [0, 1.5, 0] } as Record<string, [number, number, number]>
/** A round head, for ears to stand on. */
const skin = new Float32Array(new SphereGeometry(0.11, 24, 24).translate(0, 1.6, 0).getAttribute('position').array)
const grow = (look: Record<string, unknown>) => extrasOf(look, '#6b3a1e').map((it) => it(new Float32Array(), joints, 1, skin, skin))
const namesIn = (thing: Object3D) => { const names: string[] = []; thing.traverse((it) => { if (it.name) names.push(it.name) }); return names }

test.each(WING_KINDS.map((it) => it.id))('wings of the kind "%s" hang on the chest and have the names that movements turn', (wings) => {
  const grown = grow({ wings })
  expect(grown.map((it) => it.bone)).toEqual(['Spine', 'Spine'])
  expect(grown.flatMap((it) => namesIn(it.thing))).toEqual(expect.arrayContaining([...WINGS]))
  const [left, right] = grown.map((it) => new Box3().setFromObject(it.thing))
  expect(left!.max.x).toBeGreaterThan(0.3)
  expect(right!.min.x).toBeLessThan(-0.3)
})
test.each(TAIL_KINDS.map((it) => it.id))('a tail of the kind "%s" hangs on the hips, behind them', (tail) => {
  const [grown] = grow({ tail })
  expect(grown!.bone).toBe('Hips')
  expect(namesIn(grown!.thing)).toEqual(expect.arrayContaining([...TAIL]))
})
test.each(EAR_KINDS.map((it) => it.id))('ears of the kind "%s" hang on the head, one on each side, and have the names that movements turn', (ears) => {
  const grown = grow({ ears })
  expect(grown.map((it) => it.bone)).toEqual(['Head', 'Head'])
  expect(grown.flatMap((it) => namesIn(it.thing))).toEqual(expect.arrayContaining([...EARS]))
  const [left, right] = grown.map((it) => new Box3().setFromObject(it.thing))
  expect(left!.getCenter(new Vector3()).x).toBeGreaterThan(0.02)
  expect(right!.getCenter(new Vector3()).x).toBeLessThan(-0.02)
})
test('claws hang on both hands, at the tips of the fingers', () => {
  // A ball of skin where the left middle finger ends, and its mirror.
  const ball = new SphereGeometry(0.02, 24, 24).getAttribute('position').array
  const tips = new Float32Array([1, -1].flatMap((side) => [...ball].map((n, i) => (i % 3 === 0 ? (n + 0.55) * side : i % 3 === 1 ? n + 0.852 : n + 0.079))))
  const grown = extrasOf({ claws: '#2a211c' }, '#6b3a1e').map((it) => it(new Float32Array(), joints, 1, tips, tips))
  expect(grown.map((it) => it.bone)).toEqual(['LeftHand', 'RightHand'])
  const [left, right] = grown.map((it) => new Box3().setFromObject(it.thing))
  expect(left!.min.x).toBeGreaterThan(0.45)
  expect(right!.max.x).toBeLessThan(-0.45)
  expect(extrasOf({ claws: 'none' }, '#6b3a1e')).toEqual([])
})
test('nobody grows what nobody has told them, or what does not exist', () => {
  expect(grow({})).toEqual([])
  expect(grow({ wings: 'none', tail: 'mermaid', ears: 'donkey' })).toEqual([])
})
