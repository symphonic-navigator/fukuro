// Conditions and effects in words. A click opens the form behind them.
import type { Condition, Effect } from '@fukuro/story'
import { useState, type ReactNode } from 'react'
import { asked, CONDITION_FORMS, effectFormOf, EFFECT_FORMS, firstEffect, firstOf, formOf, isMany, NEW_FLAG, phraseText, readPhrase, settable, settingOf, testOf, trimmed, type ConditionForm, type EffectForm } from '../phrases.ts'
import type { Known } from '../quests.ts'
import { deedOf, wordsOf } from '../screenplay.ts'
import { Pick, type Choice } from './parts.tsx'
import { Adder } from './Words.tsx'

type Raw = Record<string, any>
/** `flag`: what a flag is called that has to be made first. It stands as NEW_FLAG in the value. */
export type Say<T> = (value: T, flag?: string) => void

const FATES = { alive: 'alive', unconscious: 'unconscious', dead: 'dead', departed: 'gone for good' }
const STATUS = { unknown: 'not begun', active: 'running', completed: 'completed', failed: 'failed', abandoned: 'given up', missed: 'missed' }
const DEEDS = { start: 'begins', complete: 'is completed', fail: 'fails', abandon: 'is given up', reveal: 'shows itself', reopen: 'begins again' }
const choices = (words: Record<string, string>): Choice[] => Object.entries(words).map(([value, label]) => ({ value, label }))
const listed = (things: readonly { id: string; name: string; summary: string }[]): Choice[] => things.map(({ id, name, summary }) => ({ value: id, label: name, title: summary || id }))
const Cell = ({ children, wide = false }: { children: ReactNode; wide?: boolean }) => <div className={wide ? 'min-w-48 flex-[2]' : 'min-w-28 flex-1'}>{children}</div>
const Amount = ({ value, label, onChange }: { value: number; label: string; onChange(to: number): void }) => <input type="number" className="field" aria-label={label} value={value} onChange={(e) => { if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber) }} />

function AsText<T extends 'condition' | 'effect'>({ what, value, onChange }: { what: T; value: Condition | Effect; onChange(to: any): void }) {
  const [text, setText] = useState(() => phraseText(value))
  const read = readPhrase(what, text)
  return (
    <div className="grid flex-[3] basis-72 gap-1">
      <textarea rows={Math.min(6, Math.ceil(text.length / 70))} className="field font-mono text-sm" aria-label={`The ${what} as text`} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { if ('value' in read && text !== phraseText(value)) onChange(read.value) }} />
      {'fault' in read && <p role="alert" className="text-sm text-blood">{read.fault}</p>}
    </div>
  )
}
const Whom = ({ value, id, known, onPick }: { value: string; id: string; known: Known; onPick(of: string): void }) => {
  const owner = known.states.get(id)?.owner
  if (owner === 'faction') return <Cell><Pick label="Of whom" value={value} options={listed(known.things.group)} onPick={onPick} /></Cell>
  if (owner !== 'character') return null
  return <Cell><Pick label="Of whom" value={value} options={[{ value: 'main', label: 'the hero' }, { value: 'anyone', label: 'anyone in the party' }, { value: 'everyone', label: 'everyone in the party' }, ...listed(known.things.character)]} onPick={onPick} /></Cell>
}
/** The flag that is new, by its words. */
const Newly = ({ onName }: { onName(words: string): void }) => (
  <details className="basis-full"><summary className="cursor-pointer text-sm text-dim hover:text-jade">Not in the list yet? Make a new one</summary><div className="pt-1"><Adder label="What is so then, such as: The nets are mended" button="Make it" onAdd={onName} /></div></details>
)

function StateFields({ it, known, onChange }: { it: Raw; known: Known; onChange: Say<Condition> }) {
  const id = it['state'] as string
  const state = known.states.get(id)
  const kind = state?.when ? 'flag' : state?.kind ?? 'flag'
  const bound = 'at-least' in it ? 'at-least' : 'at-most' in it ? 'at-most' : 'is'
  const base = { state: id, ...(it['of'] === undefined ? {} : { of: it['of'] }) }
  return (
    <>
      <Cell wide><Pick label="What" value={id} options={listed(asked(known))} onPick={(next) => onChange(testOf(next, known))} /></Cell>
      <Whom value={it['of'] ?? ''} id={id} known={known} onPick={(of) => onChange({ ...it, of } as Condition)} />
      {kind === 'flag' && <Cell><Pick label="Yes or no" value={it['is'] === false ? 'no' : 'yes'} options={[{ value: 'yes', label: 'is so' }, { value: 'no', label: 'is not so' }]} onPick={(v) => onChange({ ...base, ...(v === 'no' ? { is: false } : {}) })} /></Cell>}
      {kind === 'number' && <><Cell><Pick label="How much" value={bound} options={[{ value: 'at-least', label: 'at least' }, { value: 'at-most', label: 'at most' }, { value: 'is', label: 'exactly' }]} onPick={(v) => onChange({ ...base, [v]: it[bound] ?? 0 })} /></Cell><Cell><Amount label="Number" value={Number(it[bound] ?? 0)} onChange={(n) => onChange({ ...base, [bound]: n })} /></Cell></>}
      {kind === 'stage' && <Cell><Pick label="Is" value={String(it['is'] ?? '')} options={(state?.values ?? []).map((v) => ({ value: v, label: v }))} onPick={(is) => onChange({ ...base, is })} /></Cell>}
      {kind === 'set' && <Cell>{state?.values ? <Pick label="Includes" value={String(it['includes'] ?? '')} options={state.values.map((v) => ({ value: v, label: known.name(v) }))} onPick={(includes) => onChange({ ...base, includes })} /> : <input key={id} className="field" aria-label="Includes" defaultValue={it['includes']} onBlur={(e) => { if (e.target.value !== it['includes']) onChange({ ...base, includes: e.target.value }) }} />}</Cell>}
      <Newly onName={(words) => onChange({ state: NEW_FLAG }, words)} />
    </>
  )
}
function Fields({ value, form, known, onChange }: { value: Condition; form: ConditionForm; known: Known; onChange: Say<Condition> }) {
  const it = value as Raw
  const { things } = known
  const pick = (label: string, now: string, options: Choice[], make: (id: string) => Raw) => <Cell wide><Pick label={label} value={now} options={options} onPick={(id) => onChange(make(id) as Condition)} /></Cell>
  switch (form) {
    case 'state': return <StateFields it={it} known={known} onChange={onChange} />
    case 'option': return <>{pick('Answer', it['option'], known.options.map((o) => ({ value: o.id, label: `${o.who}: ${o.name}`, title: o.summary || o.id })), (option) => ({ ...it, option }))}<Cell><Pick label="Was" value={it['was']} options={choices({ chosen: 'was said', refused: 'could be said, and never was', 'never-offered': 'was never on offer' })} onPick={(was) => onChange({ ...it, was } as Condition)} /></Cell></>
    case 'talk': return pick('With', it['with'].dialogue, listed(things.dialogue), (dialogue) => ({ happened: 'talk', with: { dialogue } }))
    case 'entered': return pick('Place', it['with'].place, listed(things.place), (place) => ({ happened: 'entered', with: { place } }))
    case 'held': case 'obtained': return <>{pick('Item', it[form], [...listed(things.item), ...listed(things.group)], (id) => ({ ...it, [form]: id }))}<Cell><Amount label="At least so many" value={it['at-least'] ?? 1} onChange={(n) => { const { 'at-least': _, ...rest } = it; onChange({ ...rest, ...(n > 1 ? { 'at-least': Math.round(n) } : {}) } as Condition) }} /></Cell></>
    case 'quest': return (
      <>{pick('Quest', it['quest'], listed(things.quest), (quest) => ({ quest, is: it['is'] ?? 'completed' }))}
        <Cell><Pick label="How it stands" value={it['outcome'] ? `end ${it['outcome']}` : it['is'] ?? 'active'} options={[...choices(STATUS), ...(known.quests.get(it['quest'])?.outcomes ?? []).map((o) => ({ value: `end ${o.id}`, label: `ended with: ${o.name}`, title: o.summary }))]} onPick={(v) => onChange((v.startsWith('end ') ? { quest: it['quest'], outcome: v.slice(4) } : { quest: it['quest'], is: v }) as Condition)} /></Cell></>
    )
    case 'objective': return <>{pick('Objective', it['objective'], known.objectives.map((o) => ({ value: o.id, label: o.name, title: known.name(o.quest) })), (objective) => ({ ...it, objective }))}<Cell><Pick label="Is" value={it['is']} options={choices({ done: 'is done', open: 'is still open', passed: 'was passed over' })} onPick={(is) => onChange({ ...it, is } as Condition)} /></Cell></>
    case 'fate': return <>{pick('Who', it['fate'], listed(things.character), (fate) => ({ ...it, fate }))}<Cell><Pick label="Is" value={it['is']} options={choices(FATES)} onPick={(is) => onChange({ ...it, is } as Condition)} /></Cell></>
    case 'hostile': case 'here': case 'in-party': return pick('Who', it[form], listed(things.character), (id) => ({ [form]: id }))
    case 'text': return <AsText what="condition" value={value} onChange={onChange} />
    default: return null
  }
}
/** `onChange` with a value that is not written yet: an empty group waits for its first part. */
function ConditionForm({ value, known, onChange, onRemove }: { value: Condition; known: Known; onChange: Say<Condition>; onRemove?: (() => void) | undefined }) {
  const [form, setForm] = useState<ConditionForm>(() => formOf(value))
  const many = isMany(form)
  const parts = many ? ((value as Raw)[form] as Condition[] | undefined) ?? [] : []
  const turn = (next: string) => {
    const made = firstOf(next as ConditionForm, known, value)
    if (!made) return
    setForm(next as ConditionForm)
    if ((made as Raw)['state'] === NEW_FLAG) return onChange(made, 'Something has happened')
    if (made !== value) onChange(made)
  }
  const options = choices(CONDITION_FORMS).filter((it) => it.value === form || firstOf(it.value as ConditionForm, known, value) !== null)
  return (
    <div className={many ? 'grid gap-1.5 border-l-2 border-[#d9b45f80] pl-2.5' : ''}>
      <div className="flex flex-wrap items-start gap-1.5">
        <Cell><Pick label="Kind" value={form} options={options} onPick={turn} /></Cell>
        <Fields key={form} value={value} form={form} known={known} onChange={onChange} />
        {onRemove && <button type="button" className="btn px-2.5" aria-label="Take this part out" title="Take this part out" onClick={onRemove}>✕</button>}
      </div>
      {many && parts.map((part, i) => <ConditionForm key={`${i} ${formOf(part)} ${parts.length}`} value={part} known={known} onChange={(next, flag) => onChange({ [form]: parts.map((it, j) => (j === i ? next : it)) } as unknown as Condition, flag)} onRemove={parts.length > 1 ? () => onChange({ [form]: parts.filter((_, j) => j !== i) } as unknown as Condition) : undefined} />)}
      {many && <button type="button" className="btn justify-self-start" onClick={() => { const next = firstOf('state', known)!; onChange({ [form]: [...parts, next] } as unknown as Condition, (next as Raw)['state'] === NEW_FLAG ? 'Something has happened' : undefined) }}>One more</button>}
    </div>
  )
}
export function ConditionWords({ value, known, fixed, before = '', onChange }: { value: Condition; known: Known; fixed: boolean; /** Such as "if ". */ before?: string; onChange: Say<Condition> }) {
  const [open, setOpen] = useState(false)
  const words = `${before}${wordsOf(value, known.name)}`
  if (fixed) return <span className="text-[#d9b45f]">{words}</span>
  return (
    <div className="grid gap-1.5">
      <button type="button" className="w-fit rounded text-left text-[#d9b45f] hover:bg-raised" aria-expanded={open} title="Click to change when that is" onClick={() => setOpen(!open)}>{words}</button>
      {open && <div className="grid gap-1.5 rounded bg-ground/60 p-2"><ConditionForm value={value} known={known} onChange={onChange} /><button type="button" className="btn justify-self-end" onClick={() => setOpen(false)}>Done</button></div>}
    </div>
  )
}

function EffectFields({ value, form, known, onChange }: { value: Effect; form: EffectForm; known: Known; onChange: Say<Effect> }) {
  const it = value as Raw
  const { things } = known
  const pick = (label: string, now: string, options: Choice[], make: (id: string) => Raw) => <Cell wide><Pick label={label} value={now} options={options} onPick={(id) => onChange(make(id) as Effect)} /></Cell>
  if (form === 'set' || form === 'change') {
    const state = known.states.get(it[form])
    return (
      <>{pick('What', it[form], listed(settable(known, form === 'change')), (id) => settingOf(id, known) as Raw)}
        <Whom value={it['of'] ?? ''} id={it[form]} known={known} onPick={(of) => onChange({ ...it, of } as Effect)} />
        {form === 'change' ? <Cell><Amount label="By" value={it['by']} onChange={(by) => onChange({ ...it, by } as Effect)} /></Cell>
          : state?.kind === 'stage' ? <Cell><Pick label="To" value={String(it['to'])} options={(state.values ?? []).map((v) => ({ value: v, label: v }))} onPick={(to) => onChange({ ...it, to } as Effect)} /></Cell>
          : typeof it['to'] === 'boolean' ? <Cell><Pick label="To" value={String(it['to'])} options={choices({ true: 'is so', false: 'is not so' })} onPick={(v) => onChange({ ...it, to: v === 'true' } as Effect)} /></Cell> : null}
        {form === 'set' && <Newly onName={(words) => onChange({ set: NEW_FLAG, to: true }, words)} />}</>
    )
  }
  if (form === 'give' || form === 'take') return <>{pick('Item', it[form], listed(things.item), (id) => ({ ...it, [form]: id }))}<Cell><Amount label="How many" value={it['count'] ?? 1} onChange={(n) => { if (n >= 1) onChange({ ...it, count: Math.round(n) } as Effect) }} /></Cell></>
  if (form === 'quest') return <>{pick('Quest', it['quest'], listed(things.quest), (quest) => ({ quest, do: it['do'] }))}<Cell><Pick label="What" value={it['do']} options={choices(DEEDS)} onPick={(next) => onChange({ quest: it['quest'], do: next } as Effect)} /></Cell></>
  if (form === 'fate') return <>{pick('Who', it['fate'], listed(things.character), (fate) => ({ ...it, fate }))}<Cell><Pick label="Becomes" value={it['becomes']} options={choices(FATES)} onPick={(becomes) => onChange({ ...it, becomes } as Effect)} /></Cell></>
  if (form === 'hostile' || form === 'calm') return pick('Who', it[form], [...listed(things.character), ...listed(things.group)], (id) => ({ [form]: id }))
  return <AsText what="effect" value={value} onChange={onChange} />
}
function EffectWords({ value, known, fixed, onChange, onRemove }: { value: Effect; known: Known; fixed: boolean; onChange: Say<Effect>; onRemove(): void }) {
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState<EffectForm>(() => effectFormOf(value))
  const change: Say<Effect> = (next, flag) => onChange(trimmed(next), flag)
  const turn = (next: string) => {
    const made = firstEffect(next as EffectForm, known, value)
    if (!made) return
    setForm(next as EffectForm)
    if (made !== value) change(made, (made as Raw)['set'] === NEW_FLAG ? 'Something has happened' : undefined)
  }
  return (
    <li className="grid gap-1.5">
      {fixed ? <span className="text-[#b9a7f0]">{deedOf(value, known.name)}</span> : <button type="button" className="w-fit rounded text-left text-[#b9a7f0] hover:bg-raised" aria-expanded={open} title="Click to change what happens" onClick={() => setOpen(!open)}>{deedOf(value, known.name)}</button>}
      {open && (
        <div className="grid gap-1.5 rounded bg-ground/60 p-2">
          <div className="flex flex-wrap items-start gap-1.5"><Cell><Pick label="Kind" value={form} options={choices(EFFECT_FORMS).filter((it) => it.value === form || firstEffect(it.value as EffectForm, known, value) !== null)} onPick={turn} /></Cell><EffectFields key={form} value={value} form={form} known={known} onChange={change} /></div>
          <div className="flex justify-end gap-1.5"><button type="button" className="btn" onClick={onRemove}>Remove</button><button type="button" className="btn" onClick={() => setOpen(false)}>Done</button></div>
        </div>
      )}
    </li>
  )
}
/** Everything that happens at one point. */
export function Effects({ list, known, fixed, onChange, onAdd, onRemove }: { list: readonly Effect[]; known: Known; fixed: boolean; onChange(index: number, value: Effect, flag?: string): void; onAdd: Say<Effect>; onRemove(index: number): void }) {
  if (fixed && list.length === 0) return null
  return (
    <div className="grid gap-1">
      {list.length > 0 && <ul className="grid gap-1">{list.map((it, i) => <EffectWords key={`${i} ${effectFormOf(it)} ${list.length}`} value={it} known={known} fixed={fixed} onChange={(value, flag) => onChange(i, value, flag)} onRemove={() => onRemove(i)} />)}</ul>}
      {!fixed && <button type="button" className="w-fit rounded text-sm text-dim hover:text-jade" onClick={() => { const first = firstEffect('give', known) ?? firstEffect('set', known)!; onAdd(trimmed(first), (first as Raw)['set'] === NEW_FLAG ? 'Something has happened' : undefined) }}>+ something happens then</button>}
    </div>
  )
}
