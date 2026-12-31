/** @jsxImportSource @fukuro/game */
// What the hero can drink, one line for each sort. The wheel of RT leads here, on the road and in a fight. A press drinks it.
import { definePart, type Thing } from '@fukuro/game'
import { ItemCard, ItemPicture, Page, Plank, Row, useHand, Who } from '@fukuro/game/ui'

export default definePart({
  id: 'potions',
  doc: 'What the hero can drink, and whatever else they can use up on themselves.',
  show({ data: { chapters, now, about, costs }, orders, choose }) {
    const mouse = useHand() === 'mouse'
    const what = chapters.flatMap((it) => it.things).find((it) => it.id === now)
    const row = (it: Thing) => (
      <Row key={it.id} className="g-potion" on={it.id === now} data-about={it.id} data-deed={it.deed} data-later={it.problem ? '' : undefined} data-ui-start={it.id === now ? '' : undefined}
        title={mouse ? `${it.deed}: double click` : undefined} onClick={(e) => { if (e.detail === 0 || !mouse) orders.use(it.id); else choose(it.id) }} onDoubleClick={() => { if (mouse) orders.use(it.id) }}>
        <ItemPicture of={it.picture} size="100%" /><b>{it.name}</b><span aria-label={`${it.count} left`}>×{it.count}</span>
      </Row>
    )
    return (
      <Page name="potions">
        <section className="g-potions" data-ui-group="potions">
          <Who />
          {chapters.length === 0 && <p className="g-none">There is nothing to drink in the bag. Merchants and chests often have potions.</p>}
          {chapters.map(({ title, things }) => <section key={title}><h3>{title}</h3><div>{things.map(row)}</div></section>)}
        </section>
        <aside className="g-about" data-ui-scroll>
          {about && what && (
            <ItemCard of={about}>
              <div className="g-acts" data-ui-skip={!mouse || undefined}><Plank disabled={what.problem !== null} onClick={() => orders.use(what.id)}>{what.deed}</Plank></div>
              {what.problem ? <p className="g-bad">Not possible: {what.problem}.</p> : costs.map((it) => <p key={it} className="g-soft">{it}</p>)}
            </ItemCard>
          )}
        </aside>
      </Page>
    )
  },
})
