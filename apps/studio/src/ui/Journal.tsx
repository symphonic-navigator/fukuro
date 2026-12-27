// What the player knows of quests: one page, open quests first.
import type { JournalEntry } from '@fukuro/story'
import type { ReactNode } from 'react'
import type { Tale } from '../story/tale.ts'

const OVER: Record<string, string> = { completed: 'Completed', failed: 'Failed', missed: 'Missed' }
export function Journal({ tale }: { tale: Tale }) {
  const { journal, following } = tale
  const goals = new Set(tale.questGoals.map((g) => g.quest))
  const open = journal.filter((q) => q.status === 'active').sort((a, b) => Number(b.main) - Number(a.main))
  const over = journal.filter((q) => q.status !== 'active')
  return (
    <div className="hero-window">
      <section className="ui-window" role="dialog" aria-label="Journal" data-ui-window="journal">
        <header><h2 className="flex-1">Journal</h2><button type="button" className="ui-close" onClick={() => tale.showJournal(false)} aria-label="Close" title="Close">×</button></header>
        <div className="ui-window-body">
          {journal.length === 0 && <p className="p-6 text-center text-lg text-dim">Nothing yet. Talk to people.</p>}
          {open.map((q) => (
            <Quest key={q.quest} quest={q}>
              <div className="journal-ways">
                <button type="button" className="btn" aria-pressed={following?.quest === q.quest} title="A small arrow at the feet of whoever goes first shows the way" onClick={() => tale.followQuest(following?.quest === q.quest ? null : q.quest)}>Show the way</button>
                {goals.has(q.quest) ? <button type="button" className="btn" onClick={() => tale.showMap(true, q.quest)}>On the map</button> : <span className="text-dim">Nobody knows where this goes on.</span>}
              </div>
            </Quest>
          ))}
          {over.length > 0 && <h3 className="mt-4 border-t border-line pt-3 text-lg font-bold text-dim">Over</h3>}
          {over.map((q) => <Quest key={q.quest} quest={q} />)}
        </div>
      </section>
    </div>
  )
}
function Quest({ quest, children }: { quest: JournalEntry; children?: ReactNode }) {
  return (
    <article className="journal-quest" data-status={quest.status}>
      <h3 className="title text-3xl">{quest.name}{OVER[quest.status] && <small>{OVER[quest.status]}</small>}</h3>
      <p>{quest.text}</p>
      {quest.because && <p className="text-dim">{quest.because}</p>}
      <Objectives of={quest} />
      {children}
    </article>
  )
}
export function Objectives({ of }: { of: JournalEntry }) {
  if (of.objectives.length === 0) return null
  return <ul className="objectives">{of.objectives.map((o) => <li key={o.id} data-status={o.status}>{o.text}{o.optional && o.status === 'open' && <span className="text-dim"> (if you like)</span>}{o.status === 'done' && <span className="sr-only">, done</span>}</li>)}</ul>
}
