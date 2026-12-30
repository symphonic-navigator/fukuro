import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { movesFor, readLibrary, readMovement, readMoves, readUses, report, use, writeMovement, writeMoves, writeUses, WRITTEN } from '../src/index.ts'

const WAVE = `name: Wave
seconds: 1.5
loop: true
needs: [tail]
marks:
  - { at: 0.4, name: hits }
keys:
  head:
    nod: 0s 0, 0.4s 12.5, 1.5s 0
  right-hand:
    height: 150
    elbow-up: 0.35
notes:
  - { at: 0.4, part: right-hand, by: Ann, text: "Too stiff: could it swing back?" }
`
describe('the file of a movement', () => {
  it('is read and written without losing anything', () => {
    const { movement, problems } = readMovement(WAVE)
    expect(problems).toEqual([])
    expect(movement).toMatchObject({ name: 'Wave', seconds: 1.5, loop: true, needs: ['tail'], keys: { 'head.nod': [[0, 0], [0.4, 12.5], [1.5, 0]], 'right-hand.height': [[0, 150]] } })
    expect(writeMovement(movement!)).toBe(WAVE)
  })
  it.each([
    ['name: X', 'seconds: how long does it take?'],
    ['name: X\nseconds: 1\nkeys: { nose: { turn: 1 } }', 'there is no part "nose"'],
    ['name: X\nseconds: 1\nkeys: { head: { wag: 1 } }', 'keys.head: there is no "wag". There are nod, turn, tilt'],
    ['name: X\nseconds: 1\nkeys: { head: { nod: "0.4 25" } }', '"0.4 25" is no key'],
    ['name: X\nseconds: 1\nkeys: { head: { nod: "0.4s 25, 0.2s 1" } }', 'has to come after'],
    ['name: X\nseconds: 1\nspeed: 3', 'speed'],
    ['name: X\nfollows: y\nseconds: 3', 'seconds: whoever follows "y" has that from there'],
  ])('says what is wrong: %s', (text, problem) => {
    const read = readMovement(text)
    expect(read.movement).toBeNull()
    expect(read.problems.join('\n')).toContain(problem)
  })
  it('a folder: whoever follows nobody or himself is left out, with everybody behind', () => {
    const { all, problems } = readLibrary({ wave: WAVE, a: 'name: A\nfollows: b', b: 'name: B\nfollows: a', c: 'name: C\nfollows: gone', d: 'name: D\nfollows: c', e: 'name: E\nfollows: wave', f: 'name: F\nrecording: sing\nseconds: 1' }, { talk: 5 })
    expect(Object.keys(all)).toEqual(['wave', 'e'])
    expect(problems.join('\n')).toContain('a: follows: it follows itself in the end')
    expect(problems.join('\n')).toContain('c: follows: there is no movement "gone"')
    expect(problems.join('\n')).toContain('f: recording: there is no clip "sing". There are talk')
  })
  it('a key behind the end is said', () => {
    expect(readLibrary({ x: 'name: X\nseconds: 1\nkeys: { head: { nod: "0s 1, 1.4s 2" } }' }).problems[0]).toContain('comes after the end at 1s')
  })
  it('tells whoever corrects it what changed and what to do', () => {
    const { all } = readLibrary({ wave: WAVE })
    const changed = { wave: { ...all['wave']!, keys: { ...all['wave']!.keys, 'right-hand.height': [[0, 160]] as const } } }
    expect(report(changed, 'wave', all['wave'])).toBe('Movement "Wave" (wave)\nNotes:\n- 0.4 s, right hand, Ann: Too stiff: could it swing back?\nChanged:\n- right-hand.height: 0s 160 (before: 0s 150)')
  })
})
describe('who uses what', () => {
  it('a person goes before their kind, and that before everybody', () => {
    const { all } = readLibrary({ wave: WAVE, sit: WAVE })
    const { uses, problems } = readUses('everybody: { idle: wave, walk: wave }\nfigure.person-man: { idle: sit }\nAnn: { cast: sit }\n', all)
    expect(problems).toEqual([])
    expect(movesFor(uses, 'figure.person-man', 'Ann')).toEqual({ idle: 'sit', walk: 'wave', cast: 'sit' })
    expect(readUses(writeUses(uses), all).uses).toEqual(uses)
    expect(use(use(uses, 'Ann', 'cast', null), 'Bo', 'talk', 'sit')).toEqual({ everybody: uses['everybody'], 'figure.person-man': uses['figure.person-man'], Bo: { talk: 'sit' } })
    expect(readUses('everybody: { sing: wave, idle: gone }', all).problems).toHaveLength(2)
  })
  it('in a look it is a line of text', () => {
    expect(readMoves('idle look-around, walk stroll')).toEqual({ idle: 'look-around', walk: 'stroll' })
    expect(readMoves(writeMoves({ idle: 'a', walk: 'b' }))).toEqual({ idle: 'a', walk: 'b' })
    expect(readMoves(undefined)).toEqual({})
  })
})
it('the movements of the engine can be read, and are written as the Studio writes them', () => {
  const dir = new URL('../../../movements/', import.meta.url)
  const files = Object.fromEntries(readdirSync(dir).filter((file) => file.endsWith('.yaml') && file !== 'uses.yaml').map((file) => [file.slice(0, -5), readFileSync(new URL(file, dir), 'utf8')]))
  const { all, problems } = readLibrary(files)
  expect(problems).toEqual([])
  expect(Object.keys(all).length).toBeGreaterThan(8)
  for (const id of Object.values(WRITTEN)) expect(all[id]?.loop, id).toBe(true)
  for (const [id, text] of Object.entries(files)) expect(writeMovement(all[id]!), id).toBe(text)
})
