import { TAIL, WINGS } from '@fukuro/movement'
import { Box3, type Object3D } from 'three/webgpu'
import { expect, test } from 'vitest'
import { extrasOf, TAIL_KINDS, WING_KINDS } from '../src/extras.ts'

const joints = { Hips: [0, 0.98, 0], Spine: [0, 1.3, -0.01] } as Record<string, [number, number, number]>
const grow = (look: Record<string, unknown>) => extrasOf(look, '#6b3a1e').map((it) => it(new Float32Array(), joints, 1))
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
test('nobody grows what nobody has told them, or what does not exist', () => {
  expect(grow({})).toEqual([])
  expect(grow({ wings: 'none', tail: 'mermaid' })).toEqual([])
})
