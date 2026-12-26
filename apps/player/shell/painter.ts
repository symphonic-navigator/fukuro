// The painter's desk in a browser. The key stays here: the game only hears whether there is one. The services allow requests from any page.
import { isPicture, modelOf, PAINTERS, type Painter, type Request as Ask } from '@fukuro/portraits'
import { Refusal } from './clerk.ts'
import type { Store } from './store.ts'

const [PATIENCE, LARGEST] = [240_000, 30_000_000]
/** With one yes, as much may be spent as this many pictures of the asked kind cost. */
const AGAIN = 10
export interface PainterOptions {
  /** Where the key lies. */
  store: Pick<Store, 'get' | 'change'>
  fetch: typeof fetch
  /** Asks the player in a window of the shell. The game can't press these buttons. */
  allow(painter: Painter, price: number, limit: number): Promise<boolean>
  /** Opens the window for the key. Resolves when it is closed. */
  askForKey(painter: Painter, take: (key: string) => Promise<void>): Promise<void>
}
export interface Connection { connected: 'kept' | null; waiting: false; problem: null }

export class BrowserPainter {
  #options: PainterOptions
  /** Money that may still be spent without asking again, in dollars. */
  #left = 0
  constructor(options: PainterOptions) { this.#options = options }

  async state(id: string): Promise<Connection> { return { connected: (await this.#options.store.get('keys', this.#find(id).id)) ? 'kept' : null, waiting: false, problem: null } }
  async check(id: string): Promise<{ credit: number | null }> {
    const painter = this.#find(id)
    return { credit: painter.credit(await this.#ask(painter, painter.check, await this.#key(painter))) }
  }
  async connect(id: string): Promise<Connection> {
    const painter = this.#find(id)
    await this.#options.askForKey(painter, (key) => this.take(id, key))
    return this.state(id)
  }
  /** Keeps a key, if the service takes it. */
  async take(id: string, key: string): Promise<void> {
    const painter = this.#find(id)
    const clean = key.trim()
    if (!/^[\x21-\x7e]{8,400}$/.test(clean)) throw new Refusal('This does not look like a key.')
    await this.#ask(painter, painter.check, clean)
    await this.#options.store.change({ table: 'keys', key: painter.id, value: clean })
  }
  async disconnect(id: string): Promise<Connection> {
    this.#left = 0
    await this.#options.store.change({ table: 'keys', key: this.#find(id).id, value: undefined })
    return this.state(id)
  }
  async paint(id: string, order: { model: string; words: string; after?: string | undefined }): Promise<{ picture: string; cost: number | null }> {
    const painter = this.#find(id)
    const model = modelOf(painter, order.model)
    const { after } = order
    if (!model || !order.words.trim() || (after !== undefined && (!isPicture(after) || model.priceAfter === null))) throw new Refusal('This order cannot be read.')
    const key = await this.#key(painter)
    const price = after === undefined ? model.price : model.priceAfter!
    // The last hair is what adding up fractions leaves behind.
    if (this.#left + 1e-9 < price) {
      if (!(await this.#options.allow(painter, price, price * AGAIN))) throw new Refusal('Nothing was painted.')
      this.#left = price * AGAIN
    }
    this.#left -= price
    const reply = await this.#ask(painter, painter.request({ model: model.id, words: order.words, ...(after === undefined ? {} : { after }) }), key)
    let painted
    try {
      painted = painter.read(reply)
    } catch (error) {
      throw new Refusal((error as Error).message)
    }
    return { picture: painted.picture.startsWith('data:') ? painted.picture : await this.#picture(painter, painted.picture), cost: painted.cost }
  }

  #find(id: string): Painter {
    const painter = PAINTERS.find((p) => p.id === id)
    if (!painter) throw new Refusal('There is no such painter.')
    return painter
  }
  async #key(painter: Painter): Promise<string> {
    const key = await this.#options.store.get('keys', painter.id)
    if (typeof key !== 'string') throw new Refusal(`Connect ${painter.name} first.`)
    return key
  }
  async #ask(painter: Painter, ask: Ask, key: string): Promise<unknown> {
    const address = new URL(ask.path, painter.host)
    if (address.origin !== painter.host) throw new Refusal('This request leads somewhere else.')
    const response = await this.#send(painter, address, { method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(ask.body) })
    const reply = (await response.json().catch(() => null)) as unknown
    if (!response.ok) throw new Refusal(painter.problem(response.status, reply))
    return reply
  }
  /** Some models answer with an address. The key is not sent there. */
  async #picture(painter: Painter, address: string): Promise<string> {
    const url = URL.parse(address)
    if (url?.protocol !== 'https:') throw new Refusal(`${painter.name} sent an address that cannot be opened.`)
    const response = await this.#send(painter, url, { credentials: 'omit' })
    const kind = /^image\/(png|jpeg|webp)/.exec(response.headers.get('content-type') ?? '')?.[0]
    const bytes = response.ok && kind ? new Uint8Array(await response.arrayBuffer()) : null
    if (!bytes || bytes.length > LARGEST) throw new Refusal(`The picture from ${painter.name} cannot be opened.`)
    let text = ''
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return `data:${kind};base64,${btoa(text)}`
  }
  async #send(painter: Painter, address: URL, init: RequestInit): Promise<Response> {
    try {
      return await this.#options.fetch(address, { ...init, signal: AbortSignal.timeout(PATIENCE) })
    } catch (error) {
      throw new Refusal((error as Error).name === 'TimeoutError' ? `${painter.name} took too long.` : `${painter.name} cannot be reached. Are you online?`)
    }
  }
}
