/** @jsxImportSource react */
// Boards and rope around something, and the parts that are made of them. The pictures come from the look that is on (skins.ts), the light from the lamp.
import { useEffect, useRef, type ComponentProps, type CSSProperties, type HTMLAttributes, type PointerEvent, type ReactElement, type ReactNode, type RefObject } from 'react'
import { Glyph } from '../Glyph.tsx'
import type { GlyphName } from '../glyphs.ts'
import type { Control, Hint } from '../deeds.ts'
import { keyWords, useKeySwaps } from '../keymap.ts'
import { COLORS, NAMES, type PadType } from '../Keycap.tsx'
import { join, stir, type Own } from './lamp.ts'
import { useHand, usePadType, useSkin } from './scenery.ts'
import type { FrameKind } from './skins.ts'
import { wheelPieces } from './wheel.ts'

export interface FrameProps extends HTMLAttributes<HTMLDivElement> {
  kind: FrameKind
  /** What the one inside leans to, from -1 to 1. Then the frame shows their side and not the one that lies at this place of the screen. */
  lean?: number | undefined
  /** So many places the wheel has. Its picture is drawn with eight. */
  places?: number | undefined
  as?: 'div' | 'span'
  ref?: RefObject<HTMLDivElement | null> | undefined
}
/** Something to look at stands inside of it, or nothing at all, as in a plank. */
export function Frame({ kind, lean = 0, places = 8, as: Tag = 'div', className = '', children, ref: given, ...rest }: FrameProps) {
  const { sides } = useSkin()
  const mine = useRef<HTMLDivElement>(null)
  const ref = given ?? mine
  const own: Own = lean > 0 ? 0 : lean < 0 ? 1 : null
  useEffect(() => join(ref.current!, own), [own, sides])
  const cloth = kind === 'big' || kind === 'small'
  const pieces = kind === 'wheel' ? wheelPieces(places) : null
  return (
    <Tag ref={ref as never} className={`ui-frame ui-frame-${kind} ${className}`} {...rest}>
      <span className="ui-skin" aria-hidden>
        {sides.map((side, i) => <span key={side} className="ui-side" data-side={side} data-half={sides.length > 1 ? i : undefined}>{cloth && <i className="cloth" />}{pieces ? pieces.map((it, n) => <i key={n} className="art dim piece" style={{ '--from': `${it.middle - it.width / 2}deg`, '--wide': `${it.width}deg`, transform: `rotate(${it.turn}deg)` } as CSSProperties} />) : <><i className="art dim" /><i className="art lit" /></>}</span>)}
        {cloth && sides.length > 1 && <i className="ui-seam" />}
      </span>
      {children}
    </Tag>
  )
}
const signOf = (cap: Control | ReactElement | null | undefined) => (typeof cap === 'string' ? <Cap name={cap} /> : cap)
type ButtonProps = Omit<ComponentProps<'button'>, 'type'>
/** A plank tied at both ends: the one thing to press here. With `data-ui-key` it shows its button by itself. `cap`: another button, or a sign of your own, for a plank that is pressed in some other way. Null: none. */
export const Plank = ({ children, glyph, on, cap, className = '', ...rest }: ButtonProps & { glyph?: GlyphName | undefined; on?: boolean | undefined; cap?: Control | ReactElement | null | undefined; 'data-ui-key'?: Control | undefined }) => (
  <button type="button" className={`ui-plank ${className}`} data-on={on || undefined} {...rest}><Frame kind="plank" as="span" /><span className="ui-plank-label">{signOf(cap === undefined ? rest['data-ui-key'] : cap)}{glyph && <Glyph name={glyph} size="1.35em" />}{children}</span></button>
)
/** A line of a list. No box around it: the lamp shows where you are. */
export const Row = ({ on, className = '', ...rest }: ButtonProps & { on?: boolean | undefined }) => <button type="button" className={`ui-row ${className}`} data-on={on || undefined} {...rest} />
/** A row with a value that goes on to the left and to the right. A press goes on as well. */
export function Choice({ name, value, note, turn, still = false, children, className = '', ...rest }: Omit<ComponentProps<'div'>, 'onClick'> & { name: string; value?: ReactNode; note?: ReactNode; turn: (by: 1 | -1) => void; /** A press changes nothing: only left and right do, and whatever is in it. */ still?: boolean }) {
  const arrow = (by: 1 | -1) => <span className="ui-arrow" aria-hidden onClick={(event) => { event.stopPropagation(); turn(by) }}>{by < 0 ? '‹' : '›'}</span>
  return (
    <div role="spinbutton" aria-label={name} tabIndex={0} data-ui-turn data-deed="" className={`ui-row ui-choice ${className}`} {...rest} onClick={still ? undefined : () => turn(1)} ref={(it) => {
      if (!it) return
      const hear = (event: Event) => turn((event as CustomEvent<1 | -1>).detail)
      it.addEventListener('ui-turn', hear)
      return () => it.removeEventListener('ui-turn', hear)
    }}>
      <span className="ui-choice-name">{name}</span>
      <span className="ui-choice-value">{arrow(-1)}<span className="ui-choice-shown">{children ?? value}</span>{arrow(1)}</span>
      {note && <span className="ui-choice-note">{note}</span>}
    </div>
  )
}
/** A row with a slider: somebody drags it, or changes it with left and right. A small mark shows where it was at first. */
export function Slide({ name, value, least, most, step, usual, shown, onChange, className = '', ...rest }: Omit<ComponentProps<'div'>, 'onChange'> & { name: string; value: number; least: number; most: number; step: number; usual?: number; /** The value in words. */ shown: string; onChange: (value: number) => void }) {
  const share = (at: number) => `${((at - least) / (most - least)) * 100}%`
  const put = (to: number) => { const next = Math.min(most, Math.max(least, Math.round(to / step) * step)); if (Math.abs(next - value) > step / 10) onChange(next) }
  /** Many moves can come between two pictures. Only the last one counts. */
  const wait = useRef<{ x: number; frame: number } | null>(null)
  const drag = (event: PointerEvent<HTMLElement>) => {
    const track = event.currentTarget
    if (wait.current) { wait.current.x = event.clientX; return }
    wait.current = { x: event.clientX, frame: requestAnimationFrame(() => {
      const { left, width } = track.getBoundingClientRect()
      const x = wait.current!.x
      wait.current = null
      put(least + Math.min(1, Math.max(0, (x - left) / width)) * (most - least))
    }) }
  }
  useEffect(() => () => { if (wait.current) cancelAnimationFrame(wait.current.frame) }, [])
  return (
    <div role="slider" aria-label={name} aria-valuemin={least} aria-valuemax={most} aria-valuenow={value} aria-valuetext={shown} tabIndex={0} data-ui-turn data-deed="" className={`ui-row ui-choice ui-slide ${className}`} {...rest} ref={(it) => {
      if (!it) return
      const hear = (event: Event) => put(value + (event as CustomEvent<1 | -1>).detail * step)
      it.addEventListener('ui-turn', hear)
      return () => it.removeEventListener('ui-turn', hear)
    }}>
      <span className="ui-choice-name">{name}</span>
      <span className="ui-choice-value">
        <span className="ui-slide-track" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); drag(event) }} onPointerMove={(event) => { if (event.buttons) drag(event) }}>
          {usual !== undefined && <i className="usual" style={{ left: share(usual) }} />}<i className="here" style={{ left: share(value) }} />
        </span>
        <span className="ui-slide-shown">{shown}</span>
      </span>
    </div>
  )
}
export const Bar = ({ value, kind = 'health', color }: { value: number; kind?: 'health' | 'growth'; color?: string | undefined }) => <span className="ui-bar" data-kind={kind}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></span>
/** A fishing float: what the player follows. */
export const Float = ({ on = true }: { on?: boolean }) => <svg className="ui-float" viewBox="0 0 24 24" data-on={on || undefined} aria-hidden><circle cx="12" cy="12" r="8.5" /><path d="M4.6 8.2A8.5 8.5 0 0 1 19.4 8.2L16.8 9.8H7.2Z M4.6 15.8A8.5 8.5 0 0 0 19.4 15.8L16.8 14.2H7.2Z" /></svg>
/** A needle that points somewhere, in radians. 0 is up on the screen. */
export const Needle = ({ angle }: { angle: number }) => <svg className="ui-needle" viewBox="-12 -12 24 24" style={{ transform: `rotate(${angle}rad)` }} aria-hidden><path className="to" d="M0-11 4 1 0-1.4-4 1Z" /><path className="from" d="M0 10 2.6 1 0-.6-2.6 1Z" /></svg>
export const Rule = () => <Frame kind="rule" className="ui-line" />
export const Heading = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => <header className="ui-heading"><h2>{children}</h2>{sub && <p>{sub}</p>}</header>

/** The keys of a keyboard that do what a button of a controller does. */
export const KEY_NAMES: Partial<Record<Control, string>> = { a: 'Enter', b: 'Esc', x: 'X', y: 'Y', lb: 'Q', rb: 'E', lt: '⇧Tab', rt: 'Tab', rs: 'C', back: 'M', 'left-stick': '← ↑ ↓ →', dpad: '← ↑ ↓ →', up: 'PgUp', down: 'PgDn', left: ',', right: '.' }
/** A key of the keyboard, as it is called there now. "Q, E" and the like are fine too. */
export const Key = ({ children }: { children: string }) => <kbd className="ui-key">{keyWords(children, useKeySwaps())}</kbd>
/** A button of whatever the player holds right now. `always`: of the controller, whatever they hold. */
export function Cap({ name, type: given, held = false, always = false }: { name: Control; /** Whose signs. Without it those of the controller that is used. */ type?: PadType | undefined; held?: boolean; always?: boolean }) {
  const hand = useHand()
  const used = usePadType()
  const type = given ?? used
  if (hand !== 'pad' && !always) {
    const key = held && name === 'rt' ? 'R' : held && name === 'x' ? 'C' : KEY_NAMES[name]
    return key ? <Key>{key}</Key> : null
  }
  return <kbd className="ui-cap" data-wide={(NAMES[type][name] ?? name).length > 1 || undefined} style={{ color: COLORS[type][name] }}>{NAMES[type][name] ?? name}</kbd>
}
const ARROWS: Partial<Record<Control, string>> = { up: '↑', down: '↓', left: '←', right: '→' }
/** What the buttons do here. Whoever has a mouse can click it. */
export function Hints({ hints, type, holding, words, onPress }: { hints: Hint[]; type: PadType; holding?: Control | null | undefined; words?: { text: string; bad: boolean } | null | undefined; onPress?: ((control: Control, hold: boolean) => void) | undefined }) {
  const hand = useHand()
  // Two or more directions of the cross stand together behind one sign: it saves the room of the others.
  const ways = hand === 'pad' ? hints.filter((h) => h.controls.length === 1 && h.controls[0]! in ARROWS) : []
  return (
    <div className="ui-caps" aria-label="What the buttons do" data-ui-skip>
      {words?.text && <span className="ui-caps-words" data-bad={words.bad || undefined}>{words.text}</span>}
      {hints.map((h) => {
        const stick = h.controls.length > 1 || /stick|dpad/.test(h.controls[0]!)
        // Nothing to press and no key that does it, or a deed that has a button of its own on the screen: then it says nothing.
        if (hand !== 'pad' && (stick || h.controls[0] === 'start') && !h.controls.some((c) => KEY_NAMES[c])) return null
        const way = ways.length > 1 ? ways.indexOf(h) : -1
        return (
          <button type="button" tabIndex={-1} data-way={way < 0 ? undefined : way === 0 ? 'first' : 'next'} data-stick={stick || undefined} data-hold={h.hold || undefined} data-control={h.controls[0]} key={h.controls.join() + h.words} disabled={stick || !onPress} onMouseDown={(event) => event.preventDefault()} onClick={() => onPress?.(h.controls[0]!, h.hold)}>
            {hand !== 'pad' && h.keys ? <Key>{h.keys}</Key> : way >= 0 ? <>{way === 0 && <Cap name="dpad" type={type} />}<b aria-label={h.controls[0]}>{ARROWS[h.controls[0]!]}</b></> : h.controls.map((c) => <Cap key={c} name={c} type={type} held={h.hold} />)}<span data-holding={(h.hold && holding && h.controls.includes(holding)) || undefined}>{h.hold && (hand === 'pad' || !h.keys) ? `Hold: ${h.words}` : h.words}</span>
          </button>
        )
      })}
    </div>
  )
}

export interface Spoke { id: string; name: string; /** Something else than a glyph, such as a face. */ picture?: ReactNode; glyph?: GlyphName | undefined; color?: string | undefined; note?: string | undefined; problem?: string | null | undefined }
/** Places in a circle that never change, best eight of them: hold, flick, let go. Empty ones stay where they are. */
export function SpokeWheel({ spokes, picked, title, empty = '', onPick, onHover, onMiddle, onTake, start, deed, className = '', children }: { spokes: readonly (Spoke | null)[]; picked: number | null; title: string; empty?: ReactNode; onPick: (index: number) => void; onHover?: ((index: number | null) => void) | undefined; /** The middle is no choice: pointing there takes nothing, and a press there leaves. */ onMiddle?: (() => void) | undefined; /** Things can be dragged out of the places, and into them. */ onTake?: (event: PointerEvent, index: number) => void; start?: number | undefined; /** What a press does, for the line of hints. */ deed?: string | undefined; className?: string; children?: ReactNode }) {
  useEffect(() => stir(), [picked])
  const here = picked === null ? null : spokes[picked]
  const share = 360 / spokes.length
  return (
    <Frame kind="wheel" places={spokes.length} className={`ui-spokes ${className}`} role="menu" aria-label={title} style={{ '--share': `${share}deg` } as CSSProperties}>
      {picked !== null && <i className="ui-slice" style={{ transform: `rotate(${picked * share}deg)` }} />}
      {spokes.map((it, i) => (
        <button key={i} type="button" role="menuitem" className="ui-spoke" data-slot={onTake ? i : undefined} data-deed={deed === undefined ? undefined : it || deed !== 'Take' ? deed : ''} onPointerDown={onTake && ((event) => onTake(event, i))} data-on={i === picked || undefined} data-off={it?.problem ? '' : undefined} data-ui-start={i === start ? '' : undefined} style={{ '--a': `${i * share}deg` } as CSSProperties} onPointerEnter={(event) => { if (event.pointerType !== 'touch') onHover?.(i) }} onClick={() => onPick(i)} aria-label={it ? it.name : `Empty place ${i + 1}`}>
          {it && <>{it.picture ?? null}{it.glyph && <Glyph name={it.glyph} size="2.3em" color={it.color} />}<span>{it.name}</span></>}
        </button>
      ))}
      <div className="ui-hub" data-open={onMiddle ? '' : undefined} onPointerEnter={onMiddle && ((event) => { if (event.pointerType !== 'touch') onHover?.(null) })} onClick={onMiddle}>{children ?? (here ? <><b>{here.name}</b>{(here.problem ?? here.note) && <span data-bad={here.problem ? '' : undefined}>{here.problem ?? here.note}</span>}</> : <span>{empty}</span>)}</div>
    </Frame>
  )
}
