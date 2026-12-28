// What pages are made of. Everything here wears the look of the game, and keyboard, mouse and controller know it already.
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react'
import { Bar, Cap as AnyCap, type Control, type PadType } from '@fukuro/ui'
import type { LineOnPage } from './lines.ts'
import type { MapMark } from './pages.ts'

export { Bar, Choice, Float, Frame, Glyph, Heading, hears, ItemIcon, lightUp, Plank, Row, Rule, signed, Slide, useHand } from '@fukuro/ui'
export type { Control, GlyphName } from '@fukuro/ui'

/** Parts that only the program can draw. */
export interface PageHost {
  face(id: string, framed: boolean): ReactNode
  foot(): ReactNode
  who(): ReactNode
  lines(at: string, about: string): LineOnPage[]
  creature(key: string): ReactNode
  land(props: LandProps): ReactNode
  /** What the buttons of the controller are called. */
  pad: PadType
}
export const PageHosts = createContext<PageHost | null>(null)
function useHost(): PageHost {
  const host = useContext(PageHosts)
  if (!host) throw new Error('this works only on a page of the book')
  return host
}
/** A page. `name` is what its styles ask for: [data-page=<name>]. Its children are columns: section, article, aside. */
export const Page = ({ name, children, className, ...rest }: { name: string } & ComponentProps<'div'>) => <div className={className ? `g-page ${className}` : 'g-page'} data-page={name} {...rest}>{children}<Foot /></div>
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
/** The picture of a kind of creature, by its key: as large as its place. */
export const Creature = ({ of }: { of: string }) => <>{useHost().creature(of)}</>
export interface LandProps {
  /** What stands on it. Marks of your own are fine too: a press on them picks the place. */
  marks: readonly MapMark[]
  /** What a mark looks like. */
  sign(mark: MapMark): ReactNode
  /** Lies in the place of our picture of the scene, stretched over all of it: a drawing, for example. */
  children?: ReactNode
}
/** The scene from above, with what nobody has seen yet in the dark, the way to the quest, and marks. Only for the page "map". */
export const Land = (props: LandProps) => <>{useHost().land(props)}</>
/** A button of whatever the player holds right now. */
export const Cap = ({ name }: { name: Control }) => <AnyCap name={name} type={useHost().pad} />
/** Lines that stand in interface/lines.yaml for this place. Nothing, if there are none. */
export function Lines({ at, about }: { at: string; about: string }) {
  return <LineList lines={useHost().lines(at, about)} at={at} />
}
export function LineList({ lines, at }: { lines: readonly LineOnPage[]; at: string }) {
  if (lines.length === 0) return null
  return (
    <span className="g-own-lines" data-at={at}>{lines.map(({ name, text, value }) => (
      <span key={name} title={text}><span>{name}</span>{typeof value !== 'object' ? <b>{value}</b> : <>{value.text !== undefined && <b>{value.text}</b>}<Bar value={value.bar} kind="growth" /></>}</span>
    ))}</span>
  )
}
