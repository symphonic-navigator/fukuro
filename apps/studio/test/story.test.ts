// Every scene with a story names only what the story knows, and everybody of the story has a place in it.
import { readdirSync, readFileSync } from 'node:fs'
import { BASE_ASSETS } from '@fukuro/assets-base'
import { battleMap } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { describe, expect, it } from 'vitest'
import { readScene } from '../src/scene-file.ts'
import { itemsOfStories, Library, type StoryFolder } from '../src/story/library.ts'
import { charactersOf, thingsOf } from '../src/story/names.ts'
import { storiesModule } from '../stories-plugin.ts'

const root = new URL('../../../', import.meta.url)
const names = readdirSync(new URL('stories/', root), { withFileTypes: true }).filter((it) => it.isDirectory() && it.name !== 'node_modules').map((it) => it.name)
const folders: Record<string, StoryFolder> = Object.fromEntries(names.map((name) => [name, { definitions: loadFolder(new URL(`stories/${name}`, root).pathname) }]))
const definitions = loadDefinitions()
const content = rulesContent(definitions, itemsOfStories(folders, definitions))
const library = new Library(folders, content)
const { footprint, land } = new Catalog(BASE_ASSETS)

const scenes = readdirSync(new URL('scenes/', root)).flatMap((file) => {
  const read = readScene(readFileSync(new URL(`scenes/${file}`, root), 'utf8'), content)
  if (!read.ok) throw new Error(`${file}: ${read.problem}`)
  return read.scene.story ? [[file, read.scene] as const] : []
})

it('there is at least one scene with a story', () => expect(scenes.length).toBeGreaterThan(0))
describe.each(scenes)('%s', (_file, scene) => {
  const story = library.find(scene.story)!
  it('has a story that is there', () => expect(library.names).toContain(scene.story))
  it('names only characters and things of the story', () => {
    const [characters, things] = [charactersOf(story).map((c) => c.value), thingsOf(story).map((t) => t.value)]
    for (const { key, character } of scene.creatures) if (character && !character.startsWith('hero:')) expect(characters, key).toContain(character)
    for (const { key, opens } of scene.spots) expect(things, key).toContain(opens)
  })
  it('has somebody to play', () => expect(scene.creatures.some((c) => c.hero && (c.side ?? 'heroes') === 'heroes' && !c.character)).toBe(true))
  it('puts nobody into a wall or on somebody else', () => {
    const { walls, obstacles } = battleMap(scene, footprint, land)
    const closed = new Set([...walls, ...obstacles])
    const squares = scene.creatures.map((c) => `${Math.floor(c.at[0])},${Math.floor(c.at[1])}`)
    for (const [i, square] of squares.entries()) expect(closed.has(square), scene.creatures[i]!.key).toBe(false)
    expect(new Set(squares).size).toBe(squares.length)
  })
})
it('the Studio takes in all stories, and nothing that is only for tests', () => {
  const text = storiesModule(new URL('stories/', root).pathname)
  for (const name of names) expect(text).toContain(`"${name}": { definitions:`)
  expect(text).not.toMatch(/import .*host/)
})
