// Scenes that are played as one, as the Studio reads, checks and shows them.
import { readFileSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { MUSIC_SCRIPTS } from '@fukuro/crpg'
import { Catalog, type Asset } from '@fukuro/render'
import { loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Editor } from '../src/editor.ts'
import { checkScene, scenesIn, type Game } from '../src/scene-check.ts'
import { readScene, writeScene } from '../src/scene-file.ts'
import { Library } from '../src/story/library.ts'

const content = loadRules()
const lone = { id: 'land.lone', name: 'Lone', group: 'land', size: [34, 24], blocks: () => 'none', rough: () => false, height: () => 0, build: () => { throw new Error('nobody draws here') } } as Asset
const catalog = new Catalog(BASE_ASSETS, [lone, { ...lone, id: 'land.free', anywhere: true } as Asset])
const texts: Record<string, string> = Object.fromEntries(['mill-yard', 'mill-wood', 'mill-and-wood'].map((name) => [name, readFileSync(new URL(`../../../scenes/${name}.yaml`, import.meta.url), 'utf8')]))
const read = (text: string) => { const it = readScene(text, content); return it.ok ? it.scene : null }
const open = (more: Record<string, string> = {}) => {
  const files = { ...texts, ...more }
  const scenes = scenesIn(() => files, read)
  const game: Game = { content, catalog, library: new Library({}, content), scripts: MUSIC_SCRIPTS, code: { fights: [], shows: [], looks: [] }, scenes }
  const faults = (file: string) => checkScene(scenes.raw(file)!, game, file).filter((it) => it.severity === 'fault').map((it) => it.line).join('\n')
  return { files, scenes, faults, game }
}

test('a joined scene is read once, with everything in it', () => {
  const { files, scenes } = open()
  const whole = scenes.find('mill-and-wood')!
  expect(whole.creatures.map((c) => c.key)).toEqual(['brana', 'pell', 'miller', 'gray', 'lean'])
  expect(scenes.find('mill-and-wood')).toBe(whole)
  expect(scenes.raw('mill-and-wood')!.creatures).toEqual([])
  files['mill-wood'] = files['mill-wood']!.replace('at: [28, 13]', 'at: [28, 15]')
  expect(scenes.find('mill-and-wood')!.creatures.at(-1)!.at).toEqual([58, 15])
  expect([scenes.within('mill-wood'), scenes.within('mill-and-wood')]).toEqual(['mill-and-wood', null])
  // Also as the Studio writes it, where every scene says that it has no regions.
  const written = open({ 'mill-yard': writeScene(scenes.raw('mill-yard')!), 'mill-and-wood': writeScene(scenes.raw('mill-and-wood')!) })
  expect([written.scenes.within('mill-yard'), written.scenes.within('mill-and-wood')]).toEqual(['mill-and-wood', null])
})
test('the examples are fine, together and each by itself', () => {
  const { faults } = open()
  for (const file of Object.keys(texts)) expect(faults(file)).toBe('')
})
test('a look of the interface that belongs to a scene has to be there', () => {
  const at = (look: string) => open({ 'mill-yard': texts['mill-yard']!.replace(/^mood: .*$/m, (line) => `${line}\ninterface-at-home: ${look}`) }).faults('mill-yard')
  expect(at('wire-and-thorns')).toBe('')
  expect(at('glass')).toContain('the interface has no look "glass"')
})
test('says what does not fit together', () => {
  const twice = open({ 'mill-wood': texts['mill-wood']!.replaceAll('gray', 'miller') })
  expect(twice.faults('mill-and-wood')).toContain('"miller"')
  expect(twice.scenes.find('mill-and-wood')).toBeNull()
  const wood = (land: string) => open({ 'mill-wood': `${texts['mill-wood']}land: ${land}\n` })
  expect(wood('land.lone').faults('mill-and-wood')).toContain('can only be drawn at [0, 0]')
  expect(wood('land.free').faults('mill-and-wood')).toBe('')
  expect(wood('land.nowhere').faults('mill-and-wood')).toContain('land.nowhere')
  expect(open({ cellar: 'name: Cellar\nsize: [8, 8]\npassages: [{ key: up, name: Up, at: [2, 2], to: mill-yard }]\n' }).faults('cellar')).toContain('Write "mill-and-wood"')
})
test('says so when the party cannot walk into a region', () => {
  const { scenes } = open()
  const hints = (more: Record<string, string>) => { const it = open(more); return checkScene(it.scenes.raw('mill-and-wood')!, it.game, 'mill-and-wood').filter((one) => one.code === 'no-way-across').map((one) => one.text) }
  expect(hints({})).toEqual([])
  const shut = hints({ 'mill-yard': texts['mill-yard']!.replace('from: [29, 1], to: [29, 9]', 'from: [29, 0], to: [29, 24]') })
  expect(shut).toHaveLength(1)
  expect(shut[0]).toContain('"mill-wood"')
  expect(scenes.within('mill-yard')).toBe('mill-and-wood')
})
test('the editor shows the regions, and changes only what the scene itself says', () => {
  const { scenes } = open()
  const editor = new Editor(content, catalog, scenes.raw('mill-and-wood')!, 'mill-and-wood')
  editor.whole = () => scenes.find('mill-and-wood')!
  const gray = editor.prepared.ids['gray']!
  expect(gray).toBeDefined()
  editor.press({ square: { x: 57, y: 11 }, point: { x: 57.5, y: 11.5 }, actor: gray, thing: null }, gray)
  editor.press({ square: { x: 7, y: 6 }, point: { x: 7.5, y: 6.5 }, actor: null, thing: { kind: 'prop', index: 0 } }, null)
  expect(editor.chosen).toEqual([])
  editor.whole = () => { throw new Error('they do not fit') }
  expect(editor.shown).toBe(editor.scene)
})
