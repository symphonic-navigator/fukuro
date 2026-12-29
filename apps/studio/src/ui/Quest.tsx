// A quest at a glance: where it begins, every step with what it takes, every way on, every end. Everything on it can be changed with a click.
import type { Condition, Effect, QuestDef } from '@fukuro/story'
import { useMemo, type ReactNode } from 'react'
import { named, NEW_FLAG } from '../phrases.ts'
import { addFlag, causesOf, deeds, LOST, pictureOf, questsIn, tidy, waysOf, type Doer, type Known, type Page, type Told, type Way } from '../quests.ts'
import { wordsOf } from '../screenplay.ts'
import type { Change } from '../yaml-edit.ts'
import { Pick } from './parts.tsx'
import { ConditionWords, Effects } from './Phrase.tsx'
import { Adder, Words } from './Words.tsx'
import './quest.css'

export interface QuestDoings { fixed: boolean; onText(text: string): void; onLine(line: number): void; onOpen(source: string, at: string): void }
interface Bench {
  known: Known; fixed: boolean; quest: QuestDef; page: Page; of: QuestDoings
  /** Does one step. Null: it cannot be done. */
  act(step: (text: string) => string | null): void
  can(step: (text: string) => string | null): boolean
  /** Changes one place. `flag`: what a new flag in it is called. */
  change(change: Change, flag?: string): void
}
const words = (id: string, known: Known) => { const it = known.name(id); return it.charAt(0).toUpperCase() + it.slice(1) }
const BAD = 'text-blood'

function Part({ at, page, children, className = '' }: { at: readonly (string | number)[]; page: Page; children: ReactNode; className?: string }) {
  return <section data-line={page.lineOf(at)} data-part={`${page.id} ${at.join('.')}`} className={`scroll-mt-4 rounded-lg border border-line bg-panel p-4 ${className}`}>{children}</section>
}
const Title = ({ children }: { children: ReactNode }) => <h4 className="mt-2 text-xl font-bold">{children}</h4>
const Tick = ({ on, name, title, fixed, onChange }: { on: boolean; name: string; title: string; fixed: boolean; onChange(on: boolean): void }) => (fixed ? (on ? <span className="text-sm text-dim">{name}</span> : null) : <button type="button" className={`rounded border px-1.5 text-sm ${on ? 'border-jade text-jade' : 'border-transparent text-dim opacity-70 hover:opacity-100'}`} aria-pressed={on} title={title} onClick={() => onChange(!on)}>{name}</button>)
function By({ list, of }: { list: readonly Doer[]; of: QuestDoings }) {
  return <>{list.map((it, i) => <span key={i}>{i > 0 && ', or '}{it.source ? <button type="button" className="text-left underline decoration-line underline-offset-4 hover:decoration-jade" title={`${it.source}: show it`} onClick={() => of.onOpen(it.source!, it.at)}>{it.words}</button> : it.words}</span>)}</>
}
function When({ value, bench, before, onChange }: { value: Condition; bench: Bench; before: string; onChange(value: Condition, flag?: string): void }) {
  const { by, missing } = useMemo(() => causesOf(value, bench.known), [value, bench.known])
  return (
    <div className="grid gap-0.5">
      <ConditionWords value={value} known={bench.known} fixed={bench.fixed} before={before} onChange={onChange} />
      {by.length > 0 && <p className="text-sm text-dim">Through <By list={by} of={bench.of} /></p>}
      {missing.map((it) => <p key={it} className="text-sm text-dim"><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-[#d9b45f]" />{it}</p>)}
    </div>
  )
}

const [WIDE, HIGH, GAP, ROW] = [168, 46, 64, 62]
/** The whole quest in one picture. A click leads to the part. */
function Map({ quest, known, onGo }: { quest: QuestDef; known: Known; onGo(id: string): void }) {
  const picture = useMemo(() => pictureOf(quest, (c) => wordsOf(c, known.name)), [quest, known])
  const at = (id: string) => { const box = picture.boxes.find((it) => it.id === id)!; return { x: box.x * (WIDE + GAP), y: box.y * ROW, box } }
  const under = picture.lines.some((it) => at(it.to).box.x !== at(it.from).box.x + 1)
  const [width, height] = [picture.columns * (WIDE + GAP) - GAP, picture.rows * ROW + (under ? 26 : 0)]
  const path = (from: string, to: string) => {
    const [a, b] = [at(from), at(to)]
    const [x1, y1, x2, y2] = [a.x + WIDE, a.y + HIGH / 2, b.x, b.y + HIGH / 2]
    if (b.box.x === a.box.x + 1) return `M${x1} ${y1}C${x1 + GAP / 2} ${y1} ${x2 - GAP / 2} ${y2} ${x2 - 4} ${y2}`
    // Over other steps, or back: below all of them.
    const deep = picture.rows * ROW + 8
    return `M${x1} ${y1}C${x1 + 26} ${y1} ${x1 + 26} ${deep} ${x1 + 8} ${deep}L${b.box.x > a.box.x ? x2 - 26 : x2 - 8} ${deep}C${x2 - 34} ${deep} ${x2 - 34} ${y2} ${x2 - 4} ${y2}`
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-ground/60 p-3">
      <svg className="quest-map" role="group" aria-label={`${quest.name} as a picture`} width={width + 8} height={height} viewBox={`-4 -4 ${width + 8} ${height + 4}`}>
        <defs><marker id="quest-to" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L6 3L0 6z" /></marker></defs>
        {picture.lines.map((it, i) => <path key={i} className={`quest-line ${it.kind}`} d={path(it.from, it.to)} markerEnd="url(#quest-to)">{it.words && <title>{it.words}</title>}</path>)}
        {picture.boxes.map((it) => (
          <foreignObject key={it.id} x={it.x * (WIDE + GAP)} y={it.y * ROW} width={WIDE} height={HIGH}>
            <button type="button" className={`quest-box ${it.kind}`} data-alone={it.alone || undefined} title={it.alone ? `${it.name}: nothing leads here` : it.name} onClick={() => onGo(it.id)}><span>{it.name}</span></button>
          </foreignObject>
        ))}
      </svg>
    </div>
  )
}

function Ways({ index, bench }: { index: number; bench: Bench }) {
  const { quest, known, fixed, act } = bench
  const { ways, written } = waysOf(quest, index)
  const set = (next: readonly Way[], flag?: string) => act((text) => {
    const made = flag === undefined ? { text, id: '' } : addFlag(text, flag, known)
    return deeds.setWays(made.text, quest, index, named(next, made.id))
  })
  const change = (i: number, way: Way, flag?: string) => set(ways.map((it, j) => (j === i ? way : it)), flag)
  const goals = [...quest.stages.filter((_, i) => i !== index).map((s) => ({ value: `stage ${s.id}`, label: words(s.id, known) })), ...quest.outcomes.map((o) => ({ value: `outcome ${o.id}`, label: `End: ${words(o.id, known)}` }))]
  const goalOf = (value: string): Way => (value.startsWith('stage ') ? { stage: value.slice(6) } : { outcome: value.slice(8) })
  return (
    <div className="mt-3 grid gap-1.5 border-t border-line pt-2">
      {ways.map((way, i) => (
        <div key={i} className="flex flex-wrap items-start gap-x-3 gap-y-1">
          <span className="flex items-center gap-2"><span className="text-jade">→</span>
            {fixed ? <b>{words(way.stage ?? way.outcome!, known)}</b> : <span className="w-56"><Pick label="Leads to" value={way.stage !== undefined ? `stage ${way.stage}` : `outcome ${way.outcome}`} options={goals} onPick={(v) => change(i, { ...goalOf(v), ...(way.when ? { when: way.when } : {}) })} /></span>}</span>
          <div className="min-w-0 flex-1 basis-52 pt-0.5">
            {way.when ? <When value={way.when} bench={bench} before="if " onChange={(when, flag) => change(i, { ...way, when }, flag)} /> : <span className="text-sm text-dim">{ways.length > 1 ? 'otherwise' : written ? 'always' : 'always, as nothing else is said'}</span>}
          </div>
          {!fixed && written && (
            <span className="flex gap-1">
              {way.when && <button type="button" className="btn px-2" title="Without a condition: always, if nothing above fits" onClick={() => { const { when: _, ...rest } = way; change(i, rest) }}>Always</button>}
              {i > 0 && <button type="button" className="btn px-2" aria-label="Ask for this one earlier" title="The first one that fits counts. Ask for this one earlier" onClick={() => set(ways.map((it, j) => (j === i - 1 ? way : j === i ? ways[i - 1]! : it)))}>↑</button>}
              <button type="button" className="btn px-2" aria-label="Remove this way" title="Remove this way" onClick={() => set(ways.filter((_, j) => j !== i))}>✕</button>
            </span>
          )}
        </div>
      ))}
      {!fixed && <Adder label="Another way on. What has to be so for it?" onAdd={(flag) => set([{ ...(quest.outcomes.length > 1 ? { outcome: quest.outcomes.at(-1)!.id } : ways[0]!), when: { state: NEW_FLAG } }, ...ways], flag)} />}
    </div>
  )
}
function Stage({ index, bench }: { index: number; bench: Bench }) {
  const { quest, page, known, fixed, act, can, change } = bench
  const stage = quest.stages[index]!
  const at = ['stages', index]
  const removable = !fixed && can((text) => deeds.removeStage(text, quest, index))
  return (
    <Part at={at} page={page}>
      <header className="flex flex-wrap items-baseline gap-x-3">
        <span className="tabular-nums text-dim">{index + 1}</span><h5 className="flex-1 text-lg font-bold" title={stage.id}>{words(stage.id, known)}</h5>
        {!fixed && (
          <span className="flex gap-1">
            {index > 0 && <button type="button" className="btn px-2" aria-label={`${words(stage.id, known)} earlier`} title="Earlier" onClick={() => change({ at: ['stages'], swap: index - 1 })}>↑</button>}
            {index < quest.stages.length - 1 && <button type="button" className="btn px-2" aria-label={`${words(stage.id, known)} later`} title="Later" onClick={() => change({ at: ['stages'], swap: index })}>↓</button>}
            {quest.stages.length > 1 && <button type="button" className="btn px-2" disabled={!removable} aria-label={`Remove ${words(stage.id, known)}`} title={removable ? 'Remove this step' : 'Other steps lead here, and it leads to several places. Change one of the two first'} onClick={() => act((text) => deeds.removeStage(text, quest, index))}>✕</button>}
          </span>
        )}
        <button type="button" className="text-sm text-dim hover:text-jade" title="Show this place in the file" onClick={() => bench.of.onLine(page.lineOf(at))}>line {page.lineOf(at)}</button>
      </header>
      <p className="mb-3 text-lg"><Words text={stage.journal} fixed={fixed} label="What the journal says" empty="What does the journal say at this point?" onDone={(to) => change({ at: [...at, 'journal'], set: to || undefined })} /></p>
      <ul className="grid gap-3">
        {stage.objectives.map((o, i) => {
          const here = [...at, 'objectives', i]
          const flag = (key: 'optional' | 'hidden' | 'must-hold', name: string, title: string) => <Tick on={o[key]} name={name} title={title} fixed={fixed} onChange={(on) => change({ at: [...here, key], set: on || undefined })} />
          return (
            <li key={o.id} data-line={page.lineOf(here)} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-1.5">
              <span aria-hidden className={`mt-1 size-3.5 rounded-sm border-2 ${o.optional ? 'border-dashed border-dim' : 'border-jade'}`} />
              <div className="grid gap-0.5">
                <div className="flex flex-wrap items-baseline gap-x-2"><b className="min-w-0"><Words text={o.text} fixed={fixed} label="What there is to do" onDone={(to) => change({ at: [...here, 'text'], set: to })} /></b>
                  {flag('optional', 'optional', 'The step is done without it')}{flag('hidden', 'hidden', 'The journal shows it only once it is done')}{flag('must-hold', 'has to stay so', 'Checked anew until the step is closed')}
                  {!fixed && stage.objectives.length > 1 && <button type="button" className="ml-auto text-dim hover:text-blood" aria-label={`Remove: ${o.text}`} title="Remove it" onClick={() => change({ at: [...at, 'objectives'], remove: i })}>✕</button>}</div>
                <When value={o.done} bench={bench} before="done when " onChange={(done, name) => change({ at: [...here, 'done'], set: done }, name)} />
              </div>
            </li>
          )
        })}
      </ul>
      {!fixed && <div className="mt-3"><Adder label="Something else to do in this step" onAdd={(it) => act((text) => deeds.addObjective(text, quest, index, it, known))} /></div>}
      <Ways index={index} bench={bench} />
    </Part>
  )
}
function End({ index, bench }: { index: number; bench: Bench }) {
  const { quest, page, known, fixed, act, change } = bench
  const end = quest.outcomes[index]!
  const at = ['outcomes', index]
  const free = !fixed && quest.outcomes.length > 1
  const from = quest.stages.filter((_, i) => waysOf(quest, i).ways.some((way) => way.outcome === end.id))
  return (
    <Part at={at} page={page} className={end.status === 'failed' ? 'border-l-4 border-l-blood' : 'border-l-4 border-l-jade'}>
      <header className="flex items-baseline gap-2"><h5 className="flex-1 text-lg font-bold">{words(end.id, known)}</h5>
        {free && <button type="button" className="text-dim hover:text-blood disabled:opacity-40" disabled={from.length > 0} aria-label={`Remove ${words(end.id, known)}`} title={from.length > 0 ? 'A step still leads here' : 'Remove this end'} onClick={() => act((text) => deeds.removeOutcome(text, quest, index))}>✕</button>}</header>
      <p><Words text={end.text} fixed={fixed} label="How it ends" empty="What does the journal say about this end?" onDone={(to) => change({ at: [...at, 'text'], set: to || undefined })} /></p>
      <p className="my-1 text-sm text-dim">{from.length > 0 ? `from ${from.map((s) => words(s.id, known)).join(', ')}` : 'No step leads here. Perhaps a conversation does.'}</p>
      {!fixed && (
        <div className="my-1.5 flex flex-wrap items-center gap-2">
          <span className="w-32"><Pick label="How it counts" value={end.status} options={[{ value: 'completed', label: 'Completed' }, { value: 'failed', label: 'Failed' }]} onPick={(v) => change({ at: [...at, 'status'], set: v === 'failed' ? v : undefined })} /></span>
          <label className="flex items-center gap-1.5 text-sm text-dim" title="What it is worth in experience. 1 is the usual, 0 nothing">worth <input key={end.worth} type="number" min={0} step={0.5} className="field w-20" defaultValue={end.worth} onBlur={(e) => { const n = e.target.valueAsNumber; if (n >= 0 && n !== end.worth) change({ at: [...at, 'worth'], set: n === 1 ? undefined : n }) }} /></label>
        </div>
      )}
      <What at={at} list={end.effects} bench={bench} />
    </Part>
  )
}
const What = ({ at, list, bench: { known, fixed, change } }: { at: readonly (string | number)[]; list: readonly Effect[]; bench: Bench }) => (
  <Effects list={list} known={known} fixed={fixed} onChange={(i, set, flag) => change({ at: [...at, 'effects', i], set }, flag)} onAdd={(insert, flag) => change({ at: [...at, 'effects'], insert }, flag)} onRemove={(remove) => change({ at: [...at, 'effects'], remove })} />
)
function Beginning({ bench }: { bench: Bench }) {
  const { quest, page, known, fixed, change } = bench
  const starters = known.doers.get(`${quest.id} start`) ?? []
  return (
    <Part at={quest.start ? ['start'] : []} page={page}>
      <h5 className="text-lg font-bold">How it begins</h5>
      {starters.length > 0 && <p>Through <By list={starters} of={bench.of} /></p>}
      {quest.start && <div className="flex items-start gap-2"><div className="flex-1"><When value={quest.start} bench={bench} before={`${starters.length > 0 ? 'or by itself' : 'by itself'}, when `} onChange={(start, flag) => change({ at: ['start'], set: start }, flag)} /></div>{!fixed && <button type="button" className="btn px-2" title="It no longer begins by itself" aria-label="It no longer begins by itself" onClick={() => change({ at: ['start'], set: undefined })}>✕</button>}</div>}
      {!quest.start && starters.length === 0 && <p className="text-dim"><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-[#d9b45f]" />Nothing begins it yet: an answer in a conversation can, or it begins by itself.</p>}
      {!fixed && !quest.start && <div className="mt-2"><Adder label="By itself, as soon as this is so" onAdd={(flag) => change({ at: ['start'], set: { state: NEW_FLAG } }, flag)} /></div>}
    </Part>
  )
}
function Needs({ bench }: { bench: Bench }) {
  const { quest, page, known, fixed, change } = bench
  if (fixed && quest.needs.length === 0) return null
  const free = known.things.character.filter((it) => !quest.needs.some((n) => n.character === it.id))
  return (
    <Part at={quest.needs.length > 0 ? ['needs'] : []} page={page}>
      <h5 className="text-lg font-bold">Whom it cannot do without</h5>
      <ul className="grid gap-1.5">
        {quest.needs.map((need, i) => (
          <li key={need.character} className="flex flex-wrap items-center gap-x-2 gap-y-1"><b>{known.name(need.character)}</b>
            <span className="min-w-0 flex-1 basis-52"><Words text={need.because ?? ''} fixed={fixed} label="What the journal says if they are gone" empty="What does the journal say if they are gone?" onDone={(to) => change({ at: ['needs', i, 'because'], set: to || undefined })} /></span>
            {fixed ? need.otherwise && <span className="text-sm text-dim">then: {words(need.otherwise, known)}</span> : <span className="w-52"><Pick label="And then" value={quest.stages.find((s) => s.id === need.otherwise || s.id.startsWith(`${need.otherwise}~`))?.id ?? need.otherwise ?? ''} empty="Then it has failed" options={quest.stages.map((s) => ({ value: s.id, label: `Goes on: ${words(s.id, known)}` }))} onPick={(v) => change({ at: ['needs', i, 'otherwise'], set: v || undefined })} /></span>}
            {!fixed && <button type="button" className="text-dim hover:text-blood" aria-label={`It can do without ${known.name(need.character)}`} title="It can do without them" onClick={() => change({ at: ['needs'], remove: i })}>✕</button>}
          </li>
        ))}
      </ul>
      {!fixed && free.length > 0 && <div className="mt-2 w-64"><Pick label="Somebody it needs" value="" empty="Add somebody" options={free.map((it) => ({ value: it.id, label: it.name, title: it.summary }))} onPick={(character) => { if (character) change({ at: ['needs'], insert: { character } }) }} /></div>}
    </Part>
  )
}
function Late({ bench }: { bench: Bench }) {
  const { quest, page, known, fixed, act, change } = bench
  if (fixed && quest['lock-outs'].length === 0) return null
  return (
    <Part at={quest['lock-outs'].length > 0 ? ['lock-outs'] : []} page={page}>
      <h5 className="text-lg font-bold">When it is too late</h5>
      <ul className="grid gap-3">
        {quest['lock-outs'].map((it, i) => (
          <li key={it.id} className="grid gap-0.5">
            <div className="flex flex-wrap items-baseline gap-2"><b className="flex-1"><Words text={it.because} fixed={fixed} label="What the journal says then" onDone={(to) => change({ at: ['lock-outs', i, 'because'], set: to })} /></b>
              <Tick on={it.warned} name="told beforehand" title="The player is told that this can happen" fixed={fixed} onChange={(on) => change({ at: ['lock-outs', i, 'warned'], set: on || undefined })} />
              {!fixed && <button type="button" className="text-dim hover:text-blood" aria-label={`Remove: ${it.because}`} title="Remove it" onClick={() => change({ at: ['lock-outs'], remove: i })}>✕</button>}</div>
            <When value={it.when} bench={bench} before="when " onChange={(when, flag) => change({ at: ['lock-outs', i, 'when'], set: when }, flag)} />
            <div className="flex flex-wrap items-baseline gap-2 text-dim"><Tick on={it.warning === false} name="a surprise" title="The game says nothing before a step that makes this happen, such as leaving a place" fixed={fixed} onChange={(on) => change({ at: ['lock-outs', i, 'warning'], set: on ? false : undefined })} />
              {it.warning !== false && <span className="flex-1">Asked before such a step: <Words text={it.warning ?? `“${quest.name}” will fail.`} fixed={fixed} label="What the game says beforehand" onDone={(to) => change({ at: ['lock-outs', i, 'warning'], set: to || undefined })} /></span>}</div>
            <What at={['lock-outs', i]} list={it.effects} bench={bench} />
          </li>
        ))}
      </ul>
      {!fixed && <div className="mt-2"><Adder label="Why could it be too late? Such as: The boat has left" onAdd={(it) => act((text) => deeds.addLockOut(text, quest, it, known))} /></div>}
    </Part>
  )
}

function Whole({ page, text, known, told, source, of }: { page: Page; text: string; known: Known; told: Told; source: string; of: QuestDoings }) {
  const { quest } = page
  if (!quest) return <article data-line={page.line} className="rounded-lg border border-blood bg-panel p-4"><h3 className="title text-2xl">{page.id}</h3><p>This quest cannot be read. <button type="button" className="underline underline-offset-4" onClick={() => of.onLine(page.line)}>The text</button> shows what is wrong:</p><ul>{page.faults.map((it, i) => <li key={i} className={BAD}>{it}</li>)}</ul></article>
  const act: Bench['act'] = (step) => {
    const next = step(text)
    if (next !== null && next !== text) of.onText(tidy(text, next, told, source))
  }
  const change: Bench['change'] = (it, flag) => act((now) => {
    if (flag === undefined) return deeds.change(now, quest, it)
    const made = addFlag(now, flag, known)
    return deeds.change(made.text, quest, named(it, made.id))
  })
  const bench: Bench = { known, fixed: of.fixed, quest, page, of, act, can: (step) => step(text) !== null, change }
  const go = (id: string) => {
    const stage = quest.stages.findIndex((s) => s.id === id)
    const at = id === LOST ? (quest['lock-outs'].length > 0 ? 'lock-outs' : 'needs') : stage >= 0 ? `stages.${stage}` : `outcomes.${quest.outcomes.findIndex((o) => o.id === id)}`
    const part = document.querySelector(`[data-part="${CSS.escape(`${page.id} ${at}`)}"]`)
    part?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    part?.animate?.([{ borderColor: '#58c9b4' }, {}], 1600)
  }
  const { fixed } = of
  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-3" data-quest={quest.id}>
      <header data-line={page.line}>
        <h3 className="title text-3xl"><Words text={quest.name} fixed={fixed} label="Name of the quest" onDone={(to) => change({ at: ['name'], set: to })} /></h3>
        <p className="text-dim"><Words text={quest.summary} fixed={fixed} label="What it is about" title="What it is about, for us. Players do not see it" onDone={(to) => change({ at: ['summary'], set: to })} /></p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <Tick on={quest['not-built-yet']} name="only planned" title="What is still missing is a note, not a mistake" fixed={fixed} onChange={(on) => change({ at: ['not-built-yet'], set: on || undefined })} />
          <Tick on={quest.main} name="main quest" title="It has to stay possible, whoever dies" fixed={fixed} onChange={(on) => change({ at: ['main'], set: on || undefined })} />
          <Tick on={quest.reopens} name="can begin again" title="An effect may open it again after its end" fixed={fixed} onChange={(on) => change({ at: ['reopens'], set: on || undefined })} />
          {fixed ? quest['part-of'] && <span className="text-sm text-dim">part of {known.name(quest['part-of'])}</span> : (known.things.quest.length > 1 || quest['part-of']) && <span className="w-64"><Pick label="Part of" value={quest['part-of'] ?? ''} options={[{ value: '', label: 'Stands on its own' }, ...known.things.quest.filter((it) => it.id !== quest.id).map((it) => ({ value: it.id, label: `Part of ${known.name(it.id)}` }))]} onPick={(v) => change({ at: ['part-of'], set: v || undefined })} /></span>}
          {fixed ? quest.visibility !== 'normal' && <span className="text-sm text-dim">{quest.visibility}</span> : <span className="w-64"><Pick label="In the journal" value={quest.visibility} options={[{ value: 'normal', label: 'In the journal from the start' }, { value: 'surprise', label: 'Shows itself when completed' }, { value: 'secret', label: 'Secret until it is revealed' }]} onPick={(v) => change({ at: ['visibility'], set: v === 'normal' ? undefined : v })} /></span>}
        </div>
        {quest.names.map((it, i) => (
          <div key={i} className="mt-1.5" data-line={page.lineOf(['names', i])}>
            <b className="title text-xl"><Words text={it.name} fixed={fixed} label="Another name of the quest" onDone={(to) => change({ at: ['names', i, 'name'], set: to })} /></b>
            <When value={it.when} bench={bench} before="is its name if " onChange={(to, flag) => change({ at: ['names', i, 'when'], set: to }, flag)} />
          </div>
        ))}
      </header>
      <Map quest={quest} known={known} onGo={go} />
      <div className="grid items-start gap-3 lg:grid-cols-2"><Beginning bench={bench} /><Needs bench={bench} /></div>
      <Title>Steps</Title>
      {quest.stages.map((s, i) => <Stage key={s.id} index={i} bench={bench} />)}
      {!fixed && <Adder label="One more step. What is there to do in it?" button="Add a step" onAdd={(it) => act((now) => deeds.addStage(now, quest, it, known))} />}
      <Title>Ends</Title>
      <div className="grid items-start gap-3 lg:grid-cols-2">{quest.outcomes.map((o, i) => <End key={o.id} index={i} bench={bench} />)}</div>
      {!fixed && <Adder label="Another end. How does it end?" button="Add an end" onAdd={(it) => act((now) => deeds.addOutcome(now, quest, it))} />}
      <Late bench={bench} />
    </article>
  )
}
/** All quests of a file. `source`: the file as the story knows it, seen from the folder "stories". */
export function Quests({ text, known, told, source, of }: { text: string; known: Known; told: Told; source: string; of: QuestDoings }) {
  const pages = useMemo(() => questsIn(text), [text])
  return <>{pages.map((page) => <Whole key={page.id} page={page} text={text} known={known} told={told} source={source} of={of} />)}</>
}
