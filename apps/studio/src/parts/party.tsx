/** @jsxImportSource @fukuro/game */
// The faces of the party at the bottom of the screen. In a fight whoever is selected has a large picture of their own beside them.
import { definePart, type PartyFace } from '@fukuro/game'
import { Bar, CostMark, Effects, Face, Glyph, healthColor } from '@fukuro/game/ui'

export default definePart({
  id: 'party',
  doc: 'The faces of the party, always on the screen.',
  show({ data: { people, fight }, orders }) {
    const card = (p: PartyFace) => (
      <button key={p.id} type="button" className="g-hero" data-person={p.id} data-on={p.leads || undefined} data-selected={p.selected || undefined} data-acting={p.acting || undefined} data-ready={p.ready || undefined} data-ended={p.ended || undefined} data-aimed={p.aimed || undefined} data-waits={p.waits || undefined} data-alone={p.alone || undefined} data-goes-with={p.goesWith?.id} data-plight={p.plight?.kind} data-risen={p.risen || undefined}
        onClick={(e) => (e.ctrlKey || e.metaKey ? orders.part(p.id) : orders.press(p.id))} onDoubleClick={() => orders.open(p.id)} data-holds="" onContextMenu={(e) => { e.preventDefault(); orders.open(p.id) }} title={p.plight?.words ?? p.note ?? (p.goesWith ? `Goes with ${p.goesWith.name}` : undefined)} aria-pressed={p.selected}
        aria-label={`${p.name}, ${p.goesWith ? `with ${p.goesWith.name}, ` : ''}${p.dead ? 'dead' : `${p.hp} of ${p.maxHp} hit points`}${p.leads ? ', goes first' : ''}${p.acting ? ', acting' : p.ended ? ', has ended the turn, can still go on' : p.ready ? ', can act now' : ''}${p.plight ? `. ${p.plight.words}` : ''}${p.rises ? '. A level is ready' : ''}${p.wants ? '. Wants to talk to you' : ''}${p.alone ? '. On their own' : ''}`}>
        <Effects of={p.effects} />
        <Face id={p.id} framed>
          {p.growth && <span className="g-hero-level" data-rises={p.rises || undefined}><Glyph name="grow" title={p.growth} size={18} /></span>}
          {p.wants && <span className="g-wants"><Glyph name="speech" title="Wants to talk to you" size={18} /></span>}
          {p.alone && <span className="g-alone"><Glyph name="pin" title="On their own. Ctrl and a click: back to the others" size={18} /></span>}
          {p.ended && <span className="g-ended"><Glyph name="done" title="Has ended the turn, and can still go on with it" size={18} /></span>}
          {p.left && <span className="g-hero-left">{p.left.map((it) => <CostMark key={it.cost} cost={it.cost} spent={it.spent} />)}</span>}
        </Face>
        <span className="g-hero-name">{p.name}</span>
        <Bar value={p.health} color={healthColor(p.health)} />
        {!p.dead && <span className="g-hero-hp"><b>{p.hp}</b> / {p.maxHp}</span>}
        {p.plight && <span className="g-hero-plight"><b>{p.plight.name}</b><small>{p.plight.left}</small></span>}
      </button>
    )
    // interface/layout.yaml moves whatever has one of these two classes.
    return <div className={fight ? 'g-mates' : 'g-party'} role="group" aria-label="Party">{people.filter((p) => !fight || !p.selected).map(card)}</div>
  },
})
