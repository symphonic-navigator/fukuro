// Where the recorder of errors keeps its notes in a finished game: reports go to the shell, and what it is doing right now to the watchdog.
import type { Store } from '@fukuro/blackbox'
import type { LastWords, Word } from '../shell/watchdog.ts'

const ALIVE = 'fukuro.alive.'
export function notesIn(shelf: { get(key: string): string | null; set(key: string, text: string): void }, tell: (word: Word) => void, last: LastWords | null): Store {
  // What the last visit left behind looks to the recorder like a page that vanished, and it writes the report.
  const alive = new Map(last ? [[`${ALIVE}last.step`, last.step], [`${ALIVE}last.look`, last.look]] : [])
  return {
    get: (key) => alive.get(key) ?? (shelf.get(key) || null),
    set(key, text) {
      if (!key.startsWith(ALIVE)) return shelf.set(key, text)
      tell(key.endsWith('.step') ? { step: text } : { look: text })
    },
    drop(key) {
      if (alive.delete(key)) return
      if (!key.startsWith(ALIVE)) shelf.set(key, '')
      else if (key.endsWith('.step')) tell({ over: true })
    },
    keys: () => [...alive.keys()],
  }
}
