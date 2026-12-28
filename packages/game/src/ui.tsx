// What pages are made of. Everything here wears the look of the game, and keyboard, mouse and controller know it already.
import { createContext, useContext, type ReactNode } from 'react'
import { Bar } from '@fukuro/ui'
import type { LineOnPage } from './lines.ts'

export { Bar, Cap, Choice, Frame, Glyph, Heading, ItemIcon, Plank, Row, Rule, Slide } from '@fukuro/ui'
export type { GlyphName } from '@fukuro/ui'

/** Parts that only the program can draw. */
export interface PageHost {
  face(id: string, framed: boolean): ReactNode
  foot(): ReactNode
  who(): ReactNode
  lines(at: string, about: string): LineOnPage[]
}
export const PageHosts = createContext<PageHost | null>(null)
function useHost(): PageHost {
  const host = useContext(PageHosts)
  if (!host) throw new Error('this works only on a page of the book')
  return host
}
/** A page. `name` is what its styles ask for: [data-page=<name>]. Its children are columns: section, article, aside. */
export const Page = ({ name, children }: { name: string; children: ReactNode }) => <div className="g-page" data-page={name}>{children}<Foot /></div>
/** One column over the whole page, which scrolls if there is much in it. */
export const Scroll = ({ children }: { children: ReactNode }) => <section className="g-scroll">{children}</section>
/** The line at the bottom that says what the buttons do. A <Page> has it already. */
export const Foot = () => <>{useHost().foot()}</>
/** The faces of the party, to choose whom the page is about. LT, RT and Tab do it too. */
export const Who = () => <>{useHost().who()}</>
/** The portrait of somebody: as wide as its place, or `size` units wide. A line of text is about 1.5 units high. */
export function Face({ id, framed = false, size }: { id: string; framed?: boolean; size?: number }) {
  const face = useHost().face(id, framed)
  return size === undefined ? <>{face}</> : <span className="g-sized" style={{ width: `calc(${size} * var(--u))` }}>{face}</span>
}
/** Lines that stand in interface/lines.yaml for this place. Nothing, if there are none. */
export function Lines({ at, about }: { at: string; about: string }) {
  return <LineList lines={useHost().lines(at, about)} at={at} />
}
export function LineList({ lines, at }: { lines: readonly LineOnPage[]; at: string }) {
  if (lines.length === 0) return null
  return (
    <span className="g-lines" data-at={at}>{lines.map(({ name, text, value }) => (
      <span key={name} title={text}><span>{name}</span>{typeof value !== 'object' ? <b>{value}</b> : <>{value.text !== undefined && <b>{value.text}</b>}<Bar value={value.bar} kind="growth" /></>}</span>
    ))}</span>
  )
}
