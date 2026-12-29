/** @jsxImportSource @fukuro/game */
// Everything that has happened, the newest at the bottom. A line with numbers unfolds into the die and every bonus.
import { definePart, type LogEntry } from '@fukuro/game'
import { memo, useEffect, useRef, useState } from '@fukuro/game/react'
import { signed } from '@fukuro/game/ui'

const SIFTS = [['all', 'Everything'], ['rolls', 'Rolls'], ['messages', 'Messages']] as const
type Sift = (typeof SIFTS)[number][0]
const keeps: Record<Sift, (it: LogEntry) => boolean> = { all: () => true, rolls: (it) => it.kind === 'round' || it.roll !== undefined || it.details.length > 0, messages: (it) => it.kind !== undefined }
/** A heading with nothing below it says nothing. */
const sifted = (lines: readonly LogEntry[], sift: Sift) => lines.filter(keeps[sift]).filter((it, i, all) => sift === 'all' || it.kind !== 'round' || (all[i + 1] !== undefined && all[i + 1]!.kind !== 'round'))
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** One number, taken apart like a bill: the die, what is added, what it comes to. What adds nothing is left out. */
const Bill = ({ of: { title, parts, note, die, total } }: { of: LogEntry['details'][number] }) => (
  <div className="g-bill">
    <b>{title}</b>
    <ul>
      {die !== undefined && <li data-die><span>The die</span><b>{die}</b></li>}
      {parts.filter((p) => p.value !== 0).map((p, i) => <li key={i} data-lost={!p.counts || undefined} title={p.counts ? undefined : 'Does not count: something better of its type is there'}><span>{capital(p.label)}{p.type !== 'untyped' && <small> {p.type}</small>}</span><b>{signed(p.value)}</b></li>)}
      {total !== undefined && parts.length + (die === undefined ? 0 : 1) > 1 && <li data-sum><span>Together</span><b>{total}</b></li>}
    </ul>
    {note !== undefined && die === undefined && <p className="g-soft">{note}</p>}
  </div>
)
const Line = memo(function Line({ of: it, open, newest, turn }: { of: LogEntry; open: boolean; /** The controller begins here. */ newest: boolean; turn: (id: number) => void }) {
  if (it.kind === 'round') return <h4 className="g-log-round">{it.text}</h4>
  const { roll, because = [] } = it
  const inside = (
    <>
      {roll && <i className="g-log-die" data-good={roll.good || undefined} title={`The die shows ${roll.natural}`}>{roll.natural}</i>}
      <span className="g-log-words">{it.short ?? it.text}{because.map((why) => <small key={why}>{capital(why)}</small>)}</span>
      {roll && <span className="g-log-sum" data-good={roll.good || undefined}><b>{roll.total}</b> <small>{roll.against} {roll.goal}</small></span>}
    </>
  )
  const look = { 'data-tone': it.tone, 'data-kind': it.kind }
  if (it.details.length === 0) return <p className="g-log-line" {...look}>{inside}</p>
  return (
    <div className="g-log-item" data-open={open || undefined}>
      <button type="button" className="g-log-line" data-newest={newest || undefined} aria-expanded={open} aria-label={it.text} {...look} onClick={() => turn(it.id)}>{inside}</button>
      {open && <div className="g-bills">{it.details.map((d, i) => <Bill key={i} of={d} />)}</div>}
    </div>
  )
})

export default definePart({
  id: 'log',
  doc: 'Everything that has happened, with every roll and what it is made of.',
  show({ data: { lines } }) {
    const ref = useRef<HTMLDivElement>(null)
    const stick = useRef(true)
    const [sift, setSift] = useState<Sift>('all')
    /** Whether lines are open from the start, and those the reader has turned the other way. */
    const [all, setAll] = useState(false)
    const [turned, setTurned] = useState<ReadonlySet<number>>(new Set())
    const turn = useRef((id: number) => {
      // Whoever reads a line wants it to stay where it is.
      stick.current = false
      setTurned((was) => { const now = new Set(was); if (!now.delete(id)) now.add(id); return now })
    }).current
    useEffect(() => { if (stick.current && ref.current) ref.current.scrollTop = ref.current.scrollHeight }, [lines.at(-1)?.id, sift, all])
    const shown = sifted(lines, sift)
    const newest = shown.findLast((it) => it.details.length > 0)
    return (
      <div className="g-log">
        <div className="g-log-ways">
          {SIFTS.map(([id, name]) => <button key={id} type="button" aria-pressed={sift === id} onClick={() => { stick.current = true; setSift(id) }}>{name}</button>)}
          <button type="button" aria-pressed={all} title="Every roll with all its bonuses" onClick={() => { setAll(!all); setTurned(new Set()) }}>Unfold all</button>
        </div>
        <div ref={ref} role="log" className="g-log-lines" data-ui-scroll onScroll={(e) => { const it = e.currentTarget; stick.current = it.scrollHeight - it.scrollTop - it.clientHeight < 40 }}>
          {shown.length === 0 && <p className="g-soft">Nothing yet.</p>}
          {shown.map((it) => <Line key={it.id} of={it} newest={it === newest} open={all !== turned.has(it.id)} turn={turn} />)}
        </div>
      </div>
    )
  },
})
