import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { notesOfAll, soundFolderProblems, spokenOfAll, takesOfAll, voicesOfAll } from '../sounds-folder.ts'
import { writeSpoken } from '../src/game/voices.ts'
import { soundsModule } from '../sounds-plugin.ts'
import { goRound, groupOf, readSounds, SoundBook } from '../src/game/sounds.ts'

test('a sound takes turns with its takes, and never plays the same one twice', () => {
  const book = new SoundBook(['step-stone-1', 'step-stone-2', 'step-stone-3', 'thunder'])
  let last = ''
  const heard = new Set<string>()
  for (let i = 0; i < 40; i++) {
    const { take } = book.pick('step-stone')!
    expect(take).not.toBe(last)
    heard.add(last = take)
  }
  expect(heard.size).toBe(3)
  expect(book.pick('thunder')!.take).toBe('thunder')
  expect(book.pick('step-lava')).toBeNull()
  expect(book.first(['step-lava', 'step-stone'])).toBe('step-stone')
})
test('one can sound like another, louder or higher', () => {
  const { notes } = readSounds('step-stone: { loud: 0.5, vary: 0 }\nstep-bone: { takes: step-stone, loud: 0.5, pitch: 1.5 }')
  const book = new SoundBook(['step-stone-1'], notes)
  expect(book.pick('step-bone')).toEqual({ take: 'step-stone-1', loud: 0.25, pitch: 1.5 })
  expect(book.pick('step-stone')).toEqual({ take: 'step-stone-1', loud: 0.5, pitch: 1 })
  // In a circle nothing sounds, and nothing hangs.
  expect(new SoundBook([], readSounds('a: { takes: b }\nb: { takes: a }').notes).pick('a')).toBeNull()
})
test('what makes no sense is told', () => {
  const { notes, problems } = readSounds('thunder: { loudness: 2 }\nrain: { loud: 0.5 }')
  expect(problems.join()).toMatch(/thunder.*loudness/)
  expect(notes).toEqual({ rain: { loud: 0.5 } })
})
test('a game that brings a sound anew brings all of its takes', () => {
  const [game, mod] = ['game', 'mod'].map((it) => { const dir = join(mkdtempSync(join(tmpdir(), it)), 'sounds'); mkdirSync(dir); return dir }) as [string, string]
  for (const take of ['step-bone-1', 'step-bone-2', 'step-bone-3', 'gong']) writeFileSync(join(game, `${take}.mp3`), '')
  writeFileSync(join(mod, 'Step Bone 1.ogg'), '')
  writeFileSync(join(mod, 'sounds.yaml'), 'gong: { loud: 0.2 }\nstep-bone: { soft: 1 }')
  const where = [{ layer: 'the game', dir: game }, { layer: 'mod:bones', dir: mod }]
  const takes = takesOfAll(where)
  expect(Object.keys(takes).filter((it) => /bone|gong/.test(it)).sort()).toEqual(['gong', 'step-bone-1'])
  expect(takes['step-bone-1']).toContain(mod)
  expect(notesOfAll(where)['gong']).toEqual({ loud: 0.2 })
  expect(soundsModule(where)).toContain('gong.mp3?inline')
  expect(soundFolderProblems(game)).toEqual([])
  expect(soundFolderProblems(mod).join()).toMatch(/step-bone.*soft/)
})
test('who speaks for whom is read in layers, and nonsense is told', () => {
  const [game, mod] = ['game', 'mod'].map((it) => { const dir = join(mkdtempSync(join(tmpdir(), it)), 'sounds'); mkdirSync(dir); return dir }) as [string, string]
  writeFileSync(join(game, 'voices.yaml'), 'hero: { hero-woman: { for: she } }\ncast: { character.ann: { voice: Ida } }')
  writeFileSync(join(mod, 'voices.yaml'), 'cast: { character.ann: { voice: Vera } }')
  writeFileSync(join(game, 'spoken.yaml'), writeSpoken({ 'line-hello~aaaaa1': { text: 'Good: "evening".', file: 'f1' } }))
  const where = [{ layer: 'the game', dir: game }, { layer: 'mod:voices', dir: mod }]
  expect(voicesOfAll(where)).toEqual({ hero: { 'hero-woman': { for: 'she' } }, cast: { 'character.ann': { voice: 'Vera' } } })
  expect(spokenOfAll(where)).toEqual({ 'line-hello~aaaaa1': { text: 'Good: "evening".', file: 'f1' } })
  expect(soundFolderProblems(game)).toEqual([])
  writeFileSync(join(game, 'voices.yaml'), 'hero: { woman: { for: she } }')
  expect(soundFolderProblems(game).join()).toMatch(/voices\.yaml: hero.*hero-woman/)
})
test('a bed goes round without a seam', () => {
  const even = goRound(new Float32Array(1000).fill(1), 100)
  expect(even.length).toBe(900)
  expect(Math.min(...even)).toBeGreaterThan(0.99)
  // Where it begins again it goes on from its own end.
  const rising = goRound(Float32Array.from({ length: 1000 }, (_, i) => i / 1000), 100)
  expect(Math.abs(rising[0]! - rising.at(-1)!)).toBeLessThan(0.02)
})
test('the mixer counts the group, the sound, and what it borrows its recordings from', () => {
  const book = new SoundBook(['step-grass-1', 'rain-1'], { 'step-straw': { takes: 'step-grass', loud: 0.5 } }, () => 0.5)
  expect(book.level('step-straw')).toBe(1)
  book.levels = { groups: { steps: 0.5, places: 2 }, sounds: { 'step-grass': 0.6, 'step-straw': 0.5 }, tracks: {}, voices: {} }
  expect(book.level('step-grass')).toBeCloseTo(0.3)
  expect(book.level('step-straw')).toBeCloseTo(0.15)
  expect(book.level('rain')).toBe(2)
  // What was recorded stays what it is: the mixer comes on top.
  expect(book.pick('step-straw')!.loud).toBeCloseTo(0.5)
  expect(['step-ice', 'gear-mail', 'hit-bite', 'cast-1', 'level-up', 'thunder-near'].map(groupOf)).toEqual(['steps', 'steps', 'fights', 'magic', 'magic', 'places'])
})
