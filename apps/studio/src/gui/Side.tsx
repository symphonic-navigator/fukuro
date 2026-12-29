// The panel at the side: the log, and in a fight the numbers of whoever is looked at.
import { currentActor, look, reactionSetting, reactionsOf, type ReactionMode } from '@fukuro/rules'
import { Glyph, Plank } from '@fukuro/ui'
import { MODES } from '../game/reacting.ts'
import { content, type Studio } from '../studio.ts'
import { describeItem } from '../ui/items.ts'
import { Numbers } from '../ui/Numbers.tsx'
import { Pick } from '../ui/parts.tsx'
import { plightFor } from '../ui/people.tsx'
import { Piece } from './Pieces.tsx'

export function Side({ studio }: { studio: Studio }) {
  const { side, inspected } = studio
  const { shown } = studio.session!.snapshot
  const { encounter } = shown
  // On the road nobody is looked at from the side: the book has a page for that.
  const numbers = side === 'numbers' && encounter !== null
  if (side === null || (side === 'numbers' && !numbers)) return null
  return (
    <aside className="g-side panel" data-ui-beside aria-label={numbers ? 'Creature' : 'Combat log'}>
      <div className="g-tabs" role="tablist">
        <button type="button" role="tab" data-on={!numbers || undefined} aria-selected={!numbers} onClick={() => studio.showSide('log')}>Combat log</button>
        {encounter && <button type="button" role="tab" data-on={numbers || undefined} aria-selected={numbers} onClick={() => studio.showSide('numbers')}>Creature</button>}
        <button type="button" className="narrow" aria-label="Close" onClick={() => studio.showSide(null)}>×</button>
      </div>
      {numbers ? <Someone studio={studio} id={(inspected && shown.creatures[inspected] ? inspected : null) ?? currentActor(encounter)} /> : <Piece studio={studio} name="log" />}
    </aside>
  )
}
/** The numbers of anybody in the fight. */
function Someone({ studio, id }: { studio: Studio; id: string | null }) {
  const session = studio.session!
  const { shown } = session.snapshot
  if (!id || !shown.creatures[id]) return null
  const creature = shown.creatures[id]
  const items = Object.values(shown.items).filter((i) => i.where.at === 'worn' && i.where.creature === id)
  const plight = plightFor(studio, shown, id)
  return (
    <div className="g-someone">
      <h3>{creature.name}</h3>
      {/* In a finished game the party knows what it has found out, and nothing else. */}
      {studio.leave && studio.desk!.bestiary.isFoe(id) ? <Plank onClick={() => studio.lookClosely(id)}>Look closely</Plank> : <>
      <p className="g-soft">{content.slots.flatMap(({ id: slot }) => items.filter((i) => i.where.at === 'worn' && `slot.${i.where.slot}` === slot)).map((i) => describeItem({ item: i.base, ...(i.name ? { name: i.name } : {}), enhancement: i.enhancement, masterwork: i.masterwork, properties: i.properties })).join(', ')}</p>
      {plight && <p className="g-plight" title={plight.text}><Glyph name={plight.glyph} color={plight.color} size="1.3em" /><span>{plight.words}</span></p>}
      <Numbers state={shown} id={id} />
      <div className="flex gap-1" role="group" aria-label="Played by">{(['player', 'ai'] as const).map((c) => <button key={c} type="button" className="btn flex-1" aria-pressed={creature.controller === c} disabled={Boolean(plight?.kind)} title={plight?.kind ? 'Not as long as something has got hold of them' : undefined} onClick={() => session.setController(id, c)}>{c === 'ai' ? 'Computer plays' : 'I play'}</button>)}</div>
      <h4>Reactions</h4>
      {look(shown, content, (w) => reactionsOf(w, id)).map((r) => <label key={r.id} className="grid gap-1" title={r.text}><span>{r.name}</span><Pick label={r.name} value={reactionSetting(shown, content, id, r.id).mode} onPick={(mode) => session.setReaction(id, r.id, { mode: mode as ReactionMode })} options={MODES.map((it) => ({ value: it.id, label: it.name }))} /></label>)}
      </>}
    </div>
  )
}
