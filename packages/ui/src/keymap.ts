// Keys the player has moved. The program always hears the letter it knows: the event is translated before anybody else sees it. What is shown goes the other way.
// Two letters change places, so everything can still be reached, and one letter keeps meaning one thing everywhere.
import { useSyncExternalStore } from 'react'

/** What is pressed → which letter that is for the program. Only what differs. */
export type KeySwaps = Readonly<Record<string, string>>
/** Letters can be moved, and nothing else: numbers, Space, Enter, Esc and the arrows stay what they are. */
export const canMove = (key: string): boolean => /^\p{L}$/u.test(key)
const back = (swaps: KeySwaps, letter: string): string => Object.keys(swaps).find((it) => swaps[it] === letter) ?? letter
/** Puts what `letter` does onto the key `pressed`. What that key did before is where `letter` was. */
export function moveKey(swaps: KeySwaps, letter: string, pressed: string): KeySwaps {
  const [to, from] = [pressed.toLowerCase(), back(swaps, letter)]
  if (!canMove(to) || !canMove(letter)) return swaps
  const next = { ...swaps, [to]: letter, [from]: swaps[to] ?? to }
  return Object.fromEntries(Object.entries(next).filter(([key, means]) => key !== means))
}
/** Only what really is a set of letters that change places. Anything else could take a function away for good. */
export function keySwaps(kept: unknown): KeySwaps {
  if (typeof kept !== 'object' || kept === null) return {}
  const pairs = Object.entries(kept)
  const whole = pairs.every(([key, means]) => typeof means === 'string' && canMove(key) && canMove(means) && key === key.toLowerCase() && means === means.toLowerCase())
  return whole && [...pairs.map(([key]) => key)].sort().join() === [...pairs.map(([, means]) => means as string)].sort().join() ? Object.fromEntries(pairs) : {}
}

let now: KeySwaps = {}
const listeners = new Set<() => void>()
export function setKeySwaps(swaps: KeySwaps): void {
  now = swaps
  for (const listener of listeners) listener()
}
/** For whatever shows a key, so that it is drawn anew when the player moves one. */
export const useKeySwaps = (): KeySwaps => useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener) }, () => now, () => now)

const label = (letter: string, swaps: KeySwaps): string => back(swaps, letter.toLowerCase()).toUpperCase()
/** The names of keys, as they stand on the keyboard: "Q, E" or "Arrows, W A S D". */
export const keyWords = (keys: string, swaps: KeySwaps = now): string => keys.replace(/(?<![\p{L}\d])\p{Lu}(?![\p{L}\d])/gu, (letter) => label(letter, swaps))
/** A sentence that names keys: "Click there. W A S D move the picture (G)". "A" and "I" count only where they cannot be words. */
export const keysIn = (text: string, swaps: KeySwaps = now): string => (Object.keys(swaps).length === 0 ? text : text
  .replace(/\bW A S D\b|\((\p{Lu})\)|(?<![\p{L}\d'’])[B-HJ-Z](?![\p{L}\d'’])/gu, (found) => found.replace(/\p{Lu}/gu, (letter) => label(letter, swaps))))

let caught: ((key: string) => void) | null = null
/** The next key goes to `take` and to nobody else, as it is pressed and not as it is meant. For moving a key. */
export function catchKey(take: (key: string) => void): () => void {
  caught = take
  return () => { if (caught === take) caught = null }
}

const FIELD = 'input:not([type=checkbox], [type=range], [type=radio]), textarea, [contenteditable=true]'
/** Translates every letter before anything else hears it. Not while somebody writes, and not with Ctrl, Alt or the like. */
export function translateKeys(on: () => boolean): () => void {
  const hear = (event: KeyboardEvent) => {
    if (caught && event.type === 'keydown') {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat && !/^(Shift|Control|Alt|Meta|AltGraph|CapsLock|Dead)$/.test(event.key)) caught(event.key)
      return
    }
    const means = now[event.key.toLowerCase()]
    if (!means || !on() || event.ctrlKey || event.metaKey || event.altKey || (event.type === 'keydown' && (event.target as Element | null)?.matches?.(FIELD))) return
    Object.defineProperty(event, 'key', { value: event.key === event.key.toLowerCase() ? means : means.toUpperCase() })
  }
  for (const type of ['keydown', 'keyup'] as const) addEventListener(type, hear, true)
  return () => { for (const type of ['keydown', 'keyup'] as const) removeEventListener(type, hear, true) }
}
