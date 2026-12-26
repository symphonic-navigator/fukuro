import { mkdtempSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { expect, test } from 'vitest'
import { PainterDesk } from '../painter-desk.ts'
import { keysIn } from '../painter-keys.ts'

const DATA = 'data:image/png;base64,AAAA'
const SEEDREAM = 'bytedance/seedream-v5.5'
interface Sent { url: string; key: string | null; body: any }
/** A service that answers from a list. */
function table(replies: (Response | Error)[], env: Record<string, string> = {}, kept: string | null = null) {
  const sent: Sent[] = []
  let key = kept
  const desk = new PainterDesk({
    env, keys: { read: () => key, write: (_, next) => { key = next } },
    fetch: async (url, init) => {
      sent.push({ url: String(url), key: new Headers(init?.headers).get('authorization'), body: init?.body ? JSON.parse(String(init.body)) : null })
      const reply = replies.shift()!
      if (reply instanceof Error) throw reply
      return reply
    },
  })
  return { desk, sent, key: () => key, ask: (method: string, what: string, body?: unknown) => desk.answer(method, `nanogpt/${what}`, body === undefined ? '' : JSON.stringify(body)) }
}
const ok = (body: unknown) => Response.json(body)

test('paints with the key, and the key stays at the desk', async () => {
  const { ask, sent } = table([ok({ data: [{ b64_json: 'iVBO' }], cost: 0.02 })], { NANOGPT_API_KEY: 'sk-secret' })
  expect((await ask('GET', '')).body).toEqual({ painter: 'nanogpt', connected: 'environment', waiting: false, problem: null })
  const { status, body } = await ask('POST', 'paint', { model: SEEDREAM, words: 'an owl' })
  expect([status, body]).toEqual([200, { picture: 'data:image/png;base64,iVBO', cost: 0.02 }])
  expect(sent).toMatchObject([{ url: 'https://nano-gpt.com/api/v1/images', key: 'Bearer sk-secret', body: { prompt: 'an owl' } }])
  expect(JSON.stringify(body)).not.toContain('sk-secret')
})
test('an address instead of a picture is opened without the key', async () => {
  const { ask, sent } = table([ok({ data: [{ url: 'https://pictures.example/1.png' }] }), new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } })], {}, 'sk-kept')
  expect((await ask('POST', 'paint', { model: SEEDREAM, words: 'an owl', after: DATA })).body).toEqual({ picture: 'data:image/png;base64,AQID', cost: null })
  expect(sent.map((s) => [s.url, s.key])).toEqual([['https://nano-gpt.com/api/v1/images', 'Bearer sk-kept'], ['https://pictures.example/1.png', null]])
  const other = table([ok({ data: [{ url: 'http://127.0.0.1/secret' }] })], {}, 'k'.repeat(9))
  expect((await other.ask('POST', 'paint', { model: SEEDREAM, words: 'x' })).status).toBe(502)
  expect(other.sent).toHaveLength(1)
})
test('says in a sentence why there is no picture', async () => {
  const say = async (replies: (Response | Error)[], order: unknown = { model: SEEDREAM, words: 'an owl' }, kept: string | null = 'sk-kept') => (await table(replies, {}, kept).ask('POST', 'paint', order)).body
  expect(await say([], undefined, null)).toEqual({ problem: 'Connect NanoGPT first.' })
  expect(await say([Response.json({ error: 'x' }, { status: 402 })])).toEqual({ problem: expect.stringContaining('credit') })
  expect(await say([new TypeError('fetch failed')])).toEqual({ problem: 'NanoGPT cannot be reached.' })
  expect(await say([new Response('<html>', { status: 200 })])).toEqual({ problem: expect.stringContaining('no picture') })
  for (const order of [{ model: 'my-own', words: 'x' }, { model: SEEDREAM, words: ' ' }, { model: SEEDREAM, words: 'x', after: 'https://example.org' }, 'nonsense']) expect(await say([], order), JSON.stringify(order)).toHaveProperty('problem')
})
test('a pasted key is tried before it is kept, and can be forgotten', async () => {
  const { ask, key, sent } = table([Response.json({ error: 'no' }, { status: 401 }), ok({ usd_balance: '3' }), ok({ usd_balance: '3' })])
  expect((await ask('PUT', 'key', { key: 'sk-wrong-one' })).status).toBe(502)
  expect(key()).toBeNull()
  expect((await ask('PUT', 'key', { key: ' sk-right-one\n' })).body).toMatchObject({ connected: 'kept' })
  expect([key(), sent.at(-1)!.key]).toEqual(['sk-right-one', 'Bearer sk-right-one'])
  expect((await ask('POST', 'check')).body).toEqual({ credit: 3 })
  expect((await ask('DELETE', 'key')).body).toMatchObject({ connected: null })
  expect(key()).toBeNull()
  expect((await ask('PUT', 'key', { key: 'has a\nline' })).status).toBe(502)
})
test('signing in ends with a key, once and only for the one who began', async () => {
  const { desk, ask, key, sent } = table([ok({ access_token: 'sk-nano-new' })])
  const { address } = (await ask('POST', 'sign-in')).body as { address: string }
  const page = new URL(address)
  expect((await ask('GET', '')).body).toMatchObject({ connected: null, waiting: true })
  const back = new URL(page.searchParams.get('callback_url')!)
  expect(back.hostname).toBe('127.0.0.1')
  // A page that guesses the port gets nowhere.
  expect((await fetch(`${back}?code=evil&state=guessed`)).status).toBe(400)
  expect([key(), sent.length]).toEqual([null, 0])
  const reply = await fetch(`${back}?code=good&state=${page.searchParams.get('state')}`)
  expect([reply.status, await reply.text()]).toEqual([200, expect.stringContaining('Connected')])
  expect(sent[0]).toMatchObject({ url: 'https://nano-gpt.com/api/v1/auth/keys', key: null, body: { code: 'good' } })
  expect(createHash('sha256').update(sent[0]!.body.code_verifier).digest('base64url')).toBe(page.searchParams.get('code_challenge'))
  expect(key()).toBe('sk-nano-new')
  expect((await ask('GET', '')).body).toMatchObject({ connected: 'kept', waiting: false })
  await expect(fetch(back)).rejects.toThrow()
  desk.close()
})
test('whoever says no is not connected', async () => {
  const { ask } = table([])
  const page = new URL(((await ask('POST', 'sign-in')).body as { address: string }).address)
  await fetch(`${page.searchParams.get('callback_url')}?error=access_denied&state=${page.searchParams.get('state')}`)
  expect((await ask('GET', '')).body).toEqual({ painter: 'nanogpt', connected: null, waiting: false, problem: 'The connection was not allowed.' })
})
test('there is nothing else at the desk', async () => {
  const { desk, ask } = table([])
  expect((await desk.answer('GET', 'somebody', '')).status).toBe(404)
  expect((await ask('GET', 'key')).status).toBe(400)
})
test('keys lie in a file that only the player can read', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'fukuro-')), 'new', 'painters.json')
  const keys = keysIn(file, { lock: (text) => [...text].reverse().join(''), unlock: (text) => [...text].reverse().join('') })
  expect(keys.read('nanogpt')).toBeNull()
  keys.write('nanogpt', 'sk-abc')
  expect(keys.read('nanogpt')).toBe('sk-abc')
  expect(readFileSync(file, 'utf8')).not.toContain('sk-abc')
  expect(statSync(file).mode & 0o777).toBe(0o600)
  keys.write('nanogpt', null)
  expect(keys.read('nanogpt')).toBeNull()
})
