// A short question above the page: for which weapon, for which skill.
import { useEffect, useRef } from 'react'

export function Asked({ title, options, onPick, onClose }: { title: string; options: readonly { value: string; label: string }[]; onPick: (value: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current!.showModal() }, [])
  return (
    <dialog ref={ref} className="cs-asked" aria-label={title} onClose={(event) => { event.stopPropagation(); onClose() }} onCancel={(event) => event.stopPropagation()} onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div><h2>{title}</h2><div className="cs-pills">{options.map((it, i) => <button key={it.value} type="button" className="cs-pill" data-first={i === 0 ? '' : undefined} data-deed="This one" onClick={() => onPick(it.value)}>{it.label}</button>)}</div></div>
    </dialog>
  )
}
