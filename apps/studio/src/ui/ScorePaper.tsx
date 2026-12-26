// The score as sheet music: a line for each hero, a column for each beat, and curves from who prepares something to who makes use of it.
import type { Link } from '@fukuro/crpg'
import { Glyph, Portrait, type GlyphName } from '@fukuro/ui'
import { useRef, useState } from 'react'
import { LONGEST_SCORE, Score, type Written } from '../game/score.ts'
import { symbolOf } from '../game/symbols.ts'
import { content, type Studio } from '../studio.ts'
import { signed } from './parts.tsx'
import { personOf, pictureOf } from './people.tsx'

const LINE = 42
const sides = (n: number) => `${signed(n)} ${Math.abs(n) === 1 ? 'side' : 'sides'}`
const worthOf = (l: Link): string => (l.opens ? 'possible' : !l.helps && l.sides === 0 && l.harm === 0 ? 'in the way' : l.sides ? sides(l.sides) : `${signed(l.harm)}`)

export function ScorePaper({ studio }: { studio: Studio }) {
  const { session, commander } = studio
  const { score } = session!
  const { state, shown } = session!.snapshot
  const real = session!.real.state
  const desk = studio.desk!
  const { notes, voices } = score
  const field = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ id: number; from: number; by: number } | null>(null)
  const [pointed, setPointed] = useState<number | null>(null)
  const columns = Math.min(LONGEST_SCORE + 1, Math.max(4, score.beats + 1))
  const x = (beat: number) => ((beat + 0.5) / columns) * 100
  const y = (id: string) => (voices.indexOf(id) + 0.5) * LINE
  const about = notes.find((n) => n.note.id === (pointed ?? score.selected))
  const now = notes.find((n) => n.fate === 'now')
  const name = (id: string) => real.creatures[id]?.name ?? id
  const links = notes.flatMap((to) => Score.between(notes, to).map((link) => ({ ...link, to })))
  const picked = score.playing || about?.fate !== 'open' ? null : about
  const drop = (note: Written) => {
    const width = (field.current?.getBoundingClientRect().width ?? 1) / columns
    if (drag && Math.abs(drag.by) > 6) score.move(note.note.id, note.beat + Math.round(drag.by / width))
    else score.select(score.selected === note.note.id ? null : note.note.id)
    setDrag(null)
  }
  const playing = notes.filter((n) => n.fate === 'now')
  const words = playing.length > 0 ? playing.map((n) => `${name(n.note.command.actor)}: ${n.title}.`).join(' ') : about ? tell(about, notes, name) : score.message ?? (notes.length > 0 ? summary(notes, links.filter((l) => l.helps).length) : 'Choose who goes on with a click on their face.')
  return (
    <section className="score panel" aria-label="Score" data-pad="score" data-wide={studio.side !== null || undefined}>
      <header className="flex items-center gap-2 px-1 pb-1">
        <h2 className="title text-2xl leading-none">Score</h2>
        <p role="status" className={`score-words ${score.message && !about ? 'text-[#ffb09f]' : 'text-dim'}`}>{words}</p>
        {picked && <>
          <button className="btn" title="One beat earlier" disabled={picked.beat === 0} onClick={() => score.move(picked.note.id, picked.beat - 1)}>‹ <span className="max-sm:hidden">Earlier</span></button>
          <button className="btn" title="One beat later" onClick={() => score.move(picked.note.id, picked.beat + 1)}><span className="max-sm:hidden">Later</span> ›</button>
          <button className="btn" title="Remove this note (Delete)" onClick={() => score.remove(picked.note.id)}>Remove</button>
        </>}
        {!score.playing && <button className="btn px-3" aria-label="Put the score away" title="Put the score away (P)" onClick={() => score.close()}>×</button>}
      </header>
      <div className="score-scroll">
        <div className="score-names">
          {voices.map((id) => {
            const p = personOf(shown.creatures[id] ? shown : real, id)
            return <button key={id} style={{ height: LINE }} aria-pressed={commander!.actor === id} title={`${p.name} goes on`} onClick={() => desk.select(id)}><i><Portrait face={p.face} picture={pictureOf(studio, p)} name="" back={p.back} /></i><span>{p.name}</span></button>
          })}
        </div>
        <div ref={field} className="score-field" style={{ height: voices.length * LINE, minWidth: columns * 62, '--beats': columns } as React.CSSProperties}>
          {now && <i className="score-head" style={{ left: `${(now.beat / columns) * 100}%`, width: `${100 / columns}%` }} />}
          <svg viewBox={`0 0 100 ${voices.length * LINE}`} preserveAspectRatio="none" aria-hidden>
            {voices.map((id) => <path key={id} d={`M0 ${y(id)}H100`} className="staff" />)}
            {links.map(({ note: from, to, helps }) => {
              const [x1, y1, x2, y2] = [x(from.beat), y(from.note.command.actor), x(to.beat), y(to.note.command.actor)]
              const bend = Math.max(6, (x2 - x1) * 0.45)
              return <path key={`${from.note.id} ${to.note.id}`} className="tie" data-bad={!helps || from.fate === 'badly' || undefined} data-lit={from.fate === 'well' && helps ? '' : undefined} data-about={about && (about === from || about === to) ? '' : undefined} d={`M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`} />
            })}
          </svg>
          {notes.map((n) => {
            const symbol: { glyph: GlyphName; color: string } = n.ability ? symbolOf(n.ability, state, content) : { glyph: n.note.command.type === 'move' ? 'step' : 'rise', color: '#f0c35a' }
            const gains = Score.between(notes, n)
            const best = gains.find((l) => l.helps) ?? gains[0]
            const { id } = n.note
            return (
              <button
                key={id} className="note" data-fate={n.fate} data-broken={n.problem !== null || undefined} data-gains={best ? (best.helps ? 'yes' : 'no') : undefined} aria-pressed={score.selected === id}
                aria-label={`${name(n.note.command.actor)}: ${n.title}${n.target ? ` on ${name(n.target)}` : ''}, beat ${n.beat + 1}`} title={tell(n, notes, name)}
                style={{ left: `${x(n.beat)}%`, top: y(n.note.command.actor), color: symbol.color, ...(drag?.id === id ? { transform: `translate(calc(-50% + ${drag.by}px), -50%)`, transition: 'none', zIndex: 3 } : {}) }}
                onPointerEnter={() => setPointed(id)} onPointerLeave={() => setPointed(null)}
                onPointerDown={(e) => { if (n.fate === 'open' && !score.playing && e.button === 0) { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ id, from: e.clientX, by: 0 }) } }}
                onPointerMove={(e) => { if (drag?.id === id) setDrag({ ...drag, by: e.clientX - drag.from }) }}
                onPointerUp={() => { if (drag?.id === id) drop(n) }} onPointerCancel={() => setDrag(null)}
                onClick={(e) => { if (e.detail === 0) score.select(score.selected === id ? null : id) }}
                onKeyDown={(e) => { const way = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (way && n.fate === 'open') { e.preventDefault(); score.move(id, n.beat + way) } }}
              >
                <Glyph name={symbol.glyph} size={22} />
                {n.die && <span className="note-chance">{n.problem ? '–' : `${n.good * 5}%`}</span>}
                {best && !n.problem && <span className="note-gain">{best.opens && best.helps ? '✓' : signed((best.sides || best.harm) * (best.note.fate === 'badly' ? -1 : 1))}</span>}
              </button>
            )
          })}
          {notes.length === 0 && <p className="score-empty">Point and click as always. Every order becomes a note here, and nothing happens until you press Play.</p>}
        </div>
      </div>
    </section>
  )
}
const summary = (notes: Written[], ties: number): string => {
  const count = `${notes.length} ${notes.length === 1 ? 'deed' : 'deeds'}`
  return ties > 0 ? `${count}. ${ties} ${ties === 1 ? 'builds' : 'build'} on another hero.` : `${count}. Nobody builds on another hero yet.`
}
/** A note in words. */
function tell(n: Written, notes: Written[], name: (id: string) => string): string {
  const what = `${name(n.note.command.actor)}: ${n.title}${n.target && n.target !== n.note.command.actor ? `, ${name(n.target)}` : ''}.`
  if (n.problem) return `${what} Not possible: ${n.problem}.`
  const parts = [what]
  if (n.die) parts.push(n.die.who === n.note.command.actor ? `${n.good} of 20 sides are good.` : `${name(n.die.who)} fails to resist on ${n.good} of 20 sides.`)
  if (n.harm > 0) parts.push(`About ${n.harm} damage.`)
  if (n.heal > 0) parts.push(`About ${n.heal} healed.`)
  for (const link of Score.between(notes, n)) parts.push(`${worthOf(link) === 'possible' ? 'Possible only' : worthOf(link)[0]!.toUpperCase() + worthOf(link).slice(1)} ${link.helps ? 'thanks to' : 'because of'} ${name(link.note.note.command.actor)}'s ${link.note.title}.`)
  if (n.wins) parts.push('That would win the fight.')
  return parts.join(' ')
}
