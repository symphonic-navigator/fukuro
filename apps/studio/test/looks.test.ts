import { prepare, SceneSchema } from '@fukuro/crpg'
import { look, type HeroSpec } from '@fukuro/rules'
import { hero } from '@fukuro/rules-data'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { anybody, chanceFrom, HAIRS } from '../src/game/anybody.ts'
import { lookOf, voiceOf } from '../src/game/looks.ts'

const content = loadRules()
function seen(name: string, more: Partial<HeroSpec> = {}, kind: 'fighter' | 'wizard' | 'rogue' = 'rogue') {
  const scene = SceneSchema.parse({ name: 'Jetty', size: [8, 8], creatures: [{ key: 'one', hero: { ...hero(kind, 1, name), ancestry: 'ancestry.human', ...more }, at: [1, 1] }] })
  const { state, ids } = prepare(scene, content)
  const looks: Record<string, unknown> & { asset: string } = look(state, content, (w) => lookOf(w, ids['one']!))
  return Object.assign(looks, { voice: voiceOf(state.creatures[ids['one']!]) })
}
it('people whom nobody has described are somebody all the same, and always the same', () => {
  expect(seen('Ute').asset).toMatch(/^figure\.person-/)
  expect(seen('Ute')).toEqual(seen('Ute'))
  expect(seen('Ute')).not.toEqual(seen('Uwe'))
  // Their class says what they wear.
  expect(['fighter', 'wizard', 'rogue'].map((kind) => seen('Ute', {}, kind as 'fighter')['clothes'])).toEqual(['leather', 'mage-coat', 'traveller'])
})
it('the figure of a stranger follows the pronoun', () => {
  for (const name of ['Ute', 'Uwe', 'Kim']) expect([seen(name, { pronoun: 'he' }).asset, seen(name, { pronoun: 'she' }).asset]).toEqual(['figure.person-man', 'figure.person-woman'])
})
it('elves have pointed ears, and other peoples are still drawn', () => {
  expect(seen('Ute', { ancestry: 'ancestry.elf' })['shape']).toContain('elfEars')
  expect(seen('Ute', { ancestry: 'ancestry.dwarf' }).asset).toBe('figure.humanoid')
})
it('a scene says as much as it wants to about somebody', () => {
  const usual = seen('Ute', { pronoun: 'she' })
  expect(seen('Ute', { pronoun: 'she', looks: { hair: '#8a3b1c' } })).toEqual({ ...usual, hair: '#8a3b1c', brows: '#8a3b1c' })
  expect(seen('Ute', { looks: { figure: 'figure.person-man', shape: 'age 70' } })).toMatchObject({ asset: 'figure.person-man', shape: 'age 70' })
})
it('Brana is known by her name, and keeps her voice', () => {
  expect(seen('Brana', {}, 'fighter')).toMatchObject({ asset: 'figure.person-woman', style: 'sidecut', voice: 'brana' })
  expect(seen('Brana', { looks: { figure: 'figure.person-woman' } }, 'fighter').voice).toBeNull()
})
it('by chance: ordinary people have two eyes of one color, and old ones mostly gray hair', () => {
  const random = chanceFrom('a village')
  const all = Array.from({ length: 600 }, () => anybody('man', random, false))
  expect(all.every((it) => it.otherEye === '' && it.pupil === 'round' && it.iris !== 'glowing')).toBe(true)
  const old = all.filter((it) => Number(/age (\d+)/.exec(it.shape)?.[1] ?? 25) > 62)
  expect(old.length).toBeGreaterThan(20)
  expect(old.filter((it) => HAIRS.slice(-2).includes(it.hair)).length / old.length).toBeGreaterThan(0.9)
  const heroes = Array.from({ length: 600 }, () => anybody('woman', random))
  expect(heroes.filter((it) => it.otherEye !== '').length).toBeGreaterThan(20)
})
