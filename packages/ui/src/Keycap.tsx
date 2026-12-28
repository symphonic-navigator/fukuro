/** @jsxImportSource react */
// The buttons of a controller as pictures, and the line that says what they do.
import type { Control, Hint } from './deeds.ts'

export type PadType = 'xbox' | 'ps'
export const NAMES: Record<PadType, Partial<Record<Control, string>>> = {
  xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', back: 'View', start: 'Menu', ls: 'L●', rs: 'R●', 'left-stick': 'L', 'right-stick': 'R', dpad: '✚', up: '✚↑', down: '✚↓', left: '✚←', right: '✚→' },
  ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', back: 'Create', start: 'Options', ls: 'L3', rs: 'R3', 'left-stick': 'L', 'right-stick': 'R', dpad: '✚', up: '✚↑', down: '✚↓', left: '✚←', right: '✚→' },
}
export const COLORS: Record<PadType, Partial<Record<Control, string>>> = {
  xbox: { a: '#7bd66f', b: '#ff8a75', x: '#7fb6ff', y: '#ffd35c' }, ps: { a: '#8fb4ff', b: '#ff8f8f', x: '#f0a0d8', y: '#74dcc0' },
}
export const Keycap = ({ name, type }: { name: Control; type: PadType }) => <kbd className="ui-keycap" style={{ color: COLORS[type][name] }}>{NAMES[type][name] ?? name}</kbd>

export function HintLine({ hints, type, holding, words }: { hints: Hint[]; type: PadType; holding?: Control | null; words?: { text: string; bad: boolean } | null }) {
  return (
    <div className="ui-hints" aria-label="Controller">
      {words?.text && <span className="ui-hints-words" data-bad={words.bad || undefined}>{words.text}</span>}
      {hints.map((h) => <span key={h.controls.join() + h.words}>{h.controls.map((c) => <Keycap key={c} name={c} type={type} />)}<span data-holding={(h.hold && holding && h.controls.includes(holding)) || undefined}>{h.hold ? `Hold: ${h.words}` : h.words}</span></span>)}
    </div>
  )
}
