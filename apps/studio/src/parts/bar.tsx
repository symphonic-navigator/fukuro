/** @jsxImportSource @fukuro/game */
// The action bar of whoever is selected. In a fight their name, their health and what is left of their turn stand above it.
import { definePart } from '@fukuro/game'
import { Belt, Cap, Glyph, useHand, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'bar',
  doc: 'The action bar, always on the screen.',
  show({ data: { hero, fight, aiming, actions, turn, plight, computer }, orders, chosen }) {
    const hand = useHand()
    const arming = aiming && (
      <p className="g-arming"><b>{aiming.words}</b>
        {aiming.ready && <button type="button" className="btn btn-main" onClick={() => orders.confirm()}>Do it</button>}<button type="button" className="btn" onClick={() => orders.cancel()}>Never mind</button></p>
    )
    return (
      <div className="g-belts" data-pad="bar">
        {!fight ? arming : (
          <div className="g-acting-line">
            <p><b className="g-name">{hero.name}</b><span className="g-hp">{hero.dead ? 'dead' : hero.hp}{!hero.dead && <small> / {hero.maxHp}</small>}</span></p>
            {actions
              ? <p className="g-actions">{actions.map(({ cost, name, spent }) => <span key={cost} data-spent={spent || undefined} title={`${name} action${spent ? ', used' : ''}`}><i />{name}</span>)}</p>
              : <p className="g-soft">{turn}</p>}
            {plight && <p className="g-plight" role="status" title={plight.text}><Glyph name={plight.glyph as GlyphName} color={plight.color} size="1.3em" /><span>{plight.words}{computer && ' The computer plays them.'}</span></p>}
            {arming}
          </div>
        )}
        <div className="g-belt-line">
          <Belt />
          <button type="button" tabIndex={-1} data-ui-skip className="g-change" title="Change the bar" aria-label="Change the bar" onClick={() => orders.change()}>{hand === 'pad' && chosen !== null ? <Cap name="y" /> : <Glyph name="scroll" size={26} />}</button>
        </div>
      </div>
    )
  },
})
