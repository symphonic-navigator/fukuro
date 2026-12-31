// What the program does for a page: it draws whatever a page cannot.
import { createContext, useContext, type ReactNode } from 'react'
import type { PadType } from '@fukuro/ui'
import type { LineOnPage } from './lines.ts'
import type { HeroLeaning, MapMark } from './pages.ts'

export interface LandProps {
  /** What stands on it. Marks of your own are fine too: a press on them picks the place. */
  marks: readonly MapMark[]
  /** What a mark looks like. */
  sign(mark: MapMark): ReactNode
  /** Lies in the place of our picture of the scene, stretched over all of it: a drawing, for example. */
  children?: ReactNode
}
export interface LandAroundProps {
  /** What a mark looks like. Whoever goes first stands in the middle and is not among them. Null: this one is left out. */
  sign(mark: MapMark): ReactNode
  /** Squares from the middle to the edge. */
  reach?: number
}
/** Parts that only the program can draw. */
export interface PageHost {
  face(id: string, framed: boolean, whole: boolean, inside?: ReactNode): ReactNode
  /** Like `face` with a frame, but they look at the player, and the lips move while they are heard. */
  speaker(id: string): ReactNode
  foot(): ReactNode
  /** The twelve places of the action bar. */
  belt(): ReactNode
  who(keep: boolean): ReactNode
  figure(): ReactNode
  leaning(of: HeroLeaning): ReactNode
  die(answer: string): ReactNode
  lines(at: string, about: string): LineOnPage[]
  creature(key: string): ReactNode
  land(props: LandProps): ReactNode
  landAround(props: LandAroundProps): ReactNode
  /** Lays something over the whole screen, until it is gone. */
  above(what: ReactNode): ReactNode
  /** What the buttons of the controller are called. */
  pad: PadType
}
export const PageHosts = createContext<PageHost | null>(null)
export function useHost(): PageHost {
  const host = useContext(PageHosts)
  if (!host) throw new Error('this works only on a page of the book')
  return host
}
