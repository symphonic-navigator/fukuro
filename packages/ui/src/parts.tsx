/** @jsxImportSource react */
// The parts of the interface. They know looks and behaviour, never what a spell or a hero is.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { Glyph, sized } from './Glyph.tsx'
import { Sign } from './Sign.tsx'
import type { GlyphName } from './glyphs.ts'
import { toUi } from './scale.ts'
import { Told } from './terms.tsx'
import { Portrait, type Face, type Picture } from './Portrait.tsx'

/** What something costs, as a small mark: the shape says it without any words. */
/** Green, yellow, red: how much is left, from 0 to 1. */
export const healthColor = (share: number): string => (share > 0.5 ? '#58c9b4' : share > 0.25 ? '#f0c35a' : '#ef6a55')
export type Mark = 'standard' | 'move' | 'swift' | 'whole' | 'free'
export const CostMark = ({ cost, spent = false }: { cost: Mark; spent?: boolean }) => <i className="ui-cost" data-cost={cost} data-spent={spent || undefined} aria-hidden />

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

/** Facts about one thing: what it is, what it costs, what it does, and why not now. */
export function Facts({ glyph, color, rank, art, name, line, cost, text, facts = [], problem, children }: { glyph?: GlyphName; color?: string; rank?: number | null; art?: string | null; name: string; line?: string; cost?: Mark; text?: string; facts?: [string, ReactNode][]; problem?: string | null; children?: ReactNode }) {
  return (
    <div className="ui-facts" style={{ '--ui-tint': color } as CSSProperties}>
      <div className="ui-facts-head">{glyph && <Sign of={{ glyph, color: 'currentColor', rank, art }} size={38} />}<div><h3>{name}</h3>{line && <p>{cost && cost !== 'free' && <CostMark cost={cost} />} {line}</p>}</div></div>
      {text && <p><Told>{text}</Told></p>}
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
