// What the player is told in passing. Messages pile up, stay as long as it takes to read them, and burst.
export type MessageKind = 'quest' | 'done' | 'item' | 'experience' | 'level' | 'leaning' | 'injury' | 'said' | 'note' | 'bad'
export interface Message { id: number; kind: MessageKind; title: string; text: string; /** It has been read and is bursting. */ going: boolean; /** Counts up when the same is said again while it is still there. */ again: number }

/** So many at once. More, and the oldest makes room. */
const MOST = 5
/** So long it takes to burst, in seconds. */
export const BURST = 0.95

export class Messages {
  all: readonly Message[] = []
  /** The mouse is on one of them: nothing goes as long as somebody reads. */
  held = false
  #count = 0
  readonly #changed: () => void

  constructor(changed: () => void) { this.#changed = changed }
  /** False: exactly this is the newest already, and stays longer now. */
  add(kind: MessageKind, title: string, text: string): boolean {
    const last = this.all.findLast((it) => !it.going)
    if (last?.kind === kind && last.title === title && last.text === text) {
      this.#set(last.id, { again: last.again + 1 })
      return false
    }
    this.all = [...this.all, { id: ++this.#count, kind, title, text, going: false, again: 0 }]
    const here = this.all.filter((it) => !it.going)
    for (const it of here.slice(0, Math.max(0, here.length - MOST))) this.#set(it.id, { going: true })
    return true
  }
  /** In seconds. Whoever reads begins at the top, so those above count as well. */
  timeFor(id: number): number {
    const here = this.all.filter((it) => !it.going)
    const letters = here.slice(0, here.findIndex((it) => it.id === id) + 1).reduce((sum, it) => sum + it.title.length + it.text.length, 0)
    return Math.min(16, Math.max(4.5, 2.5 + letters * 0.06))
  }
  burst(id: number): void {
    if (!this.all.some((it) => it.id === id && !it.going)) return
    this.#set(id, { going: true })
    this.#changed()
  }
  forget(id: number): void {
    this.all = this.all.filter((it) => it.id !== id)
    this.#changed()
  }
  hold(on: boolean): void {
    if (this.held === on) return
    this.held = on
    this.#changed()
  }
  #set(id: number, part: Partial<Message>): void { this.all = this.all.map((it) => (it.id === id ? { ...it, ...part } : it)) }
}
