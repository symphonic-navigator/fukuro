// A second game, quite unlike the first. It keeps the engine honest: what works here belongs to no game in particular.
// "Not yet" says what a game cannot do so far. Whoever makes it possible turns the test round.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { begin, beginsAt, coins, playOut, prepare, runSettingsOf, type Scene } from '@fukuro/crpg'
import { checkContent, CORE, formatIssue, type Content } from '@fukuro/rules'
import { HERO_KINDS, rulesContent, rulesPack } from '@fukuro/rules-data'
import { definitionsOf, laidDefinitions, loadDefinitions } from '@fukuro/rules-data/node'
import { loadProject } from '@fukuro/story/node'
import { openGame } from '../game-check.ts'
import { ENGINE, gameFolder } from '../game-folder.ts'
import { sceneView } from '../src/game/scene-view.ts'
import { Making } from '../src/game/making.ts'
import { shapeOf } from '../src/game/looks.ts'
import { readScene } from '../src/scene-file.ts'
import { storiesModule } from '../stories-plugin.ts'

const place = mkdtempSync(join(tmpdir(), 'fukuro-'))
const dir = join(place, 'game')
const idOf = ({ data }: { data: unknown }) => (data as { id: string }).id
const engine = loadDefinitions().map(idOf)
const own = loadDefinitions(new URL('other-game/content', import.meta.url).pathname)
let content: Content
let scene: Scene
beforeAll(() => {
  cpSync(new URL('other-game', import.meta.url), dir, { recursive: true })
  // What "pnpm install" does.
  mkdirSync(join(dir, 'node_modules/@fukuro'), { recursive: true })
  symlinkSync(join(ENGINE, 'stories'), join(dir, 'node_modules/@fukuro/stories'))
  content = rulesContent(definitionsOf(gameFolder(dir)))
  const read = readScene(readFileSync(join(dir, 'scenes/first-scene.yaml'), 'utf8'), content)
  if (!read.ok) throw new Error(read.problem)
  scene = read.scene
})
afterAll(() => rmSync(place, { recursive: true, force: true }))
const problemsWith = (...more: object[]) => checkContent([CORE, rulesPack([...own, ...more.map((data) => ({ data }))])]).issues.map(formatIssue).join('\n')

describe('a second game', () => {
  it('passes its checks, story and all, with nothing of the content of the engine', () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [join(ENGINE, 'scripts/game.ts'), dir, 'check'], { encoding: 'utf8' })
    expect([status, stderr]).toEqual([0, ''])
    expect(stdout).toContain(`${own.length} definitions, all fine`)
    expect(stdout).toContain('1 of 1 playthroughs pass, no errors, 0 warnings')
  }, 60_000)
  it('says a thing of the engine anew, and gets its own', () => {
    expect(engine).toContain('item.longsword')
    expect(content.item('item.longsword').name).toBe('Boarding Sword')
    // The same on top of the rulebook, where the name is taken.
    const { definitions, covers } = laidDefinitions({ layers: [{ layer: 'Cinder Line', content: gameFolder(dir).content }] })
    expect(covers).toContainEqual({ id: 'item.longsword', by: 'Cinder Line', over: 'the rules', how: 'anew' })
    expect(rulesContent(definitions).item('item.longsword').name).toBe('Boarding Sword')
  })
  it('fights to the end by itself, whoever wins', () => {
    const all = { ...scene, creatures: scene.creatures.map((c) => ({ ...c, controller: 'ai' as const })) }
    for (const seed of [1, 2, 3]) {
      const begun = begin(all, prepare(all, content, { seed }), content, () => ({ blocks: 'none', x: 0, y: 0 }))
      if (!begun.ok) throw new Error(begun.reason)
      const { state, events } = playOut(begun.state, content)
      expect(state.encounter!.winner).not.toBeNull()
      expect(events.some((e) => e.type === 'attack' && e.label === 'Rivet Gun')).toBe(true)
      expect(events.at(-1)!.type).toBe('combat-ended')
    }
  })
  it('has rules of its own house, said once for all stories', async () => {
    const { settings } = (await loadProject(join(dir, 'stories/beginning'), gameFolder(dir).settings)).content
    expect(runSettingsOf(settings)).toMatchObject({ steps: 5, fight: 120, party: null, heroesKillable: false, held: 'run-on' })
    // What its story says itself.
    expect([settings.night, settings['who-rolls']]).toEqual(['rulebook', 'player'])
    expect(storiesModule(gameFolder(dir))).toContain('"night":"rulebook"')
    expect((await openGame(gameFolder(dir))).library.find('beginning')!.content.settings.night).toBe('rulebook')
  })
  it('has slots, kinds of damage, coins and light of its own, and none of the coins of the rulebook', () => {
    const { state, ids } = prepare(scene, content, { seed: 1 })
    expect(Object.values(state.items).find((it) => it.base === 'item.shell-belt')!.where).toEqual({ at: 'worn', creature: ids['one'], slot: 'bandolier' })
    expect(coins(1234, content)).toBe('12 scrip 7 bits')
    expect(content.item('item.steam-lance').weapon!.types).toEqual(['steam'])
    expect(sceneView(scene, content).mood).toMatchObject({ ground: '#7a3a1c', lamps: 1 })
    expect(beginsAt(scene, content)).toBe(21)
    expect(problemsWith({ id: 'item.x', name: 'X', slot: 'bandoleer' })).toContain('did you mean "bandolier"')
  })
})

describe('not yet', () => {
  it('hero kinds of its own: "New game" wants the classes of the engine', () => {
    const chosen = { ...scene, creatures: scene.creatures.map((c) => (c.key === 'one' ? { ...c, chosen: true } : c)) }
    const making = new Making(chosen, { content, kinds: HERO_KINDS, changed: () => {}, done: () => {} })
    expect(() => making.scene).toThrow('there is no class or path "class.fighter"')
  })
  it('handlers of its own: only those of the engine count', () => {
    expect(problemsWith({ id: 'feature.charge', name: 'Charge', kind: 'item-property', on: { 'attack.hit': { as: 'attacker', handler: 'charge-the-glove' } } })).toContain('there is no handler "charge-the-glove"')
  })
  it('a look of its own for a weapon: a glove is drawn as a sword', () => {
    expect(shapeOf('item.storm-glove', content)).toBe('sword')
  })
})
