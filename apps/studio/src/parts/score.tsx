/** @jsxImportSource @fukuro/game */
// The score: a line for each hero, a card for each deed, and a rope from whoever helps to whoever has something from it.
// Light paper, so that nobody takes what is written for what has happened.
import { definePart, type ScoreNote, type ScoreRope } from '@fukuro/game'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from '@fukuro/game/react'
import { Face, Frame, Glyph, Plank, type GlyphName } from '@fukuro/game/ui'

type Spot = readonly [number, number]
interface Box { left: number; right: number; y: number }
type Curve = readonly [Spot, Spot, Spot, Spot]
const percent = (sides: number) => `${sides * 5}%`
const WAYS = { ask: 'Ask', play: 'Play on', change: 'Change the rest' } as const
const TELLS = { ask: 'Everything stops and asks you', play: 'The rest is played as it is written', change: 'Everything stops, and you can change the rest' } as const
const NEXT = { ask: 'play', play: 'change', change: 'ask' } as const

const bend = (a: Box, b: Box, u: number): Curve => { const pull = Math.max(1.6 * u, (b.left - a.right) * 0.5); return [[a.right, a.y], [a.right + pull, a.y], [b.left - pull, b.y], [b.left, b.y]] }
const along = (p: Curve, t: number): Spot => { const at = (k: 0 | 1) => { const s = 1 - t; return s ** 3 * p[0][k] + 3 * s * s * t * p[1][k] + 3 * s * t * t * p[2][k] + t ** 3 * p[3][k] }; return [at(0), at(1)] }
/** The point of a long rope that lies in the first gap, where no card covers it. */
const near = (p: Curve, x: number): Spot => { for (let t = 0; t < 1; t += 0.02) { const at = along(p, t); if (at[0] >= x) return at } return along(p, 0.5) }

/** The twenty sides of the die: what one can do alone, and what others have added. */
function Sides({ it, helps }: { it: ScoreNote; helps: ScoreRope[] }) {
  const gifts = helps.reduce((n, l) => n + Math.max(0, l.sides), 0)
  const lost = helps.reduce((n, l) => n - Math.min(0, l.sides), 0)
  const first = 20 - it.good
  return <div className="g-written-sides" role="img" aria-label={`${it.good} of 20 sides are good`}>{Array.from({ length: 20 }, (_, i) => <i key={i} data-is={i >= first ? (i < first + gifts ? 'gift' : 'good') : i >= first - lost ? 'lost' : undefined}>{it.die === 'theirs' ? 20 - i : i + 1}</i>)}</div>
}

/** A deed: it can be dragged to another beat, and the right button takes it off. */
function Card({ n, box, beat, small, lit, fresh, still, point, pick, move, remove }: { n: ScoreNote; box: Box; beat: number; small: boolean; lit: boolean; fresh: boolean; still: boolean; point(id: number | null): void; pick(): void; move(by: number): void; remove(): void }) {
  const drag = useRef<{ x: number; by: number } | null>(null)
  const [by, setBy] = useState(0)
  /** The browser reports a click after a drag as well. */
  const dragged = useRef(false)
  const end = () => { dragged.current = by !== 0; drag.current = null; setBy(0) }
  /** Pixels of the window are not those of a page that is zoomed. */
  const go = (e: PointerEvent<HTMLButtonElement>) => { const it = drag.current; if (!it) return; const { width } = e.currentTarget.getBoundingClientRect(); it.by = ((e.clientX - it.x) * e.currentTarget.offsetWidth) / width; if (Math.abs(it.by) > 8) setBy(it.by) }
  const mark = n.fate === 'well' ? <Glyph name="done" size="1.1em" /> : n.fate === 'badly' ? '✕' : n.fate === 'spared' ? '–' : null
  const does = n.fate === 'open' && !still ? 'Who can help?' : ''
  return (
    <button type="button" className="g-deed" data-note={n.id} data-deed={does} data-lit={lit || undefined} data-fresh={fresh || undefined} data-fate={n.fate} data-no={(n.problem !== null && n.fate === 'open') || undefined}
      style={{ left: box.left, top: box.y, width: box.right - box.left, ...(by ? { translate: `${by}px -50%`, transition: 'none', zIndex: 6 } : {}) }}
      aria-label={`${n.title}${n.target ? `, ${n.target}` : ''}, beat ${n.beat + 1}`}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') point(n.id) }} onPointerLeave={() => point(null)}
      onPointerDown={(e) => { dragged.current = false; if (still || e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, by: 0 } }}
      onPointerMove={go} onPointerCancel={end} onPointerUp={() => { const it = drag.current; end(); const steps = it ? Math.round(it.by / beat) : 0; if (steps !== 0) move(steps) }}
      onClick={() => { if (!dragged.current && !(still && n.fate === 'open')) pick() }}
      onContextMenu={(e) => { e.preventDefault(); if (!still) remove() }}>
      <Frame kind="slot" as="span"><Glyph name={n.glyph as GlyphName} size="64%" color={n.color} /></Frame>
      {!small && <span className="g-slip"><b>{n.title}</b>{n.target && <span>{n.target}</span>}</span>}
      {(mark || n.die || n.sure || n.problem) && <em data-is={n.fate}>{mark ?? (n.problem ? 'no' : percent(n.good))}</em>}
    </button>
  )
}

export default definePart({
  id: 'score',
  doc: 'A turn that is written down before it is played.',
  show({ data, orders }) {
    const { voices, notes, ropes, lines, picked, fresh, playing, offers, broken, onBreak } = data
    const field = useRef<HTMLDivElement>(null)
    const [size, setSize] = useState({ w: 800, row: 57, u: 16 })
    const [pointed, setPointed] = useState<number | null>(null)
    useLayoutEffect(() => {
      const look = () => {
        const it = field.current!
        const now = { w: it.clientWidth, row: it.querySelector<HTMLElement>('.g-staff')?.offsetHeight ?? 57, u: parseFloat(getComputedStyle(it).fontSize) }
        setSize((old) => (old.w === now.w && old.row === now.row && old.u === now.u ? old : now))
      }
      const seer = new ResizeObserver(look)
      seer.observe(field.current!)
      look()
      return () => seer.disconnect()
    }, [voices.length])

    const last = lines.at(-1)
    const columns = Math.max(4, data.beats + (last && last.beat >= data.beats ? 1 : 0), picked !== null && data.beats < 8 ? data.beats + 1 : 0)
    const wide = size.w / columns
    const { u } = size
    const tight = wide < 11.2 * u
    const gap = (tight ? wide - 3 * u : Math.min(4.2, wide / u / 3.5) * u) / 2
    const rowOf = (id: string) => voices.findIndex((v) => v.id === id)
    const boxOf = (n: ScoreNote): Box => ({ left: n.beat * wide + gap, right: (n.beat + 1) * wide - gap, y: (rowOf(n.who) + 0.5) * size.row })
    const byId = new Map(notes.map((n) => [n.id, n]))
    const now = notes.filter((n) => n.fate === 'now')
    const about = playing || broken !== null ? undefined : byId.get(pointed ?? picked ?? -1)
    const goal = offers && picked !== null ? byId.get(picked) : undefined
    const focus = now[0] ?? about
    useEffect(() => { if (focus) field.current?.parentElement?.scrollTo({ left: (focus.beat - 1) * wide, behavior: 'smooth' }) }, [focus?.id, focus?.beat, wide])
    useEffect(() => { if (fresh !== null) field.current?.parentElement?.scrollTo({ left: field.current.scrollWidth, behavior: 'smooth' }) }, [fresh])

    const names = (all: readonly string[]) => (all.length < 2 ? all.join() : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`)
    const dim = (r: ScoreRope) => about !== undefined && r.from !== about.id && r.to !== about.id
    const curves = ropes.flatMap((r) => { const [a, b] = [byId.get(r.from), byId.get(r.to)]; return a && b ? [{ ...r, a, b, p: bend(boxOf(a), boxOf(b), u) }] : [] })
    return (
      <>
      <Frame kind="small" role="region" className="g-written" aria-label="Score" data-pad="score" data-asks={offers !== null || undefined} data-picked={about !== undefined || undefined} style={{ '--voices': voices.length } as CSSProperties}>
        <div className="g-paper" aria-busy={data.trying || undefined} data-lines={lines.length > 0 || undefined}>
          <header>
            <p role="status" data-news={data.message !== null || undefined}>{data.message ?? (notes.length === 0 ? 'Order as always. Nothing happens until you play.' : data.later ? `Round ${lines.findLast((l) => l.round !== null)?.round ?? data.round} is written now.` : '')}</p>
            {(data.gather || data.apart) && <button type="button" className="g-written-way" data-not={data.gather === null || undefined} title={data.gather ? `Everybody waits, and acts right after ${data.gather.at}` : data.apart!} onClick={() => orders.meet(true)}><Glyph name="hourglass" size="1.1em" />Gather</button>}
            {data.next && notes.length > 0 && <button type="button" className="g-written-way" title="No enemy acts before that, so it can be written as well" onClick={orders.goOn}>{data.next.round === null ? `Write ${data.next.name}, too` : `Write round ${data.next.round}`}<Glyph name="way" size="1.1em" /></button>}
            {data.chance !== null && <span className="g-luck">All of it works <b>{data.chance}%</b></span>}
            <button type="button" className="g-written-way" data-break={onBreak} title={`If a rope breaks: ${TELLS[onBreak]}`} onClick={() => orders.setOnBreak(NEXT[onBreak])}><span>If a rope breaks</span><b>{WAYS[onBreak]}</b></button>
            <button type="button" className="g-written-way" data-after aria-pressed={data.endTurns} title={data.endTurns ? 'As soon as everything is played, whoever took part ends their turn' : 'After playing everybody can still act'} onClick={() => orders.setEndTurns(!data.endTurns)}><span>Afterwards</span><b>{data.endTurns ? 'End their turns' : 'Go on'}</b></button>
            {!playing && <button type="button" className="g-written-close" data-ui-skip aria-label="Put the score away" title="Put the score away (P)" onClick={orders.close}>×</button>}
          </header>
          <div className="g-voices" data-ui-skip>
            {voices.map((v) => <button type="button" tabIndex={-1} key={v.id} data-on={v.writes || undefined} title={`${v.name} goes on`} onClick={() => orders.turnTo(v.id)}><Face id={v.id} /><span>{v.name}</span></button>)}
          </div>
          <div className="g-reel">
            <div className="g-staves" data-ui-group="deeds" ref={field} data-tight={tight || undefined} data-snug={wide < 14 * u || undefined} style={{ minWidth: `calc(${columns * 5.8} * var(--u))` }}>
              {voices.map((v) => <div key={v.id} className="g-staff" data-on={v.writes || undefined} />)}
              {now[0] && <i className="g-playhead" style={{ left: now[0].beat * wide, width: wide }} />}
              {lines.map((l, i) => <i key={i} className="g-barline" style={{ left: l.beat * wide }}><span>{l.round === null ? 'Next turn' : `Round ${l.round}`}{l.idle.length > 0 && <small>{names(l.idle)} {l.idle.length === 1 ? 'does' : 'do'} nothing before it</small>}</span></i>)}
              <svg aria-hidden width={size.w} height={size.row * voices.length}>
                {curves.map((r) => <g key={`${r.from} ${r.to}`} className="g-rope" data-bad={(!r.helps && r.state !== 'broken') || undefined} data-is={r.state} data-dim={dim(r) || undefined}>{['shade', 'edge', 'yarn', 'twist'].map((c) => <path key={c} className={c} d={`M${r.p[0]}C${r.p[1]} ${r.p[2]} ${r.p[3]}`} pathLength={c === 'twist' ? undefined : 100} />)}</g>)}
              </svg>
              {curves.map((r) => { const [x, y] = r.b.beat - r.a.beat > 1 ? near(r.p, boxOf(r.a).right + gap) : along(r.p, 0.5); return <b key={`${r.from} ${r.to}`} className="g-worth" data-bad={!r.helps || undefined} data-dim={dim(r) || undefined} style={{ left: x, top: y }}>{r.worth}</b> })}
              {notes.map((n) => (
                <Card key={n.id} n={n} box={boxOf(n)} beat={wide} small={tight} lit={about?.id === n.id} fresh={fresh === n.id} still={playing || broken !== null || n.fate !== 'open'} point={setPointed} move={(by) => orders.move(n.id, n.beat + by)} remove={() => orders.remove(n.id)}
                  pick={() => { if (picked === n.id && n.fate === 'open') orders.ask(n.id); else orders.pick(n.id) }} />
              ))}
              {notes.length === 0 && <p className="g-written-empty">Every deed is written down here. What helps another one is tied to it.</p>}
              {goal && offers && helpers(boxOf(goal))}
            </div>
          </div>
        </div>
      </Frame>
      {about && !offers && facts(about)}
      {broken !== null && <Frame kind="small" role="alertdialog" aria-label="The rope broke" className="g-written-ask">
          <h2>The rope broke</h2>
          <p>{broken}</p>
          <div><Plank data-first onClick={orders.play}>Play on</Plank><Plank data-ui-key="b" data-ui-words="Change the rest" onClick={orders.change}>Change the rest</Plank></div>
      </Frame>}
      {data.meeting && data.gather && <Frame kind="small" role="alertdialog" aria-label="Gather" className="g-written-ask">
          <h2>Wait for {data.gather.at}?</h2>
          <p><b>{names(data.gather.waits)}</b> {data.gather.waits.length === 1 ? 'waits' : 'wait'}, with a whole turn left, and {data.gather.waits.length === 1 ? 'acts' : 'act'} together with <b>{data.gather.at}</b> from then on.</p>
          <p className="g-bad">{names(data.gather.first)} {data.gather.first.length === 1 ? 'acts' : 'act'} before that.</p>
          {data.gather.late.length > 0 && <p className="g-soft">{names(data.gather.late)} {data.gather.late.length === 1 ? 'has' : 'have'} acted already and can't wait.</p>}
          {notes.some((n) => n.fate === 'open') && <p className="g-soft">What is written is taken off the sheet. Nobody has done it yet.</p>}
          <div><Plank data-first glyph="hourglass" onClick={orders.gather}>Gather</Plank><Plank data-ui-key="b" data-ui-words="Never mind" onClick={() => orders.meet(false)}>Never mind</Plank></div>
      </Frame>}
      </>
    )

    /** Who else could do something for this deed. */
    function helpers(box: Box) {
      const room = 23 * u
      return (
        <div className="g-helpers" role="alertdialog" aria-label="Who could help?" style={{ left: Math.max(0, Math.min(box.left - u, size.w - room)), top: box.y + 1.9 * u }}>
          <h3>Who could help?</h3>
          {offers!.map((o, i) => (
            <button type="button" key={i} data-first={i === 0 || undefined} data-deed="Write it in front" onClick={() => orders.accept(i)}>
              <Face id={o.who} size={2.1} /><Glyph name={o.glyph as GlyphName} size="1.5em" color={o.color} />
              <span>{o.title}<small>{o.works}</small></span><b>{o.worth}{o.more && <small>{o.more}</small>}</b>
            </button>
          ))}
          <button type="button" className="g-helpers-no" data-ui-skip data-ui-key="b" data-ui-words="Back" onClick={orders.forget}>Never mind</button>
        </div>
      )
    }
    function facts(it: ScoreNote) {
      const helps = ropes.filter((r) => r.to === it.id)
      const gives = ropes.filter((r) => r.from === it.id)
      const alone = it.good - helps.reduce((n, l) => n + l.sides, 0)
      const open = it.fate === 'open'
      return (
        <Frame kind="small" className="g-written-about" data-side={boxOf(it).left > size.w * 0.42 ? 'left' : undefined}>
          <header><Glyph name={it.glyph as GlyphName} size="2.3em" color={it.color} /><div><b>{it.title}</b><span>{voices.find((v) => v.id === it.who)?.name}{it.target && `, ${it.target}`}</span></div>{(it.die || it.sure) && !it.problem && it.fate !== 'spared' && <strong>{percent(it.good)}</strong>}</header>
          {it.fate === 'spared' ? <p className="g-soft">Not needed any more, so it was not played. Nothing is spent for it.</p> : it.problem ? <p className="g-bad">Not possible: {it.problem}.</p> : it.die && <Sides it={it} helps={helps} />}
          {!it.problem && helps.length + gives.length > 0 && <ul>
            {helps.length > 0 && it.die && <li><Face id={it.who} size={1.9} /><span>{it.die === 'theirs' ? 'By itself' : 'Alone'}</span><b>{percent(alone)}</b></li>}
            {helps.map((l) => { const by = byId.get(l.from); return by && <li key={l.from} data-bad={!l.helps || undefined}><Face id={by.who} size={1.9} /><span>{by.title}</span><b>{l.worth}{l.sides !== 0 && l.harm > 0 && <small>+{l.harm} damage</small>}</b></li> })}
            {gives.map((l) => { const to = byId.get(l.to); return to && <li key={`to ${l.to}`} data-gives="" data-bad={!l.helps || undefined}><Face id={to.who} size={1.9} /><span>For {to.title}</span><b>{l.worth}</b></li> })}
          </ul>}
          {!it.problem && it.fate !== 'spared' && (it.harm > 0 || it.heal > 0 || it.wins) && <p className="g-soft">{it.harm > 0 ? `About ${it.harm} damage. ` : it.heal > 0 ? `About ${it.heal} healed. ` : ''}{it.wins && 'That would win the fight.'}</p>}
          {open && picked === it.id && <div className="g-written-deeds" data-ui-skip>
            <button type="button" className="btn" onClick={() => orders.ask(it.id)}>Who can help?</button>
            <button type="button" className="btn" aria-label="Earlier" title="One beat earlier" onClick={() => orders.move(it.id, it.beat - 1)}>‹</button><button type="button" className="btn" aria-label="Later" title="One beat later" onClick={() => orders.move(it.id, it.beat + 1)}>›</button>
            <button type="button" className="btn" title="Off the sheet (Delete)" onClick={() => orders.remove(it.id)}>Remove</button>
          </div>}
        </Frame>
      )
    }
  },
})
