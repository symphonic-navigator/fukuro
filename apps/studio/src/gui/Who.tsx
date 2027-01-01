// Who a page of the book is about.
import { Cap, FitSign } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf } from './parts.tsx'
import { useWaiting } from './waiting.ts'

export function Who({ studio, keep = false }: { studio: Studio; /** What one looks at stays in view: it is compared for somebody else. */ keep?: boolean }) {
  const desk = studio.desk!
  const { shown } = studio.session!.snapshot
  const { type } = studio.pad
  const waiting = useWaiting(studio)
  return (
    <div className="g-who" data-ui-skip role="group" aria-label="Heroes">
      <Cap name="lt" type={type} />
      {desk.party.map((id) => {
        const person = personOf(shown, id)
        const on = id === desk.selected
        const n = waiting[id] ?? 0
        return <button type="button" tabIndex={-1} key={id} data-on={on || undefined} aria-pressed={on} title={n > 0 ? `${person.name}: ${n} ${n > 1 ? 'things are' : 'thing is'} better than what they have` : person.name} onClick={() => { const { chosen } = desk; desk.select(id); if (keep) desk.choose(chosen) }}><FaceOf studio={studio} person={person} />{n > 0 && <small className="g-waiting"><FitSign of={{ level: 'good', mixed: false }} />{n}</small>}{on && <span>{person.name}</span>}</button>
      })}
      <Cap name="rt" type={type} />
    </div>
  )
}
