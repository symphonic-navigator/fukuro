// A phone held sideways ("palm" in packages/ui/src/skin/room.ts): what its one row of skills shows, and what its menu offers.
import { PLACES } from '@fukuro/crpg'
import { STRIP } from '../game/desk.ts'
import type { FootKey } from '../game/key-table.ts'

/** The places in which something lies. The player's own row goes first, as it stands above on a large screen. */
export function filledPlaces(cells: readonly unknown[]): number[] {
  const all = Array.from({ length: Math.min(STRIP, cells.length) }, (_, slot) => slot).filter((slot) => cells[slot])
  return [...all.filter((slot) => slot >= PLACES), ...all.filter((slot) => slot < PLACES)]
}
/** So many large places stand side by side, in a picture so many letters wide. Left of them are the faces and the weapon set, right of them the end of the turn. */
export const fitsInPalm = (letters: number): number => Math.max(3, Math.min(8, Math.floor((letters - 23) / 3.9)))
/** There is always one page, even if nothing lies on it. */
export function pagesInPalm(places: readonly number[], each: number): number[][] {
  const pages: number[][] = []
  for (let at = 0; at < places.length; at += each) pages.push(places.slice(at, at + each))
  return pages.length > 0 ? pages : [[]]
}
/** Into the row with the keyboard, the weapon sets and the big button: a finger is there already. The wheel with all pages is not called a menu inside the menu. */
const NOT_NEEDED = ['X', 'Z', 'Space:End turn', 'Space:Play']
export const menuInPalm = (keys: readonly FootKey[]): FootKey[] => keys.filter(({ key, words }) => !NOT_NEEDED.includes(key) && !NOT_NEEDED.includes(`${key}:${words}`)).map((it) => (it.key === 'R' ? { ...it, words: 'All pages' } : it))
