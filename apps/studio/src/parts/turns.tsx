/** @jsxImportSource @fukuro/game */
// Whoever comes next stands at the top. Those who can act in any order they like are joined.
import { definePart, type TurnFace } from '@fukuro/game'
import { Bar, Face, Glyph, healthColor, type GlyphName } from '@fukuro/game/ui'

export default definePart({
  id: 'turns',
  doc: 'The order of turns in a fight.',
  show({ data: { round, surprise, why, blocks }, orders }) {
    const face = (p: TurnFace) => (
      <button key={p.id} type="button" data-plight={p.plight ? '' : undefined} data-theirs={!p.mine || undefined} aria-current={p.current} data-target={p.aimed || undefined} data-out={!p.up || undefined} data-unaware={p.unaware || undefined} data-ended={p.ended || undefined}
        title={`${p.name}, ${p.dead ? 'dead' : `${p.hp} of ${p.maxHp} hit points`}${p.unaware ? '. Has not noticed the fight yet' : p.ended ? '. Has ended the turn, and can still go on with it' : ''}${p.plight ? `. ${p.plight.words}` : ''}`} aria-label={p.plight ? `${p.name}. ${p.plight.words}` : p.name}
        data-holds="" onPointerEnter={(e) => { if (e.pointerType !== 'touch') orders.point(p.id) }} onPointerLeave={() => orders.point(null)} onContextMenu={(e) => { e.preventDefault(); orders.look(p.id) }} onClick={() => orders.press(p.id)}>
        <Face id={p.id} />
        {p.plight && <span className="g-order-plight"><Glyph name={p.plight.glyph as GlyphName} color={p.plight.color} size="100%" /></span>}
        {p.initiative !== null && <b className="g-order-roll">{p.initiative}</b>}
        <Bar value={p.health} color={p.health > 0.5 ? p.color : healthColor(p.health)} />
      </button>
    )
    const order = (
      <ol className="g-order" aria-label="Order of turns">
        {surprise ? <li className="round g-surprise" data-against={blocks.flat().some((p) => p.mine && p.unaware) || undefined} role="status"><b>Surprise round</b><small>{blocks.flat().some((p) => p.mine && p.unaware) ? 'They act before you' : 'One action each, then they wake up'}</small></li>
          : <li className="round">{`Round ${round}`}</li>}
        {blocks.map((them) => <li key={them.map((p) => p.id).join()} data-many={them.length > 1 || undefined} title={them.length > 1 ? 'They act together: switch between them whenever you like' : undefined}>{them.map(face)}</li>)}
      </ol>
    )
    return why ? <>{order}<p className="g-order-why" role="note"><b>{why.title}</b> {why.line}</p></> : order
  },
})
