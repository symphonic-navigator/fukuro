// The bag, and what lies beside it: a chest, a fallen enemy, a shop. Both sides have the same filters and the same order.
import { CATEGORIES, coins, SORTS, type Category, type Sort } from '@fukuro/crpg'
import { Glyph, ItemIcon, type GlyphName } from '@fukuro/ui'
import type { ItemLike } from '../game/desk.ts'
import { artOf, auraOf, qualityOf } from '../game/item-looks.ts'
import type { Counter, Line, Side } from '../story/goods.ts'
import { content, type Studio } from '../studio.ts'
import { ItemCard } from './item.tsx'
import './goods.css'

const GLYPHS: Record<Category, GlyphName> = { weapons: 'sword', armor: 'shield', worn: 'star', usable: 'potion', quest: 'scroll', other: 'bag' }
const likeOf = ({ spec: { item, ...rest } }: Line): ItemLike => ({ base: item, ...rest })
const keyOf = (side: Side, line: Line) => `goods:${side}:${line.entry ?? ''}:${line.key}`
const pounds = (n: number) => `${Math.round(n * 10) / 10} lb`

export function GoodsWindow({ studio, goods }: { studio: Studio; goods: Counter }) {
  const { beside, weight } = goods
  const alone = beside.kind === 'nothing'
  const desk = studio.desk!
  const about = (['there', 'bag'] as const).flatMap((side) => goods.lines(side).filter((line) => keyOf(side, line) === desk.chosen))[0]
  const { state } = studio.session!.snapshot
  const share = weight.most === null ? 0 : weight.now / Math.max(1, weight.most)
  return (
    <div className="hero-window">
      <section className="ui-window goods" role="dialog" aria-label={goods.name} data-ui-window="goods" data-alone={alone || undefined}>
        <header>
          <h2 className="flex-1">{goods.name}</h2>
          {beside.kind === 'shop' && <button type="button" className="btn" disabled={!goods.canUndo} title="Takes the last deal back (Z)" onClick={() => goods.undo()}>Undo</button>}
          {beside.kind === 'containers' && <button type="button" className="btn btn-main" data-ui-start disabled={!goods.canTakeAll} title="Everything, as long as it fits" onClick={() => goods.takeAll()}>Take all</button>}
          <button type="button" className="ui-close" onClick={() => goods.close()} aria-label="Close" title="Close">×</button>
        </header>
        <div className="goods-sides">
          {!alone && <SideList studio={studio} goods={goods} side="there" title={beside.kind === 'shop' ? 'For sale' : 'Inside'} empty={beside.kind === 'shop' ? 'Nothing for sale right now.' : 'Empty.'}>
            {goods.there > 0 && <button type="button" className="goods-money" onClick={() => goods.takeMoney()}><Glyph name="star" color="#e3b96a" size={20} /><b>{coins(goods.there)}</b><span>Take</span></button>}
          </SideList>}
          <SideList studio={studio} goods={goods} side="bag" title={alone ? 'Shared by everybody' : 'The bag'} empty="Nothing in it." />
          <aside className="goods-about">
            {about
              ? <ItemCard item={likeOf(about)} compare={desk.selected && state.creatures[desk.selected] ? { state, who: desk.selected } : undefined} facts={[...(about.price === null ? [] : [['Price', coins(about.price)] as [string, string]]), ...(about.weight > 0 ? [['Weight', pounds(about.weight)] as [string, string]] : [])]}>{about.because && <p className="ui-problem">{about.because}</p>}</ItemCard>
              : <p className="goods-empty">Point at something to see what it does, and what it would change.</p>}
          </aside>
        </div>
        <footer className="goods-foot">
          <span><b className="text-bone">{goods.money}</b> in the purse</span>
          <span data-full={share >= 1 || undefined}>{pounds(weight.now)}{weight.most === null ? '' : ` of ${pounds(weight.most)}`}</span>
          {weight.most !== null && <span className="ui-meter" role="meter" aria-label="How full the bag is" aria-valuenow={Math.round(share * 100)}><i style={{ width: `${Math.min(1, share) * 100}%`, background: share >= 1 ? 'var(--color-blood)' : 'var(--color-jade)' }} /></span>}
        </footer>
      </section>
    </div>
  )
}

function SideList({ studio, goods, side, title, empty, children }: { studio: Studio; goods: Counter; side: Side; title: string; empty: string; children?: React.ReactNode }) {
  const { filter, sort, turned } = goods.views[side]
  const filled = goods.filled(side)
  const lines = goods.lines(side)
  return (
    <section className="goods-side" data-side={side} aria-label={title}>
      <div className="goods-head">
        <h3>{title}</h3>
        <label><span className="sr-only">Order</span>
          <select value={sort} title={`Order: ${SORTS.find((s) => s.id === sort)!.name}`} onChange={(e) => goods.look(side, { sort: e.target.value as Sort, turned: false })}>{SORTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
        <button type="button" className="goods-turn" aria-pressed={turned} aria-label="Turn the order around" title="Turn the order around" onClick={() => goods.look(side, { turned: !turned })}>{turned ? '↑' : '↓'}</button>
      </div>
      <div className="goods-filters" role="group" aria-label="Show">
        <button type="button" aria-pressed={filter === null} title="Everything" onClick={() => goods.look(side, { filter: null })}>All</button>
        {CATEGORIES.map((c) => <button key={c.id} type="button" aria-pressed={filter === c.id} disabled={!filled.has(c.id) && filter !== c.id} aria-label={c.name} title={c.name} onClick={() => goods.look(side, { filter: filter === c.id ? null : c.id })}><Glyph name={GLYPHS[c.id]} size={22} /></button>)}
      </div>
      <div className="goods-list" role="list" data-ui-start={goods.beside.kind === 'nothing' || (goods.beside.kind === 'shop' && side === 'there') || undefined}>
        {children}
        {lines.length === 0 && !children && <p className="goods-empty">{filter === null ? empty : 'Nothing of this kind.'}</p>}
        {lines.map((line) => <Row key={`${line.entry ?? ''}${line.key}`} studio={studio} goods={goods} side={side} line={line} />)}
      </div>
    </section>
  )
}
function Row({ studio, goods, side, line }: { studio: Studio; goods: Counter; side: Side; line: Line }) {
  const shop = goods.beside.kind === 'shop'
  const item = likeOf(line)
  const { text } = content.item(line.spec.item)
  const count = line.left === null ? null : line.count > 1 ? line.count : null
  const about = [text, line.weight > 0 ? line.count > 1 ? `${pounds(line.weight)} each.` : `${pounds(line.weight)}.` : ''].filter(Boolean).join(' ')
  const all = shop && line.does !== null && line.most > 1
  const one = !shop && line.count > 1 && line.does !== null
  return (
    <div className="goods-row" role="listitem">
      <button
        type="button" className="goods-line" data-about={keyOf(side, line)} onPointerEnter={() => studio.desk!.choose(keyOf(side, line))} aria-disabled={line.does === null || undefined} title={line.because ?? `${line.does}. ${about}`}
        onClick={(e) => goods.press(side, line, e.shiftKey ? line.most : line.one)}
      >
        <span className="goods-icon" data-quality={qualityOf(item, content)}><ItemIcon art={artOf(item.base, content)} aura={auraOf(item)} />{count !== null && <i>{count}</i>}</span>
        <span className="goods-name"><b>{line.name}</b><small>{line.because ?? about}</small></span>
        <span className="goods-price">{line.price === null ? '–' : coins(line.price)}{line.count > 1 && line.left !== null && line.price !== null && !shop && <small>{coins(line.price * line.count)} together</small>}</span>
      </button>
      {all && <button type="button" className="goods-more" title={`${line.does} ${line.most} for ${coins((line.price ?? 0) * line.most)}`} onClick={() => goods.press(side, line, line.most)}>×{line.most}</button>}
      {one && <button type="button" className="goods-more" title={`${line.does}: only one`} onClick={() => goods.press(side, line, 1)}>1</button>}
    </div>
  )
}
