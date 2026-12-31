// The scene that has every mistake one can make, one at a time.
import { expect, test } from 'vitest'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { Atlas, groundOf, inspectScene, SceneSchema, type FootprintOf } from '../src/index.ts'

const content = loadRules()
const footprint: FootprintOf = (asset) => (asset.startsWith('wall') ? { blocks: 'sight', x: 0.5, y: 0.5 } : { blocks: 'none', x: 0, y: 0 })
const people = [{ key: 'ann', hero: hero('fighter', 5), at: [2, 5] }, { key: 'orc', monster: 'creature.orc', at: [14, 5] }]
const look = (more: object) => {
  const scene = SceneSchema.parse({ name: 'test', size: [20, 10], creatures: people, ...more })
  return inspectScene(new Atlas(scene, groundOf(scene, footprint), content, footprint))
}
const codes = (more: object) => look(more).map((f) => f.code)
const fight = (more: object) => ({ fights: [{ key: 'plan', ...more }] })

test('a scene that is fine has nothing to say', () => {
  expect(look({
    objects: [{ kind: 'device', key: 'altar', asset: 'prop.altar', at: [15, 5], cost: '1-round', action: 'action.dark-ritual' }],
    places: [{ key: 'spot', means: ['work'], at: [14, 5], post: ['orc'], object: 'altar' }],
    ...fight({ events: [{ key: 'one', when: { round: 2 }, do: [{ say: 'Now!' }] }], goals: [{ text: 'Win', when: { happened: 'one' }, then: 'won' }] }),
  })).toEqual([])
})
test.each<[string, object]>([
  ['same-key', { places: [{ key: 'a', means: ['hide'], at: [4, 4] }, { key: 'a', means: ['hide'], at: [6, 4] }] }],
  ['unknown-mood', { mood: 'gloaming' }],
  ['unknown-meaning', { places: [{ key: 'a', means: ['dance'], at: [4, 4] }] }],
  ['unknown-creature', { places: [{ key: 'a', means: ['hide'], at: [4, 4], who: ['nobody'] }] }],
  ['unknown-object', { places: [{ key: 'a', means: ['work'], at: [4, 4], object: 'nothing' }] }],
  ['unknown-secret', { places: [{ key: 'a', means: ['hide'], at: [4, 4], shown: 'found' }] }],
  ['unknown-creature', { nights: [{ raiders: ['nobody'], risk: 0.5 }] }],
  ['nobody-comes', { nights: [{ risk: 0.5 }] }],
  ['unknown-feature', { camps: [{ key: 'fire', at: [3, 3], boon: { feature: 'feature.nonsense' } }] }],
  ['no-room', { places: [{ key: 'a', means: ['hide'], at: [9, 5], height: 10 }] }],
  ['little-room', { places: [{ key: 'a', means: ['hide'], at: [4.5, 4.5], 'room-for': 5 }] }],
  ['unreachable-room', { walls: [{ asset: 'wall.brick', from: [8.5, 0], to: [8.5, 10] }] }],
  ['unknown-action', { objects: [{ kind: 'device', key: 'd', asset: 'prop.altar', at: [6, 6], action: 'action.nonsense' }] }],
  ['does-nothing', { objects: [{ kind: 'device', key: 'd', asset: 'prop.altar', at: [6, 6] }] }],
  ['no-such-state', fight({ events: [{ when: { object: { key: 'b', is: 'open' } }, do: [{ say: 'x' }] }] })],
  ['unknown-place', fight({ events: [{ when: { enters: { who: 'heroes', place: 'nowhere' } }, do: [{ say: 'x' }] }] })],
  ['never-happens', fight({ events: [{ when: { happened: 'something' }, do: [{ say: 'x' }] }] })],
  ['never-happens', fight({ events: [{ when: { done: { what: 'action.smite' } }, do: [{ say: 'x' }] }] })],
  ['never-happens', { objects: [{ kind: 'lever', key: 'l', at: [6, 6] }], ...fight({ events: [{ when: { begun: { what: 'l' } }, do: [{ say: 'x' }] }] }) }],
  ['post-and-patrol', { places: [{ key: 'a', means: ['work'], at: [13, 5], post: ['orc'] }], patrols: [{ key: 'p', who: ['orc'], points: [{ at: [14, 5] }, { at: [12, 5] }] }] }],
  ['already-here', fight({ events: [{ when: { round: 2 }, do: [{ enter: ['orc'] }] }] })],
  ['unknown-feature', fight({ phases: [{ key: 'p', of: 'orc', when: { round: 2 }, gains: ['feature.nonsense'] }] })],
  ['unknown-trait', fight({ phases: [{ key: 'p', of: 'orc', when: { round: 2 }, traits: ['trait.nonsense'] }] })],
  ['bad-setting', fight({ phases: [{ key: 'p', of: 'orc', when: { round: 2 }, values: { courage: 7 } }] })],
  ['unknown-script', fight({ orders: [{ who: 'orc', script: 'nonsense' }] })],
  ['bad-parameter', fight({ orders: [{ who: 'orc', script: 'use', with: { action: 'action.smite', from: 'soon' } }] })],
  ['silent-goal', fight({ goals: [{ when: { round: 4 }, then: 'won' }] })],
])('%s', (code, more) => {
  const barrel = code === 'no-such-state' ? { objects: [{ kind: 'barrel', key: 'b', at: [6, 6] }] } : {}
  const found = look({ ...barrel, ...more })
  expect(found.map((f) => f.code)).toEqual([code])
  expect(found[0]!.where).not.toBe('')
})
test('a post that its owner cannot get to is a fault', () => {
  expect(look({ walls: [{ asset: 'wall.brick', from: [8.5, 0], to: [8.5, 10] }], places: [{ key: 'a', means: ['work'], at: [4, 4], post: ['orc'] }] })).toContainEqual(expect.objectContaining({ code: 'post-out-of-reach', severity: 'fault', where: 'places.a' }))
})
test('somebody who runs away needs a way out, and the giant a wide one', () => {
  const walled = { walls: [{ asset: 'wall.brick', from: [10.5, 2], to: [10.5, 8] }, { asset: 'wall.brick', from: [17.5, 2], to: [17.5, 8] }, { asset: 'wall.brick', from: [10, 1.5], to: [18, 1.5] }, { asset: 'wall.brick', from: [10, 8.5], to: [18, 8.5] }] }
  expect(codes({ ...walled, creatures: [people[0], { key: 'goblin', monster: 'creature.goblin', at: [14, 5] }] })).toContain('no-way-out')
  expect(codes({ walls: [{ asset: 'wall.brick', from: [8.5, 0], to: [8.5, 4.5] }, { asset: 'wall.brick', from: [8.5, 6.5], to: [8.5, 10] }], creatures: [people[0], { key: 'ogre', monster: 'creature.ogre', at: [14, 5] }] })).toContain('too-narrow')
})
