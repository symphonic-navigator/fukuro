// What outlives the page: small values, saves, pictures, keys and notes, for one game. Where the browser keeps nothing, everything lives as long as the page does.
export const TABLES = ['shelf', 'saves', 'older', 'about', 'pictures', 'entries', 'keys', 'notes'] as const
export type Table = (typeof TABLES)[number]
export interface Change { table: Table; key: string; /** Undefined takes it away. */ value: unknown }
export interface Store {
  /** False: closing the page forgets everything. */
  readonly keeps: boolean
  get(table: Table, key: string): Promise<unknown>
  all(table: Table): Promise<[string, unknown][]>
  /** All of it, or nothing. */
  change(...changes: Change[]): Promise<void>
}

export function memoryStore(): Store {
  const tables = new Map(TABLES.map((name) => [name, new Map<string, unknown>()]))
  return {
    keeps: false,
    get: async (table, key) => tables.get(table)!.get(key),
    all: async (table) => [...tables.get(table)!],
    change: async (...changes) => { for (const { table, key, value } of changes) if (value === undefined) tables.get(table)!.delete(key); else tables.get(table)!.set(key, value) },
  }
}

export const databaseOf = (game: string): string => `fukuro-player-${game}`
export async function browserStore(game: string): Promise<Store> {
  try {
    const open = indexedDB.open(databaseOf(game), 1)
    open.onupgradeneeded = () => { for (const name of TABLES) open.result.createObjectStore(name) }
    const db = await done(open)
    // Another page wants a newer database. Without this it would wait forever.
    db.onversionchange = () => db.close()
    return {
      keeps: true,
      get: (table, key) => done(db.transaction(table).objectStore(table).get(key)),
      async all(table) {
        const store = db.transaction(table).objectStore(table)
        const [keys, values] = await Promise.all([done(store.getAllKeys()), done(store.getAll() as IDBRequest<unknown[]>)])
        return keys.map((key, i) => [String(key), values[i]])
      },
      change: (...changes) => new Promise((resolve, reject) => {
        const work = db.transaction([...new Set(changes.map((c) => c.table))], 'readwrite')
        for (const { table, key, value } of changes) if (value === undefined) work.objectStore(table).delete(key); else work.objectStore(table).put(value, key)
        work.oncomplete = () => resolve()
        work.onabort = work.onerror = () => reject(work.error?.name === 'QuotaExceededError' ? new Error('There is no room left on this device.') : work.error ?? new Error('This could not be stored.'))
      }),
    }
  } catch {
    return memoryStore()
  }
}
const done = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
