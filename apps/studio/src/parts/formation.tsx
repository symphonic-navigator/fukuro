/** @jsxImportSource @fukuro/game */
// How the others follow whoever goes first, and who stands where. Everybody here is a door to their own pages.
import { definePart, type Pages } from '@fukuro/game'
import type { CSSProperties } from '@fukuro/game/react'
import { Face, Glyph, Heading, Page, Row } from '@fukuro/game/ui'

type Data = Pages['formation']['data']
/** So wide is the field at least, in squares, so that a small party does not stand there like giants. */
const LEAST = 6.4
/** The field is drawn a little wider than they really walk, so that no name lies on a face. */
const APART = 1.45
/** Room for a face and a name around whoever stands farthest out. */
const EDGE = 1.5

function Field({ people, show }: { people: Data['people']; show: (who: string) => void }) {
  const deep = Math.max(0, ...people.map((it) => it.back)) * APART
  const wide = Math.max(0, ...people.map((it) => Math.abs(it.side))) * 2 * APART
  const size = Math.max(LEAST, deep + 2 * EDGE, wide + 2 * EDGE)
  const at = (it: Data['people'][number]) => ({ '--x': 0.5 + (it.side * APART) / size, '--y': 0.5 + (it.back * APART - deep / 2) / size }) as CSSProperties
  return (
    <div className="g-field" data-ui-group="field" style={{ '--squares': size } as CSSProperties}>
      <span className="ahead">Ahead</span>
      {people.map((it) => (
        <button type="button" key={it.id} className="g-stands" data-who={it.id} data-leads={it.leads || undefined} data-alone={it.alone || undefined} data-ui-start={it.leads ? '' : undefined} data-deed="To this hero" style={at(it)} title={`${it.name}: everything about them`} onClick={() => show(it.id)}>
          <span className="face"><Face id={it.id} /></span><b>{it.name}</b>{it.alone && <small><Glyph name="pin" size="1.1em" />Alone</small>}
        </button>
      ))}
    </div>
  )
}
export default definePart({
  id: 'formation',
  doc: 'How the party walks: the shape, and who stands where. A press on somebody opens their page.',
  show: ({ data: { shapes, people }, orders }) => (
    <Page name="formation">
      <section className="g-shapes" aria-label="Shapes">
        <Heading>Walk as</Heading>
        {shapes.map((it) => <Row key={it.id} on={it.on} aria-pressed={it.on} data-shape={it.id} data-deed={it.on ? '' : 'Walk like this'} onClick={() => orders.walkAs(it.id)}><span>{it.name}</span>{it.on && <Glyph name="done" size={20} />}</Row>)}
        <p className="g-soft">{people.length > 1 ? 'Whoever you walk with goes first. The others take their places behind.' : 'Nobody else is here. The shape waits until somebody comes along.'}</p>
      </section>
      <section className="g-field-around" aria-label="Who stands where"><Field people={people} show={orders.show} /></section>
    </Page>
  ),
})
