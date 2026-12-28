// The action bar of whoever is selected, at the bottom of the screen: in a fight and on the road. Beside it the way into the book, to change it.
import type { BarPlace } from '@fukuro/crpg'
import { Cap, Glyph } from '@fukuro/ui'
import { useState, type ReactNode } from 'react'
import type { Studio } from '../studio.ts'
import { AbilityFacts } from '../ui/ability.tsx'
import { CoatedDie } from '../ui/Dice.tsx'
import { Belt } from './Slots.tsx'

/** `mine`: they can act now. */
export function Belts({ studio, id, mine, children }: { studio: Studio; id: string; mine: boolean; children?: ReactNode }) {
  const desk = studio.desk!
  const [pointed, setPointed] = useState<BarPlace | null>(null)
  const { active, type, keys } = studio.pad
  const at = active ? desk.light : pointed
  const about = at && desk.page === null ? desk.abilityAt(at) : null
  const cell = at && about ? desk.cells(id)[at.slot] : null
  const group = cell?.group && at!.i === undefined && desk.opened === null ? cell.all.length : 0
  // Whom one had in mind before: how this would do against them.
  const commander = studio.commander!
  const against = about && mine && !desk.onTheRoad ? commander.eyed : null
  const would = against && commander.tryOut(about!)
  return (
    <>
      <div className="g-belts" data-pad="bar">
        {children}
        <div className="g-belt-line">
          <Belt studio={studio} id={id} mine={mine} onLook={setPointed} />
          <button type="button" tabIndex={-1} data-ui-skip className="g-change" title="Change the bar" aria-label="Change the bar" onClick={() => desk.change()}>{active && !keys && desk.light ? <Cap name="y" type={type} /> : <Glyph name="scroll" size={26} />}</button>
        </div>
      </div>
      {about && at && (
        <div className="g-slot-facts" data-left={at.slot > 5 || undefined} data-would={would !== null && would !== undefined || undefined}><AbilityFacts ability={about} state={studio.session!.snapshot.state} id={id}>{group > 0 && <p className="g-soft">In a group of {group}.</p>}</AbilityFacts>
          {would && <div className="g-dry-run"><p><span className="g-soft">Against</span> <b>{studio.session!.snapshot.shown.creatures[against!]?.name}</b></p>
            {would.problem && <p className="g-bad">{would.problem.charAt(0).toUpperCase() + would.problem.slice(1)}</p>}
            {would.chance !== undefined && (would.coats ? <CoatedDie coats={would.coats} chance={would.chance} /> : <p><b>{would.chance}%</b></p>)}
            {would.lines.map((line, i) => <p key={i} className="g-soft">{line}</p>)}
            {would.warning && <p className="g-bad">{would.warning}</p>}
          </div>}
        </div>
      )}
    </>
  )
}
