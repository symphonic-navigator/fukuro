// Small pieces every panel uses.
import type { CountedPart, Leaning } from '@fukuro/rules'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Chooser } from './Chooser.tsx'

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
/** Longer lists than this get a search. */
const LONG = 14
export interface Choice { value: string; label: string; title?: string }
export function Pick({ value, options, onPick, empty, label }: { value: string; options: Choice[]; onPick: (value: string) => void; empty?: string; label?: string }) {
  const known = options.some((o) => o.value === value)
  if (options.length > LONG) return <LongPick value={value} options={options} onPick={onPick} empty={empty} label={label} />
  return (
    <select className="field" value={value} aria-label={label} onChange={(e) => onPick(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {!known && value !== '' && <option value={value}>{value}</option>}
      {options.map((o) => <option key={o.value} value={o.value} title={o.title}>{o.label}</option>)}
    </select>
  )
}
function LongPick({ value, options, onPick, empty, label }: { value: string; options: Choice[]; onPick: (value: string) => void; empty: string | undefined; label: string | undefined }) {
  const [open, setOpen] = useState(false)
  const now = options.find((o) => o.value === value)?.label ?? (value || empty || '')
  const entries = [...(empty === undefined ? [] : [{ value: '', label: empty, title: undefined }]), ...options].map((o) => ({ key: o.value, name: o.label, words: `${o.value} ${o.title ?? ''}`, kind: o.value === value && value !== '' ? 'chosen' : '', act: () => { if (o.value !== value) onPick(o.value) } }))
  return (
    <>
      <button type="button" className="field flex items-center justify-between gap-2 text-left" aria-haspopup="dialog" aria-label={`${label ?? 'Choose'}: ${now}`} onClick={() => setOpen(true)}><span className="truncate">{now}</span><span aria-hidden className="text-dim">⌕</span></button>
      {open && <Chooser title={label ?? 'Choose'} entries={entries} onClose={() => setOpen(false)} />}
    </>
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

/** Where somebody stands between two ends, such as hell and heaven, with a mark for every step. */
export function Lean({ leaning, lean, alignment }: { leaning: Leaning; lean: { value: number; steps: string[] }; alignment: string | null }) {
  const { min, max, low, high, steps } = leaning
  const at = (value: number) => `${((value - min) / (max - min)) * 100}%`
  const now = steps.filter((s) => lean.steps.includes(s.id)).map((s) => s.name)
  return (
    <div className="grid gap-1 rounded bg-ground/50 px-2 py-1.5" title={leaning.text}>
      <div className="flex justify-between gap-2"><span className="text-dim">{leaning.name}</span><b>{[...now, signed(Math.round(lean.value)), alignment].filter(Boolean).join(', ')}</b></div>
      <div className="relative my-1 h-2 rounded-full" role="meter" aria-label={`${leaning.name}, from ${low.name} to ${high.name}`} aria-valuemin={min} aria-valuemax={max} aria-valuenow={lean.value} style={{ background: `linear-gradient(90deg, ${low.color ?? '#8a6a62'}, #3a2a2a 50%, ${high.color ?? '#8a6a62'})` }}>
        {steps.map((s) => <i key={s.id} title={`${s.name}: ${s.from}`} className="absolute top-0 h-full w-px bg-bone/70" style={{ left: at(s.from) }} />)}
        <i className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-ground bg-bone transition-[left] duration-700" style={{ left: at(lean.value) }} />
      </div>
      <div className="flex justify-between text-sm text-dim"><span>{low.name}</span><span>{high.name}</span></div>
    </div>
  )
}
