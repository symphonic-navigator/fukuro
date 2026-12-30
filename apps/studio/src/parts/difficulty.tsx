/** @jsxImportSource @fukuro/game */
// The levels of difficulty: the levels on the left, what they mean in the middle, what an enemy makes of it on the right.
import { definePart, type LevelLine } from '@fukuro/game'
import { Cap, Choice, Creature, Face, hears, lightUp, Page, Plank, Row } from '@fukuro/game/ui'

const TAGS = { easier: 'easier', cleverer: 'cleverer', stricter: 'stricter', bigger: 'bigger numbers' }

export default definePart({
  id: 'difficulty',
  doc: 'The levels of difficulty, and the one a player puts together.',
  show({ data: { running, levels, text, summary, current, problem, from, bigger, groups, example }, orders }) {
    const line = (it: LevelLine) => (
      <div key={it.id} className="g-level-line" ref={(it) => hears({ 'ui-back': () => lightUp(it!.closest('.g-page')!.querySelector<HTMLElement>('.g-levels [data-on]'), true) })(it?.firstElementChild as HTMLElement | null)}>
        <Choice name={it.name} data-ui-back="To the levels" data-setting={it.id} data-least={it.least || undefined} data-most={it.most || undefined} data-settled={it.settled || undefined} turn={(by) => orders.turn(it.id, by)}
          note={<>{it.text}{it.was !== null && <> <span>{from}: {it.was}. <button type="button" tabIndex={-1} data-ui-skip onClick={(e) => { e.stopPropagation(); orders.undo(it.id) }}>Put it back</button></span></>}{it.settled && <span> Settled by the game.</span>}</>}>
          <span>{it.value}</span>{it.tag && <em data-tag={it.tag}>{TAGS[it.tag]}</em>}
        </Choice>
      </div>
    )
    return (
      <Page name="difficulty">
        <section className="g-levels" data-ui-lane aria-label="Levels">
          <div>
            {levels.map((it) => (
              <Row key={it.id} data-about={it.id} data-deed={it.on && !current ? (running ? 'Change to this' : 'Begin') : ''} data-ui-start={it.on ? '' : undefined} data-first={it.on ? '' : undefined} data-on={it.on || undefined} data-dim={it.problem !== null || undefined} title={it.problem ?? undefined}
                onClick={(e) => { if (it.on && e.detail === 0) orders.take(); else orders.look(it.id) }}>
                <span className="words"><b>{it.name}</b>{it.note && <small>{it.note}</small>}</span>
              </Row>
            ))}
          </div>
          <Plank disabled={problem !== null || current} data-ui-skip onClick={() => orders.take()}>{current ? 'You play this' : <>{running ? 'Change to this' : 'Begin'}<Cap name="start" /></>}</Plank>
          <button type="button" hidden data-ui-key="start" data-ui-words={running ? 'Change to this' : 'Begin'} disabled={problem !== null || current} onClick={() => orders.take()} />
        </section>
        <section className="g-level-lines" data-ui-lane aria-label="What it means" data-ui-scroll>
          <header>
            <p>{from !== null ? `Begun with ${from}.` : text} <span className="g-soft">{summary}</span></p>
            {bigger.length > 0 && <p className="g-level-bigger">Bigger numbers here: {bigger.join(', ')}.</p>}
            {problem !== null && <p className="g-level-bigger">{problem}</p>}
          </header>
          {groups.map(({ name, rows }) => <div key={name}><h3>{name}</h3>{rows.map(line)}</div>)}
          {from !== null && <Plank data-ui-key="y" data-ui-words={`All back to ${from}`} data-ui-skip onClick={() => orders.undoAll()}>All back to {from}</Plank>}
        </section>
        {example && (
          <aside className="g-level-example" aria-label="For example">
            <h3>For example</h3>
            <div className="g-duel"><Creature of={example.foe.key} /><Face id={example.hero.id} /></div>
            <dl>{example.rows.map((it) => <div key={it.name} data-changed={it.value !== it.usual || undefined}><dt>{it.name}</dt><dd>{it.value}{it.value !== it.usual && <small>{it.usual} as written</small>}</dd></div>)}</dl>
          </aside>
        )}
      </Page>
    )
  },
})
