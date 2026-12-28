/** @jsxImportSource @fukuro/game */
// What a hero wears, and what the bag of the party holds. Pointing at a thing in the bag tries it on.
// What is worn already stays on the figure. A click keeps a thing in view, a double click or the button on the card does something with it.
import { definePart, type Thing, type ThingAct } from '@fukuro/game'
import { Choose, Dial, Figure, ItemCard, ItemSigns, ItemTile, Lines, Page, Plank, Sieve, useHand, Who, type GlyphName } from '@fukuro/game/ui'

/** The backpack always shows some room. */
const ROOM = 20

export default definePart({
  id: 'gear',
  doc: 'What the hero wears, and the bag of the party.',
  show({ data, orders, selected }) {
    const { places, bag, near, bagWanted, dragged, sifting, numbers, now, about, lies, acts, costs, empty, marked, together, open, asking, purse } = data
    const mouse = useHand() === 'mouse'
    const looks = (id: string) => ({ about: id, onLook: (on: boolean) => orders.point(id, on) })
    const tile = (it: Thing, place: string) => ({
      of: it, place, ...looks(it.id), deed: it.deed, chosen: it.id === now, problem: it.problem, shade: dragged === it.id || (empty !== null && place === 'bag' && !empty.takes.includes(it.id)),
      onPress: (how: Parameters<typeof orders.press>[1]) => orders.press(it.id, how), onTake: (event: Parameters<typeof orders.drag>[2]) => orders.drag(it.id, place, event),
    })
    const slot = ({ id, name, glyph, thing, both, wanted }: (typeof places)[number]) => {
      const place = `worn:${id}`
      if (thing && both) return <ItemTile key={id} of={thing} label="Both hands" place={place} wanting={wanted} {...looks(thing.id)} deed={thing.deed} shade onPress={(how) => orders.press(thing.id, how)} />
      if (thing) return <ItemTile key={thing.id} {...tile(thing, place)} label={name} wanting={wanted} />
      return <ItemTile key={id} of={null} label={name} hint={glyph as GlyphName} place={place} wanting={wanted} {...looks(`slot:${id}`)} deed="" chosen={now === `slot:${id}`} onPress={(how) => orders.press(`slot:${id}`, how)} />
    }
    const beside = (side: string) => places.filter((it) => it.side === side)
    const button = (act: ThingAct, disabled: boolean) => <button key={act.id} type="button" className="btn" disabled={disabled} aria-pressed={act.on ?? undefined} title={act.problem && act.id === 'down' ? act.problem : act.note ?? undefined} onClick={() => orders.act(act.id)}>{act.words}</button>
    const [use, sale] = [acts.find((it) => it.id === 'use'), together?.acts.find((it) => it.id === 'sale')]
    return (
      <Page name="gear">
        <section className="g-doll">
          <Who />
          <div className="g-body">
            <Figure />
            {beside('left').map((it, i) => <div key={it.id} data-col="1" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
            {beside('right').map((it, i) => <div key={it.id} data-col="3" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
            {beside('below').length > 0 && <div className="below">{beside('below').map(slot)}</div>}
          </div>
          <Lines at="gear.facts" about={selected} />
          <dl className="strip-numbers">{numbers.map((it) => <div key={it.id} data-change={it.change ?? undefined}><dt>{it.name}</dt><dd>{it.then}</dd></div>)}</dl>
        </section>
        <section className="g-bag" data-item-place="bag" data-wanting={bagWanted || undefined}>
          <Sieve of={sifting} orders={orders} />
          <div className="g-tiles" data-ui-group="bag">
            {bag.map((it, i) => (
              <ItemTile key={it.id} {...tile(it, 'bag')} wanting={bagWanted} start={about ? it.id === now : i === 0} skip={it.out} {...(it.count > 1 ? { count: it.count } : {})} marked={it.marked} onMark={(on) => orders.mark(it.id, on)}><ItemSigns marked={it.marked} sale={it.forSale} /></ItemTile>
            ))}
            {Array.from({ length: Math.max(0, ROOM - bag.length) }, (_, i) => <ItemTile key={i} of={null} />)}
          </div>
          {near.length > 0 && <><h3>On the ground, close by</h3><div className="g-tiles">{near.map((it) => <ItemTile key={it.id} {...tile(it, 'ground')} />)}</div></>}
          {marked > 0
            ? <p className="g-picked" data-ui-skip><b>{marked} marked</b><button type="button" className="btn" onClick={() => orders.openTogether(true)}>{marked > 1 ? `With these ${marked}…` : 'More…'}</button><button type="button" className="btn" onClick={() => orders.unmark()}>Drop the marks</button></p>
            : purse && <p className="g-sums"><span>In the purse <b>{purse.money}</b></span><span>The bag <b>{purse.weight}</b>{purse.most !== null && ` of ${purse.most}`} lb</span></p>}
        </section>
        <aside className="g-about">
          {about ? (
            <ItemCard of={about}>
              <p className="g-soft">{lies}</p>
              <div className="g-acts" data-ui-skip={!mouse || undefined}>
                {use && <Plank disabled={use.problem !== null} onClick={() => orders.act('use')}>{use.words}</Plank>}
                {acts.filter((it) => it.id !== 'use').map((it) => button(it, it.problem !== null))}
              </div>
              {use && (use.problem ? <p className="g-bad">Not possible: {use.problem}.</p> : costs && <p className="g-soft">{costs}</p>)}
            </ItemCard>
          ) : <><h3>{empty ? empty.name : 'Gear'}</h3><p>{empty ? (empty.fits.length > 0 ? `Nothing there. In the bag: ${empty.fits.join(', ')}.` : 'Nothing there, and nothing in the bag that fits.')
            : mouse ? 'Point at something from the bag to try it on. A click keeps it in view. A double click puts it on, or drag it to its place.' : 'Choose something from the bag to try it on.'}</p></>}
        </aside>
        {together && <button type="button" hidden data-ui-key="y" data-ui-words={together.words} onClick={() => orders.openTogether(true)} />}
        {sale && <button type="button" hidden data-ui-key="rs" data-ui-words={sale.on ? 'Not for sale' : 'For sale'} onClick={() => orders.actTogether('sale')} />}
        {open && together && <Choose title={together.title} onClose={() => orders.openTogether(false)} rows={together.acts.map((it) => ({ words: it.words, problem: it.problem, run: () => orders.actTogether(it.id) }))} />}
        {asking && <Dial name={asking.name} n={asking.n} least={1} most={asking.most} deed="Put down" onTurn={(by) => orders.turn(by)} onDone={(yes) => orders.settle(yes)} />}
      </Page>
    )
  },
})
