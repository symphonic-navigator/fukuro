// What somebody has built and not saved yet. It outlives the page: an agent writes a file and the page loads anew, or a tab is closed.
import type { Scene } from '@fukuro/crpg'

export interface DraftText { /** The file it belongs to. Null: it has none yet. */ file: string | null; text: string; /** The mark of the file when it was opened. */ base: string | null }

/** A short mark for a text, to see whether it is still the same. */
export function markOf(text: string): string {
  let [a, b] = [0x811c9dc5, 0x1000193]
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 0x01000193)
    b = Math.imul(b ^ code, 0x85ebca6b) ^ (b >>> 13)
  }
  return `${text.length}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}
export function readDraft(raw: unknown): DraftText | null {
  const it = raw as Partial<DraftText> | null
  const name = (value: unknown) => value === null || typeof value === 'string'
  return it && typeof it === 'object' && typeof it.text === 'string' && name(it.file) && name(it.base) ? (it as DraftText) : null
}

interface Desk { readonly scene: Scene; readonly file: string | null; readonly dirty: boolean }
interface Ways {
  /** Null: there is nothing to keep any more. Says whether that worked. */
  keep(draft: DraftText | null): boolean
  write(scene: Scene): string
  /** Runs something a little later. */
  later(work: () => void): void
}
export class Draft {
  /** How the file was when it was opened or saved. */
  base: string | null = null
  /** The store refuses: whoever closes the page now loses something. */
  refused = false
  #desk: Desk
  #ways: Ways
  /** The scene that lies in the store. */
  #kept: Scene | null = null
  #waiting = false
  constructor(desk: Desk, ways: Ways) {
    this.#desk = desk
    this.#ways = ways
  }
  /** Something may have changed. Writes a little later, so that a drag is one piece of work. */
  follow(): void {
    const { dirty, scene } = this.#desk
    if (!dirty) return this.#clear()
    if (scene === this.#kept || this.#waiting) return
    this.#waiting = true
    this.#ways.later(() => {
      this.#waiting = false
      this.flush()
    })
  }
  /** Writes at once, for a page that is about to go. */
  flush(): void {
    const { dirty, scene, file } = this.#desk
    if (!dirty) return this.#clear()
    if (scene === this.#kept) return
    this.refused = !this.#ways.keep({ file, text: this.#ways.write(scene), base: this.base })
    this.#kept = scene
  }
  #clear(): void {
    if (this.#kept) this.#ways.keep(null)
    this.#kept = null
    this.refused = false
  }
}
