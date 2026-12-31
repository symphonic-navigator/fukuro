// Who comes at night: as many as the danger of the place allows, and of those who are at home there.
import { loadRules } from '@fukuro/rules-data/node'
import { look, worthOfChallenge } from '@fukuro/rules'
import { expect, it } from 'vitest'
import { hero } from '@fukuro/rules-data/node'
import { askNight, bandsFor, groupsFor, prepare, SceneSchema, type NightScript } from '../src/index.ts'

const content = loadRules()
const words = (danger: number | null, ...tags: string[]) => bandsFor(content, { danger, tags }).map((it) => `${it.count} ${it.creature.slice('creature.'.length)}`).sort()

it('a forest of danger 3 has two wolves in it, or a gang of goblins', () => {
  // By the rulebook a fight of CR 3 is worth 800. A wolf is worth 400, a goblin 135.
  expect(worthOfChallenge(3)).toBe(800)
  expect(words(3, 'forest')).toEqual(['2 wolf', '5 goblin'])
  // One wolf is a fight of CR 1. Goblins come in gangs of four at least, and those are too many here.
  expect(words(1, 'forest')).toEqual(['1 wolf'])
  // Nobody comes in dozens, however many the rulebook allows: 8 wolves are 3200 of the 6400 of CR 9.
  expect(words(9, 'forest')).toEqual(['8 wolf'])
})
it('a tag also says what they are', () => {
  expect(words(3, 'undead')).toEqual(['1 shadow', '2 ghoul', '4 zombie', '5 skeleton'])
})
it('those who roam everywhere only come where nobody is at home', () => {
  expect(words(1, 'swamp')).toContain('1 giant-spider')
  expect(words(1, 'forest')).not.toContain('1 giant-spider')
})
it('nobody comes where it is safe, where nobody has said anything, or where everybody is too strong', () => {
  expect([words(0, 'forest'), words(null, 'forest'), words(3), words(0.25, 'hell')]).toEqual([[], [], [], []])
})
it('of the groups a scene names those come that fit best, and never stronger ones if there is a choice', () => {
  const of = (danger: number | null) => groupsFor([400, 800, 1600], (it) => it, danger)
  expect([of(null), of(3), of(4), of(9), of(0.5), of(0)]).toEqual([[400, 800, 1600], [800], [800], [1600], [400], []])
})
it('a script can say who comes, and a mistake in it stops nobody', () => {
  const scene = SceneSchema.parse({ name: 'x', size: [8, 8], creatures: [{ key: 'mira', hero: hero('fighter', 1), at: [1, 1] }] })
  const ask = (comers: NightScript['comers']) => {
    const said: string[] = []
    const who = look(prepare(scene, content).state, content, (w) => askNight({ name: 'packs', doc: '', params: { least: { kind: 'number', doc: '', default: 2 } }, comers }, { danger: 1, tags: ['forest'], territory: null, camp: null, fitting: bandsFor(content, { danger: 1, tags: ['forest'] }), die: () => 1, w }, {}, (text) => said.push(text)))
    return [who, said]
  }
  expect(ask(({ fitting, with: p }) => Array.from({ length: Number(p['least']) }, () => fitting[0]!.creature))).toEqual([['creature.wolf', 'creature.wolf'], []])
  expect(ask(() => null)).toEqual([null, []])
  expect(ask(() => ['creature.nobody'])).toEqual([null, ['The script "packs" lets "creature.nobody" come, which is no creature.']])
  expect(ask(() => { throw new Error('oh no') })).toEqual([null, ['The script "packs" failed: oh no']])
})
