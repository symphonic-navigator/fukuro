import { describe, expect, test } from 'vitest'
import { cut, DefaultPortraitSchema, expressionNow, fit, isPainted, LikenessSchema, LOOKS, NANOGPT, packed, PAINTERS, pictureId, pictureNow, PortraitSchema, readCard, readPictures, resize, STYLES, wordsFor, wishesOf, wordsToChange, writeCard, type Card, type Portrait } from '../src/index.ts'

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
const DATA = `data:image/png;base64,${btoa(String.fromCharCode(...PNG))}`
const [A, B, C] = ['a', 'b', 'c'].map((c) => c.repeat(32)) as [string, string, string]
const frame = { x: 0.2, y: 0.1, side: 0.5 }

describe('the picture', () => {
  test('is named after its bytes', async () => {
    expect(await pictureId(DATA)).toMatch(/^[0-9a-f]{32}$/)
    expect(await pictureId(DATA)).toBe(await pictureId(DATA))
    expect(await pictureId(DATA)).not.toBe(await pictureId('data:image/png;base64,AAAA'))
  })
  test('comes out of a file only if it is one', () => {
    expect(readPictures({ [A]: DATA, [B]: 'data:image/svg+xml;base64,AAAA', [C]: 'https://example.org/spy.png', '../up': DATA })).toEqual({ [A]: DATA })
    for (const wrong of [null, 'x', 3, []]) expect(readPictures(wrong)).toEqual({})
  })
  test('goes into a file with all looks, once', () => {
    const portrait: Portrait = { picture: A, frame, looks: { cursed: B, older: C } }
    expect(packed([portrait, { picture: A, frame }], (id) => (id === C ? undefined : `picture ${id[0]}`))).toEqual({ [A]: 'picture a', [B]: 'picture b' })
  })
  test('is cut to 5 by 7', () => {
    expect(cut(700, 700)).toEqual({ x: 100, y: 0, width: 500, height: 700 })
    expect(cut(500, 1000, 0)).toEqual({ x: 0, y: 0, width: 500, height: 700 })
    expect(cut(500, 1000, 1).y).toBeCloseTo(300)
  })
})
describe('the frame', () => {
  test('never leaves the picture', () => {
    // A side of 0.7 of the width is 0.5 of the height.
    expect(fit({ x: 0.9, y: 0.9, side: 0.7 })).toEqual({ x: expect.closeTo(0.3), y: expect.closeTo(0.5), side: 0.7 })
    expect(fit({ x: -1, y: -1, side: 5 })).toEqual({ x: 0, y: 0, side: 1 })
    expect(PortraitSchema.safeParse({ picture: A, frame: fit({ x: 9, y: 9, side: 0 }) }).success).toBe(true)
  })
  test('grows around its middle', () => {
    const next = resize({ x: 0.25, y: 0.25, side: 0.5 }, 0.7)
    expect(next.x + next.side / 2).toBeCloseTo(0.5)
    expect(next.x).toBeCloseTo(0.15)
  })
})
describe('a default portrait', () => {
  const wishes = { expression: 'grim', turn: -40, tilt: -12, zoom: 1.3, back: { color: '#7a1414', to: '#000000', way: 'down' }, light: { around: -90, color: '#ff7a2a' } } as const
  test('is only wishes for a picture, and all of them can be missing', () => {
    for (const good of [{}, wishes, { back: { color: '#2a1040' } }]) expect(LikenessSchema.parse(good)).toEqual(good)
    for (const wrong of [{ turn: 180 }, { zoom: 9 }, { tilt: 60 }, { light: { behind: -5 } }, { light: { color: 'red' } }, { back: { color: 'url(x)' } }, { picture: '../../evil' }]) expect(LikenessSchema.safeParse(wrong).success).toBe(false)
    expect([isPainted(wishes), isPainted({ picture: A, frame }), isPainted(null)]).toEqual([false, true, false])
  })
  test('leaves out what is as usual anyway', () => {
    expect(wishesOf(wishes)).toEqual(wishes)
    expect(wishesOf({ expression: 'calm', turn: 20, tilt: 0, zoom: 1, light: { around: 35, behind: 45 } })).toBe(null)
    expect(DefaultPortraitSchema.parse(wishesOf({ turn: 0 }))).toEqual({ turn: 0 })
  })
  test('puts no picture into a file', () => { expect(packed([wishes, { picture: A, frame }], (id) => id)).toEqual({ [A]: A }) })
  test('shows wounds at half of the hit points, as painted ones do', () => {
    expect([1, 0.51, 0.5, 0].map((health) => expressionNow(wishes, { health }))).toEqual(['grim', 'grim', 'hurt', 'hurt'])
    expect(expressionNow({}, { health: 1 })).toBe('calm')
    expect([1, 0.4].map((health) => expressionNow(wishes, { health, mood: 'worried' }))).toEqual(['worried', 'hurt'])
  })
})
describe('looks', () => {
  const portrait: Portrait = { picture: A, frame, looks: { wounded: B, cursed: C } }
  test('wounds show at half of the hit points', () => {
    expect(pictureNow(portrait, { health: 1 })).toBe(A)
    expect(pictureNow(portrait, { health: 0.51 })).toBe(A)
    expect(pictureNow(portrait, { health: 0.5 })).toBe(B)
    expect(pictureNow({ picture: A, frame }, { health: 0 })).toBe(A)
  })
  test('what the player chose comes first, and only if there is a picture of it', () => {
    expect(pictureNow({ ...portrait, wearing: 'cursed' }, { health: 0.2 })).toBe(C)
    // What a hero has become counts more than wounds, but only if there is a picture of it.
    expect(pictureNow(portrait, { health: 0.2, asked: ['cursed'] })).toBe(C)
    expect(pictureNow(portrait, { health: 0.2, asked: ['blessed'] })).toBe(B)
    expect(pictureNow({ ...portrait, wearing: 'wounded' }, { health: 1, asked: ['cursed'] })).toBe(B)
    expect(pictureNow({ ...portrait, wearing: 'blessed' }, { health: 1 })).toBe(A)
  })
  test('every look and style has its own id and words', () => {
    for (const list of [LOOKS, STYLES]) {
      expect(new Set(list.map((l) => l.id)).size).toBe(list.length)
      for (const { id, words } of list) expect(words.length, id).toBeGreaterThan(20)
    }
  })
})
test('the words say what the game knows and what the player wants', () => {
  const words = wordsFor({ kin: 'half-orc cleric', words: ' grey braids.\n one blind eye ', style: 'woodcut' })
  expect(words).toContain('woodcut')
  expect(words).toContain('A half-orc cleric. grey braids. one blind eye. One person')
  expect(wordsFor({ kin: 'elf wizard', words: '', style: 'no such style' })).toContain('in oil')
  expect(wordsToChange('older.')).toMatch(/^Keep exactly the same person.*Change only this: older\. /)
})
describe('the card', () => {
  const card: Card = { name: 'Zoë', portrait: { picture: A, frame }, pictures: { [A]: DATA }, character: { hero: { level: 3 } } }
  test('carries everything and is still a picture', () => {
    const file = writeCard(PNG, card)
    expect(readCard(file)).toEqual(card)
    // Every chunk still has its length and checksum: walk to the end.
    const view = new DataView(file.buffer)
    const kinds: string[] = []
    for (let at = 8; at < file.length; at += view.getUint32(at) + 12) kinds.push(String.fromCharCode(...file.subarray(at + 4, at + 8)))
    expect(kinds).toEqual(['IHDR', 'tEXt', 'IDAT', 'IEND'])
  })
  test('an ordinary picture is no card, and neither is anything broken', () => {
    expect(readCard(PNG)).toBeNull()
    expect(readCard(new Uint8Array(3))).toBeNull()
    expect(readCard(writeCard(PNG, { ...card, pictures: {} }))).toBeNull()
    expect(readCard(writeCard(PNG, { ...card, portrait: { picture: 'x', frame } }))).toBeNull()
    const cutOff = writeCard(PNG, card).slice(0, 120)
    expect(readCard(cutOff)).toBeNull()
    expect(() => writeCard(new Uint8Array(100), card)).toThrow('PNG')
  })
})
describe.each(PAINTERS)('the painter $name', (painter) => {
  test('has what the window shows', () => {
    expect(painter.host).toMatch(/^https:\/\/[^/]+$/)
    expect(painter.models.length).toBeGreaterThan(0)
    for (const model of painter.models) {
      expect(model.price).toBeGreaterThan(0)
      expect(painter.request({ model: model.id, words: 'an owl' }).path).toMatch(/^\//)
      expect(JSON.stringify(painter.request({ model: model.id, words: 'an owl' }).body)).toContain('an owl')
      if (model.priceAfter !== null) expect(JSON.stringify(painter.request({ model: model.id, words: 'an owl', after: DATA }).body)).toContain(DATA)
    }
  })
  test('says in a sentence what went wrong', () => {
    for (const status of [400, 401, 402, 403, 429, 500]) for (const reply of [null, {}, { error: 'nope' }, 'text']) expect(painter.problem(status, reply)).toMatch(/^[A-Z].*\.$/)
    for (const reply of [null, {}, { data: [] }]) expect(() => painter.read(reply)).toThrow(/^[A-Z].*\.$/)
  })
})
describe('NanoGPT', () => {
  test('asks for an upright picture, and uses the twin model to keep a face', () => {
    expect(NANOGPT.request({ model: 'bytedance/seedream-v5.5', words: 'w' })).toEqual({ path: '/api/v1/images', body: { model: 'bytedance/seedream-v5.5', prompt: 'w', n: 1, aspect_ratio: '3:4', resolution: '1k' } })
    expect(NANOGPT.request({ model: 'bytedance/seedream-v5.5', words: 'w', after: DATA }).body).toMatchObject({ model: 'bytedance/seedream-v5.5/edit', input_references: [DATA] })
    expect(NANOGPT.request({ model: 'nano-banana-3', words: 'w', after: DATA }).body).toMatchObject({ model: 'nano-banana-3' })
  })
  test('reads a picture or its address, and the cost', () => {
    expect(NANOGPT.read({ data: [{ b64_json: '/9j/4AAQ' }], cost: 0.02 })).toEqual({ picture: 'data:image/jpeg;base64,/9j/4AAQ', cost: 0.02 })
    expect(NANOGPT.read({ data: [{ url: 'https://example.org/p.png' }] })).toEqual({ picture: 'https://example.org/p.png', cost: null })
  })
  test('knows the credit, or says that it does not', () => {
    expect(NANOGPT.credit({ usd_balance: '12.5' })).toBe(12.5)
    for (const reply of [null, {}, { usd_balance: 'many' }]) expect(NANOGPT.credit(reply)).toBeNull()
  })
  test('sends the player to the page where they agree', () => {
    const { searchParams } = new URL(NANOGPT.signIn!.authorize({ callback: 'http://127.0.0.1:4711/callback', challenge: 'c', state: 's' }))
    expect(Object.fromEntries(searchParams)).toMatchObject({ callback_url: 'http://127.0.0.1:4711/callback', code_challenge: 'c', code_challenge_method: 'S256', state: 's' })
    expect(searchParams.get('scope')).toContain('api.use')
  })
})
