// The action bar: two rows of twelve places that stand as one, each place with a skill or a group. An open group stands above its place. In the book the upper row is changed.
// What lies where and what a press does: game/desk.ts and docs/cookbook/change-the-action-bar.md.
import { COLUMN, everything, front, GROUND_ROLES, isGroup, keyOf, nameOfPage, PLACES, SWITCHES, type Ability, type BarPlace, type What } from '@fukuro/crpg'
import { Frame, Glyph, Sign, toUi, uiWidth, unitSize, useRoom } from '@fukuro/ui'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as Pointer, type ReactNode } from 'react'
import { carrierOf, landOn, nameOfPlace } from '../game/carry.ts'
import { flips, LOCK, STRIP, type Cell } from '../game/desk.ts'
import { symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'
import { filledPlaces, fitsInPalm, pagesInPalm } from './palm.ts'

const german = typeof navigator !== 'undefined' && navigator.language.startsWith('de')
/** What is printed on the twelve keys above the letters. */
const KEYS = [...'1234567890', ...(german ? 'ß´' : '-=')]

interface PlaceProps { studio: Studio; place: BarPlace; ability: Ability | null; cell?: Cell | null; /** With more than one: a group, and this one lies in front. */ group?: Ability[] | undefined; what: What | null; mine: boolean; onLook?: ((at: BarPlace | null) => void) | undefined; /** What is written beside the sign, in a wide place. */ words?: ReactNode }
/** The mouse itself has moved here. One that only lies there while the bar changes under it, or while somebody holds a controller, looks at nothing. */
const looks = (studio: Studio, e: Pointer): boolean => e.pointerType !== 'touch' && !studio.pad.active && (e.movementX !== 0 || e.movementY !== 0)
function Slot({ studio, place, ability, cell, group, what, mine, onLook, words }: PlaceProps) {
  const desk = studio.desk!
  const { carried, light, page } = desk
  const { active, keys } = studio.pad
  const book = page === 'skills'
  const upper = place.slot >= PLACES
  const symbol = ability && symbolOf(ability, studio.session!.snapshot.state, content)
  const lit = light !== null && light.slot === place.slot && light.i === place.i
  const own = carried?.from?.slot === place.slot
  const moving = own && carried!.from!.i === place.i
  const aimed = mine && (group ?? (ability ? [ability] : [])).some((it) => desk.isAimed(it))
  const now = ability?.on == null ? '' : ability.locked ? ', on until switched off' : ability.on ? ', on for this round' : ', off'
  const name = !ability ? `Empty place ${(place.slot % PLACES) + 1}` : group ? `${cell?.title ?? 'Group'}, ${group.length}, ${ability.name} in front` : ability.name + now
  const held = useRef<ReturnType<typeof setTimeout> | null | 'locked'>(null)
  const stop = () => { if (typeof held.current !== 'string' && held.current !== null) clearTimeout(held.current); if (held.current !== 'locked') held.current = null }
  /** A finger that stays reads what lies here, and letting go is no press. Pushed upwards it chooses or locks, so that reading long enough never does. */
  const read = useRef<number | null>(null)
  const byFinger = (e: Pointer) => {
    read.current = null
    held.current = setTimeout(() => { held.current = 'locked'; read.current = e.clientY; onLook?.(place) }, LOCK)
  }
  const unread = () => { if (read.current !== null) { read.current = null; onLook?.(null) } }
  const pushed = (e: Pointer) => {
    if (read.current === null || read.current - e.clientY < PUSH) return
    unread()
    if (canPrefer) desk.prefer(place)
    else if (!group) desk.lock(place)
  }
  /** Something to switch on and off. Of a group whatever is on, so that nobody forgets it in there. */
  const stance = group?.find((it) => it.on) ?? (ability !== null && ability.on !== null ? ability : null)
  const on = group ? group.filter((it) => it.on).length : 0
  /** Held in an open group: this one is the choice from now on. */
  const canPrefer = !book && place.i !== undefined && ability !== null && ability.on === null
  const press = () => {
    // It was held until it was locked: letting go is no press.
    if (held.current === 'locked') return void (held.current = null)
    if (carried) return desk.layDown(place)
    if (group && place.i === undefined && desk.opened === place.slot) return void desk.closeGroup()
    if (!book) return desk.press(place)
    if (group) desk.openGroup(place.slot)
    else desk.layDown(place)
  }
  const other = () => {
    if (held.current === 'locked') return
    if (book) desk.together(place)
    else if (group) desk.use({ slot: place.slot })
    else if (ability) desk.openAt(ability)
  }
  return (
    <span className="g-place" data-place={nameOfPlace(place)} onPointerMove={(e) => { if (looks(studio, e)) onLook?.(place); else pushed(e) }} onPointerLeave={() => onLook?.(null)}>
      <button type="button" className="g-slot" data-lit={lit ? (carried ? 'hand' : '') : undefined} data-group={group ? '' : undefined} data-round={(!upper && place.slot >= SWITCHES) || undefined} data-stands-in={cell?.wanted ? '' : undefined} data-on={aimed || undefined} data-off={(ability?.problem || ability?.nobody) && !book ? '' : undefined} data-active={stance?.on === true || undefined} data-moving={moving || undefined} data-wanting={carried !== null || undefined}
        aria-label={`${name}${(ability?.problem ?? ability?.nobody) && !book ? `, ${ability!.problem ?? ability!.nobody}` : ''}`} aria-expanded={group ? desk.opened === place.slot : undefined} tabIndex={-1} onClick={press} onContextMenu={(e) => { e.preventDefault(); other() }} onDragStart={(e) => e.preventDefault()}
        data-holds="" data-wide={words !== undefined || undefined} onPointerUp={() => { stop(); unread() }} onPointerLeave={stop} onPointerCancel={() => { stop(); unread() }} onPointerDown={(e) => { stop(); held.current = null; if (!book && ability && e.pointerType === 'touch') return byFinger(e); if (canPrefer && e.button === 0) held.current = setTimeout(() => { held.current = desk.prefer(place) ? 'locked' : null }, LOCK); if (!book && !group && e.button === 0 && desk.canLock(ability)) held.current = setTimeout(() => { held.current = desk.lock(place) ? 'locked' : null }, LOCK); if (what && book && !carried) carrierOf(desk).press(e, what, place, landOn(desk)) }}>
        <Frame kind="slot" as="span">{symbol && <Sign of={symbol} size={words !== undefined ? '2.6em' : symbol.rank || symbol.art ? '80%' : '62%'} />}{words}</Frame>
        {stance && !(group && on > 0) && <i className="g-switch" data-now={stance.locked ? 'locked' : stance.on ? 'on' : 'off'} aria-hidden>{stance.locked ? <Glyph name="lock" size="78%" /> : <i />}</i>}
        {place.i === undefined && !book && (!active || keys) && <small>{upper ? '⇧' : ''}{KEYS[place.slot % PLACES]}</small>}
        {group && <i className="g-more" aria-hidden />}
        {group && on > 0 && <b className="g-on-count" aria-label={`${on} on`}>{on}</b>}
        {cell?.wanted && <i className="g-stand-in" aria-hidden><Glyph name="hourglass" size="80%" /></i>}
        {ability !== null && ability.left !== null && <em>{ability.left}</em>}
      </button>
      {carried && ability && !own && !active && place.i === undefined && <button type="button" tabIndex={-1} data-join data-ui-skip className="g-join" title="Put together" aria-label={`Put together with ${ability.name}`} onClick={() => desk.together(place)}>+</button>}
    </span>
  )
}
/** So far up, in pixels, a finger is pushed. */
const PUSH = 36
/** An open group: four places above each other, then the next column. */
function Fan({ slot, cell, flip = flips(slot), ...props }: { studio: Studio; slot: number; cell: Cell; /** Opens to the left. */ flip?: boolean; mine: boolean; onLook?: PlaceProps['onLook'] }) {
  const count = props.studio.desk!.placesIn(slot)
  const columns = Math.ceil(count / COLUMN)
  return (
    <div className="g-fan" data-flip={flip || undefined} style={{ '--columns': columns } as CSSProperties} role="group" aria-label={`Group of ${cell.all.length}`}>
      {Array.from({ length: count }, (_, i) => {
        const ability = cell.all[i] ?? null
        const column = Math.floor(i / COLUMN)
        return <div key={i} style={{ gridRow: Math.min(COLUMN, count) - (i % COLUMN), gridColumn: flip ? columns - column : column + 1 }}><Slot {...props} place={{ slot, i }} ability={ability} what={ability?.shortcut ?? null} /></div>
      })}
    </div>
  )
}
const MARKS = { fight: { glyph: 'blades', words: 'Comes up when a fight begins' }, road: { glyph: 'step', words: 'Comes up when a fight is over' } } as const
/** The pages of the upper row. In the book there is a way to a new one, and the mark that says when a page comes up by itself. */
function Tabs({ studio, id, book }: { studio: Studio; id: string; book: boolean }) {
  const desk = studio.desk!
  const pages = desk.pages(id)
  const now = desk.pageOf(id)
  if (!book && pages.length < 2) return null
  const kit = studio.commander!.kitOf(id)
  const mark = pages[now]!.mark
  return (
    <span className="g-bar-pages" role="tablist" aria-label="Pages of the bar">
      {pages.map((page, n) => (
        <button key={n} type="button" tabIndex={-1} data-ui-skip role="tab" aria-selected={n === now} title={nameOfPage(page, kit, content)} onClick={() => desk.openPage(n)}>
          {page.mark && <Glyph name={MARKS[page.mark].glyph} size="1.1em" />}{n === now ? nameOfPage(page, kit, content) : n + 1}
        </button>
      ))}
      {book && pages.at(-1)!.slots.some(Boolean) && <button type="button" tabIndex={-1} data-ui-skip title="A new page" aria-label="A new page" onClick={() => { desk.openPage(pages.length - 1); desk.turnPage(1) }}>+</button>}
      {book && <button type="button" tabIndex={-1} data-ui-skip className="g-page-mark" onClick={() => desk.markPage()}>{mark ? MARKS[mark].words : 'Does not come up by itself'}</button>}
    </span>
  )
}
/** The words of the place that is looked at: the name of the group, and who stands in for whom. */
function wordsFor(cell: Cell | null | undefined, inside: boolean): string {
  if (!cell) return ''
  if (cell.wanted && !inside) return cell.wanted.action === cell.front.action ? `${cell.front.name}, from a higher slot until your own is back` : `${cell.front.name} stands in for ${cell.wanted.name} until it is back`
  return cell.title ? (inside || cell.group ? cell.title : `${cell.title}: ${cell.front.name}`) : cell.front.name
}
/** What is switched on, above both rows. A press switches it off. */
function Strip({ studio, id, onLook }: { studio: Studio; id: string; onLook?: PlaceProps['onLook'] }) {
  const desk = studio.desk!
  return (
    <span className="g-on" role="group" aria-label="Switched on">
      {desk.onNow(id).map((ability, n) => {
        const symbol = symbolOf(ability, studio.session!.snapshot.state, content)
        const slot = STRIP + n
        return (
          <button key={ability.key} type="button" tabIndex={-1} className="g-slot g-mini" data-round data-active data-lit={desk.light?.slot === slot ? '' : undefined} aria-label={`${ability.name} is on. Switch it off`} onPointerMove={(e) => { if (looks(studio, e)) onLook?.({ slot }) }} onPointerLeave={() => onLook?.(null)} onClick={() => desk.switchOff(n)}>
            <Frame kind="slot" as="span"><Sign of={symbol} size={symbol.rank ? '84%' : '66%'} /></Frame>{ability.locked && <i className="g-locked" aria-hidden><Glyph name="lock" size="80%" /></i>}
          </button>
        )
      })}
    </span>
  )
}
/** In the wide place for getting up: what it costs, and who strikes first. */
function Rising({ studio, ability, mine }: { studio: Studio; ability: Ability; mine: boolean }) {
  const commander = studio.commander!
  const many = mine ? commander.openingsOfUsing(ability).length : 0
  const { problem, cost } = ability
  const price = cost === 'free' ? 'Free' : 'Move'
  // Who they are says the card, and the mark over their heads.
  return <span className="g-rise"><strong>{ability.name}</strong>{problem ? <span>{problem}</span> : many > 0 ? <span className="g-bad">{price} · {many} may strike</span> : <span>{price} action</span>}</span>
}
const onResize = (run: () => void) => { addEventListener('resize', run); return () => removeEventListener('resize', run) }
/** The bar on a phone held sideways: one row of large places with what lies in both, and pages instead of a second row. Empty places are left out. */
function PalmBelt({ studio, id, mine, onLook }: { studio: Studio; id: string; mine: boolean; onLook?: PlaceProps['onLook'] }) {
  const desk = studio.desk!
  const [at, setAt] = useState(0)
  const from = useRef<number | null>(null)
  const swiped = useRef(false)
  const cells = desk.cells(id)
  const bar = desk.bar(id)
  const ground = desk.lies(id)
  // The whole screen or the bars of a browser: it changes while a hero acts.
  const fits = useSyncExternalStore(onResize, () => fitsInPalm(uiWidth() / unitSize()))
  const pages = pagesInPalm(ground ? GROUND_ROLES.map((_, n) => n).filter((n) => cells[n]) : filledPlaces(cells), fits)
  const own = ground ? 1 : desk.pages(id).length
  const page = Math.min(at, pages.length - 1)
  const turn = (by: number) => {
    desk.closeGroup()
    onLook?.(null)
    const to = page + by
    if (to >= 0 && to < pages.length) return setAt(to)
    // Behind the last one come the other pages of the player's own row.
    if (own > 1) desk.openPage((desk.pageOf(id) + by + own) % own)
    setAt(to < 0 && own < 2 ? pages.length - 1 : 0)
  }
  const many = pages.length > 1 || own > 1
  return (
    <div className="g-bars g-palm-bars" data-ground={ground || undefined} data-waits={desk.waits(id) || undefined}
      onPointerDown={(e) => { from.current = e.clientX; swiped.current = false }} onPointerUp={(e) => { const by = from.current === null ? 0 : e.clientX - from.current; from.current = null; if (many && Math.abs(by) > 48) { swiped.current = true; turn(by < 0 ? 1 : -1) } }} onPointerCancel={() => { from.current = null }}
      onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.stopPropagation(); e.preventDefault() } }}>
      <div className="g-belt" role="group" aria-label={`Skills of ${studio.session!.snapshot.shown.creatures[id]?.name}`}>
        {pages[page]!.map((slot, n) => {
          const cell = cells[slot]!
          const open = desk.opened === slot && cell.group
          return (
            <div key={slot} className="g-spot" data-open={open || undefined}>
              <Slot studio={studio} place={{ slot }} ability={cell.front} cell={cell} group={cell.group ? cell.all : undefined} what={bar[slot] ?? null} mine={mine} onLook={onLook} {...(ground && slot === 0 ? { words: <Rising studio={studio} ability={cell.front} mine={mine} /> } : {})} />
              {open && <Fan studio={studio} slot={slot} cell={cell} mine={mine} onLook={onLook} flip={n >= pages[page]!.length / 2} />}
            </div>
          )
        })}
      </div>
      {many && <button type="button" tabIndex={-1} data-ui-skip className="g-palm-more" aria-label="More skills" onClick={() => turn(1)}><b aria-hidden>›</b><span aria-hidden>{pages.map((_, n) => <i key={n} data-on={n === page || undefined} />)}</span></button>}
    </div>
  )
}
let turned = 0
/** The bar of a hero, as it fits the screen. */
export function Belt(props: { studio: Studio; id: string; mine: boolean; book?: boolean; onLook?: PlaceProps['onLook'] }) {
  const palm = useRoom('palm')
  return palm && !props.book ? <PalmBelt key={props.id} {...props} /> : <Rows {...props} />
}
/** Both rows of a hero as one piece: above the player's own, below it the one that is the same for everybody. All words and signs stand above both. `mine`: they can act now. `book`: the upper one alone, to be changed. */
function Rows({ studio, id, mine, book = false, onLook }: { studio: Studio; id: string; mine: boolean; book?: boolean; onLook?: PlaceProps['onLook'] }) {
  const desk = studio.desk!
  const bar = desk.bar(id)
  const cells = desk.cells(id)
  const at = desk.light ?? desk.over
  const ground = !book && desk.lies(id)
  // Somebody else has the turn. What lies here can be read, and looks like what it is: nothing to press now.
  const waits = !book && desk.waits(id)
  const row = (from: number) => cells.slice(from, from + PLACES).map((cell, n) => {
    const slot = from + n
    const open = desk.opened === slot && cell?.group
    return (
      <div key={slot} className="g-spot" data-open={open || undefined}>
        <Slot studio={studio} place={{ slot }} ability={cell?.front ?? null} cell={cell} group={cell?.group ? cell.all : undefined} what={bar[slot] ?? null} mine={mine} onLook={onLook} {...(ground && n === 0 && cell ? { words: <Rising studio={studio} ability={cell.front} mine={mine} /> } : {})} />
        {open && <Fan studio={studio} slot={slot} cell={cell} mine={mine} onLook={onLook} />}
      </div>
    )
  })
  const name = studio.session!.snapshot.shown.creatures[id]?.name
  // Twelve empty places above the bar tell nobody anything. A handle says what they are for, until somebody reaches for them.
  const folded = !book && !cells.slice(PLACES, STRIP).some(Boolean) && !desk.carried && !(at && at.slot >= PLACES && at.slot < STRIP)
  return (
    <div className="g-bars" data-awake={desk.light !== null || undefined} data-book={book || undefined} data-ground={ground || undefined} data-waits={waits || undefined}
      onWheel={(e) => { if (ground || e.timeStamp - turned < 220 || Math.abs(e.deltaY) < 4 || desk.pages(id).length < 2) return; turned = e.timeStamp; const n = desk.pages(id).length; desk.openPage((desk.pageOf(id) + (e.deltaY > 0 ? 1 : n - 1)) % n) }}>
      <div className="g-bar-head">{ground ? <span className="g-down">On the ground</span> : <Tabs studio={studio} id={id} book={book} />}<span className="g-lit-name">{at ? at.slot >= STRIP ? `${desk.abilityAt(at)?.name ?? ''}, switched on` : wordsFor(cells[at.slot], at.i !== undefined || desk.opened === at.slot) : ''}</span><Strip studio={studio} id={id} onLook={onLook} /></div>
      {ground ? null : folded
        ? <button type="button" tabIndex={-1} data-ui-skip className="g-bar-fold" title="A second row for what you want at hand. Nothing lies in it yet" aria-label="Fill your own row" onClick={() => desk.change()}><i /></button>
        : <div className="g-belt" role="group" aria-label={`Groups of ${name}`}>{row(PLACES)}</div>}
      {!book && <div className="g-belt" data-fixed role="group" aria-label={ground ? `What ${name} can do on the ground` : `Skills of ${name}${waits ? ', not their turn' : ''}`}>{ground ? row(0).slice(0, GROUND_ROLES.length) : row(0)}</div>}
    </div>
  )
}
const mouse = { x: 0, y: 0 }
if (typeof addEventListener !== 'undefined') for (const event of ['pointermove', 'pointerdown', 'pointerup']) addEventListener(event, (e) => { ({ clientX: mouse.x, clientY: mouse.y } = e as PointerEvent) }, true)
/** What is in the hand: beside the place it would go to, or at the mouse. */
export function Hand({ studio }: { studio: Studio }) {
  const ref = useRef<HTMLDivElement>(null)
  const desk = studio.desk!
  const { carried } = desk
  const { active } = studio.pad
  useEffect(() => {
    if (!carried) return
    const to = (x: number, y: number) => { if (ref.current) ref.current.style.transform = `translate(${toUi(x)}px, ${toUi(y)}px)` }
    if (active) {
      const box = document.querySelector('.g-slot[data-lit]')?.getBoundingClientRect()
      if (box) to(box.left + box.width * 0.45, box.top - box.height * 0.45)
      return
    }
    const follow = () => to(mouse.x + 10, mouse.y + 6)
    follow()
    addEventListener('pointermove', follow)
    return () => removeEventListener('pointermove', follow)
  })
  if (!carried) return null
  const all = everything(carried.what)
  const first = front(carried.what)!
  const known = studio.commander!.kitOf(desk.selected!).find((a) => a.key === keyOf(first))
  const symbol = symbolOf(known ?? ({ shortcut: first, weapon: null, on: null } as Ability), studio.session!.snapshot.state, content)
  return <div ref={ref} className="g-hand" aria-hidden><Sign of={symbol} />{isGroup(carried.what) && <b>{all.length}</b>}</div>
}
