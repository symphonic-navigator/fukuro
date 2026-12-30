// What the player is told in passing. Nothing of it may cover the picture: what has happened stands at the side, three at once, and the others wait
// for their turn. A plain word, such as why something does not work, stands in the middle, and the next one takes its place.
export type MessageKind = 'quest' | 'done' | 'item' | 'experience' | 'level' | 'leaning' | 'injury' | 'rested' | 'ended' | 'said' | 'note' | 'bad'
export interface Message { id: number; kind: MessageKind; title: string; text: string; /** It has been read and is bursting. */ going: boolean; /** Counts up when the same is said again while it is still there. */ again: number }

/** So many of what has happened are seen at once. More wait, so that nothing goes unread. */
const MOST = 3
/** So many words in the middle. More, and the oldest makes room. */
const MOST_WORDS = 2
/** Their texts are names. Several under the same heading share one message, up to so many letters. */
const LISTS: ReadonlySet<MessageKind> = new Set(['done', 'item', 'level', 'injury', 'ended'])
const LONGEST_LIST = 90
/** A plain word: it answers what the player has just done, or was called out. The log has it if it matters. */
export const isWord = (kind: MessageKind): boolean => kind === 'note' || kind === 'bad' || kind === 'said'
/** So long it takes to burst, in seconds. */
export const BURST = 0.95

export class Messages {
  all: readonly Message[] = []
  /** The mouse is on one of them: nothing goes as long as somebody reads. */
  held = false
  #waiting: Message[] = []
  #count = 0
  readonly #changed: () => void

  constructor(changed: () => void) { this.#changed = changed }
  /** False: exactly this is the newest already, and stays longer now. */
  add(kind: MessageKind, title: string, text: string): boolean {
    const word = isWord(kind)
    const last = [...this.all, ...this.#waiting].findLast((it) => !it.going && isWord(it.kind) === word)
    const more = last?.kind === kind && last.title === title
    // Two of the same thing are two things.
    if (more && last.text === text && kind !== 'item' && kind !== 'experience') {
      this.#set(last.id, { again: last.again + 1 })
      return false
    }
    if (more && LISTS.has(kind) && last.text.length + text.length < LONGEST_LIST) {
      this.#set(last.id, { text: `${last.text}, ${text}`, again: last.again + 1 })
      return true
    }
    const one: Message = { id: ++this.#count, kind, title, text, going: false, again: 0 }
    if (!word) {
      this.#waiting = [...this.#waiting, one]
      this.#next()
      return true
    }
    // An answer to the last click makes the one before it old.
    this.all = [...this.all.filter((it) => kind === 'said' || (it.kind !== 'note' && it.kind !== 'bad')), one]
    const here = this.all.filter((it) => !it.going && isWord(it.kind))
    for (const it of here.slice(0, Math.max(0, here.length - MOST_WORDS))) this.#set(it.id, { going: true })
    return true
  }
  /** Whoever waits comes as soon as there is room. */
  #next(): void {
    const room = MOST - this.all.filter((it) => !isWord(it.kind)).length
    if (room <= 0 || this.#waiting.length === 0) return
    this.all = [...this.all, ...this.#waiting.slice(0, room)]
    this.#waiting = this.#waiting.slice(room)
  }
  /** In seconds. Whoever reads begins at the top, so those above it in the same place count as well. */
  timeFor(id: number): number {
    const word = this.all.some((it) => it.id === id && isWord(it.kind))
    const here = this.all.filter((it) => !it.going && isWord(it.kind) === word)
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
    this.#next()
    this.#changed()
  }
  hold(on: boolean): void {
    if (this.held === on) return
    this.held = on
    this.#changed()
  }
  #set(id: number, part: Partial<Message>): void {
    const change = (all: readonly Message[]) => all.map((it) => (it.id === id ? { ...it, ...part } : it))
    this.all = change(this.all)
    this.#waiting = change(this.#waiting)
  }
}
