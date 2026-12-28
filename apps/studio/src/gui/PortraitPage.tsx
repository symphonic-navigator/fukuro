// A new photo for a hero, whenever the player feels like it. Nobody has to be visited for that: it changes the portrait and nothing else.
import type { Likeness } from '@fukuro/portraits'
import { Heading } from '@fukuro/ui'
import { useEffect, useRef, useState } from 'react'
import { kinOf } from '../game/kin.ts'
import { content, type Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { Foot } from './parts.tsx'
import { PhotoStudio } from './PhotoStudio.tsx'
import { Who } from './Who.tsx'

/** Milliseconds without a change until the whole party sees it. */
const CALM = 350
export function PortraitPage({ studio, id }: { studio: Studio; id: string }) {
  const session = studio.session!
  const { shown } = session.snapshot
  const person = personOf(shown, id)
  const [draft, setDraft] = useState<Likeness | null>(session.portraits[id] ?? null)
  /** What is not in the game yet. */
  const waiting = useRef<{ value: Likeness | null; timer: ReturnType<typeof setTimeout> } | null>(null)
  const hand = () => {
    const now = waiting.current
    if (!now) return
    clearTimeout(now.timer)
    waiting.current = null
    if (studio.session === session) studio.setPortrait(id, now.value)
  }
  useEffect(() => hand, [])
  const change = (value: Likeness | null) => {
    setDraft(value)
    if (waiting.current) clearTimeout(waiting.current.timer)
    waiting.current = { value, timer: setTimeout(hand, CALM) }
  }
  return (
    <div className="g-page" data-page="portrait">
      <section>
        <PhotoStudio studio={studio} sitter={{ id, look: person.look, face: person.face }} name={person.name} kin={kinOf(shown, id, content)} back={person.back} value={draft} onChange={change} character={session.scene.creatures.find((c) => session.ids[c.key] === id)}>
          <Who studio={studio} />
          <Heading sub="It changes the picture and nothing else">Portrait of {person.name}</Heading>
        </PhotoStudio>
      </section>
      <Foot studio={studio} plain />
    </div>
  )
}
