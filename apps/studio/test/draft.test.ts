// Unsaved work outlives the page, and nobody overwrites what somebody else has written meanwhile.
import { SceneSchema } from '@fukuro/crpg'
import { expect, test } from 'vitest'
import { placeOf } from '../src/blocks.ts'
import { nameIn } from '../src/scene-file.ts'
import { Draft, markOf, readDraft, type DraftText } from '../src/draft.ts'

const scene = (name: string) => SceneSchema.parse({ name, size: [8, 8] })
function desk() {
  const it = { scene: scene('A'), file: 'a' as string | null, dirty: false }
  const kept: (DraftText | null)[] = []
  const later: (() => void)[] = []
  const ways = { keep: (d: DraftText | null) => { kept.push(d); return true }, write: (s: { name: string }) => s.name, later: (work: () => void) => { later.push(work) } }
  return { it, kept, later, ways, draft: new Draft(it, ways) }
}
test('nothing is written while nothing has changed', () => {
  const { kept, later, draft } = desk()
  draft.follow()
  draft.flush()
  expect([kept, later]).toEqual([[], []])
})
test('many changes are one piece of work, and the last of them counts', () => {
  const { it, kept, later, draft } = desk()
  draft.base = 'x'
  it.dirty = true
  for (const name of ['B', 'C', 'D']) { it.scene = scene(name); draft.follow() }
  expect(later).toHaveLength(1)
  later[0]!()
  expect(kept).toEqual([{ file: 'a', text: 'D', base: 'x' }])
  draft.follow()
  expect(later).toHaveLength(1)
})
test('what is saved is forgotten, once', () => {
  const { it, kept, draft } = desk()
  it.dirty = true
  draft.flush()
  it.dirty = false
  draft.follow()
  draft.follow()
  expect(kept.map((d) => d && d.text)).toEqual(['A', null])
})
test('it says when the store refuses', () => {
  const { it, ways } = desk()
  const draft = new Draft(it, { ...ways, keep: () => false })
  it.dirty = true
  draft.flush()
  expect(draft.refused).toBe(true)
})
test('marks tell texts apart, and nonsense is no draft', () => {
  expect(markOf('name: Cave')).toBe(markOf('name: Cave'))
  expect(new Set(['', 'a', 'b', 'ab', 'ba', 'name: Cave', 'name: Cavf'].map(markOf)).size).toBe(7)
  for (const raw of [null, 3, {}, { text: 3, file: null, base: null }, { text: 'a', base: null }]) expect(readDraft(raw)).toBeNull()
  expect(readDraft({ text: 'a', file: null, base: null })).toEqual({ text: 'a', file: null, base: null })
})
test('a problem says where it is', () => {
  const yard = SceneSchema.parse({ name: 'Yard', size: [9, 9], creatures: [{ key: 'orc', monster: 'creature.orc', at: [4, 3] }], secrets: [{ key: 'gap', name: 'Gap', at: [1, 1], dc: 12 }], links: [{ kind: 'jump', from: [2, 2, 0], to: [4, 2, 0] }] })
  expect(placeOf(yard, 'creatures.orc')).toEqual({ selection: { kind: 'creature', key: 'orc' }, at: [4.5, 3.5] })
  expect(placeOf(yard, 'secrets.gap')).toEqual({ selection: { kind: 'secret', index: 0 }, at: [1, 1] })
  expect(placeOf(yard, 'links.1')).toEqual({ selection: { kind: 'link', index: 0 }, at: [2, 2] })
  expect(placeOf(yard, 'at 3,5')).toEqual({ at: [3.5, 5.5] })
  for (const nowhere of ['', 'creatures.nobody', 'links.7', 'weather.rain']) expect(placeOf(yard, nowhere)).toBeNull()
})
test('the name of a scene is read without the rest', () => {
  expect(['name: The old cellar\nsize: [', 'name: "A: B"\n', 'size: [4, 4]\n  name: x', 'name: ['].map(nameIn)).toEqual(['The old cellar', 'A: B', '', ''])
})
