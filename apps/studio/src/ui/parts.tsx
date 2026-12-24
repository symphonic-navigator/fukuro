// Small pieces every panel uses.
import type { CountedPart } from '@fukuro/rules'
import { useEffect, useRef, type ReactNode } from 'react'

export const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`)
/** The parts of a number. What doesn't count, because something better of its kind is there, is struck out. */
export function Parts({ parts }: { parts: CountedPart[] }) {
  return (
    <ul className="grid gap-px text-[15px]">
      {parts.map((part, i) => (
        <li key={i} className={`flex justify-between gap-3 ${part.counts ? '' : 'text-dim line-through opacity-70'}`}>
          <span className="min-w-0">{part.label}{part.type !== 'untyped' && <span className="text-dim"> ({part.type})</span>}</span><b className="tabular-nums">{signed(part.value)}</b>
        </li>
      ))}
    </ul>
  )
}
/** A number that opens into its parts. */
export function Sum({ name, total, parts, plain = false }: { name: string; total: number | string; parts: CountedPart[]; plain?: boolean }) {
  return (
    <details className="rounded bg-ground/60 px-2 py-1 open:col-span-full">
      <summary className="flex items-baseline justify-between gap-2"><span className="text-dim">{name}</span><b className="tabular-nums">{typeof total === 'number' && !plain ? signed(total) : total}</b></summary>
      <div className="border-t border-line pt-1"><Parts parts={parts} /></div>
    </details>
  )
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2"><span className="text-dim">{label}</span>{children}</label>
}
export function Section({ title, children, open = true }: { title: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-t border-line py-2 first:border-0">
      <summary className="flex items-center justify-between py-1 text-[17px] font-bold">{title}<span className="text-dim transition-transform group-open:rotate-90">›</span></summary>
      <div className="grid gap-1.5 pt-1">{children}</div>
    </details>
  )
}
export interface Choice { value: string; label: string; title?: string }
export function Pick({ value, options, onPick, empty, label }: { value: string; options: Choice[]; onPick: (value: string) => void; empty?: string; label?: string }) {
  const known = options.some((o) => o.value === value)
  return (
    <select className="field" value={value} aria-label={label} onChange={(e) => onPick(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {!known && value !== '' && <option value={value}>{value}</option>}
      {options.map((o) => <option key={o.value} value={o.value} title={o.title}>{o.label}</option>)}
    </select>
  )
}
export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} className={`panel max-h-[88dvh] w-[calc(100vw-24px)] overflow-auto p-0 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
      <div className="p-5">
        <div className="mb-3 flex items-center justify-between gap-4"><h2 className="title text-3xl">{title}</h2><button className="btn" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </dialog>
  )
}
