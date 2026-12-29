// The action bar: twelve places, each with a skill or a group. An open group stands above its place. In the book the same bar is changed.
// What lies where and what a press does: game/desk.ts and docs/cookbook/change-the-action-bar.md.
import { COLUMN, front, isGroup, keyOf, everything, type Ability, type BarPlace, type What } from '@fukuro/crpg'
import { Frame, Glyph, toUi } from '@fukuro/ui'
import { useEffect, useRef, type CSSProperties } from 'react'
import { carrierOf, landOn, nameOfPlace } from '../game/carry.ts'
import { flips, type Cell } from '../game/desk.ts'
import { symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'

const german = typeof navigator !== 'undefined' && navigator.language.startsWith('de')
/** How long the mouse or a finger rests on a stance until it is locked. */
const LOCK = 350
/** What is printed on the twelve keys above the letters. */
const KEYS = [...'1234567890', ...(german ? 'ß´' : '-=')]

interface PlaceProps { studio: Studio; place: BarPlace; ability: Ability | null; /** With more than one: a group, and this one lies in front. */ group?: Ability[] | undefined; what: What | null; mine: boolean; onLook?: ((at: BarPlace | null) => void) | undefined }
function Slot({ studio, place, ability, group, what, mine, onLook }: PlaceProps) {
  const desk = studio.desk!
  const { carried, light, page } = desk
  const { active, keys } = studio.pad
  const book = page === 'skills'
  const symbol = ability && symbolOf(ability, studio.session!.snapshot.state, content)
  const lit = light !== null && light.slot === place.slot && light.i === place.i
  const own = carried?.from?.slot === place.slot
  const moving = own && carried!.from!.i === place.i
  const aimed = mine && (group ?? (ability ? [ability] : [])).some((it) => desk.isAimed(it))
  const now = ability?.on == null ? '' : ability.locked ? ', on until switched off' : ability.on ? ', on for this round' : ', off'
  const name = !ability ? `Empty place ${place.slot + 1}` : group ? `Group of ${group.length}, ${ability.name} in front` : ability.name + now
  const held = useRef<ReturnType<typeof setTimeout> | null | 'locked'>(null)
  const stop = () => { if (typeof held.current !== 'string' && held.current !== null) clearTimeout(held.current); if (held.current !== 'locked') held.current = null }
  /** Something to switch on and off. Of a group whatever is on, so that nobody forgets it in there. */
  const stance = group?.find((it) => it.on) ?? (ability !== null && ability.on !== null ? ability : null)
  const press = () => {
    // It was held until it was locked: letting go is no press.
    if (held.current === 'locked') return void (held.current = null)
    if (carried) return desk.layDown(place)
    if (group && desk.opened === place.slot) return void desk.closeGroup()
    if (!book) return desk.press(place)
    if (group) desk.openGroup(place.slot)
    else desk.layDown(place)
  }
  const other = () => {
    if (held.current === 'locked') return
    if (book) desk.together(place)
    else if (group) desk.use({ slot: place.slot, i: group.indexOf(ability!) })
    else if (ability) desk.openAt(ability)
  }
  return (
    <span className="g-place" data-place={nameOfPlace(place)} onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook?.(place) }} onPointerLeave={() => onLook?.(null)}>
      <button type="button" className="g-slot" data-lit={lit ? (carried ? 'hand' : '') : undefined} data-group={group ? '' : undefined} data-on={aimed || undefined} data-off={ability?.problem && !book ? '' : undefined} data-active={stance?.on === true || undefined} data-moving={moving || undefined} data-wanting={carried !== null || undefined}
        aria-label={`${name}${ability?.problem && !book ? `, ${ability.problem}` : ''}`} aria-expanded={group ? desk.opened === place.slot : undefined} tabIndex={-1} onClick={press} onContextMenu={(e) => { e.preventDefault(); other() }} onDragStart={(e) => e.preventDefault()}
        onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onPointerDown={(e) => { stop(); held.current = null; if (!book && !group && e.button === 0 && desk.canLock(ability)) held.current = setTimeout(() => { held.current = desk.lock(place) ? 'locked' : null }, LOCK); if (what && book && !carried) carrierOf(desk).press(e, what, place, landOn(desk)) }}>
        {group && <i className="g-stack" aria-hidden><i /><i /></i>}
        <Frame kind="slot" as="span">{symbol && <Glyph name={symbol.glyph} color={symbol.color} size="62%" />}</Frame>
        {stance && <i className="g-switch" data-now={stance.locked ? 'locked' : stance.on ? 'on' : 'off'} aria-hidden>{stance.locked ? <Glyph name="lock" size="78%" /> : <i />}</i>}
        {place.i === undefined && !book && (!active || keys) && <small>{KEYS[place.slot]}</small>}
        {ability !== null && ability.left !== null && <em>{ability.left}</em>}
      </button>
      {carried && ability && !own && !active && place.i === undefined && <button type="button" tabIndex={-1} data-join data-ui-skip className="g-join" title="Put together" aria-label={`Put together with ${ability.name}`} onClick={() => desk.together(place)}>+</button>}
    </span>
  )
}
/** An open group: four places above each other, then the next column. */
function Fan({ slot, cell, ...props }: { studio: Studio; slot: number; cell: Cell; mine: boolean; onLook?: PlaceProps['onLook'] }) {
  const count = props.studio.desk!.placesIn(slot)
  const columns = Math.ceil(count / COLUMN)
  const flip = flips(slot)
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
/** The twelve places of a hero. `mine`: they can act now. */
export function Belt({ studio, id, mine, onLook }: { studio: Studio; id: string; mine: boolean; onLook?: PlaceProps['onLook'] }) {
  const desk = studio.desk!
  const bar = desk.bar(id)
  return (
    <div className="g-belt" data-awake={desk.light !== null || undefined} role="group" aria-label={`Skills of ${studio.session!.snapshot.shown.creatures[id]?.name}`}>
      {desk.cells(id).map((cell, slot) => {
        const open = desk.opened === slot && cell?.group
        return (
          <div key={slot} className="g-cell" data-open={open || undefined}>
            <Slot studio={studio} place={{ slot }} ability={cell?.front ?? null} group={cell?.group ? cell.all : undefined} what={bar[slot] ?? null} mine={mine} onLook={onLook} />
            {open && <Fan studio={studio} slot={slot} cell={cell} mine={mine} onLook={onLook} />}
          </div>
        )
      })}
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
  const { glyph, color } = symbolOf(known ?? ({ shortcut: first, weapon: null, on: null } as Ability), studio.session!.snapshot.state, content)
  return <div ref={ref} className="g-hand" aria-hidden><Glyph name={glyph} color={color} />{isGroup(carried.what) && <b>{all.length}</b>}</div>
}
