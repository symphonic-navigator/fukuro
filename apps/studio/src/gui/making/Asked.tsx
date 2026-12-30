// A short question above the page: for which weapon, for which skill. What is there already can be read, but not chosen.
import { useEffect, useRef } from 'react'

export function Asked({ title, options, had = [], onPick, onClose }: { title: string; options: readonly { value: string; label: string }[]; had?: readonly string[] | undefined; onPick: (value: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const first = options.find((it) => !had.includes(it.value))
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="cs-asked" aria-label={title} onClose={(event) => { event.stopPropagation(); onClose() }} onCancel={(event) => event.stopPropagation()} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div><h2>{title}</h2><div className="ui-pills">{options.map((it) => { const there = had.includes(it.value); return <button key={it.value} type="button" className="ui-pill" data-first={it === first ? '' : undefined} data-deed={there ? undefined : 'This one'} aria-disabled={there || undefined} onClick={() => { if (!there) onPick(it.value) }}>{it.label}{there && <small>there already</small>}</button> })}</div></div>
    </dialog>
  )
}
