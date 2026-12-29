/** @jsxImportSource @fukuro/game */
// Which kinds of ground the party has met, what they do, and what becomes of them. Every word comes from the definitions.
import { definePart, type GroundEntry } from '@fukuro/game'
import { useRef, type CSSProperties } from '@fukuro/game/react'
import { Frame, Glyph, lightUp, Page, Row, useHand, type GlyphName, Told } from '@fukuro/game/ui'

/** A drop of it: its color, and a ring if there is a sign over it. */
const Swatch = ({ of: { glyph, color, sign } }: { of: GroundEntry }) => (
  <span className="g-ground-swatch" style={{ '--ground': color ?? undefined, '--sign': sign ?? undefined } as CSSProperties} data-sign={sign !== null || undefined}><Glyph name={glyph as GlyphName} size="60%" /></span>
)
export default definePart({
  id: 'grounds',
  doc: 'Which kinds of ground the party has met, what they do, and what becomes of them.',
  show({ data: { grounds, now }, choose }) {
    const mouse = useHand() === 'mouse'
    const list = useRef<HTMLDivElement>(null)
    const read = grounds.find((it) => it.id === now)
    const to = [...new Set(read?.changes.flatMap((it) => it.to ?? []))]
    /** Follows a change to the other ground. The light goes along. */
    const go = (id: string) => { choose(id); const tile = list.current?.querySelector<HTMLElement>(`[data-about="${id}"]`); tile?.scrollIntoView({ block: 'nearest' }); lightUp(tile ?? null, !mouse) }
    const link = (id: string, words: string) => <Row key={words} className="g-ground-link" data-deed="Read" onClick={() => go(id)}>{words}</Row>
    return (
      <Page name="grounds">
        <section className="g-ground-list" ref={list} data-ui-group="grounds" aria-label="Grounds you have met">
          {grounds.map((it) => (
            <button type="button" key={it.id} className="g-ground-tile" data-about={it.id} data-on={it.id === now || undefined} data-ui-start={it.id === now ? '' : undefined} aria-label={it.name} onClick={() => choose(it.id)}>
              <Frame kind="slot" as="span"><Swatch of={it} /></Frame><b>{it.name}</b>
            </button>
          ))}
          {grounds.length === 0 && <p className="g-none">Water, fire, ice: whatever kinds of ground you come across will stand here.</p>}
        </section>
        {read && (
          <aside className="g-about g-ground" data-ui-scroll aria-label={read.name}>
            <header><Swatch of={read} /><h3>{read.name}</h3></header>
            {read.text && <p><Told>{read.text}</Told></p>}
            <dl>{read.facts.map((it) => <div key={it.name}><dt>{it.name}</dt><dd>{it.words}</dd></div>)}</dl>
            {read.changes.length > 0 && <section><h4>What touches it</h4><dl>{read.changes.map((it) => <div key={it.by}><dt>{it.by}</dt><dd>{it.words}</dd></div>)}</dl></section>}
            {to.length > 0 && <nav aria-label="Read on">{to.map((id) => link(id, `Read about ${grounds.find((it) => it.id === id)!.name}`))}</nav>}
            {read.from.length > 0 && <nav aria-label="Comes from"><h4>Comes from</h4>{read.from.map((it) => link(it.id, `${it.name}, touched by ${it.by.toLowerCase()}`))}</nav>}
          </aside>
        )}
      </Page>
    )
  },
})
