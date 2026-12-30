// All levels of a class on two ropes, before anybody decides: what comes by itself, and what one chooses. An archetype shows on the same ropes what it swaps.
import { outlook, type Content, type OutlookStep } from '@fukuro/rules'
import { Told } from '@fukuro/ui'
import { useEffect, useRef, useState } from 'react'
import { Foot } from '../parts.tsx'
import type { Studio } from '../../studio.ts'
import { useLight } from './page.ts'

const IN_ROW = 10
export function Levels({ studio, content, cls, name, archetype, onClose }: { studio: Studio; content: Content; cls: string; name: string; archetype: string | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [way, setWay] = useState(archetype)
  const [mine, setMine] = useState(false)
  const [at] = useLight(ref)
  useEffect(() => { ref.current!.showModal() }, [])
  const ways = [null, ...content.ofKind('archetype').filter((it) => it.of === cls).map((it) => it.id)]
  const all = outlook(content, cls, way ? [way] : []).filter((it) => !mine || it.is !== 'given')
  const most = Math.max(...outlook(content, cls).map((it) => it.level))
  const on = at === null ? undefined : all[Number(at)]
  const rung = (level: number) => (
    <div key={level} className="cs-rung"><i>{level}</i>{all.map((it, i) => ({ it, i })).filter(({ it }) => it.level === level).map(({ it, i }) => (
      <button key={i} type="button" className="cs-chip" data-at={i} data-first={i === 0 ? '' : undefined} data-deed="" data-is={it.is} data-out={it.out ? '' : undefined} data-fresh={it.by ? '' : undefined} data-far={it.plays ? undefined : ''}>{it.name}{it.count > 1 ? ` ×${it.count}` : ''}</button>
    ))}</div>
  )
  const says = (it: OutlookStep) => <><b>Level {it.level}: {it.name}.</b> <Told>{it.text}</Told>{it.out && ` ${it.out} swaps this for something else.`}{!it.plays && !it.out && ' It is in the rulebook, but not in the game yet.'}</>
  return (
    <dialog ref={ref} className="cs-levels" aria-label={`All levels of ${name}`} onClose={(event) => { event.stopPropagation(); onClose() }} onCancel={(event) => event.stopPropagation()}>
      <header>
        <h2>{name}, level 1 to {most}</h2>
        <div className="ui-pills" role="tablist" data-ui-skip>{ways.length > 1 && ways.map((it) => <button key={it ?? 'plain'} type="button" role="tab" tabIndex={-1} aria-selected={it === way} className="ui-pill" data-on={it === way || undefined} onClick={() => setWay(it)}>{it ? content.archetype(it).name : 'As written'}</button>)}</div>
        <button type="button" className="cs-quiet" data-ui-skip onClick={onClose}>Close</button>
      </header>
      <div className="cs-ropes" role="tabpanel">{Array.from({ length: Math.ceil(most / IN_ROW) }, (_, row) => <div key={row} className="cs-rope-row">{Array.from({ length: Math.min(IN_ROW, most - row * IN_ROW) }, (_, i) => rung(row * IN_ROW + i + 1))}</div>)}</div>
      <div className="cs-reading">
        <p aria-live="polite">{on ? says(on) : 'Put the light on something to read about it.'}</p>
        <ul><li className="cs-chip" data-is="given">Given</li><li className="cs-chip" data-is="feat">A feat you choose</li><li className="cs-chip" data-is="choice">Something else you choose</li>{way && <li className="cs-chip" data-is="given" data-fresh>From the archetype</li>}{all.some((it) => !it.plays) && <li className="cs-chip" data-far>Not in the game yet</li>}</ul>
      </div>
      <button type="button" hidden data-ui-key="x" data-ui-words={mine ? 'Show everything' : 'Only what I choose'} onClick={() => setMine(!mine)} />
      <Foot studio={studio} plain />
    </dialog>
  )
}
