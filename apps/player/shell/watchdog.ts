// Finds out how the last visit ended. A worker of its own listens to the game, because an endless loop in there freezes the page around it as well.
/** What the game says about itself while it runs: the part of the program it is in, and a look at everything about once a second. `over`: it is closed or in the background. */
export type Word = { step: string } | { look: string } | { over: true }
/** The last words of a visit that did not end properly. */
export interface LastWords { step: string; look: string }

/** Milliseconds of silence that count as standing still, and between two looks that are written down. */
const [SILENCE, OFTEN] = [3000, 5000]
/** The program of the worker. It writes into the same database as the shell, only seldom, and at once when it gets silent. */
const program = (database: string) => `
let step = 'idle', look = null, heard = 0, noted = false, written = 0
const write = () => {
  if (look === null) return
  written = Date.now()
  const words = { step, look }
  const open = indexedDB.open(${JSON.stringify(database)})
  open.onsuccess = () => { const db = open.result; try { const work = db.transaction('notes', 'readwrite'); work.objectStore('notes').put(words, 'alive'); work.oncomplete = work.onabort = () => db.close() } catch { db.close() } }
}
const hear = ({ data }) => {
  heard = data.over ? 0 : Date.now()
  noted = false
  if (data.step !== undefined) step = data.step
  if (data.look !== undefined) { look = data.look; if (heard - written > ${OFTEN}) write() }
}
onmessage = ({ ports }) => { ports[0].onmessage = hear }
setInterval(() => { if (heard && !noted && Date.now() - heard > ${SILENCE}) { noted = true; write() } }, 500)`

/** The end of a line for the game. Whatever goes in there reaches the worker without passing through the page. */
export function watchdog(database: string): MessagePort {
  const { port1, port2 } = new MessageChannel()
  try {
    new Worker(URL.createObjectURL(new Blob([program(database)], { type: 'text/javascript' }))).postMessage(null, [port1])
  } catch { /* then a visit that ended badly leaves nothing but the flag */ }
  return port2
}

/** Whether a visit is going on, where a page that is just being closed can still write it: before anything else could answer. */
export class Visit {
  #store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  #key: string
  constructor(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, game: string) {
    this.#store = store
    this.#key = `fukuro|${game}|open`
  }
  /** True: the last visit never said goodbye. */
  begin(): boolean {
    try {
      const open = this.#store.getItem(this.#key) !== null
      this.#store.setItem(this.#key, '1')
      return open
    } catch {
      return false
    }
  }
  end(): void { try { this.#store.removeItem(this.#key) } catch { /* nothing was kept */ } }
}
