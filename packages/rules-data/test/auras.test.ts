// How far songs and circles go, and who hears them. The numbers are those of the Core Rulebook.
import { auraOf, auraReach, aurasAround } from '@fukuro/rules'
import { Table } from '@fukuro/rules/testing'
import { expect, it } from 'vitest'
import { hero, loadRules } from '../src/node.ts'

const content = loadRules()
/** A bard at 10,10, a friend near and one far away, an orc near, and a skeleton on the side of the bard. */
function stage(walls: string[] = []) {
  const t = new Table(content)
  const [bard, near, far, orc, bones] = [t.hero(hero('bard', 5)), t.hero(hero('fighter', 5)), t.hero(hero('cleric', 5)), t.monster('creature.orc'), t.monster('creature.skeleton')]
  t.edit((w) => { w.creature(bones).side = w.creature(bard).side })
  t.fight({ [bard]: [10, 10], [near]: [13, 10], [far]: [18, 10], [orc]: [10, 13], [bones]: [9, 9] }, { width: 30, height: 30, walls, obstacles: [], difficult: [] }).turnOf(bard)
  const reach = (feature: string, seenBy?: string[]) => auraReach(t.state, content, bard, `feature.${feature}`, { seenBy })
  return { t, bard, near, far, orc, bones, reach }
}

it('Countersong is heard within 30 feet, by enemies too, before it has begun', () => {
  const { t, bard, near, far, orc, bones, reach } = stage()
  const before = JSON.stringify(t.state)
  const it = reach('song-against-sounds')!
  expect(new Set(it.reached)).toEqual(new Set([bard, near, orc, bones]))
  expect(it.reached).not.toContain(far)
  expect(it.besides).toEqual([orc])
  const keys = new Set(it.squares.map((p) => `${p.x},${p.y}`))
  // Six squares in a row. Every second diagonal step counts twice: four of them are 30 feet.
  expect([keys.has('16,10'), keys.has('17,10'), keys.has('14,14'), keys.has('15,15')]).toEqual([true, false, true, false])
  expect(JSON.stringify(t.state)).toBe(before)
})
it('it is the same once the song is on', () => {
  const { t, bard, reach } = stage()
  const before = reach('song-against-sounds')!
  expect(t.look((w) => aurasAround(w, bard))).toEqual([])
  t.do({ type: 'use', actor: bard, action: 'action.countersong' })
  expect(t.look((w) => aurasAround(w, bard))).toEqual(['feature.song-against-sounds'])
  expect(reach('song-against-sounds')).toEqual(before)
})
it('Inspire Courage goes to all friends on the map, not to the undead: no edge', () => {
  const { bard, near, far, bones, reach } = stage()
  expect(reach('song-of-courage')).toMatchObject({ squares: [], reached: [bard, near, far], besides: [], cold: { [bones]: 'undead' } })
})
it('walls do not stop it', () => {
  const { near, reach } = stage(Array.from({ length: 30 }, (_, y) => `12,${y}`))
  const it = reach('song-against-sounds')!
  expect(it.reached).toContain(near)
  expect(it.squares.some((p) => p.x === 14)).toBe(true)
})
it('nobody who cannot be seen is given away', () => {
  const { t, bard, near, orc, reach } = stage()
  t.edit((w) => w.applyFeature(orc, 'feature.invisible', { source: orc }))
  expect(reach('song-against-sounds')!.reached).toContain(orc)
  expect(reach('song-against-sounds', [bard, near])!.reached).not.toContain(orc)
})
it('says which actions have something around them', () => {
  const of = (id: string) => auraOf(content, content.action(`action.${id}`))
  expect([of('inspire-courage'), of('countersong'), of('fascinate'), of('fireball')]).toEqual(['feature.song-of-courage', 'feature.song-against-sounds', null, null])
})
it('there is nothing to show without a fight', () => {
  const t = new Table(content)
  const bard = t.hero(hero('bard', 5))
  expect(auraReach(t.state, content, bard, 'feature.song-against-sounds')).toBeNull()
})
