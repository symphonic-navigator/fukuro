// The files of a game in the Studio: what may be read and written, what is said before a save, and that nobody's text gets lost.
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { GameFiles } from '../files-folder.ts'
import { codeProblems } from '../files-plugin.ts'
import { ENGINE, gameFolder } from '../game-folder.ts'
import { openGame } from '../game-check.ts'
import { checkFile, type OpenGame } from '../src/file-check.ts'
import { OpenFiles, readKept, type FileWays, type KeptFiles } from '../src/open-files.ts'
import { hitsIn } from '../src/project.ts'
import { itemsOfStories } from '../src/story/library.ts'

function game(files: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fukuro-files-'))
  for (const [path, text] of Object.entries({ 'game.yaml': 'id: a\nname: A\n', 'stories/inn/settings.yaml': 'id: settings\n', ...files })) {
    mkdirSync(join(dir, path, '..'), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return { dir, files: new GameFiles({ dir }, codeProblems) }
}
const put = (files: GameFiles, path: string, text: string, was: string | null) => files.answer('PUT', path, JSON.stringify({ text, was }))

test('lists what belongs to the game, and the definitions of the engine to look things up', () => {
  const { files } = game({ 'code/index.ts': '', 'node_modules/x/a.ts': '', 'setup.ts': '', '.env': 'KEY=1', 'code/.secret.yaml': '', 'code/files/song.mp3': '' })
  const all = files.list()
  expect(all.filter((it) => !it.fixed).map((it) => it.path)).toEqual(['game.yaml', 'stories/inn/settings.yaml', 'code/index.ts'])
  expect(all.find((it) => it.path === 'engine/creatures/wolf.yaml')?.fixed).toBe(true)
})
test.each(['../secret.yaml', 'code/../../secret.yaml', 'code/%2e%2e/%2e%2e/secret.yaml', '/etc/x.yaml', 'setup.ts', '.env', 'code/.env', 'code/a.sh', 'node_modules/x/a.ts', 'code/node_modules/a.ts', 'link/a.yaml', 'code/link/a.yaml', 'package.json', 'code//a.ts', 'code\\..\\a.ts'])('%s is none of its business', (path) => {
  const { dir, files } = game({ 'code/index.ts': '' })
  symlinkSync(tmpdir(), join(dir, 'code/link'))
  expect(files.answer('GET', path, '').status).toBe(400)
  expect(put(files, path, 'x', null).status).toBe(400)
})
test('a file is written only by whoever has read it as it is', () => {
  const { dir, files } = game()
  const path = 'stories/inn/people.yaml'
  const first = put(files, path, 'id: a\n', null)
  expect(first.status).toBe(200)
  expect(put(files, path, 'id: b\n', null)).toMatchObject({ status: 409, body: { text: 'id: a\n' } })
  writeFileSync(join(dir, path), 'id: agent\n')
  const { version } = first.body as { version: string }
  expect(put(files, path, 'id: mine\n', version)).toMatchObject({ status: 409, body: { text: 'id: agent\n' } })
  expect(readFileSync(join(dir, path), 'utf8')).toBe('id: agent\n')
  const now = files.answer('GET', path, '').body as { version: string }
  expect(put(files, path, 'id: mine\n', now.version).status).toBe(200)
})
test('the engine is only read, unless it is what one works on', () => {
  const [wolf, { files }] = ['engine/creatures/wolf.yaml', game()]
  const { text, version } = files.answer('GET', wolf, '').body as { text: string; version: string }
  expect(put(files, wolf, text, version).status).toBe(403)
  expect(new GameFiles({ dir: ENGINE }).list().find((it) => it.path === wolf)?.fixed).toBeUndefined()
})
test('code and game.yaml that could not run are not written', () => {
  const { files } = game()
  expect(put(files, 'code/a.ts', 'const a = {\n b: \n}', null)).toMatchObject({ status: 422, body: { problems: [{ line: 3, stops: true }] } })
  const { version } = files.answer('GET', 'game.yaml', '').body as { version: string }
  expect(put(files, 'game.yaml', 'id: Not Good\nname: A\n', version)).toMatchObject({ status: 422 })
})
test('finds words in the texts, with the line', () => {
  const { files } = game({ 'stories/inn/talk.yaml': 'id: x\ntext: The Soup is cold.\n' })
  expect(files.answer('GET', `?${encodeURIComponent('soup is')}`, '').body).toEqual([{ path: 'stories/inn/talk.yaml', line: 2, text: 'text: The Soup is cold.' }])
  expect(hitsIn('a', 'x', 'x')).toEqual([])
})

const opened = async (): Promise<OpenGame> => {
  const all = await openGame(gameFolder(ENGINE))
  const definitions = loadDefinitions()
  return { rules: { definitions, items: itemsOfStories(all.folders, definitions) }, stories: all.folders, game: { content: all.content, library: all.library, catalog: all.catalog, scripts: [], code: all.code } }
}
const open = await opened()
const engine = new GameFiles({ dir: ENGINE })

test('every file of the engine is fine as it is', () => {
  const some = engine.list().filter(({ path }) => /^(scenes|stories)\/|^engine\/(creatures|kinds)\/[a-d]/.test(path) && /\.ya?ml$/.test(path))
  const wrong = some.flatMap(({ path }) => checkFile(path, engine.read(path)!, open).filter((it) => it.stops || !path.startsWith('scenes/')).map((it) => `${path}: ${it.text}`))
  expect(some.length).toBeGreaterThan(20)
  expect(wrong).toEqual([])
})
test('a definition that breaks the rules stops the save and says why', () => {
  const wolf = engine.read('engine/creatures/wolf.yaml')!
  expect(checkFile('engine/creatures/wolf.yaml', wolf.replace(/^id: .*$/m, 'id: creature.dog'), open)[0]).toMatchObject({ stops: true })
  expect(checkFile('content/creatures/x.yaml', 'id: [', open)[0]).toMatchObject({ stops: true, line: 1 })
})
test('a story is told where it goes wrong, with the line', () => {
  const [folder] = Object.keys(open.stories)
  const text = 'id: dialogue.nobody\nspeaker: character.who-is-that\nstart: a\nnodes:\n  - id: a\n    text: Hello.\n    options:\n      - id: b\n        text: Bye.\n        goto: nowhere\n'
  const found = checkFile(`stories/${folder}/zz.yaml`, text, open)
  expect(found.length).toBeGreaterThan(0)
  expect(found.every((it) => !it.stops)).toBe(true)
  expect(found.some((it) => it.line !== undefined && it.line > 1)).toBe(true)
})

function bench(disk: Record<string, string>, kept?: KeptFiles) {
  const ways = {
    canWrite: true, kept: kept as KeptFiles | undefined,
    list: async () => Object.keys(disk).map((path) => ({ path })),
    read: async (path: string) => (path in disk ? { text: disk[path]!, version: disk[path]! } : null),
    write: async (path: string, text: string, was: string | null) => {
      const now = disk[path] ?? null
      if (now !== was) return { status: 'changed' as const, text: now, version: now }
      disk[path] = text
      return { status: 'saved' as const, version: text }
    },
    search: async (words: string) => Object.entries(disk).flatMap(([path, text]) => hitsIn(path, text, words)),
    check: (_: string, text: string) => (text.includes('broken') ? [{ text: 'broken', stops: true as const }] : []),
    keep(state: KeptFiles) { ways.kept = structuredClone(state) },
    changed: () => undefined,
  } satisfies FileWays & { kept: KeptFiles | undefined }
  return { ways, disk, files: new OpenFiles(ways, readKept(ways.kept)) }
}
test('what is not saved outlives the page, and going to another file', async () => {
  const { files, ways, disk } = bench({ a: 'one', b: 'two' })
  await files.show('a')
  files.type('one!')
  await files.look('b')
  expect(files.unsaved).toEqual(['a'])
  files.flush()
  const next = bench(disk, ways.kept)
  await next.files.show()
  expect(next.files.file?.path).toBe('b')
  await next.files.look('a')
  expect([next.files.file?.text, next.files.dirty]).toEqual(['one!', true])
  await next.files.save()
  expect([disk['a'], next.files.dirty, next.files.unsaved]).toEqual(['one!', false, []])
})
test('nobody writes over what somebody else has written without being asked', async () => {
  const { files, disk } = bench({ a: 'one' })
  await files.show('a')
  files.type('mine')
  disk['a'] = 'agent'
  await files.save()
  expect([disk['a'], files.theirs?.text]).toEqual(['agent', 'agent'])
  await files.save()
  expect(disk['a']).toBe('agent')
  await files.save(true)
  expect([disk['a'], files.theirs]).toEqual(['mine', null])
})
test('also after the page was loaded anew, and theirs can win', async () => {
  const { files, disk, ways } = bench({ a: 'one' })
  await files.show('a')
  files.type('mine')
  files.flush()
  disk['a'] = 'agent'
  const next = bench(disk, ways.kept)
  await next.files.show()
  expect(next.files.theirs?.text).toBe('agent')
  await next.files.revert()
  expect([next.files.file?.text, next.files.theirs, next.files.dirty]).toEqual(['agent', null, false])
})
test('a text that would keep the Studio from starting is kept, but not saved', async () => {
  const { files, disk } = bench({ a: 'one' })
  await files.show('a')
  files.type('broken')
  await files.save()
  expect([disk['a'], files.file?.text, files.dirty]).toEqual(['one', 'broken', true])
  expect(files.news).toMatch(/^Not saved/)
})
test('a new file is there once it is saved, and a name leads to where it is defined', async () => {
  const { files, disk } = bench({ a: 'uses creature.wolf\n', b: 'x: 1\nid: creature.wolf-king\n', c: '\n\nid: creature.wolf\n' })
  await files.show()
  expect(await files.begin('a', '')).toMatch(/already/)
  expect(await files.begin('new', 'hello')).toBeNull()
  expect(disk['new']).toBeUndefined()
  await files.save()
  expect(disk['new']).toBe('hello')
  await files.follow('creature.wolf')
  expect([files.file?.path, files.goal.line]).toEqual(['c', 3])
})
