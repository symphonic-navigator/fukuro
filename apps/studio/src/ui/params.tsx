// The controls of a script: one for each thing it wants to know, whatever kind of script it is.
import { boundsOf, SILENCE, stepOf, withDefaults, type Param, type ParamKind, type Params, type ParamValue, type ParamValues, type Span } from '@fukuro/crpg'
import { useState } from 'react'
import { soundBook } from '../recordings.ts'
import { playSound } from '../sound.ts'
import type { Studio } from '../studio.ts'
import { MusicName } from './music.tsx'
import { Field, Pick, type Choice } from './parts.tsx'

const inWords = (key: string) => key.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
const START: Record<ParamKind, ParamValue> = { music: SILENCE, sound: '', text: '', number: 0, share: 1, span: [0, 1], 'yes-no': false, choice: '', color: '#ffffff', who: '' }
/** What a parameter without a default begins with: something that fits. */
export function startOf(param: Param): ParamValue {
  if (param.default !== undefined) return param.default as ParamValue
  const { from, to } = boundsOf(param)
  if (param.kind === 'choice') return param.options?.[0] ?? ''
  if (param.kind === 'number') return from ?? Math.min(0, to ?? 0)
  if (param.kind === 'span') return [from ?? 0, to ?? (from ?? 0) + 1]
  return START[param.kind]
}
/** Everything that has to be given, for a script that has just been chosen. */
export const mustHave = (params: Params = {}): Record<string, ParamValue> => Object.fromEntries(Object.entries(params).filter(([, param]) => param.default === undefined).map(([key, param]) => [key, startOf(param)]))

/** 0.30000000000000004 is nothing to show, and nothing to write into a file. */
const tidy = (value: number) => Number(value.toFixed(4))
const shown = ({ kind, unit }: Param, value: number) => (kind === 'share' ? `${Math.round(value * 100)} %` : `${tidy(value)}${unit ? ` ${unit}` : ''}`)

/** A slider that counts when it is let go, so that one move is one step to take back. */
function Slide({ label, param, value, fixed, onChange }: { label: string; param: Param; value: number; fixed: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null)
  const { from = 0, to = 1 } = boundsOf(param)
  const now = draft ?? value
  const done = () => { if (draft !== null && draft !== value) onChange(tidy(draft)); setDraft(null) }
  return (
    <span className="flex min-w-0 items-center gap-2">
      <input type="range" className="min-w-0 flex-1 accent-jade" min={from} max={to} step={stepOf(param)} value={now} disabled={fixed} aria-label={label} aria-valuetext={shown(param, now)} onChange={(e) => setDraft(e.target.valueAsNumber)} onPointerUp={done} onKeyUp={done} onBlur={done} />
      <span className="min-w-14 whitespace-nowrap text-right text-sm tabular-nums">{shown(param, now)}</span>
    </span>
  )
}
/** A number without a slider, because nobody knows how far it goes. */
function Box({ label, param, value, fixed, onChange }: { label: string; param: Param; value: number; fixed: boolean; onChange: (value: number) => void }) {
  const { from, to } = boundsOf(param)
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <input key={value} className="field min-w-0" type="number" aria-label={label} min={from} max={to} step="any" defaultValue={value} disabled={fixed}
        onBlur={(e) => { const now = Math.max(from ?? -Infinity, Math.min(to ?? Infinity, e.target.valueAsNumber)); if (Number.isNaN(now) || now === value) e.target.value = String(value); else onChange(now) }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      {param.unit && <span className="text-dim">{param.unit}</span>}
    </span>
  )
}
const One = (it: Parameters<typeof Slide>[0]) => { const { from, to } = boundsOf(it.param); return from !== undefined && to !== undefined ? <Slide {...it} /> : <Box {...it} /> }

const soundsNow = (): Choice[] => soundBook.names.map((value) => ({ value, label: inWords(value) }))
function Control({ studio, param, label, value, people, fixed, onChange }: { studio: Studio; param: Param; label: string; value: ParamValue; people: Choice[]; fixed: boolean; onChange: (value: ParamValue) => void }) {
  if (param.kind === 'number' || param.kind === 'share') return <One label={label} param={param} value={Number(value)} fixed={fixed} onChange={onChange} />
  if (param.kind === 'span') {
    const [least, most] = (Array.isArray(value) ? value : [Number(value), Number(value)]) as Span
    return (
      <span className="grid gap-0.5">
        <One label={`${label}, at least`} param={param} value={least} fixed={fixed} onChange={(now) => onChange([now, Math.max(now, most)])} />
        <One label={`${label}, at most`} param={param} value={most} fixed={fixed} onChange={(now) => onChange([Math.min(now, least), now])} />
      </span>
    )
  }
  if (fixed) return <span>{String(value) || 'nothing'}</span>
  if (param.kind === 'choice') return <Pick label={label} value={String(value)} options={(param.options ?? []).map((it) => ({ value: it, label: inWords(it) }))} onPick={onChange} />
  if (param.kind === 'color') return <input type="color" className="field p-1" aria-label={label} value={String(value)} onChange={(e) => onChange(e.target.value)} />
  if (param.kind === 'music') return <MusicName studio={studio} label={label} value={String(value)} onPick={onChange} />
  if (param.kind === 'who') return <Pick label={label} value={String(value)} empty="Nobody" options={people} onPick={onChange} />
  if (param.kind === 'sound') return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="min-w-0 flex-1"><Pick label={label} value={String(value)} empty="Silence" options={soundsNow()} onPick={onChange} /></span>
      <button type="button" className="btn px-2.5" aria-label={`Listen to ${inWords(String(value))}`} title="Listen" disabled={!soundBook.has(String(value))} onClick={() => playSound(String(value))}>▶</button>
    </span>
  )
  return <input key={String(value)} className="field" aria-label={label} defaultValue={String(value)} onBlur={(e) => { if (e.target.value !== value) onChange(e.target.value) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
}

/** All controls of a script. `onChange` gets everything that is given now: what stands on its default is left out. `people`: who can be chosen, if they are not those of the open scene. */
export function ParamFields({ studio, params = {}, given, people, fixed = false, onChange }: { studio: Studio; params?: Params | undefined; given: ParamValues; people?: Choice[]; fixed?: boolean; onChange: (given: Record<string, ParamValue>, changed: { key: string; value: ParamValue | undefined }) => void }) {
  const now = withDefaults(params, given)
  const those = people ?? studio.editor.scene.creatures.map((c) => ({ value: c.key, label: studio.editor.prepared.state.creatures[studio.editor.prepared.ids[c.key] ?? '']?.name ?? c.key }))
  const put = (key: string, value: ParamValue | undefined) => {
    const { [key]: _, ...rest } = given
    onChange(value === undefined ? rest : { ...given, [key]: value }, { key, value })
  }
  return Object.entries(params).map(([key, param]) => {
    const label = param.name ?? inWords(key)
    const value = now[key] ?? startOf(param)
    const back = given[key] !== undefined && param.default !== undefined && JSON.stringify(given[key]) !== JSON.stringify(param.default)
    return (
      <div key={key} className="grid gap-0.5">
        {param.kind === 'yes-no'
          ? <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" disabled={fixed} checked={value === true} onChange={(e) => put(key, e.target.checked)} />{label}</label>
          : <Field label={label}><Control studio={studio} param={param} label={label} value={value} people={those} fixed={fixed} onChange={(it) => put(key, it)} /></Field>}
        {(param.doc || back) && <p className="flex items-baseline gap-2 text-sm text-dim"><span className="flex-1">{param.doc}</span>
          {back && !fixed && <button type="button" className="underline decoration-line underline-offset-4 hover:decoration-jade" aria-label={`${label} as usual`} title={`As usual: ${Array.isArray(param.default) ? param.default.join(' to ') : String(param.default)}`} onClick={() => put(key, undefined)}>as usual</button>}</p>}
      </div>
    )
  })
}
