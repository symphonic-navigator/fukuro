// A small arrow on the ground beside whoever goes first, and a mark above the place it leads to. Where they point is up to `tale.pointer`.
import { toUi } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'
import './player-map.css'

/** Squares from the leader to the arrow, and squares before the goal where it fades. */
const [BESIDE, THERE] = [1.35, 4]
/** Feet above the ground, over the heads. */
const ABOVE = 8.5

export function QuestPointer({ studio, tale }: { studio: Studio; tale: Tale }) {
  const arrow = useRef<HTMLDivElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  useEffect(() => {
    /** The arrow turns, it does not jump. */
    let [x, y, last] = [0, 0, performance.now()]
    let frame = requestAnimationFrame(function follow(now) {
      frame = requestAnimationFrame(follow)
      const [a, m, { stage }] = [arrow.current, mark.current, studio]
      if (!a || !m || !stage) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const pointer = tale.pointer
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
    <div className="quest-pointer" aria-hidden="true">
      <div ref={arrow} data-on="false"><svg viewBox="-12 -12 24 24" width="26" height="26"><path d="M9 0-6 8-2.500 0-6-8Z" /></svg></div>
      <div ref={mark} data-on="false"><i /></div>
    </div>
  )
}
