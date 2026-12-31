import { prepare, begin, SceneSchema } from '@fukuro/crpg'
import { change, look, type GameEvent, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { cuesFor } from '../src/game/cues.ts'
import { lookOf } from '../src/game/looks.ts'
import { isQuick, madeOf, Marching, stepSounds } from '../src/game/noises.ts'

const content = loadRules()
type Attack = Extract<GameEvent, { type: 'attack' }>
function table(): { state: GameState; id: Record<string, string> } {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [{ key: 'a', hero: hero('fighter', 3), at: [3, 3] }, { key: 'b', monster: 'creature.wolf', at: [4, 3] }, { key: 'c', monster: 'creature.ogre', at: [8, 3] }] })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const id = Object.fromEntries(Object.values(begun.state.creatures).map((it) => [it.definition ?? 'hero', it.id]))
  return { state: begun.state, id }
}
const { state, id } = table()
const attack = (more: Partial<Attack>): Attack & { seq: number } => ({ seq: 1, type: 'attack', attacker: id['creature.wolf']!, target: id['hero']!, weapon: 'natural:0', label: 'Bite', ranged: false, touch: false, opportunity: false, natural: 10, bonus: 5, total: 15, ac: 14, outcome: 'hit', confirm: null, parts: [], acParts: [], faces: '', ...more } as Attack & { seq: number })
const heard = (event: GameEvent) => cuesFor([event], state, content).flat().flatMap((cue) => (cue.sounds ?? []).map((it) => ({ cue: cue.type, ...it })))
const part = (type: string, value: number) => ({ value, label: type, source: type, type, counts: true }) as Attack['acParts'][number]

test('a bite swings and bites, and only a critical hit sounds like one', () => {
  expect(heard(attack({})).map((it) => it.names[0])).toEqual(['swing-light', 'hit-bite'])
  expect(heard(attack({}))[1]!.names).toContain('hit-piercing')
  expect(heard(attack({ outcome: 'critical' })).map((it) => it.names[0])).toEqual(['swing-light', 'hit-bite', 'hit-critical'])
})
test('an attack can name its own movement', () => {
  const wolf = content.creature('creature.wolf')
  const own = { ...content, creature: (it: string) => (it === 'creature.wolf' ? { ...wolf, attacks: [{ ...wolf.attacks[0]!, look: { clip: 'snap' } }] } : content.creature(it)) } as typeof content
  const blow = (from: typeof content) => cuesFor([attack({})], state, from).flat().find((cue) => cue.type === 'strike')
  expect(blow(own)).toMatchObject({ style: 'bite', clip: 'snap' })
  expect(blow(content)).not.toHaveProperty('clip')
})
test('a near miss strikes the shield, then the armor, then the hide, and a wide one nothing', () => {
  const acParts = [part('shield', 2), part('armor', 5), part('natural-armor', 1), part('dodge', 1)]
  const met = (total: number) => heard(attack({ outcome: 'miss', ac: 20, total, acParts })).slice(1).map((it) => it.names[0]!.slice(6))
  const armor = lookArmor()
  expect(met(18)).toEqual(['wood'])
  expect(met(17)).toEqual([armor])
  expect(met(13)).toEqual([armor])
  expect(met(12)).toEqual(['hide'])
  expect(met(11)).toEqual([])
})
test('an arrow leaves the bow and lands when it arrives', () => {
  const [item] = Object.values(state.items)
  const armed = { ...state, items: { ...state.items, bow: { ...item!, id: 'bow', base: 'item.longbow' }, axe: { ...item!, id: 'axe', base: 'item.greataxe' } } }
  const cues = cuesFor([attack({ attacker: id['hero']!, target: id['creature.wolf']!, weapon: 'bow', ranged: true })], armed, content).flat()
  expect(cues.filter((it) => it.sounds?.length).map((it) => [it.type, it.sounds![0]!.names[0], it.sounds![0]!.at])).toEqual([['strike', 'shoot-bow', 0.5], ['projectile', 'hit-piercing', 1]])
  const axe = cuesFor([attack({ attacker: id['hero']!, target: id['creature.wolf']!, weapon: 'axe' })], armed, content).flat().flatMap((it) => it.sounds ?? [])
  expect(axe.map((it) => it.names[0])).toEqual(['swing-heavy', 'hit-slashing'])
})
test('a spell sounds like its school, and where it lands like its element', () => {
  const cast = heard({ seq: 1, type: 'cast', caster: id['hero']!, spell: 'action.fireball', targets: [], squares: ['5,5'] } as unknown as GameEvent)
  expect(cast.map((it) => [it.cue, it.names[0]])).toEqual([['cast', 'cast-evocation'], ['burst', 'magic-fire']])
  expect(cast[1]!.names.at(-1)).toBe('magic')
})
test('who falls in armor clatters', () => {
  expect(heard({ seq: 1, type: 'died', who: id['hero']! } as GameEvent)[0]!.names).toEqual([`fall-${lookArmor()}`, 'fall'])
  expect(heard({ seq: 1, type: 'died', who: id['creature.wolf']! } as GameEvent)[0]!.names).toEqual(['fall'])
})
test('armor sounds like what it is made of', () => {
  expect(['full-plate', 'chain-shirt', 'leather', 'hide', 'scale-mail', 'heavy-shield'].map((it) => madeOf(`item.${it}`, content))).toEqual(['plate', 'mail', 'leather', 'leather', 'mail', 'wood'])
  expect(madeOf('item.longsword', content)).toBeNull()
})
test('feet, ground and gait make the step', () => {
  const step = (who: string, more: object = {}) => stepSounds({ who: { look: look(state, content, (w) => lookOf(w, who)) }, gait: 'walk', surface: 'stone', leads: true, near: 1, ...more })
  const [boots, gear] = step(id['hero']!)
  expect(boots!.names).toEqual(['step-stone', 'step'])
  expect(gear?.names).toEqual(['mail', 'plate'].includes(lookArmor()) ? [`gear-${lookArmor()}`] : undefined)
  expect(step(id['creature.wolf']!)[0]!.names).toEqual(['step-stone-paws', 'step-paws', 'step-stone', 'step'])
  // Large ones tread heavily, without a word about it.
  expect(step(id['creature.ogre']!)[0]!.names[1]).toBe('step-heavy')
  expect(step(id['hero']!, { gait: 'sneak' })[0]!.loud).toBeLessThan(boots!.loud / 3)
  expect(step(id['hero']!, { gait: 'run' })[0]!.loud).toBeGreaterThan(boots!.loud)
  expect(step(id['hero']!, { surface: 'none' })).toEqual([])
  expect(step(id['hero']!, { surface: undefined })[0]!.names).toEqual(['step'])
})
test('steps and blows are read before they are wanted, beds and thunder are not', () => {
  expect(['step-stone', 'fall', 'fall-metal', 'magic-fire', 'rain-evening', 'thunder-near', 'stepmother'].map(isQuick)).toEqual([true, true, true, true, false, false, false])
})
test('a crowd does not sound like a drum roll', () => {
  const march = new Marching()
  expect([march.lets(false, 0), march.lets(false, 0.01), march.lets(true, 0.02), march.lets(false, 0.1)]).toEqual([true, false, true, true])
})
function lookArmor(): string {
  return change(state, content, (w) => w.worn(id['hero']!).map((it) => (content.item(it.base).armor?.kind === 'shield' ? null : madeOf(it.base, content))).find((it) => it !== null) ?? 'leather').result
}
test('ground is heard when it appears, if its look says so', () => {
  const zone = { id: 'z', squares: ['5,5'] }
  const withGround = (look: object) => cuesFor([{ seq: 1, type: 'zone', zone: 'z', squares: ['5,5'], gone: false } as unknown as GameEvent], { ...state, zones: { z: zone }, instances: { ...state.instances, 'z/effect': { feature: 'ground.fire' } } } as unknown as GameState, { ...content, ground: (id: string) => ({ ...content.ground(id), look }), feature: content.feature.bind(content) } as unknown as typeof content).flat().flatMap((it) => it.sounds ?? []).flatMap((it) => it.names)
  expect(withGround({ like: 'fire', arrives: 'signs' })).toEqual(['ground-signs', 'ground'])
  expect(withGround({ like: 'fire' })).toEqual([])
})
