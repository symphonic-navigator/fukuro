import { NANOGPT_MODEL } from './models.ts'
import { expect, test, vi } from 'vitest'
import { Clerk, type Around } from '../shell/clerk.ts'
import { installState, isApple, isSafari, type Device } from '../shell/install.ts'
import { BrowserPainter } from '../shell/painter.ts'
import { memoryStore } from '../shell/store.ts'

const clerkWith = (more: Partial<Around> = {}) => new Clerk({ store: memoryStore(), files: new Set(['files/a.mp3']), built: 'b1', now: () => 'now', fetchFile: async (name: string) => new TextEncoder().encode(name).buffer, ...more } as unknown as Around)

test('refuses whatever is not on the list', async () => {
  const clerk = clerkWith()
  for (const ask of [null, {}, { do: 'fetch', url: 'https://example.org' }, { do: 'keys' }, { do: 'store.all', table: 'keys' }, { do: 'store.all', table: 'notes' }, { do: 'saves.read', slot: '../x' }, { do: 'shelf', key: 'a', text: 'x'.repeat(1_000_001) }, { do: 'sign', more: 1 }, { do: 'download', name: '../../evil.exe/', content: '' }]) await expect(clerk.answer(ask), JSON.stringify(ask)?.slice(0, 60)).rejects.toThrow('does not exist or is too large')
})
test('gives only files of the game', async () => {
  const clerk = clerkWith()
  expect(new TextDecoder().decode((await clerk.answer({ do: 'file', name: 'files/a.mp3' })) as ArrayBuffer)).toBe('files/a.mp3')
  for (const name of ['files/b.mp3', '../a.mp3', 'https://example.org/a.mp3']) await expect(clerk.answer({ do: 'file', name })).rejects.toThrow('has no file')
})

const KEY = 'sk-secret-key'
function painterWith(agrees: boolean[]) {
  const sent: { url: string; key: string | null }[] = []
  const send = vi.fn(async (url: URL | RequestInfo, init?: RequestInit) => {
    sent.push({ url: String(url), key: new Headers(init?.headers).get('authorization') })
    return Response.json(String(url).endsWith('check-balance') ? { usd_balance: '3.5' } : { data: [{ b64_json: 'iVBORw0KGgo=' }], cost: 0.02 })
  })
  const store = memoryStore()
  const asked = vi.fn(async () => agrees.shift() ?? false)
  return { painter: new BrowserPainter({ store, fetch: send as typeof fetch, allow: asked, askForKey: async (_who, take) => take(KEY) }), sent, asked, store }
}
const order = { model: NANOGPT_MODEL, words: 'an owl' }
test('the key goes to the painter and never to the game', async () => {
  const { painter, sent } = painterWith([true])
  const answers = [await painter.connect('nanogpt'), await painter.check('nanogpt'), await painter.paint('nanogpt', order)]
  expect(JSON.stringify(answers)).not.toContain(KEY)
  expect(sent.every(({ url, key }) => url.startsWith('https://nano-gpt.com/') && key === `Bearer ${KEY}`)).toBe(true)
})
test('no money is spent without asking, and it asks again after the money for ten pictures is spent', async () => {
  const { painter, asked, sent } = painterWith([false, true, false])
  await painter.connect('nanogpt')
  sent.length = 0
  await expect(painter.paint('nanogpt', order)).rejects.toThrow('Nothing was painted')
  expect(sent).toHaveLength(0)
  for (let i = 0; i < 10; i++) await painter.paint('nanogpt', order)
  expect(asked).toHaveBeenCalledTimes(2)
  await expect(painter.paint('nanogpt', order)).rejects.toThrow('Nothing was painted')
  expect(sent).toHaveLength(10)
})

test('knows who can install a page, and who needs a guide', () => {
  const device = (agent: string, more: Partial<Device> = {}): Device => ({ agent, touchPoints: 5, platform: 'iPhone', standalone: false, framed: false, ...more })
  const iphone = device('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1')
  const chrome = device('Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1')
  const ipad = device('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15', { platform: 'MacIntel' })
  const android = device('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36', { platform: 'Linux armv81' })
  expect([iphone, chrome, ipad, android].map(isApple)).toEqual([true, true, true, false])
  expect(isApple({ ...ipad, touchPoints: 0 })).toBe(false)
  expect([iphone, chrome].map(isSafari)).toEqual([true, false])
  expect([installState(iphone, false), installState(android, true), installState(android, false)]).toEqual(['guide', 'button', 'none'])
  expect(installState({ ...iphone, standalone: true }, false)).toBe('none')
  expect(installState({ ...iphone, framed: true }, false)).toBe('none')
})
test('a play log is kept only by a game that was packed for it', async () => {
  const kept: string[] = []
  const ask = { do: 'log', table: 'playlogs', id: '20260131T180000-ab-001', sheet: { lines: [] } }
  expect(await clerkWith({ log: null }).answer(ask)).toBe(false)
  const clerk = clerkWith({ log: async (table, id) => { kept.push(`${table}/${id}`); return true } })
  expect(await clerk.answer(ask)).toBe(true)
  expect(kept).toEqual(['playlogs/20260131T180000-ab-001'])
  for (const wrong of [{ ...ask, table: 'saves' }, { ...ask, id: '../x' }]) await expect(clerk.answer(wrong)).rejects.toThrow('does not exist')
})
