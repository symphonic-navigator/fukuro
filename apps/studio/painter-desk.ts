// The desk between the Studio and a painter, for the development server and for the desktop program. It holds the key; the page never sees it.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { isPicture, modelOf, PAINTERS, type Painter, type Request as Ask } from '@fukuro/portraits'
import type { Answer } from './scenes-folder.ts'

/** Where the key of a player stays between two starts. */
export interface Keys { read(painter: string): string | null; write(painter: string, key: string | null): void }
export interface DeskOptions { keys: Keys; env?: Record<string, string | undefined>; fetch?: typeof fetch }
export interface DeskState { painter: string; connected: 'environment' | 'kept' | null; waiting: boolean; problem: string | null }

/** Longer requests are not read. A picture to paint after is far smaller. */
export const DESK_LIMIT = 8_000_000
const LARGEST = 30_000_000
const [PATIENCE, SIGNING] = [240_000, 600_000]
const url64 = (bytes: Buffer) => bytes.toString('base64url')
class Trouble extends Error {}

export class PainterDesk {
  #keys: Keys
  #env: Record<string, string | undefined>
  #fetch: typeof fetch
  /** Somebody is on the page of the service and has not agreed yet. */
  #signing: { painter: string; server: Server; timer: NodeJS.Timeout } | null = null
  #problem: string | null = null

  constructor({ keys, env = process.env, fetch: send = fetch }: DeskOptions) {
    this.#keys = keys
    this.#env = env
    this.#fetch = send
  }
  /** Answers one request of the Studio. `name` is what comes after "/__painter/": the painter, and what to do. */
  async answer(method: string, name: string, text: string): Promise<Answer> {
    const [id, what = ''] = name.split('/')
    const painter = PAINTERS.find((p) => p.id === id)
    if (!painter) return { status: 404, body: { problem: 'There is no such painter.' } }
    try {
      switch (`${method} ${what}`) {
        case 'GET ': return { status: 200, body: this.#state(painter) }
        case 'POST check': return { status: 200, body: { credit: painter.credit(await this.#ask(painter, painter.check)) } }
        case 'POST paint': return { status: 200, body: await this.#paint(painter, text) }
        case 'POST sign-in': return { status: 200, body: { address: await this.#signIn(painter) } }
        case 'PUT key': return { status: 200, body: await this.#take(painter, text) }
        case 'DELETE key':
          this.#stop()
          this.#keys.write(painter.id, null)
          return { status: 200, body: this.#state(painter) }
        default: return { status: 400, body: { problem: 'The painter does not know this request.' } }
      }
    } catch (error) {
      if (error instanceof Trouble) return { status: 502, body: { problem: error.message } }
      throw error
    }
  }
  close(): void { this.#stop() }

  #state(painter: Painter): DeskState {
    return { painter: painter.id, connected: this.#env[painter.variable] ? 'environment' : this.#keys.read(painter.id) ? 'kept' : null, waiting: this.#signing?.painter === painter.id, problem: this.#problem }
  }
  #key(painter: Painter): string {
    const key = this.#env[painter.variable] || this.#keys.read(painter.id)
    if (!key) throw new Trouble(`Connect ${painter.name} first.`)
    return key
  }
  /** Sends a request with the key, and only ever to the painter's own host. */
  async #ask(painter: Painter, ask: Ask, key: string | null = this.#key(painter)): Promise<unknown> {
    const address = new URL(ask.path, painter.host)
    if (address.origin !== painter.host) throw new Trouble('This request leads somewhere else.')
    const { ok, status, reply } = await this.#send(painter, address, {
      method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(ask.body),
    }, async (response) => ({ ok: response.ok, status: response.status, reply: await response.json().catch(() => null) as unknown }))
    if (!ok) throw new Trouble(painter.problem(status, reply))
    return reply
  }
  async #send<T>(painter: Painter, address: URL, init: RequestInit, read: (response: Response) => Promise<T>): Promise<T> {
    try {
      return await read(await this.#fetch(address, { ...init, signal: AbortSignal.timeout(PATIENCE) }))
    } catch (error) {
      if (error instanceof Trouble) throw error
      throw new Trouble((error as Error).name === 'TimeoutError' ? `${painter.name} took too long.` : `${painter.name} cannot be reached.`)
    }
  }
  async #paint(painter: Painter, text: string): Promise<{ picture: string; cost: number | null }> {
    const { model, words, after } = json(text)
    const known = typeof model === 'string' ? modelOf(painter, model) : undefined
    if (!known || typeof words !== 'string' || !words.trim() || words.length > 6000) throw new Trouble('This order cannot be read.')
    if (after !== undefined && (!isPicture(after) || known.priceAfter === null)) throw new Trouble(`${known.name} cannot paint after this picture.`)
    const reply = await this.#ask(painter, painter.request({ model: known.id, words, ...(after === undefined ? {} : { after }) }))
    try {
      const { picture, cost } = painter.read(reply)
      return { picture: picture.startsWith('data:') ? picture : await this.#fetchPicture(painter, picture), cost }
    } catch (error) {
      throw new Trouble((error as Error).message)
    }
  }
  /** Some models answer with an address. The key is not sent there. */
  async #fetchPicture(painter: Painter, address: string): Promise<string> {
    const url = URL.parse(address)
    if (url?.protocol !== 'https:') throw new Trouble(`${painter.name} sent an address that cannot be opened.`)
    return this.#send(painter, url, {}, async (response) => {
      const kind = /^image\/(png|jpeg|webp)/.exec(response.headers.get('content-type') ?? '')?.[0]
      const bytes = response.ok && kind ? Buffer.from(await response.arrayBuffer()) : null
      if (!bytes || bytes.length > LARGEST) throw new Trouble(`The picture from ${painter.name} cannot be opened.`)
      return `data:${kind};base64,${bytes.toString('base64')}`
    })
  }

  // ---- the key ----

  async #take(painter: Painter, text: string): Promise<DeskState> {
    const { key } = json(text)
    const clean = typeof key === 'string' ? key.trim() : ''
    if (!/^[\x21-\x7e]{8,400}$/.test(clean)) throw new Trouble('This does not look like a key.')
    await this.#ask(painter, painter.check, clean)
    this.#keys.write(painter.id, clean)
    this.#stop()
    return this.#state(painter)
  }
  /** Opens a door on this computer, to which the service sends the player back. Says which page to open. */
  async #signIn(painter: Painter): Promise<string> {
    const { signIn } = painter
    if (!signIn) throw new Trouble(`${painter.name} has no way to sign in. Use a key.`)
    this.#stop()
    const verifier = url64(randomBytes(48))
    const state = url64(randomBytes(24))
    const same = (text: string | null) => text !== null && text.length === state.length && timingSafeEqual(Buffer.from(text), Buffer.from(state))
    const server = createServer((request, response) => {
      const { pathname, searchParams } = new URL(request.url ?? '/', 'http://127.0.0.1')
      const end = (status: number, words: string) => {
        response.writeHead(status, { 'content-type': 'text/html; charset=utf-8', connection: 'close' })
        response.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Fukuro</title><body style="background:#17100f;color:#f3e9d8;font:20px/1.5 sans-serif;display:grid;place-items:center;height:90vh"><p>${words}</p>`)
      }
      if (pathname !== '/callback') return end(404, 'There is nothing here.')
      if (!same(searchParams.get('state'))) return end(400, 'This does not belong to a sign-in that Fukuro began.')
      const code = searchParams.get('code')
      if (!code) {
        this.#stop('The connection was not allowed.')
        return end(200, 'Not connected. You can close this page.')
      }
      this.#ask(painter, signIn.exchange({ code, verifier }), null).then((reply) => {
        this.#keys.write(painter.id, signIn.key(reply))
        this.#stop()
        end(200, `Connected to ${painter.name}. You can close this page and go on in the Studio.`)
      }).catch(() => {
        this.#stop('Connecting did not work. Please try again.')
        end(502, 'Connecting did not work. Please try again in the Studio.')
      })
    })
    await new Promise<void>((resolve, reject) => { server.once('error', reject).listen(0, '127.0.0.1', resolve) })
    const timer = setTimeout(() => this.#stop('Nobody agreed in time. Please try again.'), SIGNING)
    timer.unref()
    server.unref()
    this.#signing = { painter: painter.id, server, timer }
    const { port } = server.address() as { port: number }
    return signIn.authorize({ callback: `http://127.0.0.1:${port}/callback`, challenge: url64(createHash('sha256').update(verifier).digest()), state })
  }
  #stop(problem: string | null = null): void {
    this.#problem = problem
    if (!this.#signing) return
    clearTimeout(this.#signing.timer)
    this.#signing.server.close()
    this.#signing = null
  }
}
function json(text: string): Record<string, unknown> {
  try {
    const read: unknown = JSON.parse(text)
    return typeof read === 'object' && read !== null ? (read as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}
