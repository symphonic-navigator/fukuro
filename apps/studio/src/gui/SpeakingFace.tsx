// The portrait of whoever one talks with, alive: the figure itself sits in front of the camera that takes the photos.
import { Portrait } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { FACE_FRAME } from '../faces.ts'
import type { Studio } from '../studio.ts'
import { pictureOf, type Person } from '../ui/people.tsx'
import { boothOf, leaveBooth } from './Mirror.tsx'

export function SpeakingFace({ studio, person }: { studio: Studio; person: Person }) {
  const { id, look, face, hp, max } = person
  const ref = useRef<HTMLSpanElement>(null)
  /** Until then, and whenever something goes wrong, the photo is there. */
  const [alive, setAlive] = useState(false)
  const sitting = studio.sittingFor({ id, look, face, health: hp / Math.max(1, max) })
  const [seen, shot] = [JSON.stringify(sitting?.look ?? null), JSON.stringify(sitting?.shot ?? null)]
  useEffect(() => {
    if (shot === 'null') return
    const element = ref.current!
    let here = true
    boothOf(studio).then((booth) => { if (here) booth.enter(element, { shot: JSON.parse(shot), frame: FACE_FRAME, mouth: () => studio.mouthOf(id), onShown: () => { if (here) setAlive(true) } }) }, () => {})
    return () => { here = false; setAlive(false); leaveBooth(element) }
  }, [studio, studio.picture, id, shot])
  // Another face, such as a merry one, does not need another camera.
  useEffect(() => { if (seen !== 'null') boothOf(studio).then((booth) => booth.show({ ...JSON.parse(seen), calm: true }), () => {}) }, [studio, studio.picture, seen, shot])
  const picture = useMemo(() => pictureOf(studio, person), [studio, person, studio.version()])
  return <span ref={ref} className="g-face" data-alive={alive || undefined} data-down={!person.up || undefined}><Portrait face={face} picture={alive ? { clear: true, frame: FACE_FRAME, src: '', ...picture, empty: true } : picture} name="" back={person.back} /></span>
}
