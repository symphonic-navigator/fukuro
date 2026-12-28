// Who a page of the book is about.
import { Cap } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf } from './parts.tsx'

export function Who({ studio, keep = false }: { studio: Studio; /** What one looks at stays in view: it is compared for somebody else. */ keep?: boolean }) {
  const desk = studio.desk!
  const { shown } = studio.session!.snapshot
  const { type } = studio.pad
  return (
    <div className="g-who" data-ui-skip role="group" aria-label="Heroes">
      <Cap name="lt" type={type} />
      {desk.party.map((id) => {
        const person = personOf(shown, id)
        const on = id === desk.selected
        return <button type="button" tabIndex={-1} key={id} data-on={on || undefined} aria-pressed={on} title={person.name} onClick={() => { const { chosen } = desk; desk.select(id); if (keep) desk.choose(chosen) }}><FaceOf studio={studio} person={person} />{on && <span>{person.name}</span>}</button>
      })}
      <Cap name="rt" type={type} />
    </div>
  )
}
