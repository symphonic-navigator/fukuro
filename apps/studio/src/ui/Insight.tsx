// While a scene is played: everything the story remembers, why something has not happened yet, and buttons to jump ahead.
import type { Effect, FateName, Json } from '@fukuro/story'
import { useMemo, useState, type ReactNode } from 'react'
import { insightOf, seek, setting, wordsFor, type PersonRow, type QuestRow, type StateRow } from '../story/insight.ts'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'

const PAGES = { quests: 'Quests', states: 'States', people: 'People', items: 'Items' } as const
type Page = keyof typeof PAGES
type Change = (...effects: Effect[]) => void
const STATUS: Record<string, string> = { unknown: 'not begun', active: 'running' }
const FATES: FateName[] = ['alive', 'unconscious', 'dead', 'departed']

export function Insight({ studio, tale, onClose }: { studio: Studio; tale: Tale; onClose: () => void }) {
  const [page, setPage] = useState<Page>('quests')
  const [words, setWords] = useState('')
  const [touched, setTouched] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const { story, game } = tale
  const all = useMemo(() => insightOf(story, game), [story, game])
  const found = { quests: seek(all.quests, words), states: seek(all.states, words).filter((s) => !touched || s.changed), people: seek(all.people, words), items: seek(all.items, words).sort((a, b) => Number(b.count > 0) - Number(a.count > 0)) }
  const change: Change = (...effects) => setRefused(tale.change(effects))
  const source = (id: string) => (studio.sourceOf(id) ? () => studio.showStory(id) : undefined)
  return (
    <section aria-label="State of the story" className="panel no-keys absolute bottom-2 right-2 top-16 z-10 flex w-[min(400px,calc(100vw-16px))] flex-col gap-2 p-3">
      <div className="flex items-center gap-2"><h2 className="title flex-1 text-2xl">Story</h2><button className="btn" onClick={onClose}>Close</button></div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="What to look at">
        {(Object.keys(PAGES) as Page[]).map((it) => <button key={it} className="btn px-2.5" aria-pressed={page === it} onClick={() => setPage(it)}>{PAGES[it]} <span className="opacity-60">{found[it].length}</span></button>)}
      </div>
      <input type="search" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Name, ID or summary" aria-label="Search in the story" className="field w-full" />
      {page === 'states' && <label className="flex items-center gap-2"><input type="checkbox" checked={touched} onChange={(e) => setTouched(e.target.checked)} />Only what has changed</label>}
      {refused && <p role="alert" className="rounded border-l-4 border-blood bg-ground/60 px-2.5 py-1.5">{refused}</p>}
      <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto">
        {found[page].length === 0 && <p className="text-dim">{all[page].length === 0 ? 'This story has none.' : 'Nothing like that.'}</p>}
        {page === 'quests' && found.quests.map((q) => <Quest key={q.id} quest={q} change={change} onSource={source(q.id)} />)}
        {page === 'states' && found.states.map((s) => <State key={`${s.id} ${s.of}`} row={s} change={change} onSource={source(s.id)} />)}
        {page === 'people' && found.people.map((p) => <Person key={p.id} person={p} change={change} onSource={source(p.id)} />)}
        {page === 'items' && found.items.map((it) => (
          <Row key={it.id} name={it.name} id={it.id} onSource={source(it.id)}>
            <span className="flex items-center gap-1.5">
              <button className="btn px-2.5" disabled={it.count === 0} aria-label={`One ${it.name} less`} onClick={() => change({ take: it.id, count: 1 })}>−</button>
              <b className="min-w-6 text-center">{it.count}</b>
              <button className="btn px-2.5" aria-label={`One ${it.name} more`} onClick={() => change({ give: it.id, count: 1 })}>+</button>
            </span>
          </Row>
        ))}
      </div>
      <p className="text-sm text-dim">Changes count like any effect of the story: whatever waits for them happens.</p>
    </section>
  )
}
function Row({ name, id, note, summary, below, onSource, children }: { name: string; id: string; note?: string | undefined; summary?: string; /** Under the name, as wide as the row. */ below?: ReactNode; onSource: (() => void) | undefined; children?: ReactNode }) {
  return (
    <article className="grid gap-1 rounded bg-ground/60 px-2.5 py-2" data-id={id}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 font-bold" title={id}>{onSource ? <button className="text-left underline decoration-line underline-offset-4 hover:decoration-jade" title={`${id}: show it in its file`} onClick={onSource}>{name}</button> : name}{note && <small className="ml-1.5 font-normal text-dim">{note}</small>}</h3>
        {children}
      </div>
      {summary && <p className="text-sm text-dim">{summary}</p>}
      {below}
    </article>
  )
}
function Quest({ quest: q, change, onSource }: { quest: QuestRow; change: Change; onSource: (() => void) | undefined }) {
  const over = q.status !== 'unknown' && q.status !== 'active'
  return (
    <Row name={q.name} id={q.id} note={q.outcome ?? STATUS[q.status] ?? q.status} onSource={onSource} below={!over && <Steps quest={q} change={change} />}>
        {q.status === 'unknown' && <button className="btn" onClick={() => change({ quest: q.id, do: 'start' })}>Begin</button>}
        {over && q.reopens && <button className="btn" onClick={() => change({ quest: q.id, do: 'reopen' })}>Open again</button>}
    </Row>
  )
}
function Steps({ quest: q, change }: { quest: QuestRow; change: Change }) {
  return (
    <>
      <p className="text-sm text-dim">{q.stage ? `Now: ${q.stage}` : 'It begins with:'}</p>
      <ul className="grid gap-1.5">
        {q.steps.map((s) => (
          <li key={s.id} className="flex items-start gap-2">
            <span className="min-w-0 flex-1">{s.status === 'done' ? '✓ ' : ''}{s.text}{s.optional && <span className="text-dim"> (optional)</span>}
              {s.status === 'open' && <code className="block break-words text-xs text-dim">{s.because}</code>}</span>
            {q.status === 'active' && s.status === 'open' && <button className="btn px-2.5" title="As if they had done it" onClick={() => change({ objective: s.id, do: 'complete' })}>Done</button>}
          </li>
        ))}
      </ul>
      {q.status === 'active' && (
        <div className="flex flex-wrap items-center gap-1.5"><span className="text-sm text-dim">End it:</span>
          {q.outcomes.map((o) => <button key={o.id} className="btn px-2.5" title={o.text} onClick={() => change({ quest: q.id, do: 'complete', outcome: o.id })}>{wordsFor(o.id)}</button>)}
          <button className="btn px-2.5" onClick={() => change({ quest: q.id, do: 'fail' })}>Failed</button>
        </div>
      )}
    </>
  )
}
function State({ row, change, onSource }: { row: StateRow; change: Change; onSource: (() => void) | undefined }) {
  const set = (to: Json) => change(...setting(row, to))
  const whose = row.of?.split('>').map(wordsFor).join(' toward ')
  const label = whose ? `${row.name}, ${whose}` : row.name
  return (
    <Row name={row.name} id={row.id} note={[whose, row.step, row.changed && 'changed'].filter(Boolean).join(', ') || undefined} summary={row.because ? `${row.summary} Worked out: ${row.because}` : row.summary} onSource={onSource}>
      {row.because !== null ? <b>{String(row.value)}</b>
        : row.kind === 'flag' ? <button className="btn" role="switch" aria-checked={row.value === true} aria-label={label} onClick={() => set(row.value !== true)}>{row.value === true ? 'Yes' : 'No'}</button>
        : row.kind === 'number' ? <Count value={Number(row.value)} label={label} range={row.range} onChange={set} />
        : row.kind === 'stage' ? <select className="field w-auto" aria-label={label} value={String(row.value)} onChange={(e) => set(e.target.value)}>{row.values.map((v) => <option key={v}>{v}</option>)}</select>
        : row.kind === 'time' ? <button className="btn" onClick={() => set('now')}>{row.value === null ? 'Never. Set to now' : 'Set to now'}</button>
        : null}
      {row.kind === 'set' && row.because === null && (
        <div className="flex w-full flex-wrap gap-1.5" role="group" aria-label={label}>
          {[...new Set([...row.values, ...(row.value as string[])])].map((v) => { const now = row.value as string[]; return <button key={v} className="btn px-2.5" aria-pressed={now.includes(v)} onClick={() => set(now.includes(v) ? now.filter((x) => x !== v) : [...now, v])}>{v}</button> })}
        </div>
      )}
    </Row>
  )
}
/** A number that is only set once it is complete: on Enter, or when one leaves the field. */
function Count({ value, label, range, onChange }: { value: number; label: string; range: [number, number] | null; onChange: (to: number) => void }) {
  const [text, setText] = useState<string | null>(null)
  const done = () => { if (text !== null && text.trim() !== '' && Number.isFinite(Number(text)) && Number(text) !== value) onChange(Number(text)); setText(null) }
  return <input type="number" className="field w-24" aria-label={label} title={range ? `${range[0]} to ${range[1]}` : undefined} {...(range ? { min: range[0], max: range[1] } : {})} value={text ?? value} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') done() }} />
}
function Person({ person: p, change, onSource }: { person: PersonRow; change: Change; onSource: (() => void) | undefined }) {
  return (
    <Row name={p.name} id={p.id} note={p.travels ? 'in the party' : p.here ? 'here' : 'not here'} onSource={onSource}>
      <button className="btn px-2.5" aria-pressed={p.hostile} disabled={p.travels} onClick={() => change(p.hostile ? { calm: p.id } : { hostile: p.id })}>Hostile</button>
      <select className="field w-auto" aria-label={`What became of ${p.name}`} value={p.fate} onChange={(e) => change({ fate: p.id, becomes: e.target.value as FateName })}>{FATES.map((f) => <option key={f}>{f}</option>)}</select>
    </Row>
  )
}
