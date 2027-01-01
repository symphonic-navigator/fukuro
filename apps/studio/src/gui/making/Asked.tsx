// A short question above the page: for which weapon, for which skill. What is there already can be read, but not chosen.
import { Ways } from '@fukuro/ui'
import { useEffect, useRef } from 'react'

export function Asked({ title, options, onPick, onClose }: { title: string; options: readonly { value: string; label: string; there: boolean; mine: string | null; ready: boolean }[]; onPick: (value: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const first = options.find((it) => !it.there)
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="cs-asked" aria-label={title} onClose={(event) => { event.stopPropagation(); onClose() }} onCancel={(event) => event.stopPropagation()} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div><h2>{title}</h2><div className="ui-pills">{options.map((it) => { const { there } = it; return <button key={it.value} type="button" className="ui-pill" data-first={it === first ? '' : undefined} data-ready={(it.ready && !there) || undefined} data-deed={there ? undefined : 'This one'} aria-disabled={there || undefined} onClick={() => { if (!there) onPick(it.value) }}>{it.label}{there ? <small>there already</small> : it.mine !== null && <small>{it.mine}</small>}</button> })}</div><Ways ways={[{ words: 'Back', back: true, run: onClose }]} className="cs-back" /></div>
    </dialog>
  )
}

/** Before somebody leaves who only wanted to go back. The light begins on staying, and B stays too: two presses in a row never lead out. Only X does. */
export function Leaving({ title, note, onStay, onLeave }: { title: string; note: string; onStay: () => void; onLeave: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="cs-asked" aria-label={title} onClose={(event) => { event.stopPropagation(); onStay() }} onCancel={(event) => event.stopPropagation()} onClick={(event) => { if (event.target === event.currentTarget) onStay() }}>
      <div>
        <h2>{title}</h2><p>{note}</p>
        <Ways ways={[{ words: 'Stay', back: true, run: onStay }, { words: 'Leave', run: onLeave }]} />
      </div>
    </dialog>
  )
}
