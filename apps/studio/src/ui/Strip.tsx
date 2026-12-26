// The order of turns at the top. Those who can act in any order they like are joined.
import { currentActor } from '@fukuro/rules'
import { Meter, Portrait } from '@fukuro/ui'
import type { Studio } from '../studio.ts'
import { personOf, pictureOf } from './people.tsx'

export function Strip({ studio }: { studio: Studio }) {
  const commander = studio.commander!
  const { shown } = commander.session.snapshot
  const encounter = shown.encounter!
  const current = currentActor(encounter)
  const { group } = commander
  const entries = encounter.order.filter((e) => shown.creatures[e.creature])
  // Whoever goes on now moves to the front of the order; on the screen everybody of the group keeps their place.
  const joined = entries.filter((e) => group.includes(e.creature)).sort((a, b) => b.initiative - a.initiative || a.creature.localeCompare(b.creature))
  const blocks: string[][] = []
  for (const { creature: id } of entries) {
    if (!group.includes(id)) blocks.push([id])
    else if (id === entries.find((e) => group.includes(e.creature))!.creature) blocks.push(joined.map((e) => e.creature))
  }
  return (
    <div className="strip-place absolute inset-x-2 top-16 flex justify-center">
      <ol className="panel flex max-w-full items-center gap-1 overflow-x-auto p-1" aria-label="Order of turns">
        <li className="title grid flex-none place-items-center px-3 text-xl">{encounter.surprise ? 'Surprise' : `Round ${encounter.round}`}</li>
        {blocks.map((ids) => (
          <li key={ids.join()} className="strip-group flex-none" data-many={ids.length > 1 || undefined} title={ids.length > 1 ? 'They act together: switch between them whenever you like' : undefined}>
            {ids.map((id) => {
              const person = personOf(shown, id)
              const target = commander.aimsAt(id)
              return (
                <button
                  key={id} className="strip-one" aria-current={id === current} data-target={target || undefined} data-out={!person.up || undefined} title={`${person.name}, ${person.dead ? 'dead' : `${person.hp} of ${person.max} hit points`}`} aria-label={person.name}
                  onPointerEnter={(e) => { if (e.pointerType !== 'touch') commander.pointAt(id) }} onPointerLeave={() => commander.point(null)}
                  onClick={() => { if (target) commander.clickOn(id); else { studio.inspect(id); studio.stage?.focus(id) } }}
                ><Portrait face={person.face} picture={pictureOf(studio, person)} name="" back={person.back} /><Meter value={person.hp / Math.max(1, person.max)} color={person.color} /></button>
              )
            })}
          </li>
        ))}
      </ol>
    </div>
  )
}
