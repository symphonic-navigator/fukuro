// The window for looking closely at somebody in a fight: everything the party knows about them, as in the bestiary. The chance to hit is always there.
import { oddsBetween } from '@fukuro/crpg'
import { PageHosts } from '@fukuro/game/ui'
import { Frame, Plank } from '@fukuro/ui'
import { useEffect } from 'react'
import { About } from '../parts/bestiary.tsx'
import { content, type Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { beastOf } from './beast.ts'
import { FaceOf, Foot } from './parts.tsx'
import { hostOf } from './PartPage.tsx'

export function LookClosely({ studio }: { studio: Studio }) {
  const desk = studio.desk!
  const { bestiary } = desk
  const { subject, looking } = bestiary
  const { shown, state } = studio.session!.snapshot
  const hero = desk.selected && shown.creatures[desk.selected] ? personOf(shown, desk.selected) : null
  const key = subject?.key
  useEffect(() => { if (key) bestiary.read(key) }, [key, subject?.known.level])
  if (!subject || !looking) return null
  const odds = hero && !hero.dead ? oddsBetween(state, content, hero.id, looking) : null
  return (
    <Frame kind="small" className="g-look" role="dialog" aria-label={`Looking closely at ${subject.study.name}`} data-ui-window="look">
      <button type="button" tabIndex={-1} data-ui-skip className="g-look-close" aria-label="Close" title="Close (Esc)" onClick={() => bestiary.look(null)}>×</button>
      <PageHosts value={hostOf(studio)}>
        <About key={looking} of={beastOf(shown, content, subject)} line={hero && odds && <p className="g-beast-odds"><FaceOf studio={studio} person={hero} /><span>{hero.name} hits it with <b>{odds.hits} %</b>{odds.hit !== null && <>, and it hits {hero.name} with <b>{odds.hit} %</b></>}.</span></p>} />
      </PageHosts>
      <Plank data-ui-start data-deed="Open in the bestiary" onClick={() => desk.open('bestiary', subject.key)}>Open in the bestiary</Plank>
      <Foot studio={studio} plain />
    </Frame>
  )
}
