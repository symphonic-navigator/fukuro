// The numbers of a creature beside a fight and in the inspector: each opens into its parts.
import type { GameState } from '@fukuro/rules'
import { useMemo } from 'react'
import { numbersOf, type Figure } from '../game/numbers.ts'
import { content } from '../studio.ts'
import { Lean, Sum } from './parts.tsx'

export function Numbers({ state, id }: { state: GameState; id: string }) {
  const n = useMemo(() => numbersOf(state, id, content), [state, id])
  const sum = (f: Figure) => <Sum key={f.key} name={f.name} total={f.value} parts={f.parts} />
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {n.dead && <Chip text="dead" />}{n.acting && <Chip text="acting" good />}
        {n.effects.map((f, i) => <Chip key={i} text={f.name} title={f.text} />)}
      </div>
      <div className="grid grid-cols-2 gap-1.5">{n.main.map(sum)}</div>
      <div className="grid grid-cols-3 gap-1.5">{n.scores.map((f) => sum({ ...f, name: f.key.toUpperCase() }))}</div>
      {n.leanings.map((it) => <Lean key={it.id} {...it} />)}
      <details><summary className="py-1 text-dim">Skills ({n.skills.length})</summary>
        <div className="grid gap-1.5">{n.skills.map((f) => f.dim ? <div key={f.key} className="flex justify-between gap-2 px-2 text-dim"><span>{f.name}</span><span>needs training</span></div> : sum(f))}</div>
      </details>
      <details><summary className="py-1 text-dim">What it can do ({n.traits.length})</summary>
        <ul className="grid gap-1.5 text-[15px]">{n.traits.map((f) => <li key={f.id}><b>{f.name}.</b> {f.text}</li>)}</ul>
      </details>
    </div>
  )
}
const Chip = ({ text, title, good = false }: { text: string; title?: string | undefined; good?: boolean }) => <span title={title} className={`rounded-full px-2.5 py-0.5 text-sm font-bold ${good ? 'bg-jade text-[#0d211d]' : 'bg-raised'}`}>{text}</span>
