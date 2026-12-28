// A second game, quite unlike the first. It keeps the engine honest: what works here belongs to no game in particular.
// "Not yet" says what a game cannot do so far. Whoever makes it possible turns the test round.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { begin, playOut, prepare, runSettingsOf, type Scene } from '@fukuro/crpg'
import { checkContent, CORE, formatIssue, type Content } from '@fukuro/rules'
import { HERO_KINDS, rulesContent, rulesPack } from '@fukuro/rules-data'
import { definitionsOf, loadDefinitions } from '@fukuro/rules-data/node'
import { loadProject } from '@fukuro/story/node'
import { openGame } from '../game-check.ts'
import { ENGINE, gameFolder } from '../game-folder.ts'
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
  // Not yet: one word for "nothing of the engine".
  writeFileSync(join(dir, 'game.yaml'), `${readFileSync(join(dir, 'game.yaml'), 'utf8')}without: [${engine.join(', ')}]\n`)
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
    expect(storiesModule(join(dir, 'stories'), gameFolder(dir).settings)).toContain('"night":"rulebook"')
    expect((await openGame(gameFolder(dir))).library.find('beginning')!.content.settings.night).toBe('rulebook')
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
  it('the same name as in the engine, without naming it in "without"', () => {
    expect(checkContent([CORE, rulesPack([...loadDefinitions(), ...own])]).issues.map(formatIssue).join('\n')).toContain('already defined')
  })
  it('damage types and slots of its own', () => {
    expect(problemsWith({ id: 'item.steam-lance', name: 'Steam Lance', slot: 'tail', weapon: { training: 'simple', hands: 'one', damage: '1d6', types: ['steam'], crit: [20, 2] } })).toMatch(/slot[\s\S]*types/)
  })
})
