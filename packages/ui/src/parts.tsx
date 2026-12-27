// The parts of the interface. They know looks and behaviour, never what a spell or a hero is.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Glyph, sized } from './Glyph.tsx'
import type { GlyphName } from './glyphs.ts'
import { toUi } from './scale.ts'
import { Portrait, type Face, type Picture } from './Portrait.tsx'

/** What something costs, as a small mark: the shape says it without any words. */
export type Mark = 'standard' | 'move' | 'swift' | 'whole' | 'free'
export const CostMark = ({ cost, spent = false }: { cost: Mark; spent?: boolean }) => <i className="ui-cost" data-cost={cost} data-spent={spent || undefined} aria-hidden />

export interface SlotProps {
  glyph?: GlyphName | undefined
  color?: string | undefined
  name?: string | undefined
  /** Small, in the corner: a key, or the button of a controller. */
  label?: ReactNode
  count?: number | string | null | undefined
  cost?: Mark | undefined
  /** Why it can't be used. It can still be pointed at. */
  problem?: string | null | undefined
  /** Aimed right now. */
  armed?: boolean
  /** A stance that is on. */
  on?: boolean
  index?: number
  /** Something is being carried and could land here. */
  wanting?: boolean
  size?: number
  onPress?: () => void
  onTake?: (event: React.PointerEvent) => void
  /** Pointed at, with where it is. */
  onLook?: (place: DOMRect | null) => void
  /** The other mouse button. */
  onMore?: () => void
  /** For whoever walks here with a controller: what this slot is about. */
  about?: string | undefined
}
export function Slot({ glyph, color, name, label, count, cost, problem, armed, on, index, wanting, size, onPress, onTake, onLook, onMore, about }: SlotProps) {
  const empty = glyph === undefined
  // Inside of something else that can be pressed it is only a picture.
  const Tag = onPress || onTake || index !== undefined ? 'button' : 'span'
  return (
    <Tag
      {...(Tag === 'button' ? { type: 'button' as const } : {})} className="ui-slot" data-slot={index} data-empty={empty || undefined} data-off={problem ? '' : undefined} data-armed={armed || undefined} data-on={on || undefined} data-wanting={wanting || undefined}
      style={{ '--ui-tint': color, ...(size ? { '--ui-slot': sized(size) } : {}) } as CSSProperties}
      aria-label={empty ? `Empty slot ${(index ?? 0) + 1}` : [name, count != null ? `${count} left` : '', problem].filter(Boolean).join(', ')} aria-disabled={Boolean(problem) || undefined} aria-pressed={armed || on || undefined}
      onClick={onPress} onPointerDown={onTake} data-about={about} onPointerEnter={(e) => { if (e.pointerType !== 'touch') onLook?.(e.currentTarget.getBoundingClientRect()) }} onPointerLeave={() => onLook?.(null)} onContextMenu={(e) => { e.preventDefault(); onMore?.() }}
    >
      {glyph && <Glyph name={glyph} size="68%" />}
      {label !== undefined && <span className="ui-slot-key">{label}</span>}
      {count != null && <span className="ui-slot-count">{count}</span>}
      {cost && cost !== 'free' && <CostMark cost={cost} />}
    </Tag>
  )
}

export const Meter = ({ value, color, label }: { value: number; color?: string; label?: string }) => (
  <span className="ui-meter" role={label ? 'meter' : undefined} aria-label={label} aria-valuenow={label ? Math.round(value * 100) : undefined}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></span>
)

export interface CardProps {
  id: string
  name: string
  face: Face
  picture?: Picture | undefined
  health: number
  hp: string
  color?: string
  back?: string
  /** What is left of the turn; nothing for those who are not acting. */
  left?: { cost: Mark; spent: boolean }[] | undefined
  effects?: { name: string; glyph: GlyphName; color?: string }[]
  selected?: boolean
  acting?: boolean
  /** Could take over right now. */
  ready?: boolean
  down?: boolean
  /** Something waits for this one, such as a level: a symbol, and what it is. */
  waiting?: { glyph: GlyphName; name: string } | undefined
  note?: string
  onPress?: () => void
  onOpen?: () => void
}
/** A member of the party at the bottom of the screen. */
export function PartyCard({ id, name, face, picture, health, hp, color, back, left, effects = [], selected, acting, ready, down, waiting, note, onPress, onOpen }: CardProps) {
  return (
    <button type="button" className="ui-card" data-person={id} data-selected={selected || undefined} data-acting={acting || undefined} data-ready={ready || undefined} data-down={down || undefined} onClick={onPress} onDoubleClick={onOpen} title={note} aria-pressed={selected ?? false} aria-label={`${name}, ${hp}${acting ? ', acting' : ready ? ', can act now' : ''}`}>
      <Portrait face={face} picture={picture} name="" {...(back ? { back } : {})} />
      {effects.length > 0 && <span className="ui-card-effects">{effects.slice(0, 4).map((e, i) => <Glyph key={i} name={e.glyph} color={e.color} title={e.name} size={15} />)}</span>}
      {waiting && <span className="ui-card-waiting"><Glyph name={waiting.glyph} title={waiting.name} size={17} /></span>}
      {left && <span className="ui-card-left">{left.map((l, i) => <CostMark key={i} cost={l.cost} spent={l.spent} />)}</span>}
      <span className="ui-card-foot"><b>{name}</b><small>{hp}</small><Meter value={health} {...(color ? { color } : {})} /></span>
    </button>
  )
}

export interface WheelItem { id: string; name: string; glyph?: GlyphName; face?: Face; picture?: Picture | undefined; note?: string; problem?: string | null }
/** A choice in a circle, for a held trigger. Also works with the mouse. */
export function Wheel({ items, picked, title, onPick, onHover }: { items: WheelItem[]; picked: number | null; title: string; onPick: (index: number) => void; onHover?: (index: number | null) => void }) {
  const chosen = picked === null ? undefined : items[picked]
  return (
    <div className="ui-wheel" role="menu" aria-label={title}>
      {items.map((item, i) => {
        const angle = (i / items.length) * 2 * Math.PI
        return (
          <button key={item.id} type="button" role="menuitem" data-picked={i === picked || undefined} data-off={item.problem ? '' : undefined} style={{ left: `${50 + Math.sin(angle) * 38}%`, top: `${50 - Math.cos(angle) * 38}%` }} onClick={() => onPick(i)} onPointerEnter={() => onHover?.(i)} aria-label={item.name}>
            {item.face ? <Portrait face={item.face} picture={item.picture} name="" /> : item.glyph && <Glyph name={item.glyph} size={34} />}
          </button>
        )
      })}
      <p><b>{chosen?.name ?? title}</b>{(chosen?.problem ?? chosen?.note) && <span data-bad={chosen?.problem ? '' : undefined}>{chosen?.problem ?? chosen?.note}</span>}</p>
    </div>
  )
}

export interface Page { id: string; name: string; glyph: GlyphName }
/** A window with pages, and with the people it can be about. */
export function Pages({ title, pages, page, onPage, people, person, onPerson, onClose, children, foot, keys }: {
  title: string; pages: Page[]; page: string; onPage: (id: string) => void; people: { id: string; name: string; face: Face; picture?: Picture | undefined }[]; person: string; onPerson: (id: string) => void
  onClose: () => void; children: ReactNode; foot?: ReactNode; keys?: { pages: [ReactNode, ReactNode]; people: [ReactNode, ReactNode] } | undefined
}) {
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { body.current!.scrollTop = 0 }, [page, person])
  return (
    <section className="ui-window" role="dialog" aria-label={title} data-ui-window>
      <header>
        <div className="ui-people" role="group" aria-label="Whose page">
          {keys?.people[0]}
          {people.map((p) => <button key={p.id} type="button" aria-pressed={p.id === person} aria-label={p.name} title={p.name} onClick={() => onPerson(p.id)}><Portrait face={p.face} picture={p.picture} name="" /></button>)}
          {keys?.people[1]}
        </div>
        <h2>{title}</h2>
        <nav role="tablist">{keys?.pages[0]}{pages.map((p) => <button key={p.id} type="button" role="tab" aria-selected={p.id === page} onClick={() => onPage(p.id)}><Glyph name={p.glyph} size={20} /><span>{p.name}</span></button>)}{keys?.pages[1]}</nav>
        <button type="button" className="ui-close" onClick={onClose} aria-label="Close">×</button>
      </header>
      <div className="ui-window-body" ref={body}>{children}</div>
      {foot && <footer>{foot}</footer>}
    </section>
  )
}

/** Facts about one thing: what it is, what it costs, what it does, and why not now. */
export function Facts({ glyph, color, name, line, cost, text, facts = [], problem, children }: { glyph?: GlyphName; color?: string; name: string; line?: string; cost?: Mark; text?: string; facts?: [string, ReactNode][]; problem?: string | null; children?: ReactNode }) {
  return (
    <div className="ui-facts" style={{ '--ui-tint': color } as CSSProperties}>
      <div className="ui-facts-head">{glyph && <Glyph name={glyph} size={38} />}<div><h3>{name}</h3>{line && <p>{cost && cost !== 'free' && <CostMark cost={cost} />} {line}</p>}</div></div>
      {text && <p>{text}</p>}
      {facts.length > 0 && <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {problem && <p className="ui-problem">Not now: {problem}</p>}
      {children}
    </div>
  )
}

/** What is being carried, at the pointer. */
export function Ghost({ glyph, color }: { glyph: GlyphName; color?: string | undefined }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const move = (e: PointerEvent) => { if (ref.current) { ref.current.style.transform = `translate(${toUi(e.clientX) - 24}px, ${toUi(e.clientY) - 24}px)`; ref.current.style.opacity = '1' } }
    addEventListener('pointermove', move)
    return () => removeEventListener('pointermove', move)
  }, [])
  return <div ref={ref} className="ui-ghost" style={{ '--ui-tint': color } as CSSProperties}><Glyph name={glyph} size={34} /></div>
}
