import { RESTING } from '@fukuro/body'
import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three/webgpu'
import { expect, test } from 'vitest'
import { speakWith } from '../src/speaking-model.ts'

function meshWith(...names: string[]): Mesh {
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3))
  shape.morphAttributes.position = names.map((name) => Object.assign(new Float32BufferAttribute(9, 3), { name }))
  return new Mesh(shape)
}
const strong = (mesh: Mesh, name: string) => mesh.morphTargetInfluences![mesh.morphTargetDictionary![name]!]!

test('a model with the usual targets speaks, on all of its meshes, and is as before at the end', () => {
  const [head, inside, model] = [meshWith('jawOpen', 'mouthPucker', 'mouthPress', 'smirk'), meshWith('jawOpen'), new Group()]
  model.add(head, inside)
  head.morphTargetInfluences![3] = 0.4
  const speak = speakWith(model)!
  speak({ ...RESTING, open: 1 }, 1)
  expect(strong(head, 'jawOpen')).toBeGreaterThan(0.5)
  expect(strong(inside, 'jawOpen')).toBe(strong(head, 'jawOpen'))
  expect(strong(head, 'mouthPress')).toBe(0)
  speak({ ...RESTING, shut: 1 }, 1)
  expect([strong(head, 'jawOpen'), strong(head, 'mouthPress')]).toEqual([0, 1])
  speak({ ...RESTING, open: 0.4, wide: -1 }, 1)
  expect(strong(head, 'mouthPucker')).toBeGreaterThan(0.5)
  speak({ ...RESTING, open: 1, wide: -1 }, 0)
  expect(['jawOpen', 'mouthPucker', 'mouthPress'].map((it) => Math.abs(strong(head, it)))).toEqual([0, 0, 0])
  // What is not of the mouth belongs to somebody else.
  expect(strong(head, 'smirk')).toBe(0.4)
})

test('left and right halves of a target move together', () => {
  const head = meshWith('jawOpen', 'mouthStretchLeft', 'mouthStretch_R')
  speakWith(head)!({ ...RESTING, wide: 1 }, 1)
  expect(strong(head, 'mouthStretchLeft')).toBeGreaterThan(0)
  expect(strong(head, 'mouthStretch_R')).toBe(strong(head, 'mouthStretchLeft'))
})

test('a model without a jaw to open cannot speak', () => {
  expect(speakWith(new Group().add(meshWith('mouthSmile')))).toBeNull()
})
