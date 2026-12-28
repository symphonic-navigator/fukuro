// What pages are made of. Everything here wears the look of the game, and keyboard, mouse and controller know it already.
import type { ComponentProps, ReactNode } from 'react'
import { Bar, Cap as AnyCap, Facts as AnyFacts, type Control, type GlyphName, type Mark } from '@fukuro/ui'
import { useHost, type LandProps } from './host.tsx'
import type { LineOnPage } from './lines.ts'
import type { FactSheet } from './pages.ts'

export { Bar, Choice, Float, Frame, Glyph, Heading, hears, ItemIcon, lightUp, picking, picks, Plank, Row, Rule, signed, Slide, useHand } from '@fukuro/ui'
export type { Control, GlyphName } from '@fukuro/ui'

export { PageHosts, type LandProps, type PageHost } from './host.tsx'
export { Choose, Dial, LetterBoard, NameIt, Question } from './ask.tsx'
/** A page. `name` is what its styles ask for: [data-page=<name>]. Its children are columns: section, article, aside. */
export const Page = ({ name, children, className, bare = false, ...rest }: { name: string; /** Without the line of buttons at the bottom. */ bare?: boolean } & ComponentProps<'div'>) => <div className={className ? `g-page ${className}` : 'g-page'} data-page={name} {...rest}>{children}{!bare && <Foot />}</div>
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
/** The scene from above, with what nobody has seen yet in the dark, the way to the quest, and marks. Only for the page "map". */
export const Land = (props: LandProps) => <>{useHost().land(props)}</>
/** A button of whatever the player holds right now. */
export const Cap = ({ name }: { name: Control }) => <AnyCap name={name} type={useHost().pad} />
/** Facts about a skill, a spell or anything else: its symbol, its name, what it does. Children stand below. */
export const Facts = ({ of: { glyph, color, name, line, cost, text, facts, problem }, children }: { of: FactSheet; children?: ReactNode }) =>
  <AnyFacts glyph={glyph as GlyphName} color={color} name={name} line={line} {...(cost ? { cost: cost as Mark } : {})} text={text} facts={facts.map(({ name: what, value }) => [what, value])} problem={problem}>{children}</AnyFacts>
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
