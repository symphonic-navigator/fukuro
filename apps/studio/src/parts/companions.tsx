/** @jsxImportSource @fukuro/game */
// What people think of the player and of each other. The closer they stand on the chart, the fonder they are. What the game does not show is not in the data.
import { definePart, type Acquaintance, type PartProps, type Regard } from '@fukuro/game'
import { useLayoutEffect, useRef, useState, type ReactNode, type WheelEvent } from '@fukuro/game/react'
import { Cap, Face, Glyph, hears, lightUp, Lines, Page, Scale, signed, toneOf, useHand, type Control, type GlyphName } from '@fukuro/game/ui'

type Props = PartProps<'companions'>
type Data = Props['data']
/** Whose eyes, or towards whom. Null: the player. */
type Who = string | null

/** So many fit on the chart. The others stand below it. */
const ROUND = 7
/** The player stands at the bottom, everybody else around them, in parts of a hundred of the chart. */
const HOME = { x: 50, y: 86 }
const WIDE = 43, HIGH = 82
/** Where somebody stands who shows no number. */
const UNKNOWN = 0.72
const spot = (angle: number, far: number) => ({ x: HOME.x + Math.cos((angle * Math.PI) / 180) * far * WIDE, y: HOME.y + Math.sin((angle * Math.PI) / 180) * far * HIGH })
/** With some numbers less is better: then the good steps lie below the bad ones. */
const isTurned = ({ steps }: Regard) => steps.some((a) => a.good === true && steps.some((b) => b.good === false && b.at > a.at))
/** Close to the player is close to the heart. It never gets so close that the faces touch. */
const farAt = (of: Regard, value: number) => { const share = Math.min(1, Math.max(0, (value - of.min) / (of.max - of.min || 1))); return 0.36 + (isTurned(of) ? share : 1 - share) * 0.64 }
const farOf = (of: Regard | null) => (of === null || of.value === null ? UNKNOWN : farAt(of, of.value))
const standing = (of: Regard) => [of.step, of.value === null ? null : signed(of.value).replace(/^\+0$/, '0')].filter(Boolean).join(' ')
/** What one thinks of the other. */
const between = (data: Data, value: string, from: string, toward: Who): Regard | null => data.people.find((it) => it.key === from)?.regards.find((it) => it.value === value && it.toward === toward)?.now ?? null
/** Rolling the wheel over something that does not scroll moves the text. */
const rolls = (event: WheelEvent) => { const to = event.currentTarget.parentElement?.querySelector('.g-bond-text'); if (to) to.scrollTop += event.deltaY }
const Portrait = ({ of: { id } }: { of: { id: string | null } }) => <span className="g-bond-face">{id ? <Face id={id} /> : <Glyph name="person" size="60%" />}</span>

interface Sight { data: Data; value: string; eyes: Who; open: string }
function Chart({ data, value, eyes, open, onPick }: Sight & { onPick: (key: Who, byButton: boolean) => void }) {
  const around: Who[] = data.people.slice(0, ROUND).map((it) => (it.key === eyes ? null : it.key))
  // Whoever stands below the chart changes places with the last one while they are looked at.
  if (eyes === null && !around.includes(open)) around[around.length - 1] = open
  if (eyes !== null && !around.includes(null)) around[around.length - 1] = null
  const span = Math.min(150, (around.length - 1) * 75)
  const seen = (who: Who) => (eyes === null ? between(data, value, who!, null) : between(data, value, eyes, who))
  const person = (who: Who) => (who === null ? { ...data.you, gone: null } : data.people.find((it) => it.key === who)!)
  const places = around.map((who, i) => ({ who, regard: seen(who), ...spot(-90 - span / 2 + (around.length > 1 ? (span / (around.length - 1)) * i : 0), farOf(seen(who))) }))
  const rings = places.find((it) => it.regard?.value != null)?.regard ?? null
  const lines = eyes !== null ? [] : places.flatMap((a) => places.filter((b) => b !== a).flatMap((b) => {
    const it = person(a.who).gone || person(b.who).gone ? null : between(data, value, a.who!, b.who)
    // Only what is worth a look: everybody of whomever is open, and strong feelings.
    return it && (it.good !== null || a.who === open || b.who === open) ? [{ key: `${a.who} ${b.who}`, tone: toneOf(it.good), d: `M${a.x} ${a.y}L${(a.x + b.x) / 2} ${(a.y + b.y) / 2}` }] : []
  }))
  // The names of the steps stand where nobody does.
  const gap = around.length === 1 ? -50 : around.length % 2 === 0 ? -90 : -90 + span / (around.length - 1) / 2
  const center = person(eyes)
  return (
    <div className="g-chart" data-many={around.length > 4 || undefined} data-ui-group="people">
      {rings?.steps.map((s) => { const far = farAt(rings, s.at); const { x, y } = spot(gap, far); return [
        <i key={s.name} className="ring" data-tone={toneOf(s.good)} style={{ width: `${far * WIDE * 2}%`, height: `${far * HIGH}%`, bottom: `${100 - HOME.y}%` }} />,
        <span key={`${s.name} name`} className="ring-name" style={{ left: `${x}%`, top: `${y}%` }}>{s.name}</span>] })}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {lines.map((it) => <path key={it.key} className="between" data-tone={it.tone} d={it.d} />)}
        {places.filter((it) => !person(it.who).gone).map((it) => <path key={it.who ?? ''} data-tone={toneOf(it.regard?.good ?? null)} d={`M${HOME.x} ${HOME.y}L${it.x} ${it.y}`} />)}
      </svg>
      <div className="g-bond" data-center style={{ left: `${HOME.x}%`, top: `${HOME.y}%` }}><Portrait of={center} /><span className="plate"><b>{center.name}</b></span></div>
      {places.map(({ who, regard, x, y }) => {
        const { name, gone } = person(who)
        const at = who === open && eyes === null
        return (
          <button type="button" key={who ?? ''} className="g-bond" data-who={who ?? ''} {...(eyes === null ? { 'data-about': who } : {})} data-on={at || undefined} data-gone={gone ? '' : undefined} data-ui-start={at || (eyes !== null && who === null) ? '' : undefined}
            data-deed={eyes === null ? 'Read' : who === null ? 'Your own eyes' : 'Through these eyes'} aria-label={[name, gone ?? (regard && standing(regard))].filter(Boolean).join(', ')} style={{ left: `${x}%`, top: `${y}%` }} onClick={(event) => onPick(who, event.detail === 0)}>
            <Portrait of={person(who)} /><span className="plate"><b>{name}</b>{gone ? <small>{gone}</small> : regard && standing(regard) && <small data-tone={toneOf(regard.good)}>{standing(regard)}</small>}</span>
          </button>
        )
      })}
    </div>
  )
}
function Entry({ of, data, value, onBack }: { of: Acquaintance; data: Data; value: string; onBack: () => void }) {
  const text = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { if (text.current) text.current.scrollTop = 0 }, [of.key, value])
  const back = hears({ 'ui-back': onBack, 'ui-turn': (by: 1 | -1) => { if (by < 0) onBack() } })
  const now = between(data, value, of.key, null)
  const next = now && now.value !== null && !isTurned(now) ? now.steps.find((s) => s.good && !s.on && s.at > now.value!) : undefined
  const learned = of.learned.filter((it) => it.value === value)
  const memories = of.memories.filter((it) => it.value === value)
  const others = data.people.filter((it) => it.key !== of.key && !it.gone).flatMap((it) => { const [theirs, back_] = [between(data, value, of.key, it.key), between(data, value, it.key, of.key)]; return [theirs, back_].some((r) => r && (r.good !== null || r.value !== 0)) ? [{ it, theirs, back: back_ }] : [] })
  const nameOf = (key: string) => data.people.find((it) => it.key === key)?.name ?? ''
  const part = (name: string, glyph: GlyphName, children: ReactNode) => <section key={name} className="g-bond-part" data-ui-turn="" data-ui-back="To the others" data-deed="" ref={back} aria-label={name}><h4><Glyph name={glyph} size="1.2em" />{name}</h4>{children}</section>
  return (
    <article className="g-bond-entry" aria-label={of.name}>
      <header onWheel={rolls}><Portrait of={of} /><div><h3>{of.name}</h3>{(of.gone || of.line) && <p className="g-soft">{of.gone ?? of.line}</p>}{of.id && <Lines at="companions.person" about={of.id} />}</div></header>
      <div className="g-bond-text" ref={text} data-ui-scroll="">
        {now && (now.step !== null || now.value !== null) && part(data.values.find((it) => it.id === value)?.name ?? '', 'heart', <>
          <p className="stands" data-tone={toneOf(now.good)}><b>{now.step}</b>{now.value !== null && <b className="number">{standing({ ...now, step: null })}</b>}</p>
          <Scale of={now} big />
          {next && !of.gone && <p className="g-soft">{next.at - now.value!} more to “{next.name}”.</p>}
        </>)}
        {part('What you have found out', 'eye', learned.length === 0 ? <p className="g-soft">You have not seen {of.name} care about anything yet.</p> : <>
          {[true, false, null].map((good) => { const list = learned.filter((it) => it.good === good); return list.length > 0 && <p key={String(good)}><span data-tone={toneOf(good)}>{good === null ? 'Minds' : good ? 'Likes' : 'Dislikes'}</span> {list.map((it) => it.name).join(', ')}</p> })}
        </>)}
        {part(`What ${of.name} remembers`, 'scroll', memories.length === 0 ? <p className="g-soft">Nothing worth keeping yet.</p> : <ul className="memories">{memories.map((it, i) => (
          <li key={i}>
            {it.by !== null ? <b data-tone={toneOf(it.good)}>{it.by}</b> : <svg viewBox="0 0 12 12" data-tone={toneOf(it.good)} role="img" aria-label={it.good === null ? 'moved' : it.good ? 'for the better' : 'for the worse'}><path d={it.good === false ? 'M6 10.5 1.5 4h9Z' : 'M6 1.5 10.5 8h-9Z'} /></svg>}
            <span>{it.toward !== null && <b>{nameOf(it.toward)}: </b>}{it.text}{it.deeds.length > 0 && <small>{it.deeds.map((d) => <span key={d.name} data-tone={toneOf(d.good)}>{d.name}</span>)}</small>}</span>
          </li>))}</ul>)}
        {others.length > 0 && part('The others', 'person', <ul className="others">{others.map(({ it, theirs, back: mine }) => (
          <li key={it.key}><Portrait of={it} /><span>
            {theirs && <span>{of.name} of {it.name}: <b data-tone={toneOf(theirs.good)}>{standing(theirs)}</b></span>}
            {mine && <small>{it.name} of {of.name}: <span data-tone={toneOf(mine.good)}>{standing(mine)}</span></small>}
          </span></li>))}</ul>)}
      </div>
    </article>
  )
}
function Companions({ data, chosen, choose }: Props) {
  const hand = useHand()
  const page = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [eyes, setEyes] = useState<Who>(null)
  const { people, values } = data
  const value = values.find((it) => it.id === picked) ?? values[0]
  const of = people.find((it) => it.key === chosen) ?? people[0]
  // The faces change places under the light. It stays with whoever is looked at.
  const toChart = (who: Who) => requestAnimationFrame(() => lightUp(page.current?.querySelector<HTMLElement>(`.g-bond[data-who="${who ?? ''}"]`) ?? null, hand !== 'mouse'))
  if (!of || !value) return <Page name="companions"><section className="g-scroll"><p className="g-none">Whoever travels with you will stand here, with what they think of you.</p></section></Page>
  const inText = () => page.current?.querySelector('.g-bond-part[data-pad-on]') != null
  const look = (who: Who) => { setEyes(who); if (who !== null) choose(who); toChart(who === null ? of.key : null) }
  const turnTo = (by: 1 | -1) => { const { key } = people[(people.indexOf(of) + by + people.length) % people.length]!; const stay = inText(); choose(key); if (eyes !== null) setEyes(key); if (!stay) toChart(eyes === null ? key : null) }
  const turnValue = (by: 1 | -1) => setPicked(values[(values.indexOf(value) + by + values.length) % values.length]!.id)
  const arrow = (by: 1 | -1, key: Control) => <button type="button" tabIndex={-1} aria-label={by < 0 ? 'The value before' : 'The next value'} data-ui-key={key} data-ui-words="" onClick={() => turnValue(by)}>{hand === 'mouse' ? (by < 0 ? '‹' : '›') : <Cap name={key} />}</button>
  // Nobody knows what somebody else thinks if the number is their own business.
  const canLook = people.length > 1 && of.regards.some((it) => it.value === value.id && it.toward !== null)
  const below = people.slice(ROUND)
  return (
    <Page name="companions" ref={page}>
      <section className="g-bonds" aria-label="Chart">
        <header onWheel={rolls}>
          <h3>{eyes === null ? 'What they think of you' : `What ${of.name} thinks of everybody`}</h3>
          <div className="g-bond-value" data-ui-skip role="group" aria-label="Value">{values.length > 1 && arrow(-1, 'left')}<b>{value.name}</b>{values.length > 1 && arrow(1, 'right')}</div>
        </header>
        <Chart data={data} value={value.id} eyes={eyes} open={of.key} onPick={(who, byButton) => {
          if (eyes !== null) return look(who)
          choose(who)
          if (byButton) lightUp(page.current?.querySelector<HTMLElement>('.g-bond-part'), true)
        }} />
        {below.length > 0 && eyes === null && <div className="g-bond-more" role="group" aria-label="Others you know">{below.map((it) => <button type="button" key={it.key} data-about={it.key} data-on={it === of || undefined} title={it.name} aria-label={it.name} data-deed="Read" onClick={() => choose(it.key)}><Portrait of={it} /></button>)}</div>}
        {data.shared.length > 0 && <div className="g-bond-shared">{data.shared.map((it) => <p key={it.id}><span>{it.name}</span><b data-tone={toneOf(it.good)}>{standing(it)}</b></p>)}</div>}
        <p className="g-soft legend">{eyes === null ? 'The closer, the better. Thin lines are between them: each half shows what the one at its end thinks.' : 'Pick somebody to look through their eyes, or yourself to come back.'}</p>
      </section>
      <Entry of={of} data={data} value={value.id} onBack={() => toChart(eyes === null ? of.key : null)} />
      {people.length > 1 && <><button type="button" hidden data-ui-key="lt" data-ui-words="" onClick={() => turnTo(-1)} /><button type="button" hidden data-ui-key="rt" data-ui-words="Next one" onClick={() => turnTo(1)} /></>}
      {eyes !== null ? <button type="button" hidden data-ui-key="b" data-ui-words="Your own eyes" onClick={() => look(null)} /> : null}
      {(canLook || eyes !== null) && <button type="button" hidden data-ui-key="y" data-ui-words={eyes === null ? `Through ${of.name}’s eyes` : 'Your own eyes'} onClick={() => look(eyes === null ? of.key : null)} />}
    </Page>
  )
}
export default definePart({ id: 'companions', doc: 'What people think of the player and of each other.', show: Companions })
