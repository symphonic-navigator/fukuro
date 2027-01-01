// Enemies in sight: what each of them knows, and what the player wants to do about it. And the moment in which a fight begins.
import { Cap, Frame, Glyph, Key, toUi, Ways } from '@fukuro/ui'
import { useEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { symbolOf } from '../game/symbols.ts'
import { WAYS_IN_ROW } from '../story/meeting.ts'
import type { Tale } from '../story/tale.ts'
import { content, type Studio } from '../studio.ts'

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
/** Over the heads of enemies, as long as somebody sneaks: how the dice stand against each of them. */
export function Standings({ studio, tale }: { studio: Studio; tale: Tale }) {
  const ref = useRef<HTMLDivElement>(null)
  const { standings } = tale
  useEveryPicture(() => {
    for (const it of (ref.current?.children ?? []) as Iterable<HTMLElement>) {
      const at = studio.stage?.overHead(it.dataset['standing']!)
      it.style.visibility = at ? '' : 'hidden'
      if (at) it.style.transform = `translate(${toUi(at.x)}px, ${toUi(at.y)}px) translate(-50%, -10%)`
    }
  }, standings.length > 0)
  if (standings.length === 0) return null
  return <div ref={ref} className="g-eyes">{standings.map(({ id, tone, text, note }) => <span key={id} className="g-standing" data-standing={id} data-tone={tone} role="img" aria-label={`${tale.nameOf(id)}: ${text}. ${note}`}>{text}</span>)}</div>
}
/** How well one sneaks here, or where the player points: a chance before anybody has rolled, and after that what the dice are worth. */
export function Footing({ tale }: { tale: Tale }) {
  const { footing } = tale
  if (!footing) return null
  return <aside className="g-footing" data-tone={footing.tone} data-there={footing.there || undefined} role="status"><Glyph name="unseen" size="2em" /><span><b>{footing.title}</b><small>{footing.line}</small></span></aside>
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
/** What the first strike can be. Only what works against them from here: how it would go stands on the card. */
function Openers({ studio, tale }: { studio: Studio; tale: Tale }) {
  const { ways, way } = tale.plan ?? { ways: [], way: null }
  const lit = useRef<HTMLButtonElement>(null)
  const key = way?.ability.key
  useEffect(() => { lit.current?.scrollIntoView({ block: 'nearest' }) }, [key])
  if (ways.length === 0) return null
  return (
    <div className="g-openers no-keys" role="radiogroup" aria-label="With what" style={{ '--n': WAYS_IN_ROW } as CSSProperties}>
      {ways.map((it) => {
        const { ability } = it
        const symbol = symbolOf(ability, studio.session!.snapshot.state, content)
        return <button key={ability.key} ref={it === way ? lit : undefined} type="button" role="radio" aria-checked={it === way} data-opener={ability.key} title={ability.text} onClick={() => tale.chooseWay(ability.key)}><Glyph name={symbol.glyph} color={symbol.color} size="1.7em" /><span>{ability.name}</span>{(it.chance !== null || ability.left !== null) && <em>{it.chance !== null && <b>{it.chance}%</b>}{ability.left !== null && <small>{ability.left} left</small>}</em>}</button>
      })}
    </div>
  )
}
/** Time stands still. The camera and the table stay as they are. */
export function MeetingPlate({ studio, tale }: { studio: Studio; tale: Tale }) {
  const meeting = tale.meeting!
  const { title, lines } = tale.meetingWords!
  const strike = meeting.do === 'strike'
  const [party, enemies] = [tale.otherStrikers.length > 0, tale.otherStruck.length > 0]
  return (
    <div className="g-meet" data-does={meeting.do}>
      <Frame kind="small" role="group" aria-label={title} className="g-ask">
        <h3>{title}</h3>
        <div role="status">{lines.map((line) => <p key={line}>{line}</p>)}</div>
        {strike && <Openers studio={studio} tale={tale} />}
        {strike && (party || enemies) && (
          <div className="pick">
            {party && <button type="button" className="btn" title="Somebody else strikes (Tab)" onClick={() => tale.nextStriker()}><Cap name="rt" /> Other hero</button>}
            {enemies && <button type="button" className="btn" title="At somebody else (T)" onClick={() => tale.nextStruck()}>{studio.pad.active && !studio.pad.keys ? <Cap name="rb" /> : <Key>T</Key>} Other enemy</button>}
          </div>
        )}
        <Ways still ways={[
          strike ? { words: 'Begin the fight', run: () => tale.strikeNow() } : { words: tale.sneaking ? 'Sneak on' : 'Sneak up', run: () => tale.sneakUp() },
          ...(!strike && tale.canStrikeFirst ? [{ words: 'Strike first', title: 'Choose who strikes, at whom, and with what', run: () => tale.planStrike() }] : []),
          ...(strike || !tale.sneaking ? [{ words: strike ? 'Not yet' : 'Walk on', back: true, run: () => tale.goOnWalking() }] : []),
        ]} />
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
