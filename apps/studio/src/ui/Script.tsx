// A conversation to read, with everything it depends on beside it. A click on a text changes it.
import { useEffect, useMemo, useRef, useState } from 'react'
import { playsIn, reword, type Answer, type Beat, type Play, type Said } from '../screenplay.ts'

interface Doings { fixed: boolean; onReword(id: string, to: string): void; onGo(name: string): void; onLine(line: number): void }

/** A text that turns into a field. Enter keeps it, Escape does not. */
function Words({ id, text, className = '', of }: { id: string; text: string; className?: string; of: Doings }) {
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null) return of.fixed ? <span className={className}>{text}</span> : <button type="button" className={`rounded text-left hover:bg-raised ${className}`} title="Click to change what is said" onClick={() => setDraft(text)}>{text}</button>
  const done = () => { if (draft.trim() && draft.trim() !== text) of.onReword(id, draft); setDraft(null) }
  return <textarea autoFocus rows={Math.min(8, Math.ceil(draft.length / 70) + 1)} className="field w-full" aria-label="What is said" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done}
    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done() } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') done(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(null) } }} />
}
const If = ({ when }: { when?: string | undefined }) => (when ? <span className="text-sm text-[#d9b45f]">if {when}</span> : null)
function To({ to, word, of }: { to: string; word?: string | undefined; of: Doings }) {
  return <span className="whitespace-nowrap text-sm">{word && <span className="text-dim">{word} </span>}{to === 'end' ? <span className="text-dim">→ end</span> : <button type="button" className="text-jade underline decoration-line underline-offset-4 hover:decoration-jade" onClick={() => of.onGo(to)}>→ {to.replaceAll('-', ' ')}</button>}</span>
}
const Does = ({ does }: { does: readonly string[] }) => (does.length === 0 ? null : <p className="text-sm text-[#b9a7f0]">{does.join('; ')}</p>)

const Line = ({ said, of }: { said: Said; of: Doings }) => <div><b className="text-[#f0c987]">{said.who}</b> <If when={said.when} /><div className="text-lg"><Words id={said.id} text={said.text} of={of} /></div></div>
function Reply({ it, at, of }: { it: Answer; at: number; of: Doings }) {
  return (
    <li className="grid grid-cols-[1.5rem_minmax(0,1fr)] py-1">
      <span className="tabular-nums text-dim">{at + 1}</span>
      <div>{it.check && <b className="text-jade">[{it.check}] </b>}<Words id={it.id} text={it.text} of={of} />
        <div className="flex flex-wrap items-baseline gap-x-3"><If when={it.when} />{it.ways.map((way, i) => <To key={i} {...way} of={of} />)}{it.leaves && <span className="text-sm text-dim">→ leaves</span>}{it.once && <span className="text-sm text-dim">only once</span>}</div>
        <Does does={it.does} /></div>
    </li>
  )
}
function Scene({ beat, from, of }: { beat: Beat; from: readonly string[]; of: Doings }) {
  return (
    <section data-beat={beat.name} data-line={beat.line} className="scroll-mt-4 rounded-lg border border-line bg-panel p-4">
      <header className="mb-2 flex flex-wrap items-baseline gap-x-3"><h4 className="text-lg font-bold">{beat.name.replaceAll('-', ' ')}</h4>
        {from.length > 0 && <span className="text-sm text-dim">from {from.map((name, i) => <span key={name}>{i > 0 && ', '}<button type="button" className="hover:text-jade" onClick={() => of.onGo(name)}>{name.replaceAll('-', ' ')}</button></span>)}</span>}
        <button type="button" className="ml-auto text-sm text-dim hover:text-jade" title="Show this place in the file" onClick={() => of.onLine(beat.line)}>line {beat.line}</button></header>
      <div className="grid gap-2">{beat.said.map((said) => <Line key={said.id} said={said} of={of} />)}</div>
      <Does does={beat.does} />
      {beat.answers.length > 0 && <ol className="mt-3 border-t border-line pt-2">{beat.answers.map((it, i) => <Reply key={it.id} it={it} at={i} of={of} />)}</ol>}
      {beat.to !== undefined && <p className="mt-2"><To to={beat.to} of={of} /></p>}
    </section>
  )
}
function Whole({ play, of }: { play: Play; of: Doings }) {
  const from = useMemo(() => {
    const into = new Map<string, Set<string>>()
    for (const beat of play.beats) for (const to of [beat.to, ...beat.answers.flatMap((it) => it.ways.map((way) => way.to))]) if (to !== undefined) into.set(to, (into.get(to) ?? new Set()).add(beat.name))
    return into
  }, [play])
  return (
    <article className="grid gap-4">
      <header><h3 className="title text-3xl first-letter:uppercase">{play.title}</h3><p className="text-dim">{play.summary}</p>
        <ul className="mt-1">{play.begins.map((it, i) => <li key={i} className="flex flex-wrap items-baseline gap-x-2"><span className="text-sm text-dim">{i === 0 ? 'Begins' : it.when ? 'or' : 'otherwise'}</span><To to={it.to} of={of} /><If when={it.when} /></li>)}</ul></header>
      {play.beats.map((beat) => <Scene key={beat.name} beat={beat} from={[...(from.get(beat.name) ?? [])]} of={of} />)}
    </article>
  )
}

export function Script({ text, names, fixed, goal, onText, onLine }: { text: string; names: (id: string) => string; fixed: boolean; goal: { line: number; times: number }; onText(text: string): void; onLine(line: number): void }) {
  const ref = useRef<HTMLDivElement>(null)
  const plays = useMemo(() => playsIn(text, names), [text, names])
  const show = (element: Element | undefined | null) => {
    if (!element) return
    element.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    element.animate?.([{ borderColor: '#58c9b4' }, {}], 1600)
  }
  useEffect(() => {
    if (goal.line > 1) show([...ref.current!.querySelectorAll('[data-line]')].filter((it) => Number(it.getAttribute('data-line')) <= goal.line).at(-1))
  }, [goal.times])
  return (
    <div ref={ref} className="h-full overflow-y-auto bg-ground p-4 md:px-8"><div className="mx-auto grid max-w-3xl gap-8">
      {plays.length === 0 && <p className="text-dim">There is no conversation in this file that can be read. The text shows what is wrong.</p>}
      {plays.map((play, i) => <Whole key={play.id} play={play} of={{ fixed, onLine, onReword: (id, to) => { const next = reword(text, id, to); if (next !== null) onText(next) }, onGo: (name) => show(ref.current!.querySelectorAll('article')[i]?.querySelector(`[data-beat="${CSS.escape(name)}"]`)) }} />)}
    </div></div>
  )
}
