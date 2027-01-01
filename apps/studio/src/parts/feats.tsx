/** @jsxImportSource @fukuro/game */
// What the hero has learned: feats, and what class, species and background bring. Whatever the light is on is told in full on the right.
import { definePart, type Learned } from '@fukuro/game'
import { Glyph, Page, Row, Told, useHand, Who, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'feats',
  doc: 'What the hero has learned: feats, and what class, species and background bring.',
  show({ data: { chapters, about }, choose }) {
    const mouse = useHand() === 'mouse'
    const row = (it: Learned) => (
      <Row key={it.id} className="g-feat" on={it.id === about?.id} data-about={it.id} data-deed="" data-ui-start={it.id === about?.id ? '' : undefined}
        onPointerEnter={(e) => { if (e.pointerType !== 'touch' && mouse) choose(it.id) }} onClick={() => choose(it.id)}>
        <Glyph name={it.glyph as GlyphName} size={26} /><span className="words"><b>{it.name}</b>{it.from && <small>{it.from}</small>}</span>
      </Row>
    )
    return (
      <Page name="feats">
        <section className="g-feats" data-ui-group="feats">
          <Who />
          {chapters.length === 0 && <p className="g-none">Nothing has been learned yet.</p>}
          {chapters.map(({ title, feats }) => <section key={title}><h3>{title}</h3><div>{feats.map(row)}</div></section>)}
        </section>
        <aside className="g-about" data-ui-scroll aria-live="polite">{about && <><h3>{about.name}</h3>{about.from && <p className="g-soft">{about.from}</p>}<p><Told>{about.text}</Told>{about.comesTo && <> <b className="g-comes-to">({about.comesTo})</b></>}</p></>}</aside>
      </Page>
    )
  },
})
