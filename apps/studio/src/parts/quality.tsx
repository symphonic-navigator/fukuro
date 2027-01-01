/** @jsxImportSource @fukuro/game */
// The quality of the picture: the levels and what comes of them right now on the left, what each of them spends beside it.
import { definePart, type QualityLine } from '@fukuro/game'
import { Choice, hears, lightUp, Page, Plank, Row } from '@fukuro/game/ui'

const TAGS = { less: 'cheaper', more: 'dearer' }

export default definePart({
  id: 'quality',
  doc: 'The levels of quality, and the one a player puts together.',
  show({ data: { qualities, text, current, from, groups, now }, orders }) {
    const line = (it: QualityLine) => (
      <div key={it.id} className="g-level-line" ref={(it) => hears({ 'ui-back': () => lightUp(it!.closest('.g-page')!.querySelector<HTMLElement>('.g-levels [data-on]'), true) })(it?.firstElementChild as HTMLElement | null)}>
        <Choice name={it.name} data-ui-back="To the levels" data-setting={it.id} data-least={it.least || undefined} data-most={it.most || undefined} turn={(by) => orders.turn(it.id, by)}
          note={<>{it.text}{it.was !== null && <> <span>{from}: {it.was}. <button type="button" tabIndex={-1} data-ui-skip onClick={(e) => { e.stopPropagation(); orders.undo(it.id) }}>Put it back</button></span></>}</>}>
          <span>{it.value}</span>{it.tag && <em data-tag={it.tag}>{TAGS[it.tag]}</em>}
        </Choice>
      </div>
    )
    return (
      <Page name="quality">
        <section className="g-levels" data-ui-lane aria-label="Levels">
          <div>
            {qualities.map((it) => (
              <Row key={it.id} data-about={it.id} data-deed={it.on && !current ? 'Use this' : ''} data-ui-start={it.on ? '' : undefined} data-first={it.on ? '' : undefined} data-on={it.on || undefined}
                onClick={(e) => { if (it.on && e.detail === 0) orders.take(); else orders.look(it.id) }}>
                <span className="words"><b>{it.name}</b>{it.note && <small>{it.note}</small>}</span>
              </Row>
            ))}
          </div>
          <Plank disabled={current} data-ui-skip cap={current ? null : 'y'} onClick={() => orders.take()}>{current ? 'In use' : 'Use this'}</Plank>
          {now && <p className="g-quality-now" aria-label="Right now"><b>{now.pace === null ? '…' : now.pace < 10 ? now.pace.toFixed(1) : Math.round(now.pace)}</b> pictures a second<small>{now.pixels} drawn<br />{now.effort.toFixed(1)} ms script, {now.backend}</small></p>}
          <button type="button" hidden data-ui-key="y" data-ui-words="Use this" disabled={current} onClick={() => orders.take()} />
        </section>
        <section className="g-level-lines" data-ui-lane aria-label="What it spends" data-ui-scroll>
          <header>
            <p>{from !== null ? `Begun with ${from}.` : text}{!current && ' Not in use yet.'}</p>
          </header>
          {groups.map(({ name, rows }) => <div key={name}><h3>{name}</h3>{rows.map(line)}</div>)}
          {from !== null && <Plank data-ui-key="x" data-ui-words={`All back to ${from}`} data-ui-skip onClick={() => orders.undoAll()}>All back to {from}</Plank>}
        </section>
      </Page>
    )
  },
})
