// The bag beside something else: a chest, a fallen enemy, a shop. Both sides have the same kinds and the same order, and between them lies what the light is on.
// Everywhere: A is this one, X this as well, Y all of it together, B one step back. What they do is written in story/goods.ts, not here.
import { coins } from '@fukuro/crpg'
import { Cap, Frame, hears, ItemIcon, ItemSigns, picking, picks, Plank, useHand } from '@fukuro/ui'
import type { MouseEvent, ReactNode } from 'react'
import type { ItemLike } from '../game/desk.ts'
import { artOf, auraOf, qualityOf, signOf } from '../game/item-looks.ts'
import { MONEY, placeName, placeOf, type Counter, type Line, type Side } from '../story/goods.ts'
import { content, type Studio } from '../studio.ts'
import { isBetter, ItemCard } from '../ui/item.tsx'
import { personOf } from '../ui/people.tsx'
import { Choose, Dial } from './Asking.tsx'
import { FaceOf, Foot } from './parts.tsx'
import { Sieve } from './Sieve.tsx'
import { Who } from './Who.tsx'

const likeOf = ({ spec: { item, ...rest } }: Line): ItemLike => ({ base: item, ...rest })
export const pounds = (n: number) => `${Math.round(n * 10) / 10}`

export function Goods({ studio, goods }: { studio: Studio; goods: Counter }) {
  const desk = studio.desk!
  const { trades, asking } = goods
  const at = placeOf(desk.chosen)
  const line = at && goods.line(at.side, at.id)
  const onMoney = at?.id === MONEY && goods.there > 0
  return (
    <div className="g-book" role="dialog" aria-label={goods.name} data-ui-window="goods">
      <Frame kind="big" className="g-window">
        <button type="button" tabIndex={-1} className="g-shut" data-ui-skip aria-label={trades ? 'Leave' : 'Close'} title={`${trades ? 'Leave' : 'Close'} (Esc)`} onClick={() => goods.leave()}>×</button>
        <div className="g-page" data-page="goods" data-trades={trades || undefined} data-shown={goods.side}>
          <Sieve kinds={goods.kinds} view={goods.view} onLook={(view) => goods.look(view)} />
          <div className="g-sides" data-ui-skip role="group" aria-label="Which side">
            {(['there', 'bag'] as const).map((side) => <button key={side} type="button" tabIndex={-1} data-on={goods.side === side || undefined} aria-pressed={goods.side === side} onClick={() => goods.face(side)}>{side === 'there' && <Cap name="lb" type={studio.pad.type} />}{side === 'there' ? goods.name : 'Your bag'}{side === 'bag' && <Cap name="rb" type={studio.pad.type} />}</button>)}
          </div>
          <Shelf studio={studio} goods={goods} side="there" />
          <aside className="g-counter">
            {!trades && <Together studio={studio} goods={goods} />}
            <div className="g-about" data-ui-scroll>
              {line ? <About studio={studio} goods={goods} side={at!.side} line={line} />
                : onMoney ? <><h3>{coins(goods.there, content)}</h3><p className="g-soft">It goes into the purse. Money weighs nothing.</p></>
                : <>{goods.beside.kind === 'containers' && goods.beside.note && <p role="status">{goods.beside.note}</p>}<p className="g-soft">{studio.pad.active ? 'Go to something' : 'Point at something'} to see what it does, and what it would change.</p></>}
            </div>
            {(desk.party.length > 1 || !trades) && <Who studio={studio} keep />}
            {trades && <Table studio={studio} goods={goods} />}
            {at && (line || onMoney) && <Hidden goods={goods} side={at.side} line={line} />}
          </aside>
          <Shelf studio={studio} goods={goods} side="bag" />
          <Foot studio={studio} plain />
        </div>
      </Frame>
      {asking && (
        <Dial studio={studio} name={asking.name} n={asking.n} least={asking.least} most={asking.most} deed={trades ? 'On the counter' : asking.side === 'there' ? 'Take' : 'Put in'} onTurn={(by) => goods.turn(by)} onDone={(yes) => goods.settle(yes)}>
          {trades && <Then goods={goods} price={line?.price ?? goods.line(asking.side, asking.id)?.price ?? 0} />}
        </Dial>
      )}
      {goods.leaving && (
        <Choose studio={studio} title="Leave without the deal?" note="Things are still on the counter." onClose={() => goods.stay()} rows={[
          ...(goods.problem ? [] : [{ words: 'Shake on it, then leave', run: () => { goods.shake(); goods.leave() } }]), { words: 'Leave. Everybody keeps what is theirs', run: () => goods.leave() }, { words: 'Stay', run: () => goods.stay() },
        ]} />
      )}
    </div>
  )
}
/** Buttons of a controller that belong to what the light is on. */
function Hidden({ goods, side, line }: { goods: Counter; side: Side; line: Line | null }) {
  if (goods.trades || side !== 'bag' || !line) return null
  return <button type="button" hidden data-ui-key="rs" data-ui-words={goods.isForSale(line.key) ? 'Not for sale' : 'For sale'} onClick={() => goods.forSale([line.key])} />
}
/** Everything together: the marked things, or all there is. */
function Together({ studio, goods }: { studio: Studio; goods: Counter }) {
  const n = goods.marks.ids.length
  const words = n > 0 ? `${goods.marks.side === 'there' ? 'Take' : 'Put in'} ${n}` : 'Take all'
  return <Plank data-ui-skip data-ui-key="y" data-ui-words={words} disabled={n === 0 && !goods.canTakeAll} title={n > 0 ? 'What is marked' : 'Everything, as long as it fits'} onClick={() => goods.together()}><Cap name="y" type={studio.pad.type} />{words}</Plank>
}
function About({ studio, goods, side, line }: { studio: Studio; goods: Counter; side: Side; line: Line }) {
  const { state } = studio.session!.snapshot
  const who = studio.desk!.selected
  const many = line.left !== null && line.count > 1
  const mine = side === 'there' ? goods.lines('bag').find((it) => it.key === line.key)?.count ?? 0 : 0
  const facts: [string, ReactNode][] = [
    ...(many ? [['How many', line.count] as [string, ReactNode]] : []), ...(line.price === null ? [] : [[goods.trades ? (side === 'there' ? 'Price' : 'Brings') : 'Worth', coins(line.price, content)] as [string, ReactNode]]),
    ...(line.weight > 0 ? [['Weight', `${pounds(line.weight)} lb${many ? `, together ${pounds(line.weight * line.count)} lb` : ''}`] as [string, ReactNode]] : []), ...(mine > 0 ? [['In your bag', mine] as [string, ReactNode]] : []),
  ]
  const mouse = studio.pad.active ? null : (
    <div className="g-acts">
      {line.most > 1 && line.because === null && <button type="button" className="btn" title="How many? (N)" onClick={() => goods.ask(side, line.id)}>How many…</button>}
      {side === 'bag' && <button type="button" className="btn" aria-pressed={goods.isForSale(line.key)} title="The next merchant is shown it with one press" onClick={() => goods.forSale([line.key])}>{goods.isForSale(line.key) ? 'Not for sale' : 'For sale'}</button>}
    </div>
  )
  return <ItemCard item={likeOf(line)} compare={who && state.creatures[who] ? { state, who } : undefined} facts={facts}>{line.because && <p className="g-bad">{line.because}</p>}{mouse}</ItemCard>
}
/** What a number on the dial would come to. */
function Then({ goods, price }: { goods: Counter; price: number }) {
  const sum = goods.sumThen
  const { n } = goods.asking!
  return sum && <div className="g-deal"><p><span>{n} × {coins(price, content)}</span><b>{coins(price * n, content)}</b></p><Purse now={goods.purse} then={sum.after} /></div>
}
const Purse = ({ now, then }: { now: number; then: number }) => <p data-bad={then < 0 || undefined}><span>Purse</span><b>{then === now ? coins(now, content) : `${coins(now, content)} → ${then < 0 ? '−' : ''}${coins(Math.abs(then), content)}`}</b></p>
/** The counter: what lies on it, what it comes to, and the handshake. */
function Table({ studio, goods }: { studio: Studio; goods: Counter }) {
  const { sum, problem, isLaid, waiting } = goods
  const hand = useHand()
  if (!sum) return null
  const pays = sum.get - sum.give
  const { type } = studio.pad
  return (
    <div className="g-table">
      <div className="g-lying">{(['there', 'bag'] as const).map((side) => {
        const laid = goods.laid(side)
        return (
          <section key={side} data-ui-group={`counter-${side}`}><p><span>{side === 'there' ? 'You get' : 'You give'}</span><b>{coins(side === 'there' ? sum.get : sum.give, content)}</b></p>
            <div>{laid.map(({ line, n }) => (
              <button key={line.id} type="button" className="g-priced" data-about={placeName(side, line.id)} data-deed="Take back" aria-label={`On the counter: ${n} × ${line.name}`} onClick={() => goods.lay(side, line.id, n - 1)} onContextMenu={(e) => { e.preventDefault(); goods.lay(side, line.id, 0) }}
                onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !studio.pad.active) studio.desk!.choose(placeName(side, line.id)) }}>
                <Frame kind="slot" as="span" data-quality={qualityOf(likeOf(line), content)}><ItemIcon art={artOf(line.spec.item, content)} aura={auraOf(likeOf(line))} sign={signOf(line.spec.item, content)} size="80%" />{n > 1 && <em>{n}</em>}</Frame>
              </button>
            ))}{laid.length === 0 && <span className="g-soft">nothing yet</span>}</div>
          </section>
        )
      })}</div>
      <div className="g-deal">
        <p className="g-sum"><span>{pays < 0 ? `${goods.name} pays you` : 'You pay'}</span><b>{coins(Math.abs(pays), content)}</b></p>
        <Purse now={goods.purse} then={sum.after} />
      </div>
      <Plank data-ui-skip data-ui-key="y" data-ui-words="Shake on it" disabled={!isLaid || problem !== null} onClick={() => goods.together()}><Cap name="y" type={type} />{problem ?? 'Shake on it'}</Plank>
      {goods.canUndo && <button type="button" className="btn" data-ui-skip data-ui-key="back" data-ui-words={hand === 'pad' ? 'Undo the deal' : ''} title="Takes the last deal back (Z)" onClick={() => goods.undo()}>{hand !== 'pad' && <kbd className="ui-key">Z</kbd>} Undo the last deal</button>}
      {waiting > 0 && <button type="button" hidden data-ui-key="rs" data-ui-words="Lay out what is for sale" onClick={() => goods.layOut()} />}
    </div>
  )
}

function Shelf({ studio, goods, side }: { studio: Studio; goods: Counter; side: Side }) {
  const { type } = studio.pad
  const { view: { kind }, trades, weight } = goods
  const lines = goods.lines(side)
  const money = side === 'there' ? goods.there : 0
  const lit = lines.filter((line) => kind === null || line.category === kind)
  const bare = lit.length === 0 && money === 0
  const empty = lines.length > 0 ? 'Nothing of this kind' : trades && side === 'there' ? 'Nothing for sale right now' : 'Empty'
  const title = side === 'bag' ? 'Your bag' : goods.name
  const { shown, state } = studio.session!.snapshot
  const keeper = side === 'there' && goods.shop?.character ? studio.tale?.game.world.creatures[goods.shop.character] : undefined
  // The light always begins on the other side, even if nothing is left there: otherwise A would put in what the player already has.
  const start = (first: boolean) => side === 'there' && first
  const load = trades && goods.sum ? goods.sum.weight : weight.now
  return (
    <section className="g-shelf" data-side={side} data-ui-group={side} aria-label={title}>
      <header data-ui-skip>
        {side === 'there' && <Cap name="lb" type={type} />}{keeper && shown.creatures[keeper] && <FaceOf studio={studio} person={personOf(shown, keeper)} />}<h3>{side === 'bag' && goods.waiting > 0 ? 'Bag' : title}</h3>
        {side === 'bag' && <>
          {goods.waiting > 0 && <button type="button" tabIndex={-1} className="g-lay-out" title="Lays everything on the counter that you have marked “for sale”" onClick={() => goods.layOut()}><Cap name="rs" type={type} />For sale: {goods.waiting}</button>}
          <span className="g-purse"><ItemIcon art="coins" size="1.4em" /><b>{coins(goods.purse, content)}</b><small data-bad={(weight.most !== null && load > weight.most) || undefined}>{pounds(load)}{weight.most !== null && ` / ${pounds(weight.most)}`} lb</small></span>
          <Cap name="rb" type={type} />
        </>}
      </header>
      <div className="g-tiles goods-list" role="list">
        {bare && <button type="button" role="listitem" className="g-priced" data-bare data-about="" data-deed="" data-ui-start={start(true) ? '' : undefined} tabIndex={-1} aria-label={empty}><Frame kind="slot" as="span" /><span>{empty}</span></button>}
        {money > 0 && <Tile studio={studio} goods={goods} side={side} id={MONEY} name={`Money, ${coins(money, content)}`} deed="Take" start={start(true)} below={coins(money, content)}><ItemIcon art="coins" size="80%" /><ItemSigns marked={goods.isMarked(side, MONEY)} /></Tile>}
        {lines.map((line) => {
          const item = likeOf(line)
          const [laid, all] = [goods.on(side, line.id), line.left !== null ? line.count : 1]
          const [marked, out] = [goods.isMarked(side, line.id), kind !== null && line.category !== kind]
          const together = !trades && marked && goods.marks.ids.length > 1 ? ` these ${goods.marks.ids.length}` : ''
          const deed = line.because !== null ? '' : trades ? (marked && laid >= line.most ? 'Take back' : line.most > 1 ? 'One on the counter' : 'On the counter') : `${side === 'there' ? 'Take' : 'Put in'}${together || (all > 1 ? ` all ${all}` : '')}`
          return (
            <Tile key={line.id} studio={studio} goods={goods} side={side} id={line.id} name={`${line.name}${all > 1 ? `, ${all} of them` : ''}${trades && line.price !== null ? `, ${coins(line.price, content)}` : ''}${laid > 0 ? `, ${laid} on the counter` : ''}`} deed={deed} because={line.because} out={out} start={start(line === lit[0] && money === 0)} quality={qualityOf(item, content)}
              words={trades ? (marked ? (all > 1 ? `All ${all} back` : 'Take back') : all > 1 ? `All ${all}` : 'On the counter') : undefined} many={line.most > 1 && line.because === null} laid={laid > 0} below={trades ? (line.price === null ? '–' : coins(line.price, content)) : undefined}>
              <ItemIcon art={artOf(item.base, content)} aura={auraOf(item)} sign={signOf(item.base, content)} size="80%" />{(all > 1 || laid > 1) && <em>{laid > 0 && all > 1 ? `${laid}/${all}` : Math.max(all, laid)}</em>}
              <ItemSigns marked={marked || laid > 0} better={side === 'there' && !out && isBetter(state, studio.desk!.selected, line.key, item)} sale={side === 'bag' && goods.isForSale(line.key)} />
            </Tile>
          )
        })}
      </div>
    </section>
  )
}
function Tile({ studio, goods, side, id, name, deed, because = null, out = false, start, quality, words, many = false, laid = false, below, children }: {
  studio: Studio; goods: Counter; side: Side; id: string; name: string; deed: string; because?: string | null; /** Of another kind than the one that is shown. */ out?: boolean; start: boolean; quality?: string; /** What X does, if it is not plain marking. */ words?: string | undefined; many?: boolean; laid?: boolean; below?: string | undefined; children: ReactNode
}) {
  const desk = studio.desk!
  const about = placeName(side, id)
  const marked = goods.isMarked(side, id)
  return (
    <button type="button" role="listitem" className="g-priced" data-about={about} data-deed={deed} data-ui-start={start ? '' : undefined} data-ui-skip={out ? '' : undefined} data-out={out || undefined} data-on={desk.chosen === about || undefined} data-in={marked || laid || undefined}
      data-ui-mark={because === null ? String(marked) : undefined} data-ui-mark-words={words} data-ui-many={many ? '' : undefined} aria-disabled={because !== null || undefined} aria-pressed={marked} title={because ?? undefined} aria-label={name}
      ref={hears({ 'ui-mark': (on?: boolean) => goods.mark(side, id, on), 'ui-many': () => goods.ask(side, id) })} {...(picking as object)}
      onPointerEnter={(e) => { if (e.pointerType !== 'touch' && !studio.pad.active) desk.choose(about) }}
      onClick={(e: MouseEvent<HTMLElement>) => { if (picks(e)) return; if (e.detail > 0) desk.choose(about); goods.press(side, id) }}>
      <Frame kind="slot" as="span" data-quality={quality}>{children}</Frame>
      {below !== undefined && <b>{below}</b>}
    </button>
  )
}
