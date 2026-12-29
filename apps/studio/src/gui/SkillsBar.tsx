// Below the page of skills: the action bar itself, what the buttons do, and what is in the hand.
import type { Studio } from '../studio.ts'
import { Foot } from './parts.tsx'
import { Belt, Hand } from './Slots.tsx'

export function SkillsBar({ studio, id }: { studio: Studio; id: string }) {
  const desk = studio.desk!
  return (
    <>
      <div className="g-book-bar">{desk.complaint && <p className="g-book-said" role="status">{desk.complaint}</p>}<Belt studio={studio} id={id} mine={false} book /></div>
      <Foot studio={studio} silent />
      <Hand studio={studio} />
    </>
  )
}
