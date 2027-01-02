// The small pictures of things to choose from. Taken once, then kept in the browser until the asset changes.
import { Photographer, wishKey, type Catalog, type Wish } from '@fukuro/render'

interface Shelf { get(key: string): Promise<string | undefined>; put(key: string, picture: string): Promise<void> }
/** The page has nothing better to do right now. */
const idle = () => new Promise<void>((resolve) => { typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: 400 }) : setTimeout(resolve, 40) })

export class Snapshots {
  #catalog: Catalog
  #camera: Pick<Photographer, 'take'> & Partial<Pick<Photographer, 'trouble'>>
  #shelf: Shelf | null
  #known = new Map<string, Promise<string | null>>()
  constructor(catalog: Catalog, camera: Pick<Photographer, 'take'> & Partial<Pick<Photographer, 'trouble'>> = new Photographer(catalog, idle), shelf: Shelf | null = browserShelf()) {
    this.#catalog = catalog
    this.#camera = camera
    this.#shelf = shelf
  }
  /** `wanted`: whether somebody still looks at it. If not, the next one who does asks anew. */
  of(wish: Wish, wanted: () => boolean): Promise<string | null> {
    const key = wishKey(wish, this.#catalog)
    const known = this.#known.get(key)
    if (known) return known
    const made = this.#make(key, wish, wanted)
    this.#known.set(key, made)
    void made.then((picture) => { if (picture === null) this.#known.delete(key) })
    return made
  }
  /** Why the last picture did not come to be. */
  get trouble(): 'files' | 'chip' { return this.#camera.trouble ?? 'chip' }
  /** Right now, for somebody who still moves the sliders. Nothing of it is kept. */
  live(wish: Wish, wanted: () => boolean): Promise<string | null> { return this.#camera.take(wish, wanted, true) }
  async #make(key: string, wish: Wish, wanted: () => boolean): Promise<string | null> {
    const old = await this.#shelf?.get(key).catch(() => undefined)
    if (old) return old
    const picture = await this.#camera.take(wish, wanted)
    if (picture) void this.#shelf?.put(key, picture).catch(() => {})
    return picture
  }
}
/** Null where the browser keeps nothing. */
function browserShelf(): Shelf | null {
  if (typeof indexedDB === 'undefined') return null
  const open = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('fukuro-snapshots', 1)
    request.onupgradeneeded = () => { request.result.createObjectStore('pictures') }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  open.catch(() => {})
  const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => { request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) })
  return {
    get: async (key) => done((await open).transaction('pictures').objectStore('pictures').get(key) as IDBRequest<string | undefined>),
    put: async (key, picture) => { await done((await open).transaction('pictures', 'readwrite').objectStore('pictures').put(picture, key)) },
  }
}
