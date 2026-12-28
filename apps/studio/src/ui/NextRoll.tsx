// While a scene is played: what the next d20 of the party shows, and the way back to before the last roll of a conversation.
import { FaceBand } from '@fukuro/ui'
import { useState } from 'react'
import type { Studio } from '../studio.ts'

const wishOf = ({ tale, session }: Studio) => (tale ? tale.arrangedIn : session?.real.state)?.arranged
/** What the button above says: a wish that is forgotten would look like a fault of the rules. */
export function wishWords(studio: Studio): string {
  const wish = wishOf(studio)
  return wish ? `Dice: ${wish.keep ? 'always' : 'next'} ${wish.natural}` : 'Dice'
}

const SIDES = Array.from({ length: 20 }, (_, i) => i + 1)

export function NextRoll({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { tale, session } = studio
  const wish = wishOf(studio)
  const [every, setEvery] = useState(wish?.keep ?? false)
  const [refused, setRefused] = useState<string | null>(null)
  const keep = wish?.keep ?? every
  const arrange = (natural: number | null, always = keep) => setRefused((tale ?? session)?.arrange(natural, always) ?? null)
  const ahead = tale?.rollsAhead ?? []
  return (
    <section aria-label="Next roll" className="panel no-keys absolute left-2 top-16 z-10 grid max-h-[calc(100%-72px)] w-[min(400px,calc(100vw-16px))] gap-2 overflow-y-auto p-3">
      <div className="flex items-center gap-2"><h2 className="title flex-1 text-2xl">Next roll</h2><button className="btn" onClick={onClose}>Close</button></div>
      <div className="grid grid-cols-10 gap-1" role="group" aria-label="What the die of the party shows">
        {SIDES.map((n) => <button key={n} className="btn justify-center px-0 tabular-nums" aria-pressed={wish?.natural === n} onClick={() => arrange(wish?.natural === n ? null : n)}>{n}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn" aria-pressed={!wish} onClick={() => arrange(null)}>As it falls</button>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={keep} onChange={(e) => { setEvery(e.target.checked); if (wish) arrange(wish.natural, e.target.checked) }} />For every roll</label>
      </div>
      {ahead.map((roll) => <div key={roll.option} className="grid gap-1 rounded bg-ground/60 px-2.5 py-2"><b>{roll.title}, DC {roll.dc}</b><FaceBand faces={roll.faces} value={wish?.natural} /></div>)}
      {tale?.mayUnroll && <button className="btn" title="The same answers again, as if nobody had rolled. What came of it is undone" onClick={() => setRefused(tale.unroll())}>Back to before the last roll</button>}
      {refused && <p role="alert" className="rounded border-l-4 border-blood bg-ground/60 px-2.5 py-1.5">{refused}</p>}
    </section>
  )
}
