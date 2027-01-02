/** @jsxImportSource @fukuro/game */
// The action bar of whoever is selected. In a fight their name, their health and what is left of their turn stand above it.
import { definePart } from '@fukuro/game'
import { useState } from '@fukuro/game/react'
import { Belt, Cap, Glyph, ItemPicture, useHand, useRoom, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'bar',
  doc: 'The action bar, always on the screen.',
  show({ data: { hero, fight, aiming, asks, actions, turn, plight, computer, sets, attacks }, orders, chosen }) {
    const hand = useHand()
    // On a phone only the set in the hands has room. A press shows the others.
    const palm = useRoom('palm')
    const [choosing, choose] = useState(false)
    const arming = aiming && (
      <p className="g-arming"><b>{aiming.words}</b>{aiming.note && <span className="g-soft">{aiming.note}</span>}
        {aiming.ready && <button type="button" className={`btn${hand === 'pad' && aiming.press === 'y' ? '' : ' btn-main'}`} onClick={() => orders.confirm()}>{hand === 'pad' && <Cap name={aiming.press ?? 'a'} />} {aiming.finish ?? 'Do it'}</button>}<button type="button" className="btn" onClick={() => orders.cancel()}>Never mind</button></p>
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
            {attacks && <p key={attacks.left} className="g-attacks-left" role="status" data-asks={attacks.asks || undefined} data-idle={!attacks.reach || undefined}>
              <b>{attacks.left === 1 ? '1 more attack' : `${attacks.left} more attacks`}</b>
              <small>{attacks.asks ? 'End the turn again to give it up' : attacks.reach ? 'Choose whom it is for' : 'Nobody in reach from here'}</small></p>}
            {asks && <p key={asks.why} className="g-asks" role="alert" data-danger={asks.danger || undefined}>
              <b>{asks.danger ? `Danger: ${asks.why}` : asks.why}</b>
              <small>{hand === 'pad' ? <><Cap name={asks.press} /> again</> : asks.again} {asks.deed}</small></p>}
            {arming}
          </div>
        )}
        <div className="g-belt-line" data-sets={sets ? '' : undefined}>
          <Belt />
          <button type="button" tabIndex={-1} data-ui-skip className="g-change" title="Change the bar" aria-label="Change the bar" onClick={() => orders.change()}>{hand === 'pad' && chosen !== null ? <Cap name="y" /> : <Glyph name="scroll" size={26} />}</button>
          {sets && <div className="g-bar-sets" data-open={choosing || undefined} role="group" aria-label="Weapon sets">{hand === 'pad' && <small className="g-sets-key" aria-hidden>Hold <Cap name="b" /></small>}{sets.map((it, i) => (
            <button key={it.name} type="button" tabIndex={-1} data-ui-calm data-held={it.held || undefined} aria-pressed={it.held} disabled={it.problem !== null && !(palm && it.held)} title={`${it.words}. ${it.problem ?? it.note}`} aria-label={`Set ${it.name}: ${it.words}`} onClick={() => { choose(palm && it.held && !choosing); if (!palm || !it.held) orders.takeSet(i) }}>
              <b>{it.name}</b>{it.pictures.map((picture, n) => <ItemPicture key={n} of={picture} size="1.7em" />)}
            </button>
          ))}</div>}
        </div>
      </div>
    )
  },
})
