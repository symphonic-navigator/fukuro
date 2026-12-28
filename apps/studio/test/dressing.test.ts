// The window "Interface" of the Studio: choose a look, arrange what is always there, copy our pages. What is chosen shows at once; files change only when it is kept.
import { expect, test } from 'vitest'
import { copyable, copyOf } from '../parts-folder.ts'
import { Dressing, layoutText, type DressingWays, type KeptDressing } from '../src/dressing.ts'
import { FIRST_INDEX, listedIn, withOwn, withoutOwn } from '../src/own-parts.ts'

const GAME = 'id: tales # never change it\nname: Tales\ninterface: driftwood\n'
/** A folder that lives in memory. */
function shop(files: Record<string, string> = { 'game.yaml': GAME }, kept: KeptDressing | null = null, canWrite = true) {
  const folder = { ...files }
  const seen = { kept, told: 0, written: [] as string[] }
  const ways: DressingWays = {
    canWrite,
    list: async () => Object.keys(folder).map((path) => ({ path })),
    read: async (path) => (path in folder ? { text: folder[path]!, version: folder[path]! } : null),
    write: async (path, text, was) => {
      if ((folder[path] ?? null) !== was) return { status: 'changed', text: folder[path] ?? null, version: folder[path] ?? null }
      folder[path] = text
      seen.written.push(path)
      return { status: 'saved', version: text }
    },
    original: async (id) => copyOf(id),
    keep: (it) => { seen.kept = structuredClone(it) },
    changed: () => { seen.told++ },
  }
  const make = () => new Dressing(ways, { look: 'driftwood', layout: {} }, seen.kept)
  return { d: make(), make, folder, seen }
}

test('a look is tried on at once and written only when it is kept', async () => {
  const { d, folder } = shop()
  await d.show()
  expect([d.look, d.dirty]).toEqual([null, false])
  d.wear('wire-and-thorns')
  expect([d.look, d.dirty, folder['game.yaml']]).toEqual(['wire-and-thorns', true, GAME])
  await d.save()
  expect(folder['game.yaml']).toBe(GAME.replace('interface: driftwood', 'interface: wire-and-thorns'))
  expect(d.dirty).toBe(false)
})
test('the look that the game has already is no change', async () => {
  const { d } = shop()
  await d.show()
  d.wear('wire-and-thorns')
  d.wear('driftwood')
  expect([d.look, d.dirty]).toEqual([null, false])
})
test('a piece moves at once, and the file keeps its words', async () => {
  const { d, folder } = shop({ 'game.yaml': GAME, 'interface/layout.yaml': '# Ours\nparty: { at: left, size: 1.2 } # tall\nnews: { hide: true }\n' })
  await d.show()
  expect(d.piece('party')).toEqual({ at: 'left', size: 1.2 })
  d.place('party', { at: 'right' })
  expect(d.css).toMatch(/g-party[^}]*right: calc\(/)
  d.place('news', { hide: undefined })
  await d.save()
  expect(folder['interface/layout.yaml']).toBe('# Ours\nparty: { at: right, size: 1.2 } # tall\n')
  expect(d.dirty).toBe(false)
})
test('without a place there is no distance from it and no line', async () => {
  const { d, folder } = shop()
  await d.show()
  d.place('party', { at: 'left', flow: 'row', by: [2, 0] })
  d.place('party', { at: undefined })
  expect(d.piece('party')).toEqual({})
  expect(d.dirty).toBe(false)
  d.place('party', { at: 'top', by: [0, 0], size: 1 })
  expect(d.piece('party')).toEqual({ at: 'top' })
  await d.save()
  expect(folder['interface/layout.yaml']).toBe('party: { at: top }\n')
})
test('what is not kept outlives a new start of the page, and goes when it is taken back', async () => {
  const { d, make } = shop()
  await d.show()
  d.wear('wire-and-thorns')
  d.place('quest', { hide: true })
  const next = make()
  await next.show()
  expect([next.open, next.look, next.piece('quest')]).toEqual([true, 'wire-and-thorns', { hide: true }])
  next.takeBack()
  expect([next.look, next.piece('quest'), next.dirty]).toEqual([null, {}, false])
})
test('what breaks off when the page loads anew is no news', async () => {
  const { d, make, seen } = shop()
  await d.show()
  d.wear('wire-and-thorns')
  await d.save()
  d.leave()
  await d.copy('../nothing')
  expect(seen.kept?.news).toBe('Saved.')
  expect(make().news).toBe('Saved.')
})
test('a file with mistakes is not written over', async () => {
  const broken = 'party: { at: nowhere }\n'
  const { d, folder } = shop({ 'game.yaml': GAME, 'interface/layout.yaml': broken })
  await d.show()
  expect(d.fault).toMatch(/layout\.yaml.*it can stand at/)
  d.place('party', { hide: true })
  await d.save()
  expect([folder['interface/layout.yaml'], d.dirty]).toEqual([broken, false])
})
test('where nothing can be written, everything can still be tried on', async () => {
  const { d, seen } = shop({}, null, false)
  await d.show()
  d.wear('wire-and-thorns')
  await d.save()
  expect([d.look, seen.written]).toEqual(['wire-and-thorns', []])
})
test('a page is copied into the game and brought in, and one can go back to ours and forth', async () => {
  const { d, folder, seen } = shop()
  await d.show()
  expect(d.partOf('camp', false)).toEqual({ now: 'ours', file: null, old: false })
  await d.copy('camp')
  expect(folder['code/parts/camp.tsx']).toBe(copyOf('camp'))
  expect(folder['code/index.ts']).toBe(FIRST_INDEX('camp'))
  expect(d.partOf('camp', true)).toEqual({ now: 'own', file: 'code/parts/camp.tsx', old: false })
  await d.choose('camp', 'ours')
  expect(listedIn(folder['code/index.ts']!, 'camp')).toBe(false)
  expect(d.partOf('camp', false)).toEqual({ now: 'ours', file: 'code/parts/camp.tsx', old: false })
  await d.choose('camp', 'own')
  // A save loads the page anew. The window goes on where it was.
  expect(seen.kept).toMatchObject({ open: true, pages: true, news: 'The game shows its own version: code/parts/camp.tsx.' })
  expect(listedIn(folder['code/index.ts']!, 'camp')).toBe(true)
})
test('a copy says when ours has changed since, and is never written over', async () => {
  const mine = copyOf('camp')!.replace(/as of [0-9a-f]{12}/, 'as of 0123456789ab')
  const { d, folder } = shop({ 'game.yaml': GAME, 'code/parts/camp.tsx': mine })
  await d.show()
  expect(d.partOf('camp', false)).toEqual({ now: 'ours', file: 'code/parts/camp.tsx', old: true })
  await d.copy('camp')
  expect(folder['code/parts/camp.tsx']).toBe(mine)
})
test('code that is written another way stays as it is, and the window says what to do', async () => {
  const index = "import { defineCode } from '@fukuro/game'\nimport { parts } from './all.ts'\nexport default defineCode(() => ({ parts }))\n"
  const { d, folder } = shop({ 'game.yaml': GAME, 'code/index.ts': index })
  await d.show()
  await d.copy('party')
  expect(folder['code/index.ts']).toBe(index)
  expect(d.news).toMatch(/import party from '\.\/parts\/party\.tsx'/)
})
test('every page of ours that can be copied is one the window knows', async () => {
  for (const id of copyable()) expect(withOwn(FIRST_INDEX('camp'), id)).not.toBeNull()
})

// ---- the list in code/index.ts ----

const INDEX = `// Mine.
import { defineCode } from '@fukuro/game'
import {
  A,
} from './panels/a.tsx'

export default defineCode((engine) => ({
  panels: [A],
  css: A.style,
}))
`
test('an own page goes into the code of a game that has none yet, and out again', () => {
  const one = withOwn(INDEX, 'party')!
  expect(one).toContain("} from './panels/a.tsx'\nimport party from './parts/party.tsx'\n")
  expect(one).toContain('({\n  parts: [party],\n  panels: [A],')
  const two = withOwn(one, 'camp')!
  expect(two).toContain('parts: [party, camp],')
  expect(withoutOwn(two, 'party')).toContain('parts: [camp],')
  expect(withOwn(two, 'camp')).toBe(two)
})
test('an import that brings styles along stays, whatever name it has', () => {
  const index = "import { defineCode } from '@fukuro/game'\nimport stars, { STYLE } from './parts/camp.tsx'\nexport default defineCode(() => ({\n  parts: [\n    stars,\n  ],\n  css: STYLE,\n}))\n"
  expect(listedIn(index, 'camp')).toBe(true)
  const out = withoutOwn(index, 'camp')!
  expect(out).toContain("import stars, { STYLE } from './parts/camp.tsx'")
  expect(listedIn(out, 'camp')).toBe(false)
  expect(listedIn(withOwn(out, 'camp')!, 'camp')).toBe(true)
  expect(withOwn(out, 'camp')!.match(/import/g)).toHaveLength(2)
})
test('a name that is taken already is not used twice', () => {
  expect(withOwn(INDEX.replaceAll('A', 'camp'), 'camp')).toContain('parts: [ownCamp]')
})
test('one line stays one line', () => {
  expect(withOwn("import { defineCode } from '@fukuro/game'\nexport default defineCode(() => ({ css: '' }))\n", 'camp')).toContain("({ parts: [camp], css: '' })")
})
test('a layout begins without a file and may end empty', () => {
  expect(layoutText('', { party: { at: 'left', by: [1, -2] } })).toBe('party: { at: left, by: [ 1, -2 ] }\n')
  expect(layoutText('party: { at: left }\n', { party: {} }).trim()).toBe('')
  expect(layoutText('# Notes\nparty:\n  at: left\n  size: 2\n', { party: { at: 'top' } })).toBe('# Notes\nparty:\n  at: top\n')
})
