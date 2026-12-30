// Walks from one marked word of the rules to the next with a controller or the keys, and into the card that explains it. The words come from <Told>, so a page
// needs nothing for that: docs/cookbook/explain-a-word.md. The card itself: apps/studio/src/gui/Notes.tsx. It hears `ui-word` on a word, and `ui-word-back` and `ui-word-close`.
import { nearest } from './focus.ts'
import type { Direction } from './read.ts'

const [WORD, CARD, ON] = ['[data-term]', '[data-words-card]', 'data-word-on']
/** So many looks may go by until the card is there. After that somebody else has closed it. */
const PATIENCE = 20
const seen = (it: Element): boolean => it.checkVisibility({ visibilityProperty: true }) && !it.closest(CARD)
const wordsIn = (area: ParentNode | null): HTMLElement[] => [...(area?.querySelectorAll<HTMLElement>(WORD) ?? [])].filter(seen)
const inPicture = (it: Element): boolean => { const { top, bottom } = it.getBoundingClientRect(); const on = document.elementFromPoint(it.getBoundingClientRect().left + 2, (top + bottom) / 2); return on !== null && (it.contains(on) || on.contains(it)) }

export class WordWalk {
  /** The word of the page. Null: nobody reads words. */
  #on: HTMLElement | null = null
  /** The word on the card, once one has gone into it. */
  #at: number | null = null
  #missing = 0
  get active(): boolean { return this.#on !== null }
  /** Whether the cross goes through the words of the card. */
  get inside(): boolean { return this.#at !== null }
  /** Whether the card speaks of something that has a card of its own. */
  get deeper(): boolean { return this.#card.length > 0 }
  static any(area: ParentNode | null): boolean { return area !== null && [...area.querySelectorAll(WORD)].some(seen) }
  get #card(): HTMLElement[] { return [...document.querySelectorAll<HTMLElement>(`${CARD} ${WORD}`)] }

  /** Begins with a word of what the light is on, then with a text beside the lists, then with any. What is in the picture comes first. */
  begin(area: ParentNode | null, light: Element | null): void {
    const all = wordsIn(area)
    const there = all.filter(inPicture)
    const words = there.length > 0 ? there : all
    this.#go(words.find((it) => light?.contains(it)) ?? words.find((it) => !it.closest('button, [data-ui-turn]')) ?? words[0])
  }
  #go(word: HTMLElement | undefined): void {
    if (!word) return
    this.#on?.removeAttribute(ON)
    this.#on = word
    this.#at = null
    this.#missing = 0
    word.setAttribute(ON, '')
    word.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.#open(word)
  }
  #open(word: HTMLElement): void { word.dispatchEvent(new CustomEvent('ui-word', { bubbles: true })) }
  move(way: Direction, area: ParentNode | null): void {
    if (!this.#on) return
    if (this.#at !== null) {
      this.#at = Math.max(0, Math.min(this.#card.length - 1, this.#at + (way === 'left' || way === 'up' ? -1 : 1)))
      return this.#shine()
    }
    const all = wordsIn(area)
    const boxes = all.map((it) => it.getBoundingClientRect())
    const from = boxes[all.indexOf(this.#on)]
    const next = from ? nearest(from, boxes, way) : null
    if (next !== null) this.#go(all[next])
  }
  /** Into the card, and on it the word opens the next one. */
  press(): void {
    const words = this.#card
    if (this.#at === null) { if (words.length > 0) this.#at = 0 }
    else if (words[this.#at]) (this.#open(words[this.#at]!), this.#at = 0)
    this.#shine()
  }
  /** One step: the card before, out of the card, away. */
  back(): void {
    if (this.#at === null) return this.close()
    if (document.querySelector(`${CARD} [data-words-back]`)) (document.dispatchEvent(new CustomEvent('ui-word-back')), this.#at = 0)
    else this.#at = null
    this.#shine()
  }
  close(): void {
    if (!this.#on) return
    this.#on.removeAttribute(ON)
    this.#on = null
    this.#at = null
    document.dispatchEvent(new CustomEvent('ui-word-close'))
  }
  /** The page may have changed, and a mouse may have closed the card. Once for every picture. */
  keep(area: ParentNode | null): void {
    if (!this.#on) return
    this.#missing = document.querySelector(CARD) ? 0 : this.#missing + 1
    if (this.#missing > PATIENCE || !this.#on.isConnected || !area?.contains(this.#on) || !seen(this.#on)) return this.close()
    this.#shine()
  }
  /** The card is drawn anew with every word: only the one that counts now shines. */
  #shine(): void { this.#card.forEach((it, i) => it.toggleAttribute(ON, i === this.#at)) }
}
