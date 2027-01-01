// Which kinds of things are shown and in which order: one line for the bag, a chest and a shop.
import { Glyph, hears, type GlyphName } from '@fukuro/ui'
import type { Sifting, SiftingOrders } from './pages.ts'

/** The right stick turns the kinds from anywhere: `data-ui-stick`. */
export function Sieve({ of: { kinds, filters, hidden, kind, order, turned }, orders }: { of: Sifting; orders: SiftingOrders }) {
  const strict = (first: boolean) => filters.filter((it) => it.first === first).map((f) => (
    <button key={f.id} type="button" className="g-filter" tabIndex={-1} data-ui-skip data-ui-letter={f.letter.toLowerCase()} data-on={kind === f.id || undefined} title={`${f.note} (${f.letter})`} aria-label={`${f.name}, ${f.count}`} onClick={() => orders.sift(kind === f.id ? null : f.id)}><Glyph name={f.glyph as GlyphName} size={20} /><span>{f.name}</span><small>{f.count}</small></button>
  ))
  return (
    <div className="g-sieve">
      <div className="g-kinds" role="spinbutton" aria-label={`Show: ${[...kinds, ...filters].find((k) => k.id === kind)?.name ?? 'all'}`} data-ui-turn data-ui-stick data-deed="Next kind" ref={hears({ 'ui-turn': orders.nextKind })} onClick={(e) => { if (e.target === e.currentTarget) orders.nextKind(1) }}>
        {strict(true)}
        <button type="button" tabIndex={-1} data-ui-skip data-on={kind === null || undefined} onClick={() => orders.sift(null)}>All</button>
        {strict(false)}
        {kinds.map((c) => <button key={c.id} type="button" tabIndex={-1} data-ui-skip data-on={kind === c.id || undefined} disabled={!c.there} title={c.name} aria-label={c.name} onClick={() => orders.sift(kind === c.id ? null : c.id)}><Glyph name={c.glyph as GlyphName} size={22} />{kind === c.id && <span>{c.name}</span>}</button>)}
      </div>
      <div className="g-sorted" role="spinbutton" aria-label={`Order: ${order}`} data-ui-turn data-deed="Turn around" ref={hears({ 'ui-turn': orders.nextOrder })} onClick={(e) => { if (e.target === e.currentTarget) orders.turnAround() }}>
        <span className="g-soft">Order</span>
        <button type="button" tabIndex={-1} data-ui-skip aria-label="The order before" onClick={() => orders.nextOrder(-1)}>‹</button><button type="button" tabIndex={-1} data-ui-skip title="Another order" onClick={() => orders.nextOrder(1)}><b>{order}</b></button><button type="button" tabIndex={-1} data-ui-skip aria-label="The next order" onClick={() => orders.nextOrder(1)}>›</button>
        <button type="button" tabIndex={-1} data-ui-skip aria-pressed={turned} title="Turn the order around" aria-label="Turn the order around" onClick={() => orders.turnAround()}>{turned ? '↑' : '↓'}</button>
      </div>
      {hidden > 0 && <span className="g-hidden g-soft">{hidden} more hidden</span>}
    </div>
  )
}
