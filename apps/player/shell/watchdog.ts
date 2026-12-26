// A worker of its own, because an endless loop in the game freezes the page around it as well. It notes when signs stop coming.
const PATIENCE = 10_000
/** The program of the worker. It writes into the same database as the shell. */
const program = (database: string) => `
let last = 0, noted = false
const note = (text) => { const open = indexedDB.open(${JSON.stringify(database)}); open.onsuccess = () => { const db = open.result; try { const work = db.transaction('notes', 'readwrite'); work.objectStore('notes').put({ at: new Date().toISOString(), text }, 'freeze'); work.oncomplete = () => db.close() } catch { db.close() } } }
onmessage = ({ data }) => { last = data === 'sign' ? Date.now() : 0; if (noted && data === 'sign') { noted = false; note('The game stood still for a while and went on.') } }
setInterval(() => { if (last && !noted && Date.now() - last > ${PATIENCE}) { noted = true; note('The game stood still for more than ${PATIENCE / 1000} seconds.') } }, 1000)`

export interface Watchdog { sign(): void; /** The page is hidden, or the game has ended: no signs are expected. */ rest(): void }
export function watchdog(database: string): Watchdog {
  try {
    const worker = new Worker(URL.createObjectURL(new Blob([program(database)], { type: 'text/javascript' })))
    return { sign: () => worker.postMessage('sign'), rest: () => worker.postMessage('rest') }
  } catch {
    return { sign: () => {}, rest: () => {} }
  }
}
