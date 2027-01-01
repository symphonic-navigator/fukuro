/** @jsxImportSource @fukuro/game */
// The plan for what the party casts on itself: a line for each spell, a column for each hero, and beside it what the light is on.
import { definePart, type Pages, type PartProps, type PrepRow, type PrepSupply } from '@fukuro/game'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from '@fukuro/game/react'
import { Cap, Face, Glyph, hears, lightUp, Page, Sign, useHand, type GlyphName, Key, Told } from '@fukuro/game/ui'

type Data = Pages['preparations']['data']
type Orders = Pages['preparations']['orders']
const NIGHTS = 'nights'
const ALWAYS = 'always'

/** In words, for ears and for a closer look. */
function supplyWords({ kind, level, left, of, lacks }: PrepSupply): string {
  const what = kind === 'cantrip' ? (level === null ? 'as often as you like' : 'cantrip, as often as you like') : kind === 'uses' ? `${left} of ${of} uses` : `level ${level}, ${kind === 'shared' ? `${left} of ${of} shared` : of > 0 ? `${left} of ${of} prepared` : 'not prepared'}`
  return lacks > 0 ? `${what}, ${lacks} too few` : what
}
/** How often it can still be cast. The shape says what is counted, the words say it again, and color only speaks up when it gets scarce. */
function Pill({ of: it, kin = false }: { of: PrepSupply; kin?: boolean }) {
  const { kind, level, left, of, lacks, pool, name } = it
  const was = useRef({ pool, left })
  const [beat, setBeat] = useState(0)
  // It shows itself when its number changes, also when another line has changed it.
  useEffect(() => {
    if (was.current.pool === pool && was.current.left !== left) setBeat((n) => n + 1)
    was.current = { pool, left }
  }, [pool, left])
  const state = lacks > 0 ? 'lacks' : kind === 'shared' && left <= 1 ? 'scarce' : kind === 'prepared' && of === 0 ? 'none' : undefined
  const words = `${name}: ${supplyWords(it)}`
  const label = level === null ? null : <b><i className="long">Level </i><i className="brief">Lv </i>{level}</b>
  return (
    <span className="g-supply" role="img" aria-label={words} title={words}>
      <Face id={it.who} />
      <span className="g-pill" key={beat} data-kind={kind} data-state={state} data-beat={beat > 0 || undefined} data-kin={kin || undefined} style={kind === 'shared' ? { '--full': `${(left / Math.max(1, of)) * 100}%` } as CSSProperties : undefined}>
        {kind === 'cantrip' ? <><b>{level === null ? 'Always' : 'Cantrip'}</b><span className="many">∞</span></> : <>
          {label}
          {kind === 'shared' ? <span>{left}<i className="long"> of </i><i className="brief">/</i>{of}</span> : of > 5 ? <span className="dots"><i data-full={left > 0 || undefined} />{left}/{of}</span> : of > 0 && <span className="dots">{Array.from({ length: of }, (_, i) => <i key={i} data-full={i < left || undefined} />)}</span>}
          <span className="kind">{lacks > 0 ? `${lacks} too few` : kind === 'shared' ? 'shared' : kind === 'uses' ? 'uses' : of > 0 ? 'prepared' : 'not prepared'}</span>{lacks > 0 && <span className="alarm">!</span>}</>}
      </span>
    </span>
  )
}
function Line({ row, now, kin, orders, choose, light }: { row: PrepRow; now: string | null; kin: boolean; orders: Orders; choose(key: string): void; light(key: string): object }) {
  const { id, name, aim, most, cells, planned, lasts, supply } = row
  const here = now?.split(' ')[0] === id
  return (
    <div className="g-prep-line" data-here={here || undefined} data-none={!planned || undefined}>
      <button type="button" tabIndex={-1} data-ui-skip className="g-prep-name" title={most === null ? 'Everybody it helps, or nobody' : planned ? 'Nobody' : `${most} at a time: choose who`} onPointerEnter={(e) => { if (e.pointerType === 'mouse' && !here) choose(`${id} ${cells[0]!.who}`) }} onClick={() => { if (!here) choose(`${id} ${cells[0]!.who}`); orders.toggleAll(id) }}><Sign of={row} size={26} /><span>{name}{most !== null && <small> {most} at a time</small>}</span></button>
      <Pill of={supply} kin={kin} />
      <span className="g-prep-lasts">{lasts}</span>
      {cells.map((cell) => {
        const key = `${id} ${cell.who}`
        const all = aim === 'all'
        return (
          <button type="button" tabIndex={-1} key={key} className="g-prep-cell" data-key={key} {...light(key)} data-ui-start={key === now ? '' : undefined} data-deed={!cell.can ? '' : cell.on ? 'Not this one' : most === 1 && planned ? 'This one instead' : 'This one'} data-wide={all || undefined} data-can={cell.can || undefined} data-on={cell.on || undefined} data-vain={(cell.can && cell.vain) || undefined} data-short={cell.short || undefined} data-lit={key === now || undefined}
            data-works={(cell.on && cell.left !== null) || undefined} style={cell.left === null ? undefined : { '--left': `${cell.left * 360}deg` } as CSSProperties} aria-label={`${name}: ${cell.can ? cell.words : 'does not work here'}`} aria-pressed={cell.on} onClick={() => { choose(key); orders.toggle(id, cell.who) }}>
            {cell.can && <i>{cell.short ? <b>!</b> : cell.on ? <Glyph name={cell.vain ? 'step' : 'done'} size={18} /> : null}</i>}{all && <span>{cell.on ? 'All of you' : 'Nobody'}</span>}
          </button>
        )
      })}
    </div>
  )
}
function About({ data: { about, part, parts, nights, now }, orders, supply }: { data: Data; orders: Orders; supply: PrepSupply | null }) {
  if (now === NIGHTS) return <aside className="g-about"><h3>After a night</h3><p>{nights ? 'When you wake up, everything for the day is cast by itself. You are told what was not possible.' : 'You get up, and nothing is cast until you say so.'}</p></aside>
  if (!about) return <aside className="g-about"><p>Nobody of you can do anything that helps and lasts.</p></aside>
  const turner = (label: string, value: string, caps: readonly ('lt' | 'rt' | 'rs')[], turn: ((by: 1 | -1) => void) | null) => (
    <div className="g-prep-turn"><dt>{label}{turn && caps.map((it) => <Cap key={it} name={it} />)}</dt><dd>{turn && <button type="button" tabIndex={-1} data-ui-skip aria-label={`${label}, back`} onClick={() => turn(-1)}>‹</button>}<span>{value}</span>{turn && <button type="button" tabIndex={-1} data-ui-skip aria-label={`${label}, on`} onClick={() => turn(1)}>›</button>}</dd></div>
  )
  return (
    <aside className="g-about" data-ui-scroll>
      <header><Sign of={about} size={38} /><div><h3>{about.name}</h3></div></header>
      <p className="g-prep-effect" data-good={about.good || undefined}><b>{about.whose}: </b>{about.effect}.</p>
      <dl>
        {turner('Cast by', about.byWords, ['lt', 'rt'], about.canTurnCaster ? (by) => orders.turnCaster(about.id, by) : null)}
        {turner('When', about.when, ['rs'], about.canTurnPart ? (by) => orders.turnPart(about.id, by) : null)}
      </dl>
      {about.supplies.length > 1 && <ul className="g-prep-supplies">{about.supplies.map((it) => <li key={it.who} data-by={it.who === supply?.who || undefined}><Pill of={it} /></li>)}</ul>}
      {about.problem && <p className="g-bad">{about.problem}</p>}
      <p className="g-soft g-prep-spells">{about.spells}</p>
      {about.who !== null && <div className="g-prep-sums"><h4>{about.whose}, {parts.find((it) => it.id === part)?.name.toLowerCase()}</h4>{about.sums.map((it) => <p key={it.name}><span>{it.name}</span><b data-up={it.to > it.from || undefined}>{it.to !== it.from ? `${it.from} → ${it.to}` : it.from}</b></p>)}</div>}
      <p className="g-prep-text"><Told>{about.text}</Told></p>
    </aside>
  )
}
/** What came of the last press. What was said before this page was there is old news. */
function Said({ said }: { said: Data['said'] }) {
  const old = useRef(said?.key)
  return <div role="status">{said && said.key !== old.current && <p key={said.key} className="g-spells-said">{said.text}</p>}</div>
}
function Preparations({ data, orders, choose }: PartProps<'preparations'>) {
  const { people, parts, part, always, planned, nights, now, about, canUndo, suggested, said } = data
  const forAll = always?.on ? 'All of it off' : 'All of it for everybody'
  const hand = useHand()
  const sheet = useRef<HTMLElement | null>(null)
  const light = (key: string) => ({ 'data-about': key, onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType !== 'touch' && hand === 'mouse' && key !== now) choose(key) } })
  const cellOf = (key: string | null) => [...(sheet.current?.querySelectorAll<HTMLElement>('[data-about]') ?? [])].find((it) => it.dataset['about'] === key)
  // A line that goes to another part takes the light along.
  const spell = about?.id ?? null
  useLayoutEffect(() => { if (now !== null) lightUp(cellOf(now), hand !== 'mouse') }, [part, spell])
  const row = parts.flatMap((it) => it.rows).find((it) => it.id === spell)
  // What only one can have is chosen hero by hero. Then there is only "nobody", once somebody has it.
  const wholeRow = row !== undefined && row.aim !== 'all' && (row.most === null || row.planned)
  const turnPart = (by: 1 | -1) => { if (spell) orders.turnPart(spell, by) }
  const suggest = <button type="button" tabIndex={-1} className="btn" disabled={suggested} title="Makes a plan out of what helps most" onClick={() => orders.suggest()}>Suggest</button>
  /** To the next part that has lines. */
  const leap = () => {
    const some = parts.filter((it) => it.rows.length > 0)
    const next = some[(some.findIndex((it) => it.id === part) + 1) % some.length]?.rows[0]
    const key = next ? `${next.id} ${next.cells[Math.max(0, people.findIndex((p) => p.id === now?.split(' ')[1]))]?.who ?? next.cells[0]!.who}` : null
    if (key) { choose(key); lightUp(cellOf(key), hand !== 'mouse') }
  }
  return (
    <Page name="preparations" style={{ '--people': people.length } as CSSProperties}>
      <header className="g-prep-head">
        <div><h2>Preparations</h2><p>{planned ? 'Who gets what, and when' : 'What costs nothing, and stays on'}</p></div>
        <span data-ui-skip>{planned && suggest}<button type="button" tabIndex={-1} className="btn" disabled={!canUndo} title="Takes the last change back (Z)" onClick={() => orders.undo()}>{hand === 'keys' && <Key>Z</Key>} Undo</button></span>
      </header>
      <section className="g-prep-sheet" ref={(it) => { sheet.current = it; return hears({ 'ui-turn': turnPart })(it) }} data-ui-stick data-ui-group="plan">
        <div className="g-prep-faces"><span />{people.map((p) => <span key={p.id} data-here={now?.endsWith(` ${p.id}`) || undefined}><Face id={p.id} /><small>{p.name}</small><b title="Armor class" data-up={p.to > p.from || undefined}>{p.to}</b></span>)}</div>
        {parts.map((it) => (
          <section key={it.id} data-here={it.id === part || undefined}>
            <header><h3>{it.name}</h3>{it.id === ALWAYS ? <small>Costs nothing. Stays on, and fresh for every fight</small> : <small>{it.casts > 0 ? it.counted : 'Nothing planned'}{it.fights && <>, enough for <b>{it.fights}</b> a day</>}</small>}{it.short > 0 && <small className="g-bad">{it.short} line{it.short === 1 ? '' : 's'} more than you can do</small>}
              {it.casts > 0 && <button type="button" tabIndex={-1} data-ui-skip className="btn" onClick={() => orders.prepare(it.id)}>Do it now</button>}
              {it.id === ALWAYS && it.rows.length > 0 && <button type="button" tabIndex={-1} data-ui-skip className="btn" onClick={() => orders.toggleKept()}>{forAll}</button>}</header>
            {it.id === 'day' && nights !== null && <button type="button" tabIndex={-1} className="g-prep-nights" {...light(NIGHTS)} data-deed={nights ? 'Switch it off' : 'Switch it on'} aria-pressed={nights} data-lit={now === NIGHTS || undefined} onClick={() => { choose(NIGHTS); orders.setNights(!nights) }}><i data-on={nights || undefined}>{nights && <Glyph name="done" size={16} />}</i>By itself, after every night</button>}
            {it.rows.map((r) => <Line key={r.id} row={r} now={now} kin={r.id !== spell && r.supply.kind === 'shared' && r.supply.pool === row?.supply.pool} orders={orders} choose={choose} light={light} />)}
            {it.rows.length === 0 && <p className="g-soft">{it.id === 'worst' ? 'Keep your best for a boss. Move a line here with “When”.' : 'Nothing belongs here yet.'}</p>}
          </section>
        ))}
      </section>
      <About data={data} orders={orders} supply={row?.supply ?? null} />
      {wholeRow && <button type="button" hidden data-ui-key="x" data-ui-words={row.most === null ? 'All it helps' : 'Nobody'} data-ui-hold={planned ? 'Suggest' : undefined} ref={hears(planned ? { 'ui-hold': () => orders.suggest() } : {})} onClick={() => orders.toggleAll(row.id)} />}
      {!wholeRow && <button type="button" hidden data-ui-key="x" data-ui-words="" data-ui-hold={planned ? 'Suggest' : undefined} ref={hears(planned ? { 'ui-hold': () => orders.suggest() } : {})} />}
      {part === ALWAYS ? <button type="button" hidden data-ui-key="y" data-ui-words={forAll} onClick={() => orders.toggleKept()} /> : <button type="button" hidden data-ui-key="y" data-ui-words="Do it now" onClick={() => orders.prepare(part)} />}
      {spell && about?.canTurnCaster ? <><button type="button" hidden data-ui-key="lt" data-ui-words="Caster" onClick={() => orders.turnCaster(spell, -1)} /><button type="button" hidden data-ui-key="rt" data-ui-words="Caster" onClick={() => orders.turnCaster(spell, 1)} /></> : null}
      {spell && about?.canTurnPart && <button type="button" hidden data-ui-key="rs" data-ui-words="When" onClick={() => turnPart(1)} />}
      <button type="button" hidden data-ui-key="ls" data-ui-words="" onClick={leap} />
      <button type="button" hidden data-ui-key="back" data-ui-words={hand === 'pad' && canUndo ? 'Undo' : ''} onClick={() => orders.undo()} />
      <Said said={said} />
    </Page>
  )
}
export default definePart({ id: 'preparations', doc: 'What the party casts on itself: all the time, for the day, before a fight and for the worst.', show: Preparations })
