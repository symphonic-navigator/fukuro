/** @jsxImportSource @fukuro/game */
// What the player knows of quests. A press on a quest follows it: the needle at the feet of the leader and the float on the map point to where it goes on.
import { definePart, type Quest } from '@fukuro/game'
import { Float, Glyph, Heading, Page, Plank, Row, Rule, useHand } from '@fukuro/game/ui'

const OVER = { active: '', completed: 'Done', failed: 'Failed', missed: 'Missed', abandoned: 'Over' }

export default definePart({
  id: 'journal',
  doc: 'What the player knows of quests, and which one they follow.',
  show({ data: { quests, following, canShow }, orders, chosen, choose }) {
    const mouse = useHand() === 'mouse'
    const shown = quests.find((q) => q.id === chosen) ?? quests.find((q) => q.id === following) ?? quests[0]
    const follow = (id: string) => orders.follow(following === id ? null : id)
    const row = (q: Quest) => {
      const active = q.status === 'active'
      const followed = following === q.id
      return (
        <Row key={q.id} on={q === shown} data-part={q.partOf !== null || undefined} data-about={q.id} data-deed={!active ? '' : followed ? 'Stop following' : 'Follow'} data-ui-start={q === shown ? '' : undefined} title={!active ? OVER[q.status] : followed ? 'You follow this one' : 'A press follows it'}
          onClick={() => { if (chosen === q.id && active && !mouse) follow(q.id); else choose(q.id) }} onDoubleClick={() => { if (active) follow(q.id) }}>
          <span className="g-sign">{active ? <Float on={followed} /> : <Glyph name={q.status === 'completed' ? 'done' : 'way'} size={24} />}</span>
          <span className="words"><b>{q.name}</b><small>{OVER[q.status] || q.next}</small></span>
        </Row>
      )
    }
    if (!shown) return <Page name="journal"><p className="g-none g-scroll">Nothing yet. Talk to people.</p></Page>
    // A part stays with its main quest, whatever has become of it.
    const above = (q: Quest): Quest => { const main = quests.find((it) => it.id === q.partOf); return main ? above(main) : q }
    const [open, over] = [quests.filter((q) => above(q).status === 'active'), quests.filter((q) => above(q).status !== 'active')]
    const goals = (q: Quest) => q.objectives.length > 0 && <ul>{q.objectives.map((o) => (
      <li key={o.id} data-status={o.status}><Glyph name={o.status === 'done' ? 'done' : 'way'} size={22} /><span>{o.text}{o.optional && o.status === 'open' && <span className="g-soft"> (if you like)</span>}{o.status === 'done' && <span className="sr-only">, done</span>}</span></li>
    ))}</ul>
    const parts = quests.filter((q) => q.partOf === shown.id)
    return (
      <Page name="journal">
        <section className="g-list">{open.length > 0 && <h3>Open</h3>}{open.map(row)}{over.length > 0 && <h3>Over</h3>}{over.map(row)}</section>
        <article className="g-reading" data-status={shown.status}>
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
          {shown.status === 'active' && (
            <div className="to" data-ui-skip={!mouse || undefined}>
              <Plank aria-pressed={following === shown.id} title="A small needle at the feet of whoever goes first shows the way" onClick={() => follow(shown.id)}><Float on={following === shown.id} />{following === shown.id ? 'Stop following' : 'Follow'}</Plank>
              {!shown.placed ? <span className="g-soft">Nobody knows where this goes on.</span> : canShow && <Plank glyph="map" data-ui-key="y" onClick={() => orders.show(shown.id)}>On the map</Plank>}
            </div>
          )}
        </article>
      </Page>
    )
  },
})
