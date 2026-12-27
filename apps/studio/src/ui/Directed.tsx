// What a fight is about besides blows: its goals, work that takes rounds, places that are good for something, and what enemies have in mind.
import { toUi } from '@fukuro/ui'
import { currentActor } from '@fukuro/rules'
import { sentenceText, type Reading } from '@fukuro/crpg'
import type { Point2 } from '@fukuro/render'
import { useEffect, useRef, type ReactNode } from 'react'
import { content, type Studio } from '../studio.ts'
import type { Tale } from '../story/tale.ts'
import './directed.css'

/** Keeps its children where something is on the screen while the camera moves. */
function Pinned({ className, where, children }: { className: string; where: (key: string) => { x: number; y: number } | null; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const ask = useRef(where)
  ask.current = where
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      for (const it of ref.current?.children ?? []) {
        const at = ask.current((it as HTMLElement).dataset['pin']!)
        ;(it as HTMLElement).style.visibility = at ? '' : 'hidden'
        if (at) (it as HTMLElement).style.translate = `${toUi(at.x).toFixed(1)}px ${toUi(at.y).toFixed(1)}px`
      }
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [])
  return <div ref={ref} className={className}>{children}</div>
}
/** A small sign on each place the party knows of. Pointing at it says what it is good for. */
export function PlaceMarks({ studio, tale }: { studio: Studio; tale: Tale }) {
  const places = tale.placesSeen
  if (places.length === 0) return null
  const middle = (key: string): Point2 | null => { const p = places.find((it) => it.key === key); return p ? { x: p.at[0], y: p.at[1], height: p.height ?? 0 } : null }
  return (
    <Pinned className="place-marks" where={(key) => { const at = middle(key); return at ? studio.stage?.toScreen(at) ?? null : null }}>
      {places.map((p) => <span key={p.key} data-pin={p.key} data-clear={tale.placesClear || undefined}><i title={tale.meaningOf(p)}>{tale.signOf(p)}</i><b>{p.name ? <>{p.name}<br /></> : null}<small>{tale.meaningOf(p)}</small></b></span>)}
    </Pinned>
  )
}
/** Thoughts above the heads of enemies, as far as somebody can read them. */
export function FightMarks({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { thoughts } = tale
  const { shown } = studio.session!.snapshot
  const current = shown.encounter ? currentActor(shown.encounter) : null
  return (
    <>
      <PlaceMarks studio={studio} tale={tale} />
      <Pinned className="thoughts" where={(id) => studio.stage?.screen(id) ?? null}>
        {Object.entries(thoughts).map(([id, thought]) => <div key={id} data-pin={id} data-now={id === current || undefined}><Bubble thought={thought} /></div>)}
      </Pinned>
    </>
  )
}
function Bubble({ thought: { now, old } }: { thought: Reading }) {
  if (!now) return <p className="thought" data-silent aria-label="Silence">…</p>
  return <p className="thought">{old && <s key={`old ${JSON.stringify(old)}`}>{sentenceText(old)}</s>}<span key={JSON.stringify(now)}>{sentenceText(now)}</span></p>
}
/** Goals, and everything that takes rounds: who does it, how far it is, and that it can be broken off. */
export function Aims({ studio }: { studio: Studio }) {
  const goals = studio.tale?.goals ?? []
  const { work, session } = studio.commander!
  const { shown } = session.snapshot
  if (goals.length + work.length === 0 || session.score.open) return null
  const nameOf = (action: string | null, thing: string | null) => (action ? content.action(action).name : shown.encounter?.fixtures[thing ?? '']?.name ?? 'Work')
  return (
    <section className="aims panel" aria-label="What this fight is about">
      {goals.map((g) => <p key={g.text} data-then={g.then}><b>{g.text}</b>{g.left !== null && <small>{g.left === 0 ? 'this round' : g.left === 1 ? 'one more round' : `${g.left} more rounds`}</small>}</p>)}
      {work.map((w) => (
        <button key={w.who} type="button" data-side={shown.creatures[w.who]?.side === 'heroes' ? 'ours' : 'theirs'} onClick={() => studio.stage?.focus(w.who)} title="Whoever is hurt while doing this may lose it">
          <span>{shown.creatures[w.who]?.name}</span><b>{nameOf(w.action, w.thing)}</b>
          <span className="aims-pips" role="img" aria-label={`${w.of - w.left} of ${w.of} rounds done`}>{Array.from({ length: Math.max(1, w.of) }, (_, i) => <i key={i} data-done={i < w.of - w.left || undefined} />)}</span>
        </button>
      ))}
    </section>
  )
}
