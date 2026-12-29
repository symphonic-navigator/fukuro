/** @jsxImportSource @fukuro/game */
// The faces of the party at the bottom of the screen. In a fight whoever is selected has a large picture of their own beside them.
import { definePart, type PartyFace } from '@fukuro/game'
import { Bar, CostMark, Face, Glyph, healthColor, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'party',
  doc: 'The faces of the party, always on the screen.',
  show({ data: { people, fight }, orders }) {
    const card = (p: PartyFace) => (
      <button key={p.id} type="button" className="g-hero" data-person={p.id} data-on={p.leads || undefined} data-acting={p.acting || undefined} data-ready={p.ready || undefined} data-aimed={p.aimed || undefined} data-waits={p.waits || undefined} data-plight={p.plight?.kind}
        onClick={() => orders.press(p.id)} onDoubleClick={() => orders.open(p.id)} title={p.plight?.words ?? p.note ?? undefined} aria-pressed={p.leads}
        aria-label={`${p.name}, ${p.dead ? 'dead' : `${p.hp} of ${p.maxHp} hit points`}${p.acting ? ', acting' : p.ready ? ', can act now' : ''}${p.plight ? `. ${p.plight.words}` : ''}${p.wants ? '. Wants to talk to you' : ''}`}>
        <Face id={p.id} framed>
          {p.effects.length > 0 && <span className="g-hero-effects">{p.effects.slice(0, 4).map((e, i) => <Glyph key={i} name={e.glyph as GlyphName} color={e.color} title={e.name} size={17} />)}</span>}
          {p.growth && <span className="g-hero-level"><Glyph name="grow" title={p.growth} size={18} /></span>}
          {p.wants && <span className="g-wants"><Glyph name="speech" title="Wants to talk to you" size={18} /></span>}
          {p.left && <span className="g-hero-left">{p.left.map((it) => <CostMark key={it.cost} cost={it.cost} spent={it.spent} />)}</span>}
        </Face>
        <span className="g-hero-name">{p.name}</span>
        <Bar value={p.health} color={p.health > 0.5 ? undefined : healthColor(p.health)} />
        {p.plight && <span className="g-hero-plight"><b>{p.plight.name}</b><small>{p.plight.left}</small></span>}
      </button>
    )
    // interface/layout.yaml moves whatever has one of these two classes.
    return <div className={fight ? 'g-mates' : 'g-party'} role="group" aria-label="Party">{people.filter((p) => !fight || !p.selected).map(card)}</div>
  },
})
