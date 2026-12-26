// Scenes that can be read and still make no sense.
import { expect, it } from 'vitest'
import { groundOf, sceneFaults, SceneSchema } from '../src/index.ts'

const faults = (raw: object) => { const scene = SceneSchema.parse({ name: 'x', size: [20, 10], creatures: [{ key: 'a', monster: 'creature.goblin', at: [2, 2] }, { key: 'b', monster: 'creature.goblin', at: [3, 2] }], ...raw }); return sceneFaults(scene, groundOf(scene, () => ({ blocks: 'sight', x: 0, y: 0 })), { 'group.bandits': {} }) }
it('groups need members, a home and a leader of their own', () => {
  expect(faults({ groups: [{ key: 'g', faction: 'group.bandits', members: ['a', 'b'], leader: 'a' }] })).toEqual([])
  expect(faults({ groups: [{ key: 'g', members: ['a', 'c'], leader: 'b' }, { key: 'h', faction: 'nobody', members: ['a'] }] })).toEqual([
    'Group "g": there is no creature "c" in this scene.', 'Group "g": its leader "b" is not one of its members.', 'Group "g" belongs to no faction. Add "faction", or say with "as" what it thinks of the party.',
    'Group "h": "a" belongs to the group "g" already.', 'Group "h": nobody has described the faction "nobody".',
  ])
})
it('a patrol needs a way', () => {
  const patrols = [{ key: 'watch', who: ['a'], points: [{ at: [2, 2] }, { at: [5, 2] }, { at: [16, 2] }] }]
  expect(faults({ patrols })).toEqual([])
  expect(faults({ patrols, walls: [{ asset: 'w', from: [10, 0], to: [10, 10] }] })).toEqual(['Patrol "watch": there is no way from point 2 to point 3.'])
  const door = (state: string) => ({ patrols, walls: [{ asset: 'w', from: [10, 0], to: [10, 1] }, { asset: 'w', from: [10, 3.5], to: [10, 10] }], objects: [{ kind: 'door', key: 'gate', from: [10, 1], to: [10, 3.5], state }] })
  expect(faults(door('closed'))).toEqual([])
  expect(faults(door('locked'))).toEqual(['Patrol "watch" stops at "gate": it is locked.'])
})
