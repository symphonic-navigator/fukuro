// The album: pictures and portraits this browser keeps. Everything is in memory; the store behind it may be missing.
import { isPicture, pictureId, PictureIdSchema, PortraitSchema, type Pictures, type Portrait } from '@fukuro/portraits'
import { z } from 'zod'

const EntrySchema = z.object({ id: z.string(), name: z.string(), at: z.string(), portrait: PortraitSchema })
/** A portrait put aside for later heroes. */
export type Entry = z.infer<typeof EntrySchema>
type Table = 'pictures' | 'entries'
export interface Store { all(table: Table): Promise<[string, unknown][]>; put(table: Table, key: string, value: unknown): Promise<void>; drop(table: Table, key: string): Promise<void> }

export class Album {
  readonly pictures = new Map<string, string>()
  entries: Entry[] = []
  #store: Store | null
  constructor(store: Store | null) { this.#store = store }

  async open(): Promise<void> {
    try {
      for (const [id, text] of (await this.#store?.all('pictures')) ?? []) if (PictureIdSchema.safeParse(id).success && isPicture(text)) this.pictures.set(id, text)
      const entries = ((await this.#store?.all('entries')) ?? []).flatMap(([, raw]) => { const read = EntrySchema.safeParse(raw); return read.success ? [read.data] : [] })
      this.entries = [...this.entries, ...entries].sort((a, b) => (a.at < b.at ? 1 : -1))
    } catch {
      this.#store = null
    }
  }
  /** Whether anything outlives this page. */
  get lasting(): boolean { return this.#store !== null }
  find = (id: string): string | undefined => this.pictures.get(id)

  async add(picture: string): Promise<string> {
    if (!isPicture(picture)) throw new Error('This is no picture, or it is too large.')
    const id = await pictureId(picture)
    await this.#keep(id, picture)
    return id
  }
  /** Pictures that came with a file. Those that are not what their name says stay outside. */
  async takeIn(pictures: Pictures): Promise<void> {
    for (const [id, picture] of Object.entries(pictures)) if (!this.pictures.has(id) && (await pictureId(picture).catch(() => null)) === id) await this.#keep(id, picture)
  }
  async #keep(id: string, picture: string): Promise<void> {
    if (this.pictures.has(id)) return
    this.pictures.set(id, picture)
    await this.#try((store) => store.put('pictures', id, picture))
  }
  async remember(name: string, portrait: Portrait): Promise<void> {
    const old = this.entries.find((e) => e.portrait.picture === portrait.picture)
    const { wearing: _worn, ...plain } = portrait
    const entry: Entry = { id: old?.id ?? portrait.picture, name, at: new Date().toISOString(), portrait: plain }
    this.entries = [entry, ...this.entries.filter((e) => e !== old)]
    await this.#try((store) => store.put('entries', entry.id, entry))
  }
  /** Takes a portrait out of the album. Its pictures stay, because a saved fight may show them. */
  async forget(id: string): Promise<void> {
    this.entries = this.entries.filter((e) => e.id !== id)
    await this.#try((store) => store.drop('entries', id))
  }
  async #try(run: (store: Store) => Promise<void>): Promise<void> {
    try {
      if (this.#store) await run(this.#store)
    } catch {
      this.#store = null
    }
  }
}

/** The store of the browser. `localStorage` is too small for pictures. Null where it is not allowed. */
export async function browserStore(): Promise<Store | null> {
  try {
    const open = indexedDB.open('fukuro', 1)
    open.onupgradeneeded = () => { for (const name of ['pictures', 'entries']) open.result.createObjectStore(name) }
    const db = await done(open)
    const table = (name: Table, mode: IDBTransactionMode) => db.transaction(name, mode).objectStore(name)
    return {
      async all(name) {
        const store = table(name, 'readonly')
        const [keys, values] = await Promise.all([done(store.getAllKeys()), done(store.getAll() as IDBRequest<unknown[]>)])
        return keys.map((key, i) => [String(key), values[i]])
      },
      put: async (name, key, value) => { await done(table(name, 'readwrite').put(value, key)) },
      drop: async (name, key) => { await done(table(name, 'readwrite').delete(key)) },
    }
  } catch {
    return null
  }
}
const done = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
