/** @jsxImportSource @fukuro/game */
// After a fight: who has done what. The program draws the film before it, and the hero who stands beside it.
import { definePart, type Pages } from '@fukuro/game'
import { Cap, Face, Glyph, ItemIcon, ItemPicture, ItemSigns, Page, Plank, Row, useHand, type GlyphName } from '@fukuro/game/ui'

type Data = Pages['replay']['data']
type Person = Data['everybody'][number]
const SYMBOLS: Record<string, GlyphName> = { dealt: 'greatsword', taken: 'broken-heart', crits: 'target-hit', felled: 'skull', healed: 'heal', openings: 'swift', way: 'footprints', unhurt: 'winged-shield' }
const COLUMNS: readonly { words: string; short: string; of: (it: Person) => number | string }[] = [
  { words: 'Damage dealt', short: 'Dealt', of: (it) => it.dealt }, { words: 'Damage received', short: 'Received', of: (it) => it.taken },
  { words: 'Attacks that hit', short: 'Hits', of: (it) => (it.attacks === 0 ? 0 : `${it.hits}/${it.attacks}`) }, { words: 'Critical hits', short: 'Crits', of: (it) => it.crits },
  { words: 'Wounds healed', short: 'Healed', of: (it) => it.healed }, { words: 'Enemies felled', short: 'Felled', of: (it) => it.felled },
]

export default definePart({
  id: 'replay',
  doc: 'Who has done what in the fight that is over, with what was left behind. Every record plays its deed again.',
  show({ data: { title, sub, tab, hero, party, records, everybody, loot }, orders, choose }) {
    const hand = useHand()
    const pointing = (id: string) => ({ onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType !== 'touch' && hand === 'mouse') choose(id) } })
    const other = tab === 'records' ? 'everybody' : 'records'
    const go = loot?.takes ? 'Take all and go on' : 'Go on'
    return (
      <Page name="replay">
        <header><h2>{title}</h2><p>{sub}</p></header>
        <nav className="g-replay-bar">
          <div role="tablist" aria-label="Who stands there">{party.map((it) => <button key={it.id} type="button" role="tab" aria-selected={it.id === hero} data-on={it.id === hero || undefined} data-about={it.id} data-deed="Look" title={`Look at ${it.name}`} {...pointing(it.id)} onClick={() => orders.look(it.id)}><Face id={it.id} /><b>{it.name}</b></button>)}</div>
          <div role="tablist" aria-label="What is shown" data-ui-skip>{(['records', 'everybody'] as const).map((it) => <button key={it} type="button" tabIndex={-1} role="tab" aria-selected={it === tab} data-on={it === tab || undefined} {...(it === other ? { 'data-ui-key': 'rb', 'data-ui-words': it === 'records' ? 'Records' : 'Everybody' } : {})} onClick={() => orders.turn(it)}>{it === 'records' ? 'Records' : 'Everybody'}</button>)}</div>
        </nav>
        <section className="g-scroll">
          {tab === 'records' ? (
            <ul className="g-records">{records.map((it, i) => (
              <li key={it.id}><Row data-about={it.id} data-ui-start={i === 0 ? '' : undefined} data-deed={it.watch ? 'Watch' : ''} {...pointing(it.id)} onClick={() => { if (it.watch) orders.watch(it.id) }}>
                <i><Glyph name={SYMBOLS[it.kind] ?? 'aim'} size={22} /></i><span className="words"><b>{it.name}</b>{it.note && <small>{it.note}</small>}</span><strong>{it.value}</strong><span className="whose"><Face id={it.who} /><span>{it.whose}</span></span>
              </Row></li>
            ))}</ul>
          ) : (
            <table className="g-deeds"><thead><tr><td />{COLUMNS.map((c) => <th key={c.short} scope="col" title={c.words}>{c.short}</th>)}</tr></thead>
              <tbody>{everybody.map((it) => <tr key={it.id} data-foe={!it.ours || undefined}><th scope="row"><span>{it.ours && <Face id={it.id} />}{it.name}</span></th>{COLUMNS.map((c) => <td key={c.short} data-none={c.of(it) === 0 || undefined}>{c.of(it)}</td>)}</tr>)}</tbody></table>
          )}
        </section>
        <footer>
          {loot && <ul aria-label="Left behind">
            {loot.money && <li><i><ItemIcon art="coins" size="100%" /></i><span>{loot.money}</span></li>}
            {loot.things.map((it) => <li key={it.id}><i><ItemPicture of={it.picture} size="100%" /><ItemSigns quest={it.quest} /></i><span>{it.name}{it.count > 1 && `, ${it.count}`}</span></li>)}
            {loot.more > 0 && <li><span>and {loot.more} more</span></li>}
          </ul>}
          <div data-ui-skip>
            <Plank tabIndex={-1} data-ui-key="y" data-ui-words={go} onClick={() => orders.take()}><Cap name="y" />{loot?.takes ? <span>Take all<span data-long> and go on</span></span> : go}</Plank>
            <button type="button" className="btn" tabIndex={-1} data-ui-key="x" data-ui-words="Best moments" onClick={() => orders.film()}><Cap name="x" />Best moments</button>
            <button type="button" className="btn" tabIndex={-1} data-ui-key="lb" data-ui-words="Whole fight" onClick={() => orders.whole()}><Cap name="lb" />Whole fight</button>
            {loot && <button type="button" className="btn" tabIndex={-1} data-ui-key="b" data-ui-words="Choose what to take" onClick={() => orders.leave()}><Cap name="b" /><span>Choose<span data-long> what to take</span></span></button>}
            {!loot && <button type="button" hidden data-ui-key="b" data-ui-words="Go on" onClick={() => orders.leave()} />}
          </div>
        </footer>
      </Page>
    )
  },
})
