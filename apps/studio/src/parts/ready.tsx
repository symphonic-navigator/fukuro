/** @jsxImportSource @fukuro/game */
// The card that gets the party ready: for the day, before a fight, for the worst. One press does all that is missing.
import { definePart } from '@fukuro/game'
import { Face, Glyph, Page, Row, useHand, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'ready',
  doc: 'Gets the party ready with one press, and says beforehand what that will do.',
  show({ data: { parts, now, people, casters, missing, canTakeBack }, orders, choose }) {
    const hand = useHand()
    const taking = hand === 'mouse' ? {} : { hidden: true }
    return (
      <Page name="ready">
        <h2>Get ready</h2>
        <section className="g-ready-parts">
          {parts.map((it) => (
            <Row key={it.id} on={it.id === now} data-about={it.id} data-first={it.id === now ? '' : undefined} data-deed="Do it" onPointerEnter={(e) => { if (e.pointerType !== 'touch' && hand === 'mouse') choose(it.id) }} onClick={() => orders.prepare(it.id)}>
              <i className="g-ready-dot" data-whole={it.whole || undefined} /><span className="words"><b>{it.name}</b><small>{it.words}</small></span>
              {it.casts > 0 && <span className="g-ready-cost"><b>{it.casts} spell{it.casts === 1 ? '' : 's'}</b>{it.takes && <small>{it.takes}</small>}</span>}
            </Row>
          ))}
          <div className="g-ready-acts" data-ui-skip>
            <button type="button" className="btn" tabIndex={-1} {...taking} data-ui-key="y" data-ui-words="Change the plan" onClick={() => orders.plan()}>Change the plan</button>
            {canTakeBack && <button type="button" className="btn" tabIndex={-1} {...taking} data-ui-key="back" data-ui-words={hand === 'pad' ? 'Take it back' : ''} onClick={() => orders.takeBack()}>Take it back</button>}
            <button type="button" className="btn" tabIndex={-1} {...taking} data-ui-key="b" data-ui-words="Back" onClick={() => orders.close()}>Back</button>
          </div>
          {hand === 'keys' && canTakeBack && <p className="g-soft"><kbd className="ui-key">Z</kbd> Take it back</p>}
        </section>
        <section className="g-ready-then" data-ui-scroll>
          <ul className="g-ready-people" aria-label="Armor class">{people.map(({ id, name, from, to }) => <li key={id}><Face id={id} /><b data-up={to > from || undefined}><Glyph name="ward" size={14} />{to}</b><small>{to > from ? `was ${from}` : name}</small></li>)}</ul>
          {casters.length > 0 && <ul className="g-ready-casters">{casters.map((it) => <li key={it.id}><b>{it.name}</b><span>{it.spells.map((s) => <span key={s.id} title={s.count > 1 ? `${s.name}, ${s.count} times` : s.name}><Glyph name={s.glyph as GlyphName} color={s.color} size={24} />{s.count > 1 && <sub>{s.count}</sub>}</span>)}</span></li>)}</ul>}
          {casters.length === 0 && missing.length === 0 && <p className="g-soft">{parts.find((it) => it.id === now)?.whole ? 'All of it is in place. Nothing is cast twice.' : 'Nothing is planned for it yet.'}</p>}
          {missing.length > 0 && <ul className="g-ready-missing">{missing.map((it, i) => <li key={i}><b>{it.name}</b> on {it.whom}: {it.why}.</li>)}</ul>}
        </section>
      </Page>
    )
  },
})
