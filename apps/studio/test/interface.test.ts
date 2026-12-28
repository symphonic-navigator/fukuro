import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { journeyFaults } from '@fukuro/crpg'
import { PIECE_IDS } from '@fukuro/game'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { ENGINE, gameFolder } from '../game-folder.ts'
import { interfaceIn, lookNames } from '../interface-folder.ts'
import { interfaceModule } from '../interface-plugin.ts'
import { scenesIn } from '../src/scene-check.ts'

let dir: string
const put = (path: string, text = '') => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text) }
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'fukuro-')) })
afterEach(() => rmSync(dir, { recursive: true, force: true }))
const problems = (items?: ReadonlySet<string>) => interfaceIn(join(dir, 'interface'), items).problems

test('the example has no problems, and a frame for every part', () => {
  const { looks, problems } = interfaceIn(join(ENGINE, 'interface'))
  expect(problems).toEqual([])
  expect(Object.keys(looks['console']!.frames).sort()).toEqual(['big', 'cloth', 'plank', 'rule', 'slot', 'small', 'wheel'])
})
test('a game without the folder is as it always was', () => {
  expect(interfaceIn(join(dir, 'interface'))).toEqual({ looks: {}, symbols: {}, items: {}, lines: [], layout: {}, problems: [] })
})
test('a name and nothing else is a look already', () => {
  put('interface/ice/look.yaml', 'name: Ice')
  expect(interfaceIn(join(dir, 'interface')).looks['ice']).toMatchObject({ name: 'Ice', basedOn: 'driftwood', frames: {} })
})
test('every mistake is said, with the file it is in', () => {
  put('interface/Ice Cold/look.yaml', 'name: Ice')
  put('interface/empty/notes.txt')
  put('interface/torn/look.yaml', 'name: [')
  put('interface/ice/look.yaml', 'name: Ice\ncolors: { lampe: red, lamp: "red; } body { display: none" }')
  put('interface/snow/look.yaml', 'name: Snow\nfonts: { title: snow.woff2, text: Georgia }')
  put('interface/snow/frames/bigg.png')
  put('interface/snow/frames/small-wire.png')
  put('interface/snow/frames/plank.png')
  put('interface/snow/frames/plank.svg')
  put('interface/snow/frames/slot.psd')
  put('interface/symbols/no-such-symbol.svg')
  put('interface/items/moon-key.png')
  put('interface/items/sun-key.png')
  const said = problems(new Set(['moon-key']))
  for (const [where, what] of [
    ['Ice Cold', /small letters/], ['empty', /no look\.yaml/], ['torn/look.yaml', /./], ['ice/look.yaml', /lampe/], ['ice/look.yaml', /colors\.lamp: .*without/],
    ['snow/look.yaml', /no file snow\.woff2/], ['snow/frames/bigg.png', /no part is called/], ['snow/frames/small-wire.png', /no part is called/], ['snow/frames/plank.svg', /two pictures/], ['snow/frames/slot.psd', /no picture/],
    ['symbols/no-such-symbol.svg', /no symbol/], ['items/sun-key.png', /no item\.sun-key/],
  ] as const) expect(said.some((it) => it.startsWith(`interface/${where}: `) && what.test(it)), `${where} ${what} in\n${said.join('\n')}`).toBe(true)
  expect(said.join()).not.toContain('moon-key')
  expect(said).toHaveLength(12)
})
test('game.yaml can begin with a look of the game, and says which there are if it is misspelled', () => {
  put('scenes/here.yaml')
  put('game.yaml', 'id: mine\nname: Mine\nstart: here\ninterface: ice\n')
  expect(() => gameFolder(dir)).toThrow(/no look "ice".*driftwood/)
  put('interface/ice/look.yaml', 'name: Ice')
  put('interface/symbols/map.svg')
  expect(gameFolder(dir)).toMatchObject({ interface: 'ice' })
  expect(lookNames(join(dir, 'interface'))).toEqual(['ice'])
})
test('a game may say a look of the engine anew', () => {
  put('interface/driftwood/look.yaml', 'name: Rust\nbased-on: wire-and-thorns')
  expect(interfaceIn(join(dir, 'interface'))).toMatchObject({ problems: [], looks: { driftwood: { name: 'Rust', basedOn: 'wire-and-thorns' } } })
  // A mod does too, without a name of its own.
  put('mod/interface/driftwood/look.yaml', 'name: Neon')
  const both = interfaceIn([{ layer: 'Mine', dir: join(dir, 'interface') }, { layer: 'mod:neon', dir: join(dir, 'mod/interface') }])
  expect([both.looks['driftwood']!.name, both.problems]).toEqual(['Neon', []])
})
test('a story may change to a look of the game, and to none that is not there', () => {
  const to = (look: string) => journeyFaults([{ do: 'set-interface', with: { to: look } }], scenesIn(() => ({}), () => null, ['ice']), 'the end')
  expect([to('ice'), to('driftwood')]).toEqual([[], []])
  expect(to('glass')).toEqual([expect.stringContaining('no look "glass"')])
})
test('of an SVG symbol only the shape counts, other pictures are shown as they are', () => {
  put('interface/symbols/map.svg')
  put('interface/symbols/bag.png')
  put('interface/ice/look.yaml', 'name: Ice')
  put('interface/ice/symbols/map.png')
  expect(interfaceModule(join(dir, 'interface'))).toContain('tinted: {"every":["map"],"looks":{"ice":[]}}')
})
test('the example can be taken along into a game', () => {
  cpSync(join(ENGINE, 'interface/console'), join(dir, 'interface/console'), { recursive: true })
  expect(problems()).toEqual([])
})
test('lines for pages are read, and what is wrong with the file is said', () => {
  put('interface/lines.yaml', '- { at: hero.facts, name: Friendship, script: friendship, with: { source: rowan, target: brana, most: 10 } }')
  expect(interfaceIn(join(dir, 'interface'))).toMatchObject({ problems: [], lines: [{ at: 'hero.facts', name: 'Friendship', script: 'friendship', with: { source: 'rowan', target: 'brana', most: 10 } }] })
  put('interface/lines.yaml', '- { at: hero.facts, name: Friendship, script: friendship }\n- { at: hero.facts, name: Friendship, scrpt: friendship }')
  expect(problems().join('\n')).toMatch(/interface\/lines.yaml: line 2: .*script/)
  put('interface/lines.yaml', '- { at: [')
  expect(problems()).toHaveLength(1)
})

test('the layout is read, and what is wrong with it is said', () => {
  put('interface/layout.yaml', 'quest: { at: top-right, by: [-2, 1] }\nnews: { hide: true }')
  expect(interfaceIn(join(dir, 'interface'))).toMatchObject({ problems: [], layout: { quest: { at: 'top-right', by: [-2, 1] }, news: { hide: true } } })
  expect(interfaceModule(join(dir, 'interface'))).toContain('layout: {"quest"')
  put('interface/layout.yaml', 'quest: { at: middle }\nmap: { hide: true }')
  expect(problems().join('\n')).toMatch(/interface\/layout.yaml: quest: at: it can stand at top-left/)
  expect(problems().join('\n')).toMatch(/layout.yaml: .*map/)
})
test('the recipe for the layout names every piece, and its example works', () => {
  const recipe = readFileSync(join(ENGINE, 'docs/cookbook/arrange-the-screen.md'), 'utf8')
  for (const id of PIECE_IDS) expect(recipe).toContain(`| \`${id}\` |`)
  put('interface/layout.yaml', /```yaml\n([\s\S]*?)```/.exec(recipe)![1])
  expect(problems()).toEqual([])
  expect(Object.keys(interfaceIn(join(dir, 'interface')).layout)).toHaveLength(5)
})
