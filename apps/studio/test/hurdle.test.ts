// Something burns across the way: the party stops before it, says what it would cost, and goes through when told again.
import { readFileSync } from 'node:fs'
import { groundOf, openStory, prepare, SceneSchema } from '@fukuro/crpg'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'
import { Session } from '../src/game/session.ts'
import { taleKey } from '../src/story/keys.ts'
import { perilWords } from '../src/story/peril.ts'
import { Tale } from '../src/story/tale.ts'

const content = rulesContent(loadDefinitions())
const { footprint, land } = new Catalog(BASE_ASSETS)
const scene = SceneSchema.parse({
  name: 'Fire across the way', size: [14, 6], land: parse(readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8')).land,
  creatures: [{ key: 'brana', hero: hero('fighter', 3), at: [2, 2] }, { key: 'pell', hero: hero('rogue', 3), at: [1, 3] }],
  ground: [{ ground: 'ground.fire', at: [7, 3], size: [2, 6] }],
})
function open() {
  const prepared = prepare(scene, content, { seed: 5 })
  const screen = { setActors() {}, play: async () => {}, roll: async () => {}, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, { ...screen, roll: undefined } as never, { scene: { ...scene, creatures: [] }, ids: prepared.ids, state: prepared.state } as never)
  const tale = new Tale({ story: openStory(content, { definitions: [] }), scene, ids: prepared.ids, ground: groundOf(scene, footprint, land), content, session, screen, leader: () => null, changed: () => {}, random: () => 0.5 })
  return { tale, brana: prepared.ids['brana']! }
}
const flush = async () => { for (let j = 0; j < 8; j++) await Promise.resolve() }
async function wait(tale: Tale, seconds: number) { for (let t = 0; t < seconds; t += 0.1) { tale.tick(0.1); await flush() } }
const click = (tale: Tale, x: number, y: number) => void tale.click(tale.hitAt({ x, y }))

describe('something bad across the way', () => {
  it('they walk up to it and ask, and the same goal once more leads through', async () => {
    const { tale, brana } = open()
    await tale.start()
    click(tale, 11, 2.5)
    await wait(tale, 4)
    expect(tale.places[brana]!.x).toBeGreaterThan(4)
    expect(tale.places[brana]!.x).toBeLessThan(6)
    expect(tale.hurdle).toMatchObject({ perils: [{ name: content.ground('ground.fire').name }] })
    click(tale, 11.2, 2.6)
    await wait(tale, 6)
    expect(tale.hurdle).toBeNull()
    expect(tale.places[brana]!.x).toBeGreaterThan(9)
  })
  it('Enter answers yes, and Escape takes the question away', async () => {
    const { tale, brana } = open()
    const press = (key: string) => taleKey({} as never, tale, { key, code: '', repeat: false, shiftKey: false, target: null } as never)
    await tale.start()
    click(tale, 11, 2.5)
    await wait(tale, 4)
    expect(press('Escape')).toBe(true)
    expect(tale.hurdle).toBeNull()
    click(tale, 11, 2.5)
    await wait(tale, 1)
    expect(press('Enter')).toBe(true)
    await wait(tale, 6)
    expect(tale.places[brana]!.x).toBeGreaterThan(9)
  })
  it('the second half of a double click is no answer, and another goal takes the question back', async () => {
    const { tale, brana } = open()
    await tale.start()
    click(tale, 11, 2.5)
    await flush()
    click(tale, 11, 2.5)
    await wait(tale, 4)
    expect(tale.hurdle).not.toBeNull()
    expect(tale.places[brana]!.x).toBeLessThan(6)
    click(tale, 2, 4)
    await wait(tale, 3)
    expect(tale.hurdle).toBeNull()
  })
  it('the stick pushes against it, and the button leads through', async () => {
    const { tale, brana } = open()
    await tale.start()
    tale.steer([1, 0])
    await wait(tale, 4)
    expect(tale.hurdle).toMatchObject({ aim: null })
    expect(tale.places[brana]!.x).toBeLessThan(6.1)
    await tale.goThrough()
    await wait(tale, 4)
    expect(tale.places[brana]!.x).toBeGreaterThan(9)
    // Coming back they are asked again.
    tale.steer(null)
    await wait(tale, 3)
    tale.steer([-1, 0])
    await wait(tale, 5)
    expect(tale.places[brana]!.x).toBeGreaterThan(7.9)
    expect(tale.hurdle).not.toBeNull()
    // Away from it there is nothing to ask.
    tale.steer([1, 0])
    await wait(tale, 1)
    expect(tale.hurdle).toBeNull()
  })
})
it('says who it hurts and how much, and does not name the others', () => {
  const harm = (damage: number, chance: number, also: string[] = []) => ({ damage, types: damage > 0 ? ['fire'] : [], chance, also })
  const names = (id: string) => id
  const patch = (zone: string, name: string, harms: Record<string, ReturnType<typeof harm>>) => ({ zone, name, squares: [], harms })
  expect(perilWords([patch('a', 'Burning oil', { Brana: harm(2.2, 1), Rowan: harm(1.8, 0.8) })], names)).toEqual({ title: 'Burning oil', lines: ['About 2 fire damage to Brana and Rowan'] })
  expect(perilWords([patch('a', 'Ice', { Brana: harm(0, 0.45, ['Prone']) }), patch('b', 'Ice', { Brana: harm(0, 0.45, ['Prone']) })], names)).toEqual({ title: 'Ice', lines: ['45% chance of Prone for Brana'] })
  expect(perilWords([patch('a', 'Fire', { Brana: harm(3, 1) }), patch('b', 'Ice', { Brana: harm(0, 0.3, ['Prone']) })], names).title).toBe('Fire and Ice')
  // Four heroes with numbers of their own are one line for each thing, not eight.
  const pit = { Brana: harm(7, 0.85, ['Prone']), Pell: harm(4, 0.5, ['Prone']), Dagna: harm(7, 0.9, ['Prone']), Iselin: harm(6, 0.8, ['Prone']) }
  expect(perilWords([patch('a', 'Pit', pit)], names).lines).toEqual(['About 4 to 7 fire damage to Brana, Pell, Dagna and Iselin', '50 to 90% chance of Prone for Brana, Pell, Dagna and Iselin'])
})
