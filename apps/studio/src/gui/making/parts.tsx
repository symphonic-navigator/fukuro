// The parts of the character screen. The frame of the hero, the tags and the cards know nothing about somebody who is made, so other screens use them too.
import { Cap, Float, Frame, Glyph, Portrait, Told, hears, lightUp, toUi, useSkin, type Control, type Face, type GlyphName, type PadType, type Picture } from '@fukuro/ui'
import { Fragment, useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import type { Chapter, ChapterId } from '../../game/chapters.ts'
import type { Figure } from '../../game/numbers.ts'
import type { Card, Pill } from '../../game/picking.ts'
import type { Studio } from '../../studio.ts'
import { lit, usePage } from './page.ts'

/** Who it is. `children`: what comes below, such as a list of chapters. */
export function HeroFrame({ face, picture, back, name, open = false, lines, numbers, on, children, onPress, ...rest }: { face: Face | null; picture?: Picture | undefined; back?: string | undefined; name: string; /** The name is still to be chosen. */ open?: boolean; lines: ReactNode[]; numbers: { name: string; value: string }[]; on?: boolean; children?: ReactNode; onPress?: () => void; 'aria-label'?: string; /** As one of the pages that the shoulder buttons turn. */ role?: 'tab' }) {
  const side = useSkin().sides[0]
  return (
    <aside className="cs-who">
      <span className="ui-skin cs-cloth" aria-hidden><span className="ui-side" data-side={side}><i className="cloth" /></span></span><i className="cs-rope" aria-hidden />
      <button type="button" className="cs-me" data-on={on || undefined} aria-selected={rest.role ? on ?? false : undefined} {...rest} onClick={onPress}>
        <Frame kind="small" as="span" className="cs-photo">{face ? <Portrait face={face} picture={picture} name="" {...(back ? { back } : {})} /> : <span className="cs-nobody"><Glyph name="person" size="4.4em" /></span>}</Frame>
        <span className="cs-name"><b data-open={open || undefined}>{name}</b>{lines.map((it, i) => <span key={i}>{it}</span>)}</span>
      </button>
      <dl className="cs-numbers">{numbers.map((it) => <div key={it.name}><dt>{it.name}</dt><dd>{it.value}</dd></div>)}</dl>
      {children}
    </aside>
  )
}
/** The six numbers under the portrait. */
const NUMBERS = [['hp', 'Hit points'], ['ac', 'Armor'], ['attack', 'Attack'], ['fort', 'Fortitude'], ['ref', 'Reflex'], ['will', 'Will']] as const
export const basics = (main: readonly Figure[] | null) => NUMBERS.map(([key, name]) => ({ name, value: main?.find((it) => it.key === key)?.value.split(' / ').at(-1) ?? '–' }))
/** Everything there is to decide, with what is chosen and what is open. The shoulder buttons turn it. */
export function ChapterList({ chapters, page, go }: { chapters: readonly Chapter[]; page: string; go: (to: ChapterId) => void }) {
  const now = useRef<HTMLButtonElement>(null)
  useEffect(() => { now.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [page])
  return (
    <nav className="cs-list" aria-label="What there is to decide">
      {[...new Set(chapters.map((it) => it.group))].map((group) => <section key={group}><h3>{group}</h3>{chapters.filter((it) => it.group === group).map((it) => (
        <button key={it.id} ref={it.id === page ? now : undefined} type="button" role="tab" aria-selected={it.id === page} data-on={it.id === page || undefined} data-open={it.left > 0 || undefined} data-deed="Open" className="cs-chapter" onClick={() => go(it.id)}>
          <Glyph name={it.glyph} size="1.25em" /><span>{it.name}</span><em>{it.later ? 'Not there yet' : it.value ?? 'Still open'}</em>
          {it.later ? <i /> : it.left > 0 && it.value !== null ? <i className="cs-left" title={`${it.left} still open`}>{it.left}</i> : <Float on={it.left === 0} />}
        </button>
      ))}</section>)}
    </nav>
  )
}

/** Tags to narrow a list down: several mean all of them. Each row can have a name in front, such as where a skill comes from. */
export function TagBar({ rows, type, onTag, onClear }: { rows: { name?: string; pills: readonly Pill[] }[]; type: PadType; onTag: (tag: string) => void; onClear: () => void }) {
  const some = rows.some((row) => row.pills.some((it) => it.on))
  return (
    <div className="cs-tags" data-ui-group="tags">
      {rows.map(({ name, pills }, i) => (
        <div key={name ?? i} className="cs-pills" role="group" aria-label={name ?? 'Tags'}>
          {i === 0 && <Cap name="y" type={type} />}{name && <b>{name}</b>}
          {pills.map(({ tag, on, left }) => <button key={tag} type="button" className="cs-pill" data-tag={tag} data-on={on || undefined} data-deed={on ? 'Take the tag off' : left > 0 ? 'Only these' : ''} aria-pressed={on} aria-disabled={(!on && left === 0) || undefined} onClick={() => { if (on || left > 0) onTag(tag) }}>{tag}{!on && <small>{left}</small>}</button>)}
          {i === rows.length - 1 && some && <button type="button" className="cs-clear" data-ui-skip tabIndex={-1} onClick={onClear}>Clear all</button>}
        </div>
      ))}
    </div>
  )
}
/** Y leads to the tags and back to where one was. Held, it takes all of them off. */
export function TagKey({ studio, onClear }: { studio: Studio; onClear: () => void }) {
  const from = useRef<HTMLElement | null>(null)
  const cross = (it: HTMLElement) => {
    const area = it.closest('.cs-main') ?? document
    const now = document.querySelector<HTMLElement>('[data-pad-on]')
    if (now?.dataset['tag'] !== undefined) return lightUp(from.current?.isConnected ? from.current : area.querySelector<HTMLElement>('.cs-cards [data-at]'), lit(studio))
    from.current = now
    lightUp(area.querySelector<HTMLElement>('[data-tag][data-on]') ?? area.querySelector<HTMLElement>('[data-tag]'), lit(studio))
  }
  return <button type="button" hidden data-ui-key="y" data-ui-words="Tags" data-ui-hold="Clear the tags" ref={hears({ 'ui-hold': onClear })} onClick={(event) => cross(event.currentTarget)} />
}

/** One thing to choose. Why it cannot be chosen now stands on it, and it can be read all the same. */
export function Option({ at, name, text, glyph, on, because = null, first, deed, note, onPick, className = '' }: { at: string; name: ReactNode; text?: string | undefined; glyph?: GlyphName | undefined; on: boolean; because?: string | null; first?: boolean | undefined; deed?: string; note?: ReactNode; onPick: () => void; className?: string }) {
  return (
    <button type="button" className={`cs-card ${className}`} data-at={at} data-first={first ? '' : undefined} data-on={on || undefined} data-later={because ? '' : undefined} data-deed={deed ?? (because ? '' : on ? 'Take out' : 'Choose')} aria-pressed={on} onClick={onPick}>
      {glyph && <Glyph name={glyph} size="1.75em" />}
      <span><b>{name}</b>{(because ?? text) && <small>{because ?? text}</small>}</span>
      {note !== undefined && <em>{note}</em>}
      <Float on={on} />
    </button>
  )
}
export function Cards({ groups, empty, notes, deedOf, onPick }: { groups: readonly { name: string; cards: readonly Card[] }[]; empty: string; notes?: ReadonlyMap<string, ReactNode>; /** What a press does, if it is something else than choosing. */ deedOf?: (card: Card) => string; onPick: (id: string) => void }) {
  return (
    <div className="cs-cards" role="tabpanel">
      {groups.map(({ name, cards }, g) => <section key={name}>{name && <h3>{name}</h3>}<div>{cards.map((it, i) => <Option key={it.id} at={it.id} name={it.name} text={it.text} glyph={it.glyph} on={it.on} because={it.because} first={g === 0 && i === 0} note={notes?.get(it.id)} {...(deedOf ? { deed: deedOf(it) } : it.more ? { deed: 'One more' } : {})} onPick={() => onPick(it.id)} />)}</div></section>)}
      {groups.length === 0 && <p className="g-soft">{empty}</p>}
    </div>
  )
}
export interface Place { name: string; room: number; filled: { id: string; name: string; glyph: GlyphName }[] }
/** How many there are to choose, and what stands in them already. */
export const Places = ({ places, onOut, children }: { places: readonly Place[]; onOut: (id: string) => void; children?: ReactNode }) => (
  <div className="cs-places">
    {places.map(({ name, room, filled }, p) => <section key={`${name} ${p}`}><h4>{name}</h4><div>{Array.from({ length: Math.max(room, filled.length) }, (_, i) => {
      const it = filled[i]
      return it ? <button type="button" key={i} className="cs-place" data-at={it.id} data-on data-deed="Take out" title="Take out" onClick={() => onOut(it.id)}><Glyph name={it.glyph} size="1.35em" />{it.name}</button> : <span key={i} className="cs-place"><Float on={false} />Still open</span>
    })}</div></section>)}
    {children}
  </div>
)

export const Head = ({ title, children }: { title: string; children: ReactNode }) => <header className="cs-head"><h2>{title}</h2><p>{children}</p></header>
/** What stands beside a list: more about the thing one looks at. The right stick scrolls it. */
/** `idle`: the light is on nothing, so where there is little room it steps aside. */
export const Detail = ({ children, className = '', idle = false }: { children: ReactNode; className?: string; idle?: boolean }) => <aside className={`cs-detail ${className}`} data-idle={idle || undefined} data-ui-scroll>{children}</aside>
export const TagWords = ({ tags }: { tags: readonly string[] }) => (tags.length > 0 ? <p className="cs-words">{tags.map((it) => <span key={it}>{it}</span>)}</p> : null)
export const Gifts = ({ list }: { list: readonly { by?: string; bad?: boolean; name: string; text?: ReactNode }[] }) => <ul className="cs-gifts">{list.map((it) => <li key={it.name} data-bad={it.bad || undefined}>{it.by && <b>{it.by}</b>} <span><b>{it.name}</b> {typeof it.text === 'string' ? <Told>{it.text}</Told> : it.text}</span></li>)}</ul>
/** What a choice changes about the numbers. */
export const Compare = ({ list }: { list: readonly { name: string; from: string; to: string }[] }) => (list.length > 0 ? <dl className="cs-compare">{list.map((it) => <div key={it.name}><dt>{it.name}</dt><dd>{it.from} → <b>{it.to}</b></dd></div>)}</dl> : null)

/** Pages of a page, turned with LT and RT. */
export function Leaves<T extends string>({ leaves, now, type, onTurn }: { leaves: readonly { id: T; name: string; left?: number }[]; now: T; type: PadType; onTurn: (to: T) => void }) {
  const turn = (by: 1 | -1) => onTurn(leaves[(leaves.findIndex((it) => it.id === now) + by + leaves.length) % leaves.length]!.id)
  const key = (control: Control, by: 1 | -1) => <button type="button" hidden data-ui-key={control} data-ui-words="Section" onClick={() => turn(by)} />
  return (
    <nav className="cs-leaves" data-ui-skip>
      <Cap name="lt" type={type} />
      {leaves.map((it) => <button key={it.id} type="button" tabIndex={-1} data-on={it.id === now || undefined} aria-pressed={it.id === now} onClick={() => onTurn(it.id)}>{it.name}{it.left ? <i className="cs-left">{it.left}</i> : null}</button>)}
      <Cap name="rt" type={type} />{key('lt', -1)}{key('rt', 1)}
    </nav>
  )
}

/**
 * Where the figure stands. It is the one of the scene behind this screen: this measures the place that is left free for it, and the camera does the rest.
 * As long as it is there, the right stick turns the figure.
 */
export function Stage({ children, className = '' }: { children?: ReactNode; className?: string }) {
  const { studio, making } = usePage()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const it = ref.current!
    const dialog = it.closest('dialog')!
    dialog.dataset['page'] = 'hero'
    const cover = () => {
      const { left, right, top, bottom, width, height } = it.getBoundingClientRect()
      if (width === 0 || height === 0) return
      studio.cover(toUi(left), toUi(innerWidth - right), toUi(top), toUi(innerHeight - bottom))
      // It is lighter there: the rest of the scene stays in the dark.
      dialog.style.setProperty('--cs-x', `${toUi(left + width / 2)}px`)
      dialog.style.setProperty('--cs-y', `${toUi(top + height / 2)}px`)
      dialog.style.setProperty('--cs-w', `${toUi(width)}px`)
      dialog.style.setProperty('--cs-h', `${toUi(height)}px`)
    }
    cover()
    const watch = new ResizeObserver(cover)
    watch.observe(it)
    addEventListener('resize', cover)
    // On a phone the page moves, and the figure with it.
    dialog.addEventListener('scroll', cover, true)
    return () => { delete dialog.dataset['page']; watch.disconnect(); removeEventListener('resize', cover); dialog.removeEventListener('scroll', cover, true) }
  }, [studio])
  const drag = (event: PointerEvent<HTMLDivElement>) => { if (event.buttons) studio.turnHero(event.movementX * 0.01) }
  return (
    <div className={`cs-stage ${className}`} ref={ref} data-stage={making.stage}>
      <div className="cs-turn" onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)} onPointerMove={drag} />
      {children}
    </div>
  )
}
/** Words with things in between. */
export const listed = (parts: readonly ReactNode[]): ReactNode => parts.map((it, i) => <Fragment key={i}>{i > 0 && ', '}{it}</Fragment>)
