/** @jsxImportSource @fukuro/game */
// How much the heroes ask before they react: never, ask or always, for everybody and for each of them. It lies behind the page of the hero.
import { definePart, type ReactionRow } from '@fukuro/game'
import { Cap, Face, Glyph, hears, Page, Plank, type GlyphName, Told } from '@fukuro/game/ui'

const MODES = [['never', 'Never'], ['ask', 'Ask'], ['always', 'Always']] as const
const THEN = { never: 'You are not asked, and nothing happens.', ask: 'The fight waits and shows you what is coming, the chance and the price.', always: 'It happens by itself, in the surest way there is.' }

export default definePart({
  id: 'reactions',
  doc: 'Whether the heroes react by themselves, ask, or let it be.',
  show({ data: { who, name, reactions, now }, orders, party, choose }) {
    const along = party.filter((p) => p.along)
    const row = (it: ReactionRow) => (
      <div key={it.id} className="g-reaction" data-own={it.own || undefined} data-now={it.id === now?.id || undefined}>
        <div role="group" aria-label={it.name} className="ui-row" data-ui-turn data-about={it.id} data-deed="Next" data-ui-start={it.id === now?.id ? '' : undefined} ref={hears({ 'ui-turn': (by: 1 | -1) => orders.turnMode(it.id, by) })}
          onClick={(e) => { choose(it.id); if (e.detail === 0) orders.turnMode(it.id, 1) }}>
          <Glyph name={it.glyph as GlyphName} size={30} /><span className="words"><b>{it.name}{it.own && <i>own</i>}</b><small>{it.when}</small></span>
          {it.apart.length > 0 && <span className="g-apart" title="They have something of their own">{it.apart.map((h) => <span key={h.id} title={`${h.name}: ${h.words}`}><Face id={h.id} /></span>)}</span>}
          <span className="g-three" role="radiogroup" aria-label={it.name}>{MODES.map(([mode, words]) => <button type="button" role="radio" tabIndex={-1} data-ui-skip key={mode} aria-checked={mode === it.mode} data-mode={mode} onClick={(e) => { e.stopPropagation(); choose(it.id); orders.set(it.id, mode) }}>{words}</button>)}</span>
        </div>
        {it.limit && it.mode !== 'never' && (
          <div role="group" aria-label={`${it.name}, ${it.limit.name}`} className="ui-row g-limit" data-ui-turn data-about={`${it.id} limit`} data-deed="" ref={hears({ 'ui-turn': (by: 1 | -1) => orders.turnLimit(it.id, by) })} onClick={() => choose(it.id)}>
            <small>{it.limit.name}</small><span><button type="button" tabIndex={-1} data-ui-skip className="ui-arrow" aria-label="Less" onClick={() => orders.turnLimit(it.id, -1)}>‹</button><b>{it.limit.value}</b><button type="button" tabIndex={-1} data-ui-skip className="ui-arrow" aria-label="More" onClick={() => orders.turnLimit(it.id, 1)}>›</button></span>
          </div>
        )}
      </div>
    )
    return (
      <Page name="reactions">
        <section className="g-reaction-page">
          <div className="g-who" data-ui-skip role="group" aria-label="Whom it is about">
            <button type="button" tabIndex={-1} className="g-who-way" aria-label="The one before" data-ui-key="lt" data-ui-words="Hero" onClick={() => orders.turnWho(-1)}><Cap name="lt" /></button>
            <button type="button" tabIndex={-1} data-on={who === null || undefined} aria-pressed={who === null} title="Everybody" onClick={() => orders.about(null)}><span className="g-crowd">{along.slice(0, 4).map((p) => <Face key={p.id} id={p.id} />)}</span>{who === null && <span>Everybody</span>}</button>
            {along.map((p) => <button key={p.id} type="button" tabIndex={-1} data-on={p.id === who || undefined} aria-pressed={p.id === who} title={p.name} onClick={() => orders.about(p.id)}><Face id={p.id} />{p.id === who && <span>{p.name}</span>}</button>)}
            <button type="button" tabIndex={-1} className="g-who-way" aria-label="The next one" data-ui-key="rt" data-ui-words="Hero" onClick={() => orders.turnWho(1)}><Cap name="rt" /></button>
          </div>
          <h2>{who === null ? 'Reactions of everybody' : `Reactions of ${name}`}</h2>
          <p className="g-soft">{who === null ? 'This counts for every hero who has nothing of their own.' : 'As it is for everybody, until you change it here.'}</p>
          {reactions.length === 0 ? <p className="g-none">There is nothing to react with.</p> : <div className="g-reaction-list">{reactions.map(row)}</div>}
        </section>
        <aside className="g-about" data-ui-scroll>{now && <>
          <h3>{now.name}</h3><p><Told>{now.text}</Told></p>
          <dl><div><dt>When</dt><dd>{now.when}</dd></div><div><dt>Costs</dt><dd>{now.costs}</dd></div></dl>
          <p>{THEN[now.mode]}</p>
          {now.own && <><p className="g-soft">Everybody else: <b>{now.usual}</b></p><Plank data-ui-key="x" data-ui-words="Like everybody" onClick={() => orders.reset(now.id)}><Cap name="x" />Like everybody</Plank></>}
          {now.apart.map((h) => <p key={h.id} className="g-apart"><Face id={h.id} />{h.name}: <b>{h.words}</b></p>)}
        </>}</aside>
      </Page>
    )
  },
})
