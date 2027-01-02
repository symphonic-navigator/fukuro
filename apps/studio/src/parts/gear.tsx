/** @jsxImportSource @fukuro/game */
// What a hero wears, and what the bag of the party holds. Pointing at a thing in the bag tries it on.
// With weapon sets, what the hands hold stands below the figure, and stays in the bag as well: the same press puts it into the set and takes it out.
// What is worn already stays on the figure. A click keeps a thing in view, a double click or the button on the card does something with it.
import { definePart, type Thing, type ThingAct } from '@fukuro/game'
import { Choose, Dial, Figure, ItemCard, ItemSigns, ItemTile, Lines, Page, Plank, SetTag, Sieve, useHand, Who, type GlyphName } from '@fukuro/game/ui'

/** The backpack always shows some room. */
const ROOM = 20

export default definePart({
  id: 'gear',
  doc: 'What the hero wears, and the bag of the party.',
  show({ data, orders, selected }) {
    const { places, bag, near, bagWanted, dragged, sifting, numbers, now, about, lies, acts, costs, empty, marked, together, open, asking, purse, sets, setsAsk } = data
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
    const beside = (side: string) => places.filter((it) => it.side === side && !(sets && it.hand))
    const rows = Math.max(beside('left').length, beside('right').length)
    const setPlace = (index: number, { id, name, glyph, thing, both, wanted, lost }: NonNullable<typeof sets>['all'][number]['places'][number]) => {
      const press = (how: Parameters<typeof orders.press>[1]) => orders.pressSet(index, id, how)
      if (!thing) return <ItemTile key={id} of={null} label={name} hint={glyph as GlyphName} place={id} wanting={wanted} {...looks(id)} deed="" chosen={now === id} onPress={press} />
      if (both) return <ItemTile key={id} of={thing} label="Both hands" place={id} wanting={wanted} {...looks(thing.id)} deed="" shade onPress={press} />
      return <ItemTile key={id} {...tile(thing, id)} label={lost ? `${name}, not in reach` : name} wanting={wanted} shade={lost || dragged === thing.id} onPress={press} />
    }
    // Hold A: in the place of another piece, in all sets.
    const many = (it: Thing) => (sets?.everywhere && it.id === now ? { onMany: () => orders.everywhere(it.id), manyWords: sets.everywhere } : {})
    const button = (act: ThingAct, disabled: boolean) => <button key={act.id} type="button" className="btn" disabled={disabled} aria-pressed={act.on ?? undefined} title={act.problem && act.id === 'down' ? act.problem : act.note ?? undefined} onClick={() => orders.act(act.id)}>{act.words}</button>
    const [use, sale] = [acts.find((it) => it.id === 'use'), together?.acts.find((it) => it.id === 'sale')]
    return (
      <Page name="gear">
        <section className="g-doll">
          <Who />
          <div className="g-body" {...(sets ? { 'data-rows': rows, style: { '--rows': rows } as object } : {})}>
            <Figure />
            {beside('left').map((it, i) => <div key={it.id} data-col="1" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
            {beside('right').map((it, i) => <div key={it.id} data-col="3" style={{ gridRow: i + 1 }}>{slot(it)}</div>)}
            {beside('below').length > 0 && <div className="below">{beside('below').map(slot)}</div>}
          </div>
          {sets && (
            <div className="g-sets" data-ui-group="sets" role="group" aria-label="Weapon sets">
              {sets.all.map((set, i) => (
                <div key={set.name} className="g-set" data-held={set.held || undefined}>
                  <button type="button" tabIndex={-1} data-ui-skip aria-pressed={set.held} aria-label={`Set ${set.name}: ${set.words}`} disabled={set.problem !== null} title={set.problem ?? `${set.words}. ${set.note} (${i + 1})`} onClick={() => orders.takeSet(i)}>{set.name}</button>
                  {set.places.map((it) => setPlace(i, it))}
                  <p>{set.numbers ? <><span>{set.numbers.attack}</span><span>{set.numbers.damage}</span></> : <span className="g-soft">Bare hands</span>}</p>
                </div>
              ))}
              {(sets.turn || sets.reset) && <div className="g-set-turn" role="status" data-spent={sets.turn?.spent || undefined}>
                {sets.turn && <p><i />{sets.turn.words}</p>}
                {sets.reset && <button type="button" className="btn" data-ui-skip data-ui-key="back" data-ui-keys="Z" data-ui-words="Reset" title="Back to how it was (Z)" onClick={() => orders.resetSets()}>{sets.reset}</button>}
              </div>}
            </div>
          )}
          <Lines at="gear.facts" about={selected} />
          <dl className="strip-numbers">{numbers.map((it) => <div key={it.id} data-change={it.change ?? undefined}><dt>{it.name}</dt><dd>{it.then}</dd></div>)}</dl>
        </section>
        <section className="g-bag" data-item-place="bag" data-wanting={bagWanted || undefined}>
          <Sieve of={sifting} orders={orders} />
          <div className="g-tiles" data-ui-group="bag">
            {bag.map((it, i) => (
              <ItemTile key={it.id} {...tile(it, 'bag')} wanting={bagWanted} start={about ? it.id === now : i === 0} skip={it.out} {...(it.count > 1 ? { count: it.count } : {})} marked={it.marked} {...(it.ready ? {} : { onMark: (on?: boolean) => orders.mark(it.id, on) })} {...many(it)}><SetTag of={it.ready} /><ItemSigns marked={it.marked} sale={it.forSale} /></ItemTile>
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
            // A finger points at nothing.
            : mouse && matchMedia('(pointer: coarse)').matches ? 'Tap something from the bag to see what it does. Tap it twice to put it on or to drink it. Hold it to mark it.'
            : mouse ? 'Point at something from the bag to try it on. A click keeps it in view. A double click puts it on or drinks it. Or drag it to its place.' : 'Choose something from the bag to try it on.'}</p></>}
        </aside>
        {together && <button type="button" hidden data-ui-key="y" data-ui-words={together.words} onClick={() => orders.openTogether(true)} />}
        {sets && sets.all.length > 1 && <button type="button" hidden data-ui-key="ls" data-ui-keys={`1 to ${sets.all.length}`} data-ui-words="Next set" onClick={() => orders.nextSet()} />}
        {setsAsk && <Choose title={setsAsk.title} note={setsAsk.note} onClose={() => orders.answerSets(null)} rows={setsAsk.rows.map((it) => ({ words: it.words, run: () => orders.answerSets(it.id) }))} />}
        {sale && <button type="button" hidden data-ui-key="rs" data-ui-words={sale.on ? 'Not for sale' : 'For sale'} onClick={() => orders.actTogether('sale')} />}
        {open && together && <Choose title={together.title} onClose={() => orders.openTogether(false)} rows={together.acts.map((it) => ({ words: it.words, problem: it.problem, run: () => orders.actTogether(it.id) }))} />}
        {asking && <Dial name={asking.name} n={asking.n} least={1} most={asking.most} deed="Put down" onTurn={(by) => orders.turn(by)} onDone={(yes) => orders.settle(yes)} />}
      </Page>
    )
  },
})
