// The bag beside something else: a chest, a fallen enemy, a shop. Both sides have the same kinds and the same order, and between them lies what the light is on.
import { CATEGORIES, coins, SORTS } from '@fukuro/crpg'
import { Bar, Cap, Frame, Glyph, ItemIcon, Plank } from '@fukuro/ui'
import type { ItemLike } from '../game/desk.ts'
import { artOf, auraOf, qualityOf } from '../game/item-looks.ts'
import type { Counter, Line, Side } from '../story/goods.ts'
import { content, type Studio } from '../studio.ts'
import { ItemCard } from '../ui/item.tsx'
import { KIND_GLYPHS } from './GearPage.tsx'
import { Foot } from './parts.tsx'

const likeOf = ({ spec: { item, ...rest } }: Line): ItemLike => ({ base: item, ...rest })
export const lineKey = (side: Side, line: Line) => `goods:${side}:${line.entry ?? ''}:${line.key}`
const pounds = (n: number) => `${Math.round(n * 10) / 10} lb`

export function Goods({ studio, goods }: { studio: Studio; goods: Counter }) {
  const { beside, weight } = goods
  const shop = beside.kind === 'shop'
  const desk = studio.desk!
  const found = (['there', 'bag'] as const).flatMap((side) => goods.lines(side).filter((line) => lineKey(side, line) === desk.chosen).map((line) => ({ side, line })))[0]
  const { state } = studio.session!.snapshot
  const share = weight.most === null ? 0 : weight.now / Math.max(1, weight.most)
  return (
    <div className="g-book" role="dialog" aria-label={goods.name} data-ui-window="goods">
      <Frame kind="big" className="g-window">
        <div className="g-page" data-page="goods">
          <Shelf studio={studio} goods={goods} side="there" title={goods.name} empty={shop ? 'Nothing for sale right now.' : 'Empty.'} />
          <aside className="g-counter">
            <div className="g-about">
              {found
                ? <ItemCard item={likeOf(found.line)} compare={desk.selected && state.creatures[desk.selected] ? { state, who: desk.selected } : undefined} facts={[...(found.line.price === null ? [] : [[found.line.count > 1 && found.line.left !== null && !shop ? 'Price of one' : 'Price', coins(found.line.price)] as [string, string]]), ...(found.line.weight > 0 ? [['Weight', pounds(found.line.weight)] as [string, string]] : [])]}>
                  {found.line.because && <p className="g-bad">{found.line.because}</p>}
                  <div className="g-acts" data-ui-skip={studio.pad.active || undefined}>
                    {found.line.does && <Plank onClick={() => goods.press(found.side, found.line)}>{found.line.does}</Plank>}
                    {found.line.does && found.line.most > 1 && (shop ? <button type="button" className="btn" data-ui-key="rs" title={coins((found.line.price ?? 0) * found.line.most)} onClick={() => goods.press(found.side, found.line, found.line.most)}>{found.line.does} {found.line.most}</button> : <button type="button" className="btn" data-ui-key="rs" onClick={() => goods.press(found.side, found.line, 1)}>Only one</button>)}
                  </div>
                </ItemCard>
                : <p className="g-soft">{studio.pad.active ? 'Go to something' : 'Point at something'} to see what it does, and what it would change.</p>}
            </div>
            <div className="g-deal">
              {goods.there > 0 && <p><span>Money in there</span><b>{coins(goods.there)}</b></p>}
              <p><span>In the purse</span><b>{goods.money}</b></p>
              <p><span>The bag</span><b data-bad={share >= 1 || undefined}>{pounds(weight.now)}{weight.most === null ? '' : ` of ${pounds(weight.most)}`}</b></p>
              {weight.most !== null && <Bar value={share} color={share >= 1 ? 'var(--bad)' : undefined} />}
              <div className="g-acts" data-ui-skip={studio.pad.active || undefined}>
                {goods.there > 0 && <button type="button" className="btn" onClick={() => goods.takeMoney()}>Take the money</button>}
                {shop && <button type="button" className="btn" disabled={!goods.canUndo} title="Takes the last deal back (Z)" onClick={() => goods.undo()}>Undo</button>}
                {beside.kind === 'containers' && <Plank disabled={!goods.canTakeAll} title="Everything, as long as it fits" onClick={() => goods.takeAll()}>Take all</Plank>}
                <button type="button" className="btn" onClick={() => goods.close()}>{shop ? 'Leave' : 'Close'}</button>
              </div>
            </div>
          </aside>
          <Shelf studio={studio} goods={goods} side="bag" title="Your bag" empty="Nothing in it." />
          <Foot studio={studio} plain />
        </div>
      </Frame>
    </div>
  )
}

function Shelf({ studio, goods, side, title, empty }: { studio: Studio; goods: Counter; side: Side; title: string; empty: string }) {
  const desk = studio.desk!
  const { filter, sort, turned } = goods.views[side]
  const filled = goods.filled(side)
  const lines = goods.lines(side)
  const shop = goods.beside.kind === 'shop'
  const { type } = studio.pad
  return (
    <section className="g-shelf" data-side={side} aria-label={title}>
      <header data-ui-skip>
        {side === 'there' && <Cap name="lb" type={type} />}<h3>{title}</h3>
        <button type="button" tabIndex={-1} className="g-sort" title="Another order" onClick={() => goods.resort(side)}>{SORTS.find((s) => s.id === sort)!.name}</button>
        <button type="button" tabIndex={-1} className="g-sort" aria-pressed={turned} aria-label="Turn the order around" title="Turn the order around" onClick={() => goods.look(side, { turned: !turned })}>{turned ? '↑' : '↓'}</button>
        {side === 'bag' && <Cap name="rb" type={type} />}
      </header>
      <div className="g-kinds" role="group" aria-label="Show" data-ui-skip>
        <button type="button" tabIndex={-1} data-on={filter === null || undefined} onClick={() => goods.look(side, { filter: null })}>All</button>
        {CATEGORIES.map((c) => <button key={c.id} type="button" tabIndex={-1} data-on={filter === c.id || undefined} disabled={!filled.has(c.id) && filter !== c.id} title={c.name} aria-label={c.name} onClick={() => goods.look(side, { filter: filter === c.id ? null : c.id })}><Glyph name={KIND_GLYPHS[c.id]} size={22} /></button>)}
      </div>
      {lines.length === 0 && <p className="g-none">{filter === null ? empty : 'Nothing of this kind.'}</p>}
      <div className="g-tiles goods-list" role="list">
        {lines.map((line, i) => {
          const item = likeOf(line)
          const key = lineKey(side, line)
          return (
            <button key={`${line.entry ?? ''}${line.key}`} type="button" role="listitem" className="g-priced" data-about={key} data-deed={line.does ?? ''} data-ui-start={side === (shop || goods.beside.kind === 'containers' ? 'there' : 'bag') && i === 0 ? '' : undefined} data-on={desk.chosen === key || undefined} aria-disabled={line.does === null || undefined} title={line.because ?? undefined} aria-label={`${line.name}${line.count > 1 && line.left !== null ? `, ${line.count} of them` : ''}${line.price === null ? '' : `, ${coins(line.price)}`}`}
              onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !studio.pad.active) desk.choose(key) }} onClick={(e) => goods.press(side, line, e.shiftKey ? line.most : line.one)}>
              <Frame kind="slot" as="span" data-quality={qualityOf(item, content)}><ItemIcon art={artOf(item.base, content)} aura={auraOf(item)} size="80%" />{line.count > 1 && line.left !== null && <em>{line.count}</em>}</Frame>
              {shop && <b>{line.price === null ? '–' : coins(line.price)}</b>}
            </button>
          )
        })}
      </div>
    </section>
  )
}
