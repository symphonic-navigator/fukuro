import { prepare, SceneSchema } from '@fukuro/crpg'
import { buildContent, change, CORE, look, newGame, type HeroSpec } from '@fukuro/rules'
import { pack } from '@fukuro/rules/testing'
import { rulesContent, rulesPack } from '@fukuro/rules-data'
import { hero, loadDefinitions, loadRules } from '@fukuro/rules-data/node'
import { expect, it } from 'vitest'
import { anybody, chanceFrom, HAIRS } from '../src/game/anybody.ts'
import { readShape } from '@fukuro/body'
import { actorOf, lookOf, lookOfKind, peopleIn, voiceOf } from '../src/game/looks.ts'

const content = loadRules()
function seen(name: string, more: Partial<HeroSpec> = {}, kind: 'fighter' | 'wizard' | 'rogue' = 'rogue') {
  const scene = SceneSchema.parse({ name: 'Jetty', size: [8, 8], creatures: [{ key: 'one', hero: { ...hero(kind, 1, name), ancestry: 'ancestry.human', ...more }, at: [1, 1] }] })
  const { state, ids } = prepare(scene, content)
  const looks: Record<string, unknown> & { asset: string } = look(state, content, (w) => lookOf(w, ids['one']!))
  return Object.assign(looks, { voice: voiceOf(state.creatures[ids['one']!], content) })
}
it('people whom nobody has described are somebody all the same, and always the same', () => {
  expect(seen('Ute').asset).toMatch(/^figure\.person-/)
  expect(seen('Ute')).toEqual(seen('Ute'))
  expect(seen('Ute')).not.toEqual(seen('Uwe'))
  // Their class says what they wear.
  expect(['fighter', 'wizard', 'rogue', 'sorcerer', 'bard', 'ranger', 'witch'].map((kind) => seen('Ute', {}, kind as 'fighter')['clothes'])).toEqual(['leather', 'mage-coat', 'traveller', 'flame-coat', 'doublet', 'cowl', 'ragged-shawl'])
})
it('the figure of a stranger follows the pronoun', () => {
  for (const name of ['Ute', 'Uwe', 'Kim']) expect([seen(name, { pronoun: 'he' }).asset, seen(name, { pronoun: 'she' }).asset]).toEqual(['figure.person-man', 'figure.person-woman'])
})
it('every people comes from the one body: elves with pointed ears, dwarves and halflings small', () => {
  const shapeOf = (name: string, ancestry: string, pronoun: 'he' | 'she') => {
    const it = seen(name, { ancestry, pronoun })
    expect(it.asset).toMatch(/^figure\.person-/)
    return { shape: readShape(it['shape'], pronoun === 'he' ? 'man' : 'woman'), beard: it['beardStyle'] }
  }
  expect(shapeOf('Ute', 'ancestry.elf', 'she').shape['elfEars']).toBe(1.1)
  const names = Array.from({ length: 60 }, (_, i) => `Somebody ${i}`)
  for (const [ancestry, least, most] of [['ancestry.dwarf', 115, 152], ['ancestry.halfling', 95, 126]] as const) for (const pronoun of ['he', 'she'] as const) for (const name of names) {
    const height = shapeOf(name, ancestry, pronoun).shape['height']
    expect(height).toBeGreaterThanOrEqual(least)
    expect(height).toBeLessThanOrEqual(most)
  }
  const bearded = (ancestry: string) => names.filter((name) => shapeOf(name, ancestry, 'he').beard).length
  expect(bearded('ancestry.dwarf')).toBeGreaterThan(45)
  expect(bearded('ancestry.halfling')).toBe(0)
})
it('nobody in the party of the engine is drawn', () => {
  for (const kind of ['fighter', 'rogue', 'cleric', 'wizard']) for (const level of [1, 5]) {
    const one = hero(kind, level)
    expect(seen(one.name, one).asset).toMatch(/^figure\.person-/)
    expect(peopleIn(content).get(one.name), one.name).toBeDefined()
  }
})
it('a scene says as much as it wants to about somebody', () => {
  const usual = seen('Ute', { pronoun: 'she' })
  expect(seen('Ute', { pronoun: 'she', looks: { hair: '#8a3b1c' } })).toEqual({ ...usual, hair: '#8a3b1c', brows: '#8a3b1c' })
  expect(seen('Ute', { looks: { figure: 'figure.person-man', shape: 'age 70' } })).toMatchObject({ asset: 'figure.person-man', shape: 'age 70' })
})
it('the blood of a dragon shows on the skin, and its claws only while they are out', () => {
  const one = { ...hero('sorcerer', 1, 'Ute'), ancestry: 'ancestry.human', equipment: [{ item: 'item.spear' }] }
  one.classes[0]!.choices = { bloodline: ['feature.draconic-bloodline:red'] }
  const scene = SceneSchema.parse({ name: 'Jetty', size: [8, 8], creatures: [{ key: 'one', hero: one, at: [1, 1] }] })
  const { state, ids } = prepare(scene, content)
  const id = ids['one']!
  const before = look(state, content, (w) => lookOf(w, id))
  expect(before).toMatchObject({ scales: 'temples', scaleColor: '#9c2018', weapon: 'spear' })
  expect(before['claws']).toBeUndefined()
  const out = change(state, content, (w) => { w.applyFeature(id, 'feature.dragon-claws', { source: id }); return lookOf(w, id) }).result
  expect(out['claws']).toMatch(/^#/)
  expect(out['weapon']).toBeUndefined()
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
it('another version of a creature looks like its kin, and the bestiary can draw both', () => {
  const more = rulesContent([...loadDefinitions(), { data: { id: 'creature.old-ghoul', under: 'creature.ghoul', name: 'Old Ghoul' } }])
  const [ghoul, elder] = ['creature.ghoul', 'creature.old-ghoul'].map((key) => lookOfKind(more, newGame(), key))
  expect(elder).toEqual(ghoul)
  expect(lookOfKind(more, newGame(), 'somebody-who-left')).toBeNull()
})
it('whoever carries a light shows it, in the color of what gives it', () => {
  const { state, ids } = prepare(SceneSchema.parse({ name: 'Jetty', size: [8, 8], creatures: [{ key: 'one', hero: hero('cleric', 1), at: [1, 1] }] }), content)
  const light = (of: typeof state) => look(of, content, (w) => actorOf(w, ids['one']!, { x: 1, y: 1 }).light)
  expect(light(state)).toBeNull()
  expect(light(change(state, content, (w) => { w.applyFeature(ids['one']!, 'feature.light', { source: ids['one']! }) }).state)).toEqual({ feet: 20, color: '#fff1cf' })
})
it('a figure learns how many of something it has', () => {
  const own = buildContent([CORE, rulesPack(loadDefinitions()), pack('samples', [{ id: 'feature.candle', name: 'Candle', kind: 'spell-effect', stacking: 'stack', look: { counts: 'candles' } }])])
  const { state, ids } = prepare(SceneSchema.parse({ name: 'T', size: [8, 8], creatures: [{ key: 'orc', monster: 'creature.orc', at: [1, 1] }] }), own)
  const orc = ids['orc']!
  expect(look(state, own, (w) => lookOf(w, orc))).not.toHaveProperty('candles')
  const lit = change(state, own, (w) => { for (let i = 0; i < 3; i++) w.applyFeature(orc, 'feature.candle', { source: orc }) })
  expect(look(lit.state, own, (w) => lookOf(w, orc))).toMatchObject({ candles: 3 })
})
