// Enemies in sight: what each of them knows, and what the player wants to do about it. And the moment in which a fight begins.
import { Frame, Plank, toUi } from '@fukuro/ui'
import { useEffect, useRef, type RefObject } from 'react'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'

/** Runs in every picture as long as it is there. */
function useEveryPicture(run: () => void, on = true): void {
  const latest = useRef(run)
  latest.current = run
  useEffect(() => {
    if (!on) return
    let frame = requestAnimationFrame(function follow() { latest.current(); frame = requestAnimationFrame(follow) })
    return () => cancelAnimationFrame(frame)
  }, [on])
}
/** Closed: they know nothing. It fills from below while they look at somebody. */
function Eye({ full }: { full: number }) {
  const id = `eye-${Math.round(full * 100)}`
  if (full <= 0) return <svg viewBox="0 0 40 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M4 9c8 10 24 10 32 0M9 14l-3 5M20 17v5M31 14l3 5" /></svg>
  return (
    <svg viewBox="0 0 40 24" aria-hidden>
      <clipPath id={id}><rect x="0" y={22 - 20 * full} width="40" height="24" /></clipPath>
      <path d="M3 12C10 1 30 1 37 12 30 23 10 23 3 12Z" fill="#0b1214cc" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M3 12C10 1 30 1 37 12 30 23 10 23 3 12Z" fill="currentColor" clipPath={`url(#${id})`} />
      <circle cx="20" cy="12" r="4.6" fill="#0b1214" />
    </svg>
  )
}
/** An eye over the head of every enemy who may notice somebody. */
export function Eyes({ studio, tale }: { studio: Studio; tale: Tale }) {
  const ref = useRef<HTMLDivElement>(null)
  const { eyes } = tale
  useEveryPicture(() => {
    for (const it of (ref.current?.children ?? []) as Iterable<HTMLElement>) {
      const at = studio.stage?.overHead(it.dataset['eye']!)
      it.style.visibility = at ? '' : 'hidden'
      if (at) it.style.transform = `translate(${toUi(at.x)}px, ${toUi(at.y)}px) translate(-50%, -110%)`
    }
  }, eyes.length > 0)
  if (eyes.length === 0) return null
  return <div ref={ref} className="g-eyes">{eyes.map(({ id, full }) => <span key={id} className="g-eye" data-eye={id} role="img" aria-label={`${tale.nameOf(id)}: ${full <= 0 ? 'has not noticed you' : full < 0.5 ? 'is looking your way' : full < 1 ? 'comes to look' : 'has noticed you'}`} data-shut={full <= 0 || undefined} data-half={(full >= 0.5 && full < 1) || undefined} data-sure={full >= 1 || undefined}><Eye full={full} /></span>)}</div>
}
/** The surprise round: who can do nothing yet has a closed eye over the head, as before the fight. Not while somebody aims: there stand the chances. */
export function Unaware({ studio }: { studio: Studio }) {
  const ref = useRef<HTMLDivElement>(null)
  const { shown } = studio.session!.snapshot
  const { encounter, creatures } = shown
  const { armed, hit, looksAt } = studio.commander!
  const all = armed || hit?.actor || looksAt() ? [] : (encounter?.unaware ?? []).filter((id) => encounter!.positions[id] && !creatures[id]?.dead)
  useEveryPicture(() => {
    for (const it of (ref.current?.children ?? []) as Iterable<HTMLElement>) {
      const at = studio.stage?.overHead(it.dataset['eye']!)
      it.style.visibility = at ? '' : 'hidden'
      if (at) it.style.transform = `translate(${toUi(at.x)}px, ${toUi(at.y)}px) translate(-50%, -110%)`
    }
  }, all.length > 0)
  if (all.length === 0) return null
  return <div ref={ref} className="g-eyes">{all.map((id) => <span key={id} className="g-unaware" data-eye={id} data-ours={creatures[id]!.side === 'heroes' || undefined}><Eye full={0} /><b>Surprised</b></span>)}</div>
}
/** Time stands still. The camera and the table stay as they are. */
export function MeetingPlate({ studio, tale }: { studio: Studio; tale: Tale }) {
  const meeting = tale.meeting!
  const { title, lines } = tale.meetingWords!
  const strike = meeting.do === 'strike'
  const party = studio.desk!.party.length > 1
  return (
    <div className="g-meet" data-does={meeting.do}>
      <Frame kind="small" role="group" aria-label={title} className="g-ask">
        <h3>{title}</h3>
        <div role="status">{lines.map((line) => <p key={line}>{line}</p>)}</div>
        {strike && (party || meeting.foes.length > 1) && (
          <div className="pick">
            {party && <button type="button" className="btn" title="Somebody else strikes (Tab)" onClick={() => tale.nextStriker()}>Other hero</button>}
            {meeting.foes.length > 1 && <button type="button" className="btn" title="At somebody else (T)" onClick={() => tale.nextStruck()}>Other enemy</button>}
          </div>
        )}
        <div className="to">
          {strike ? <Plank title="Enter" onClick={() => tale.strikeNow()}>Begin the fight</Plank> : <><Plank title="Enter" onClick={() => tale.sneakUp()}>{tale.sneaking ? 'Sneak on' : 'Sneak up'}</Plank><Plank title="Choose who strikes, and at whom (X)" onClick={() => tale.planStrike()}>Strike first</Plank></>}
          {(strike || !tale.sneaking) && <button type="button" className="btn" title="Esc" onClick={() => tale.goOnWalking()}>{strike ? 'Not yet' : 'Walk on'}</button>}
        </div>
      </Frame>
    </div>
  )
}
/** The line from whoever began it to whom it was about. A press anywhere goes on. */
export function Overture({ studio }: { studio: Studio }) {
  const line: RefObject<SVGLineElement | null> = useRef(null)
  const { by, whom } = studio.overture.now!.why
  const both = by !== null && whom !== null && by !== whom
  useEveryPicture(() => {
    const [a, b] = both ? [studio.stage?.screen(by), studio.stage?.screen(whom)] : []
    if (!line.current) return
    line.current.style.visibility = a && b ? '' : 'hidden'
    if (a && b) for (const [name, value] of [['x1', a.x], ['y1', a.y], ['x2', b.x], ['y2', b.y]] as const) line.current.setAttribute(name, String(toUi(value)))
  }, both)
  return <button type="button" className="g-overture" data-ui-skip tabIndex={-1} aria-label="Go on" onClick={() => studio.overture.end()}>{both && <svg aria-hidden><line ref={line} pathLength={1} /></svg>}</button>
}
