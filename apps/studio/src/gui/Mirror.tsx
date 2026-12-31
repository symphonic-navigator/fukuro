// The figure on the page of gear.
import { look, type GameState } from '@fukuro/rules'
import { Booth } from '@fukuro/render'
import { Portrait } from '@fukuro/ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { lookOf } from '../game/looks.ts'
import { catalog, content, drawing, type Studio } from '../studio.ts'
import { personOf, pictureOf } from '../ui/people.tsx'

/** One booth for all heroes: a second picture on the graphics chip is not for free. */
let booth: Promise<Booth> | null = null
export const leaveBooth = (element: HTMLElement): void => { void booth?.then((made) => made.leave(element), () => {}) }
/** Which picture the booth belongs to. After a loss there is a new one of both. */
let built = 0
export function boothOf(studio: Studio): Promise<Booth> {
  if (built !== studio.picture) {
    void booth?.then((old) => old.dispose(), () => {})
    booth = null
    built = studio.picture
  }
  return (booth ??= Booth.create(catalog, { forceWebGL: drawing.webgl, onLost: (why) => studio.lost(why) }))
}
/** A hero as they look, or would look. */
export function Mirror({ studio, id, state, trying }: { studio: Studio; id: string; state: GameState; trying: string | null }) {
  const ref = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Booth | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const element = ref.current!
    let here = true
    boothOf(studio).then((made) => { if (here) { made.enter(element); setStage(made) } }, () => { if (here) setFailed(true) })
    return () => { here = false; leaveBooth(element) }
  }, [studio, studio.picture])
  const shown = useMemo(() => look(state, content, (w) => lookOf(w, id)), [state, id])
  useEffect(() => stage?.show(shown), [stage, shown])
  const person = personOf(state, id)
  return <div ref={ref} className="mirror" role="img" aria-label={`${person.name}, as they look now`}>{failed && <Portrait face={person.face} picture={pictureOf(studio, person)} name={person.name} back={person.back} />}{trying && <p className="mirror-trying">Trying on: {trying}</p>}</div>
}
