/** @jsxImportSource @fukuro/game */
// The bag beside something else: a chest, a fallen enemy, a shop. Both sides have the same kinds and the same order, and between them lies what the light is on.
// Everywhere: A is this one, X this as well, Y all of it together, B one step back.
import { definePart, type Pages, type PartProps, type Sum, type Ware } from '@fukuro/game'
import type { MouseEvent, ReactNode } from '@fukuro/game/react'
import { Cap, Choose, Dial, Face, Frame, hears, ItemCard, ItemIcon, ItemPicture, ItemSigns, Page, picking, picks, Plank, SetTag, Sieve, useHand, Who } from '@fukuro/game/ui'

type Data = Pages['goods']['data']
type Orders = Pages['goods']['orders']
type Side = 'there' | 'bag'
interface Both { data: Data; orders: Orders }
/** The mouse looks at things by going there. */
function usePointing(choose: (id: string) => void) {
  const mouse = useHand() === 'mouse'
  return (id: string) => ({ onPointerEnter: (e: { pointerType: string }) => { if (e.pointerType !== 'touch' && mouse) choose(id) } })
}

function Goods({ data, orders, party, choose }: PartProps<'goods'>) {
  const { name, trades, note, there, bag, money, side, now, about, asking, leaving, counter } = data
  const mouse = useHand() === 'mouse'
  const ware = [...there, ...bag].find((it) => it.id === now)
  const inBag = bag.find((it) => it.id === now)
  return (
    <Page name="goods" data-trades={trades || undefined} data-shown={side}>
      <Sieve of={data.sifting} orders={orders} />
      <div className="g-sides" data-ui-skip role="group" aria-label="Which side">
        {(['there', 'bag'] as const).map((it) => <button key={it} type="button" tabIndex={-1} data-on={side === it || undefined} aria-pressed={side === it} onClick={() => orders.face(it)}>{it === 'there' && <Cap name="lb" />}{it === 'there' ? name : 'Your bag'}{it === 'bag' && <Cap name="rb" />}</button>)}
      </div>
      <Shelf side="there" data={data} orders={orders} choose={choose} />
      <aside className="g-counter">
        {!trades && <Together data={data} orders={orders} />}
        {data.canLookBack && <button type="button" className="btn g-look-back" tabIndex={-1} data-ui-skip data-ui-key="back" data-ui-words="Look back" title="Who has done what, and the best moments again (Z)" onClick={() => orders.lookBack()}><Cap name="back" />Look back at the fight</button>}
        <div className="g-about" data-ui-scroll>
          {about && ware ? (
            <ItemCard of={about}>
              {ware.problem && <p className="g-bad">{ware.problem}</p>}
              {mouse && <div className="g-acts">
                {data.canAsk && <button type="button" className="btn" title="How many? (N)" onClick={() => orders.ask(ware.id)}>How many…</button>}
                {inBag && <button type="button" className="btn" aria-pressed={inBag.forSale} title="The next merchant is shown it with one press" onClick={() => orders.forSale(ware.id)}>{inBag.forSale ? 'Not for sale' : 'For sale'}</button>}
              </div>}
            </ItemCard>
          ) : money && now === money.id ? <><h3>{money.words}</h3><p className="g-soft">It goes into the purse. Money weighs nothing.</p></>
            : <>{note && <p role="status">{note}</p>}<p className="g-soft">{mouse ? 'Point at something' : 'Go to something'} to see what it does, and what it would change.</p></>}
        </div>
        {(party.filter((it) => it.along).length > 1 || !trades) && <Who keep />}
        {counter && <Counter counter={counter} data={data} orders={orders} choose={choose} />}
        {!trades && inBag && <button type="button" hidden data-ui-key="rs" data-ui-words={inBag.forSale ? 'Not for sale' : 'For sale'} onClick={() => orders.forSale(inBag.id)} />}
      </aside>
      <Shelf side="bag" data={data} orders={orders} choose={choose} />
      {asking && (
        <Dial name={asking.name} n={asking.n} least={asking.least} most={asking.most} deed={trades ? 'On the counter' : asking.side === 'there' ? 'Take' : 'Put in'} onTurn={(by) => orders.turn(by)} onDone={(yes) => orders.settle(yes)}>
          {asking.cost && <div className="g-deal"><p><span>{asking.n} × {asking.cost.each}</span><b>{asking.cost.all}</b></p><Purse of={asking.cost.purse} /></div>}
        </Dial>
      )}
      {leaving && (
        <Choose title="Leave without the deal?" note="Things are still on the counter." onClose={() => orders.stay()} rows={[
          ...(counter?.problem ? [] : [{ words: 'Shake on it, then leave', run: () => { orders.together(); orders.leave() } }]), { words: 'Leave. Everybody keeps what is theirs', run: () => orders.leave() }, { words: 'Stay', run: () => orders.stay() },
        ]} />
      )}
    </Page>
  )
}
/** Everything together: the marked things, or all there is. */
function Together({ data: { marked: { side, count }, canTakeAll }, orders }: Both) {
  const words = count > 0 ? `${side === 'there' ? 'Take' : 'Put in'} ${count}` : 'Take all'
  return <Plank data-ui-skip data-ui-key="y" data-ui-words={words} disabled={count === 0 && !canTakeAll} title={count > 0 ? 'What is marked' : 'Everything, as long as it fits'} onClick={() => orders.together()}><Cap name="y" />{words}</Plank>
}
const Purse = ({ of: { now, then, same, short } }: { of: Sum }) => <p data-bad={short || undefined}><span>Purse</span><b>{same ? now : `${now} → ${then}`}</b></p>
/** The counter: what lies on it, what it comes to, and the handshake. */
function Counter({ counter: { get, give, there, bag, pays, purse, empty, problem }, data: { name, canUndo, waiting }, orders, choose }: Both & { counter: NonNullable<Data['counter']>; choose: (id: string) => void }) {
  const pad = useHand() === 'pad'
  const pointing = usePointing(choose)
  const lying = (side: Side, words: string, sum: string, laid: readonly Ware[]) => (
    <section data-ui-group={`counter-${side}`}><p><span>{words}</span><b>{sum}</b></p>
      <div>{laid.map((it) => (
        <button key={it.id} type="button" className="g-priced" data-about={it.id} data-deed="Take back" aria-label={`On the counter: ${it.laid} × ${it.name}`} onClick={() => orders.lay(it.id, it.laid - 1)} onContextMenu={(e) => { e.preventDefault(); orders.lay(it.id, 0) }} {...pointing(it.id)}>
          <Frame kind="slot" as="span" data-quality={it.picture.quality}><ItemPicture of={it.picture} size="80%" />{it.laid > 1 && <em>{it.laid}</em>}<ItemSigns quest={it.quest} /></Frame>
        </button>
      ))}{laid.length === 0 && <span className="g-soft">nothing yet</span>}</div>
    </section>
  )
  return (
    <div className="g-table">
      <div className="g-lying">{lying('there', 'You get', get, there)}{lying('bag', 'You give', give, bag)}</div>
      <div className="g-deal">
        <p className="g-sum"><span>{pays.you ? 'You pay' : `${name} pays you`}</span><b>{pays.words}</b></p>
        <Purse of={purse} />
      </div>
      <Plank data-ui-skip data-ui-key="y" data-ui-words="Shake on it" disabled={empty || problem !== null} onClick={() => orders.together()}><Cap name="y" />{problem ?? 'Shake on it'}</Plank>
      {canUndo && <button type="button" className="btn" data-ui-skip data-ui-key="back" data-ui-words={pad ? 'Undo the deal' : ''} title="Takes the last deal back (Z)" onClick={() => orders.undo()}>{!pad && <kbd className="ui-key">Z</kbd>} Undo the last deal</button>}
      {waiting > 0 && <button type="button" hidden data-ui-key="rs" data-ui-words="Lay out what is for sale" onClick={() => orders.layOut()} />}
    </div>
  )
}

function Shelf({ data, orders, side, choose }: Both & { side: Side; choose: (id: string) => void }) {
  const { name, trades, keeper, waiting, purse, weight, now } = data
  const wares = data[side]
  const money = side === 'there' ? data.money : null
  const lit = wares.filter((it) => !it.out)
  const empty = data.sifting.filters.some((it) => it.id === data.sifting.kind) ? 'Nothing that suits' : wares.length > 0 ? 'Nothing of this kind' : trades && side === 'there' ? 'Nothing for sale right now' : 'Empty'
  const title = side === 'bag' ? 'Your bag' : name
  // The light always begins on the other side, even if nothing is left there: otherwise A would put in what the player already has.
  const start = (first: boolean) => side === 'there' && first
  const tile = { orders, now, choose }
  return (
    <section className="g-shelf" data-side={side} data-ui-group={side} aria-label={title}>
      <header data-ui-skip>
        {side === 'there' && <Cap name="lb" />}{side === 'there' && keeper && <Face id={keeper} />}<h3>{side === 'bag' && waiting > 0 ? 'Bag' : title}</h3>
        {side === 'bag' && <>
          {waiting > 0 && <button type="button" tabIndex={-1} className="g-lay-out" title="Lays everything on the counter that you have marked “for sale”" onClick={() => orders.layOut()}><Cap name="rs" />For sale: {waiting}</button>}
          <span className="g-purse"><ItemIcon art="coins" size="1.4em" /><b>{purse}</b><small data-bad={weight.tooMuch || undefined}>{weight.now}{weight.most !== null && ` / ${weight.most}`} lb</small></span>
          <Cap name="rb" />
        </>}
      </header>
      <div className="g-tiles goods-list" role="list">
        {lit.length === 0 && !money && <button type="button" role="listitem" className="g-priced" data-bare data-about="" data-deed="" data-ui-start={start(true) ? '' : undefined} tabIndex={-1} aria-label={empty}><Frame kind="slot" as="span" /><span>{empty}</span></button>}
        {money && <Tile {...tile} id={money.id} name={`Money, ${money.words}`} deed="Take" marked={money.marked} start={start(true)} below={money.words}><ItemIcon art="coins" size="80%" /><ItemSigns marked={money.marked} /></Tile>}
        {wares.map((it) => (
          <Tile key={it.id} {...tile} id={it.id} name={`${it.name}${it.count > 1 ? `, ${it.count} of them` : ''}${trades && it.price !== null ? `, ${it.price}` : ''}${it.laid > 0 ? `, ${it.laid} on the counter` : ''}${it.isNew ? ', new' : ''}${it.quest ? ', quest item' : ''}${it.fit?.level === 'good' ? ', better' : it.fit?.level === 'unfit' ? ', unsuited' : ''}`} isNew={it.isNew} deed={it.deed} marked={it.marked} because={it.problem} out={it.out} start={start(it === lit[0] && !money)}
            quality={it.picture.quality} words={it.also ?? undefined} many={it.most > 1} laid={it.laid > 0} below={trades ? it.price ?? '–' : undefined}>
            <ItemPicture of={it.picture} size="80%" />{(it.count > 1 || it.laid > 1) && <em>{it.laid > 0 && it.count > 1 ? `${it.laid}/${it.count}` : Math.max(it.count, it.laid)}</em>}
            <SetTag of={it.ready} /><ItemSigns marked={it.marked || it.laid > 0} fit={it.fit} sale={it.forSale} quest={it.quest} />
          </Tile>
        ))}
      </div>
    </section>
  )
}
function Tile({ orders, now, choose, id, name, deed, marked, because = null, out = false, start, quality, words, many = false, laid = false, isNew = false, below, children }: {
  orders: Orders; now: string | null; choose: (id: string) => void; id: string; name: string; deed: string; marked: boolean; because?: string | null; out?: boolean; start: boolean; quality?: string; words?: string | undefined; many?: boolean; laid?: boolean; isNew?: boolean; below?: string | undefined; children: ReactNode
}) {
  const pointing = usePointing(choose)
  return (
    <button type="button" role="listitem" className="g-priced" data-about={id} data-deed={deed} data-ui-start={start ? '' : undefined} data-ui-skip={out ? '' : undefined} data-out={out || undefined} data-on={now === id || undefined} data-in={marked || laid || undefined}
      data-ui-mark={because === null ? String(marked) : undefined} data-ui-mark-words={words} data-ui-many={many ? '' : undefined} aria-disabled={because !== null || undefined} aria-pressed={marked} title={because ?? undefined} aria-label={name}
      ref={hears({ 'ui-mark': (on?: boolean) => orders.mark(id, on), 'ui-many': () => orders.ask(id) })} {...(picking as object)} {...pointing(id)}
      onClick={(e: MouseEvent<HTMLElement>) => { if (picks(e)) return; if (e.detail > 0) choose(id); orders.press(id) }}>
      <Frame kind="slot" as="span" data-quality={quality} data-new={isNew || undefined}>{children}</Frame>
      {below !== undefined && <b>{below}</b>}
    </button>
  )
}
export default definePart({ id: 'goods', doc: 'The bag beside a chest, somebody who has fallen, or a merchant.', show: Goods })
