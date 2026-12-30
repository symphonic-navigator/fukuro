// What all pages of the character screen share: who is being made, what the light is on, and where one goes from here.
import { createContext, useContext, useEffect, useState } from 'react'
import type { ChapterId } from '../../game/chapters.ts'
import type { Making } from '../../game/making.ts'
import type { Chooser } from '../../game/picking.ts'
import type { Studio } from '../../studio.ts'

export type PageId = ChapterId | 'story'
export interface Page {
  studio: Studio; making: Making
  page: PageId
  /** What the light, the pointer or the focus is on: `data-at`. */
  at: string | null
  go(to: PageId): void
  /** To the next thing that is open, or to the story. */
  onward(): void
  say(text: string | null): void
  /** All levels of this way to begin. */
  levels(kind: string, archetype: string | null): void
}
const Now = createContext<Page | null>(null)
export const PageContext = Now.Provider
export const usePage = (): Page => useContext(Now)!

/** What the lists need: for whom one chooses, whether they are made or go up a level. */
export interface Choosing {
  studio: Studio; who: Chooser
  at: string | null
  say(text: string | null): void
  /** Where to go first, as long as nobody can say how much there is to choose. */
  before?: { name: string; go: () => void }
}
const Lists = createContext<Choosing | null>(null)
export const ListContext = Lists.Provider
export const useLists = (): Choosing => useContext(Lists)!

/** What somebody looks at in there, with whatever they hold. */
export function useLight(root: { current: HTMLElement | null }): [string | null, (at: string | null) => void] {
  const [at, setAt] = useState<string | null>(null)
  useEffect(() => {
    const it = root.current!
    const hear = (event: Event) => {
      const on = (event.target as Element).closest<HTMLElement>('[data-at]')
      if (on && it.contains(on)) setAt(on.dataset['at']!)
    }
    for (const name of ['ui-light', 'pointerover', 'focusin']) it.addEventListener(name, hear)
    return () => { for (const name of ['ui-light', 'pointerover', 'focusin']) it.removeEventListener(name, hear) }
  }, [root])
  return [at, setAt]
}
/** Plays with the light of a controller or of the keys. */
export const lit = (studio: Studio): boolean => studio.pad.active
