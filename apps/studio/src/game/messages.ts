// What the player is told in passing. Nothing of it may cover the picture: what has happened stands at the side, three at once, and the others wait
// for their turn. What the party has gained goes before all of it, with its picture. What happens at this moment stands where the player looks, in letters without a panel:
// a find large and alone, a plain word, such as why something does not work, small, and the next one takes its place.
import type { ThingPicture } from '@fukuro/game'

export type MessageKind = 'quest' | 'done' | 'item' | 'experience' | 'level' | 'leaning' | 'injury' | 'healed' | 'rested' | 'ended' | 'found' | 'danger' | 'warn' | 'said' | 'note' | 'bad' | 'slain' | 'lost'
export interface Message { id: number; kind: MessageKind; title: string; text: string; /** Small, below it. Only a find has it. */ sub: string; /** Of what the party has gained by it. */ pictures: readonly ThingPicture[]; /** It has been read and is bursting. */ going: boolean; /** Counts up when the same is said again while it is still there. */ again: number }

/** So many of what has happened are seen at once. More wait, so that nothing goes unread. */
const MOST = 3
/** Besides them, one that tells what the party has gained: it waits for nobody but its own kind. */
const MOST_GAINS = 1
/** Short as it is, it comes in the middle of other things to read. In seconds. */
const LEAST_FOR_GAINS = 8
/** So many words in the middle. More, and the oldest makes room. */
const MOST_WORDS = 2
/** Their texts are names. Several under the same heading share one message, up to so many letters. */
const LISTS: ReadonlySet<MessageKind> = new Set(['done', 'item', 'level', 'injury', 'healed', 'ended'])
const LONGEST_LIST = 90
/** Somebody has fallen: an enemy, or one of us. */
const isFate = (kind: MessageKind): boolean => kind === 'slain' || kind === 'lost'
/** A plain word: it answers what the player has just done, or was called out. The log has it if it matters. */
export const isWord = (kind: MessageKind): boolean => kind === 'note' || kind === 'bad' || kind === 'said' || kind === 'warn' || isFate(kind)
/** Somebody has noticed something. It stands large in the picture, one at a time, and nothing takes its place before it has been read. */
export const isFind = (kind: MessageKind): boolean => kind === 'found' || kind === 'danger'
/** What happens at this moment, not what has happened. */
export const isMoment = (kind: MessageKind): boolean => isWord(kind) || isFind(kind)
/** Those in one place are read one after the other. */
const placeOf = (kind: MessageKind): 'word' | 'find' | 'side' => (isWord(kind) ? 'word' : isFind(kind) ? 'find' : 'side')
/** An answer to the last click. The next one makes it old. */
const isAnswer = (kind: MessageKind): boolean => kind === 'note' || kind === 'bad'
/** The party has something that it did not have before. */
const isGain = ({ pictures }: Pick<Message, 'pictures'>) => pictures.length > 0
/** So long it takes to burst, in seconds. */
export const BURST = 0.95

export class Messages {
  all: readonly Message[] = []
  /** The mouse is on one of those at the side: none of them goes as long as somebody reads. */
  held = false
  #waiting: Message[] = []
  #count = 0
  readonly #changed: () => void

  constructor(changed: () => void) { this.#changed = changed }
  /** False: exactly this is the newest already, and stays longer now. */
  add(kind: MessageKind, title: string, text: string, pictures: readonly ThingPicture[] = [], sub = ''): boolean {
    const [word, gain] = [isWord(kind), isGain({ pictures })]
    const last = [...this.all, ...this.#waiting].findLast((it) => !it.going && placeOf(it.kind) === placeOf(kind) && isGain(it) === gain)
    const more = last?.kind === kind && last.title === title
    // Two of the same thing are two things.
    if (more && last.text === text && kind !== 'item' && kind !== 'experience' && kind !== 'slain') {
      this.#set(last.id, { again: last.again + 1 })
      return false
    }
    if (more && LISTS.has(kind) && last.text.length + text.length < LONGEST_LIST) {
      this.#set(last.id, { text: `${last.text}, ${text}`, pictures: [...new Map([...last.pictures, ...pictures].map((it) => [JSON.stringify(it), it])).values()], again: last.again + 1 })
      return true
    }
    const one: Message = { id: ++this.#count, kind, title, text, sub, pictures, going: false, again: 0 }
    if (!word) {
      this.#waiting = [...this.#waiting, one]
      this.#next()
      return true
    }
    this.all = [...this.all.filter((it) => !isAnswer(kind) || !isAnswer(it.kind)), one]
    const here = this.all.filter((it) => !it.going && isWord(it.kind))
    for (const it of here.slice(0, Math.max(0, here.length - MOST_WORDS))) this.#set(it.id, { going: true })
    return true
  }
  /** Whoever waits comes as soon as there is room. */
  #next(): void {
    const here = this.all.filter((it) => placeOf(it.kind) === 'side')
    const take = (gain: boolean, most: number) => this.#waiting.filter((it) => placeOf(it.kind) === 'side' && isGain(it) === gain).slice(0, Math.max(0, most - here.filter((it) => isGain(it) === gain).length))
    const [gains, others] = [take(true, MOST_GAINS), take(false, MOST)]
    const finds = this.all.some((it) => isFind(it.kind)) ? [] : this.#waiting.filter((it) => isFind(it.kind)).slice(0, 1)
    if (gains.length + others.length + finds.length === 0) return
    this.all = [...gains, ...this.all, ...others, ...finds]
    this.#waiting = this.#waiting.filter((it) => !this.all.includes(it))
  }
  /** In seconds. Whoever reads begins at the top, so those above it in the same place count as well. */
  timeFor(id: number): number {
    const one = this.all.find((it) => it.id === id)
    const here = this.all.filter((it) => !it.going && one !== undefined && placeOf(it.kind) === placeOf(one.kind))
    const letters = here.slice(0, here.findIndex((it) => it.id === id) + 1).reduce((sum, it) => sum + it.title.length + it.text.length + it.sub.length, 0)
    return Math.min(16, Math.max(one && isGain(one) ? LEAST_FOR_GAINS : 4.5, 2.5 + letters * 0.06))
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
  /** What stands in the middle of the picture goes by itself, wherever the mouse is: it often just rests there. */
  holds({ kind }: Pick<Message, 'kind'>): boolean { return this.held && !isMoment(kind) }
  #set(id: number, part: Partial<Message>): void {
    const change = (all: readonly Message[]) => all.map((it) => (it.id === id ? { ...it, ...part } : it))
    this.all = change(this.all)
    this.#waiting = change(this.#waiting)
  }
}
