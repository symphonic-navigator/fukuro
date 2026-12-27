// What the player knows of quests. A press on a quest follows it: the needle at the feet of the leader and the float on the map point to where it goes on.
import type { JournalEntry } from '@fukuro/story'
import { Float, Glyph, Heading, Plank, Row, Rule } from '@fukuro/ui'
import { goTo } from '../game/book.ts'
import type { Studio } from '../studio.ts'
import { Foot } from './parts.tsx'

const OVER: Record<string, string> = { completed: 'Done', failed: 'Failed', missed: 'Missed' }
/** The quest the journal shows closely. */
export function questShown({ tale, desk }: Pick<Studio, 'tale' | 'desk'>): JournalEntry | null {
  if (!tale) return null
  const { journal } = tale
  return journal.find((q) => q.quest === desk?.chosen) ?? tale.following ?? journal.filter((q) => q.status === 'active').sort((a, b) => Number(b.main) - Number(a.main))[0] ?? journal[0] ?? null
}
/** Opens the map where a quest goes on. */
export function showOnMap(studio: Studio, quest: string): void {
  goTo(studio, 'map')
  studio.tale?.map?.show(quest)
}
export function JournalPage({ studio }: { studio: Studio }) {
  const tale = studio.tale!
  const desk = studio.desk!
  const { journal, following } = tale
  const open = journal.filter((q) => q.status === 'active').sort((a, b) => Number(b.main) - Number(a.main))
  const over = journal.filter((q) => q.status !== 'active')
  const quest = questShown(studio)
  const known = quest !== null && tale.questGoals.some((g) => g.quest === quest.quest)
  const follow = (id: string) => tale.followQuest(following?.quest === id ? null : id)
  const row = (q: JournalEntry) => {
    const followed = following?.quest === q.quest
    const next = q.objectives.find((o) => o.status === 'open')
    return (
      <Row key={q.quest} on={q.quest === quest?.quest} data-about={q.quest} data-deed={q.status !== 'active' ? '' : followed ? 'Stop following' : 'Follow'} data-ui-start={q.quest === quest?.quest ? '' : undefined} title={q.status !== 'active' ? OVER[q.status] : followed ? 'You follow this one' : 'A press follows it'}
        onClick={() => { if (desk.chosen === q.quest && q.status === 'active' && studio.pad.active) follow(q.quest); else desk.choose(q.quest) }} onDoubleClick={() => { if (q.status === 'active') follow(q.quest) }}>
        <span className="g-sign">{q.status === 'active' ? <Float on={followed} /> : <Glyph name={q.status === 'completed' ? 'done' : 'way'} size={24} />}</span>
        <span className="words"><b>{q.name}</b><small>{OVER[q.status] ?? next?.text ?? ''}</small></span>
      </Row>
    )
  }
  return (
    <div className="g-page" data-page="journal">
      {quest === null ? <p className="g-none g-scroll">Nothing yet. Talk to people.</p> : <>
        <section className="g-list">{open.length > 0 && <h3>Open</h3>}{open.map(row)}{over.length > 0 && <h3>Over</h3>}{over.map(row)}</section>
        <article className="g-reading" data-status={quest.status}>
          <Heading sub={OVER[quest.status]}>{quest.name}</Heading>
          <p className="entry">{quest.text}</p>
          {quest.because && <p className="entry g-soft">{quest.because}</p>}
          {quest.objectives.length > 0 && <><Rule /><Objectives of={quest} /></>}
          {quest.status === 'active' && (
            <div className="to" data-ui-skip={studio.pad.active || undefined}>
              <Plank aria-pressed={following?.quest === quest.quest} title="A small needle at the feet of whoever goes first shows the way" onClick={() => follow(quest.quest)}><Float on={following?.quest === quest.quest} />{following?.quest === quest.quest ? 'Stop following' : 'Follow'}</Plank>
              {known && !tale.fighting ? <Plank glyph="map" data-ui-key="y" onClick={() => showOnMap(studio, quest.quest)}>On the map</Plank> : !known && <span className="g-soft">Nobody knows where this goes on.</span>}
            </div>
          )}
        </article>
      </>}
      <Foot studio={studio} plain />
    </div>
  )
}
export function Objectives({ of }: { of: JournalEntry }) {
  return <ul>{of.objectives.map((o) => <li key={o.id} data-status={o.status}><Glyph name={o.status === 'done' ? 'done' : 'way'} size={22} /><span>{o.text}{o.optional && o.status === 'open' && <span className="g-soft"> (if you like)</span>}{o.status === 'done' && <span className="sr-only">, done</span>}</span></li>)}</ul>
}
