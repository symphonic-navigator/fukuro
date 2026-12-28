// Which kinds of things are shown and in which order: one line for the bag, a chest and a shop.
import { CATEGORIES, SORTS, type Category, type Sort } from '@fukuro/crpg'
import { Glyph, hears, type GlyphName } from '@fukuro/ui'
import { nextKind, nextSort } from '../story/goods.ts'

export const KIND_GLYPHS: Record<Category, GlyphName> = { weapons: 'sword', armor: 'shield', worn: 'star', usable: 'potion', quest: 'scroll', other: 'bag' }
export interface Sifted { kind: Category | null; sort: Sort; turned: boolean }

/** The right stick turns the kinds from anywhere: `data-ui-stick`. */
export function Sieve({ kinds, view: { kind, sort, turned }, onLook }: { /** Those there are. */ kinds: ReadonlySet<Category>; view: Sifted; onLook: (view: Partial<Sifted>) => void }) {
  const sift = (way: 1 | -1) => onLook({ kind: nextKind(kinds, kind, way) })
  const resort = (way: 1 | -1) => onLook({ sort: nextSort(sort, way), turned: false })
  const name = SORTS.find((s) => s.id === sort)!.name
  return (
    <div className="g-sieve">
      <div className="g-kinds" role="spinbutton" aria-label={`Show: ${CATEGORIES.find((c) => c.id === kind)?.name ?? 'all'}`} data-ui-turn data-ui-stick data-deed="Next kind" ref={hears({ 'ui-turn': sift })} onClick={(e) => { if (e.target === e.currentTarget) sift(1) }}>
        <button type="button" tabIndex={-1} data-ui-skip data-on={kind === null || undefined} onClick={() => onLook({ kind: null })}>All</button>
        {CATEGORIES.map((c) => <button key={c.id} type="button" tabIndex={-1} data-ui-skip data-on={kind === c.id || undefined} disabled={!kinds.has(c.id)} title={c.name} aria-label={c.name} onClick={() => onLook({ kind: kind === c.id ? null : c.id })}><Glyph name={KIND_GLYPHS[c.id]} size={22} />{kind === c.id && <span>{c.name}</span>}</button>)}
      </div>
      <div className="g-sorted" role="spinbutton" aria-label={`Order: ${name}`} data-ui-turn data-deed="Turn around" ref={hears({ 'ui-turn': resort })} onClick={(e) => { if (e.target === e.currentTarget) onLook({ turned: !turned }) }}>
        <span className="g-soft">Order</span>
        <button type="button" tabIndex={-1} data-ui-skip aria-label="The order before" onClick={() => resort(-1)}>‹</button><button type="button" tabIndex={-1} data-ui-skip title="Another order" onClick={() => resort(1)}><b>{name}</b></button><button type="button" tabIndex={-1} data-ui-skip aria-label="The next order" onClick={() => resort(1)}>›</button>
        <button type="button" tabIndex={-1} data-ui-skip aria-pressed={turned} title="Turn the order around" aria-label="Turn the order around" onClick={() => onLook({ turned: !turned })}>{turned ? '↑' : '↓'}</button>
      </div>
    </div>
  )
}
