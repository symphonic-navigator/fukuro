// Every scene with a story names only what the story knows, and everybody of the story has a place in it.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterEach, expect, it } from 'vitest'
import { sceneProblems } from '../game-check.ts'
import { ENGINE, gameFolder } from '../game-folder.ts'
import { readScenes } from '../scenes-folder.ts'
import { storyNames } from '../stories-folder.ts'
import { storiesModule } from '../stories-plugin.ts'

const engine = gameFolder(ENGINE)
const made: string[] = []
afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))
/** A game elsewhere on the disk, with the tavern of the engine in it. */
function elsewhere(change: { game?: string; scene?: (text: string) => string } = {}): string {
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-game-'))
  made.push(dir)
  writeFileSync(join(dir, 'game.yaml'), change.game ?? 'id: elsewhere\nname: Elsewhere\nstart: inn\n')
  cpSync(join(engine.stories, 'tavern'), join(dir, 'stories/tavern'), { recursive: true })
  // What "pnpm install" links in a real game, for its hooks.
  symlinkSync(join(engine.stories, 'node_modules'), join(dir, 'node_modules'), 'dir')
  mkdirSync(join(dir, 'scenes'))
  writeFileSync(join(dir, 'scenes/inn.yaml'), (change.scene ?? ((text) => text))(readFileSync(join(engine.scenes, 'dry-cellar-tavern.yaml'), 'utf8')))
  return dir
}

it('there is at least one scene with a story', () => expect(Object.values(readScenes(engine.scenes)).some((text) => (parse(text) as { story?: string }).story !== undefined)).toBe(true))
it('all scenes of the engine fit their stories', async () => expect(await sceneProblems(engine)).toEqual([]))
it('the Studio takes in all stories, and nothing that is only for tests', () => {
  const text = storiesModule(engine)
  for (const name of storyNames(engine)) expect(text).toContain(`"${name}": { definitions:`)
  expect(text).not.toMatch(/import .*host/)
})

it('opens a game in another folder', async () => {
  const dir = elsewhere()
  const game = gameFolder(dir)
  expect(game).toMatchObject({ id: 'elsewhere', start: 'inn', content: [] })
  expect(Object.keys(readScenes(game.scenes))).toEqual(['inn'])
  expect(await sceneProblems(game)).toEqual([])
})
it('takes definitions of the game on top of those of the engine', async () => {
  const dir = elsewhere({ scene: (text) => `${text}items: [{ item: item.owl-feather }]\n` })
  expect((await sceneProblems(gameFolder(dir))).join()).toContain('item.owl-feather, which does not exist')
  mkdirSync(join(dir, 'content/items'), { recursive: true })
  writeFileSync(join(dir, 'content/items/owl-feather.yaml'), 'id: item.owl-feather\nname: Owl Feather\ntext: Light.\nslot: neck\nfeatures: []\nprice: 1\n')
  expect(await sceneProblems(gameFolder(dir))).toEqual([])
})
it('takes the pace of the levels from the game', () => {
  const read = (more: string) => gameFolder(elsewhere({ game: `id: elsewhere\nname: Elsewhere\nstart: inn\n${more}` }))
  expect(read('experience: { fights-per-level: 11, levels: { 2: 500 } }\n').experience).toMatchObject({ 'fights-per-level': 11, levels: { 2: 500 } })
  // Level 3 may not cost less than level 2.
  expect(() => read('experience: { levels: { 2: 5000, 3: 1000 } }\n')).toThrow(/level 3 costs 1000/)
})
it('says what is wrong with a scene', async () => {
  const problems = async (from: string, to: string) => (await sceneProblems(gameFolder(elsewhere({ scene: (text) => { expect(text).toContain(from); return text.replace(from, to) } })))).join('\n')
  expect(await problems('character.regular', 'character.nobody')).toMatch(/odo is "character.nobody", whom the story does not know/)
  expect(await problems('dialogue.straw', 'dialogue.hay')).toMatch(/straw opens "dialogue.hay"/)
  expect(await problems('sign: flame', 'sign: inferno')).toMatch(/landmark hearth has the sign "inferno", which nobody has drawn/)
  // The quest says where the cellar is.
  expect(await problems('key: cellar-door, name', 'key: trapdoor, name')).toMatch(/open-door~\w+ of quest.dry-cellar is at "cellar-door", and no scene of this story has that key/)
  expect(await problems('story: tavern', 'story: pub')).toMatch(/no story "pub". There are: tavern/)
  expect(await problems('at: [13, 11]', 'at: [12, 10]')).toMatch(/brana stands where pell stands/)
  expect(await problems('at: [13, 11]', 'at: [0, 5]')).toMatch(/brana stands in a wall/)
  // Who poses as a chest is where the chest is, and chests stand close to walls.
  const chest = 'objects: [{ key: old-chest, kind: chest, at: [0, 5] }]\ncreatures:\n  - { key: biter, monster: creature.mimic, at: [0, 5]'
  expect(await problems('creatures:', `${chest} }`)).toMatch(/biter stands in a wall or in furniture/)
  expect(await problems('creatures:', `${chest}, poses-as: old-chest }`)).toBe('')
  expect(await problems('parts:', 'props: [{ asset: prop.sofa, at: [3, 3] }]\nparts:')).toMatch(/no "prop.sofa" to put down/)
  expect(await problems('land.tavern', 'land.moon')).toMatch(/no "land.moon" to put down/)
  expect(await problems('cellar-door:', 'trapdoor:')).toMatch(/no part "trapdoor". There are: cellar-door/)
  expect(await problems('shows: open', 'shows: ajar')).toMatch(/cellar-door cannot look "ajar"/)
  expect(await problems('state.cellar-open', 'state.cellar-ajar')).toMatch(/asks for "state.cellar-ajar"/)
})
it('says what is wrong with floors and levers', async () => {
  const check = async (more: string) => (await sceneProblems(gameFolder(elsewhere({ scene: (text) => `${text}${more}` })))).join('\n')
  expect(await check('objects: [{ kind: lever, key: winch, at: [4, 12], does: [{ set: gate, to: open }] }]\n')).toMatch(/winch sets off "gate"/)
  expect(await check('links: [{ kind: ladder, from: [4, 12, 0], to: [4, 11, 10], through: hatch }]\n')).toMatch(/leads through "hatch"/)
  expect(await check('floors: [{ asset: deck.glass, at: [4, 12], size: [2, 2], height: 10 }]\n')).toMatch(/no "deck.glass" to put down/)
})
it('says what is wrong with game.yaml', () => {
  expect(() => gameFolder(tmpdir())).toThrow(/is no game/)
  expect(() => gameFolder(elsewhere({ game: 'id: Else where\nname: x\n' }))).toThrow(/id: only small letters/)
  expect(() => gameFolder(elsewhere({ game: 'id: x\nname: x\nstart: moon\n' }))).toThrow(/no scenes\/moon.yaml/)
})
