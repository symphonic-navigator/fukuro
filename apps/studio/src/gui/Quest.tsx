// The way to the quest somebody follows: a needle on the ground beside whoever goes first,
// and a fishing float above the place it leads to. Where they point is up to `tale.pointer`. The line in the corner: parts/quest.tsx
import { Float, toUi } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'

/** Squares from the leader to the arrow, and squares before the goal where it fades. */
const [BESIDE, THERE] = [1.35, 4]
/** Feet above the ground, over the heads. */
const ABOVE = 8.5

export function QuestPointer({ studio, tale }: { studio: Studio; tale: Tale }) {
  const arrow = useRef<SVGSVGElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  useEffect(() => {
    /** The needle turns, it does not jump. */
    let [x, y, last] = [0, 0, performance.now()]
    let frame = requestAnimationFrame(function follow(now) {
      frame = requestAnimationFrame(follow)
      const [a, m, { stage }] = [arrow.current, mark.current, studio]
      if (!a || !m || !stage) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const { pointer } = tale
      a.dataset['on'] = String(pointer !== null && pointer.left > THERE)
      m.dataset['on'] = String(pointer !== null)
      if (!pointer) return
      const { from, toward, goal } = pointer
      const share = x === 0 && y === 0 ? 1 : 1 - Math.exp(-dt * 7)
      ;[x, y] = [x + (toward[0] - x) * share, y + (toward[1] - y) * share]
      const far = Math.hypot(x, y) || 1
      const place = (by: number) => stage.toScreen({ x: from.x + (x / far) * by, y: from.y + (y / far) * by, height: from.height ?? 0 })
      const [near, on] = [place(BESIDE), place(BESIDE + 0.5)]
      a.style.transform = `translate(${toUi(near.x)}px, ${toUi(near.y)}px) rotate(${Math.atan2(on.y - near.y, on.x - near.x)}rad)`
      const there = stage.toScreen({ x: goal.at.x, y: goal.at.y, height: tale.deps.ground.heightAt(goal.at) + ABOVE })
      m.style.transform = `translate(${toUi(there.x)}px, ${toUi(there.y)}px)`
    })
    return () => cancelAnimationFrame(frame)
  }, [studio, tale])
  return (
    <div className="g-pointer" aria-hidden="true">
      <svg ref={arrow} data-on="false" viewBox="-14 -14 28 28"><circle className="glow" r="12" /><path d="M10 0-6 8-2.500 0-6-8Z" /></svg>
      <div ref={mark} data-on="false"><Float /></div>
    </div>
  )
}
