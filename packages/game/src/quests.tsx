// What the journal and the library show: the list of quests, or of what the party has found to read, and one of them to read. The page of the map uses the quests as well.
import { Float, Glyph, Heading, hears, Row, Rule, useHand } from '@fukuro/ui'
import { Fragment, useEffect, type ReactNode } from 'react'
import type { FoundNote, Quest } from './pages.ts'

const OVER = { active: '', completed: 'Done', failed: 'Failed', missed: 'Missed', abandoned: 'Over' }
/** A part stays with its main quest, whatever has become of it. */
const above = (q: Quest, all: readonly Quest[]): Quest => { const main = all.find((it) => it.id === q.partOf); return main ? above(main, all) : q }

function Line({ q, on, followed, read, follow }: { q: Quest; on: boolean; followed: boolean; read(id: string): void; follow(quest: string | null): void }) {
  const mouse = useHand() === 'mouse'
  const active = q.status === 'active'
  const turn = () => follow(followed ? null : q.id)
  return (
    <Row ref={hears({ 'ui-light': () => read(q.id) })} on={on} data-part={q.partOf !== null || undefined} data-about={q.id} data-deed={!active ? '' : followed ? 'Stop following' : 'Follow'} data-ui-start={on ? '' : undefined} title={!active ? OVER[q.status] : followed ? 'You follow this one' : 'A press follows it'}
      onClick={() => { if (on && active && !mouse) turn(); else read(q.id) }} onDoubleClick={() => { if (active) turn() }}>
      <span className="g-sign">{active ? <Float on={followed} /> : <Glyph name={q.status === 'completed' ? 'done' : 'way'} size={24} />}</span>
      <span className="words"><b>{q.name}</b><small>{OVER[q.status] || q.next}</small></span>
    </Row>
  )
}
/** All quests, the open ones first. A click reads one, and so does the light of a controller. A double click, or a press where one reads already, follows it. */
export function QuestList({ quests, shown, following, read, follow, children }: { /** What stands below them, such as <NoteList>. */ children?: ReactNode; quests: readonly Quest[]; shown: string | null; following: string | null; read(id: string): void; follow(quest: string | null): void }) {
  const [open, over] = [quests.filter((q) => above(q, quests).status === 'active'), quests.filter((q) => above(q, quests).status !== 'active')]
  const line = (q: Quest) => <Line key={q.id} q={q} on={q.id === shown} followed={following === q.id} read={read} follow={follow} />
  return <section className="g-list">{open.length > 0 && <h3>Open</h3>}{open.map(line)}{over.length > 0 && <h3>Over</h3>}{over.map(line)}{children}</section>
}
/** One quest to read: what the journal says, what there is to do, and its parts. */
export function QuestStory({ quest: shown, quests }: { quest: Quest; quests: readonly Quest[] }) {
  const goals = (q: Quest) => q.objectives.length > 0 && <ul>{q.objectives.map((o) => (
    <li key={o.id} data-status={o.status}><Glyph name={o.status === 'done' ? 'done' : 'way'} size={22} /><span>{o.text}{o.optional && o.status === 'open' && <span className="g-soft"> (if you like)</span>}{o.status === 'done' && <span className="sr-only">, done</span>}</span></li>
  ))}</ul>
  const parts = quests.filter((q) => q.partOf === shown.id)
  return (
    <>
      <Heading sub={OVER[shown.status]}>{shown.name}</Heading>
      {shown.before && <p className="g-soft">Until now: {shown.before}</p>}
      {shown.partOf && <p className="g-soft">Part of {quests.find((q) => q.id === shown.partOf)?.name}</p>}
      <p className="entry">{shown.text}</p>
      {shown.because && <p className="entry g-soft">{shown.because}</p>}
      {(shown.objectives.length > 0 || parts.length > 0) && <Rule />}
      {goals(shown)}
      {parts.map((q) => (
        <section key={q.id} className="g-part" data-status={q.status}>
          <h4>{q.name}{OVER[q.status] && <small> {OVER[q.status]}</small>}</h4>
          {q.status === 'failed' && <p className="g-soft">{q.because ?? q.text}</p>}
          {q.status === 'active' && goals(q)}
        </section>
      ))}
    </>
  )
}
/** What the party has found to read, under the names of the places where it lay. A dot is on what nobody has read. It belongs into a <QuestList>, or into a list of its own: then `places` leaves only their names. */
export function NoteList({ notes, shown, read, places = false }: { notes: readonly FoundNote[]; shown: string | null; read(id: string): void; places?: boolean }) {
  return notes.map((it, i) => (
    <Fragment key={it.id}>
      {(i === 0 || notes[i - 1]!.place !== it.place) && <h3>{places ? it.place ?? 'Nobody knows where' : it.place === null ? 'Notes' : `Notes: ${it.place}`}</h3>}
      <Row ref={hears({ 'ui-light': () => read(it.id) })} on={it.id === shown} data-about={it.id} data-new={!it.read || undefined} data-ui-start={it.id === shown ? '' : undefined} onClick={() => read(it.id)}>
        <span className="g-sign"><Glyph name="scroll" size={24} /></span>
        <span className="words"><b>{it.name}</b><small>{[it.day === null ? '' : `Day ${it.day}`, it.read ? '' : 'Not read yet'].filter(Boolean).join('. ')}</small></span>
      </Row>
    </Fragment>
  ))
}
/** One note to read. As soon as it shows it counts as read. */
export function NoteText({ note, read }: { note: FoundNote; read(id: string): void }) {
  const { id, name, text, place, day, held } = note
  useEffect(() => { if (!note.read) read(id) })
  const found = [place, day === null ? '' : `day ${day}`].filter(Boolean).join(', ')
  return (
    <>
      <Heading sub={found && `Found: ${found}`}>{name}</Heading>
      <p className="entry g-note-words">{text}</p>
      {!held && <p className="g-soft">You no longer have it, but you remember what it said.</p>}
    </>
  )
}
