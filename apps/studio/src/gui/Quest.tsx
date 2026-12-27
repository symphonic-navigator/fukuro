// The quest somebody follows: a line in the corner that says what is next and how far it is, a needle on the ground beside whoever goes first,
// and a fishing float above the place it leads to. Where they point is up to `tale.pointer`.
import type { JournalEntry } from '@fukuro/story'
import { Float, Needle, toUi } from '@fukuro/ui'
import { useEffect, useRef } from 'react'
import { goTo } from '../game/book.ts'
import type { Tale } from '../story/tale.ts'
import type { Studio } from '../studio.ts'

/** Squares from the leader to the arrow, and squares before the goal where it fades. */
const [BESIDE, THERE] = [1.35, 4]
/** Feet above the ground, over the heads. */
const ABOVE = 8.5

/** The one the player follows, or else the most important open one, so that nobody has to look it up. */
export const questNow = (tale: Tale): JournalEntry | null => tale.following ?? tale.journal.filter((q) => q.status === 'active').sort((a, b) => Number(b.main) - Number(a.main))[0] ?? null

export function QuestLine({ studio, tale }: { studio: Studio; tale: Tale }) {
  const quest = questNow(tale)
  const far = useRef<HTMLSpanElement>(null)
  const shows = quest !== null && tale.following?.quest === quest.quest
  useEffect(() => {
    if (!shows) return
    let frame = requestAnimationFrame(function follow() {
      frame = requestAnimationFrame(follow)
      const [it, { pointer }, { stage }] = [far.current, tale, studio]
      if (!it || !stage) return
      it.hidden = pointer === null
      if (!pointer) return
      const { from, toward, left } = pointer
      const [a, b] = [stage.toScreen(from), stage.toScreen({ x: from.x + toward[0], y: from.y + toward[1], height: from.height ?? 0 })]
      it.querySelector('svg')!.style.transform = `rotate(${Math.atan2(b.x - a.x, a.y - b.y)}rad)`
      const words = `${Math.max(5, Math.round(left) * 5)} ft`
      const b2 = it.querySelector('b')!
      if (b2.textContent !== words) b2.textContent = words
    })
    return () => cancelAnimationFrame(frame)
  }, [shows, studio, tale])
  if (!quest) return null
  const next = quest.objectives.find((o) => o.status === 'open')
  return (
    <button type="button" className="g-quest" title="Open the journal" onClick={() => { goTo(studio, 'journal'); studio.desk?.choose(quest.quest) }}>
      <Float on={shows} />
      <span className="words"><b>{quest.name}</b>{next && <span>{next.text}</span>}</span>
      {shows && <span ref={far} className="far" hidden><Needle angle={0} /><b /></span>}
    </button>
  )
}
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
