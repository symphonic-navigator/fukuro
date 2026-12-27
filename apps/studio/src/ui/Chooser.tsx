// A window with a search and a list, for long choices and for the search over everything.
import type { Wish } from '@fukuro/render'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { find, type Findable } from '../find.ts'
import { Snapshot } from './Snapshot.tsx'

export interface Entry extends Findable { key: string; /** What kind of thing it is, at the end of the line. */ kind: string; wish?: (() => Wish | null) | undefined; act(): void }
const MOST = 60

/** The arrow keys walk, Enter takes. */
export function Chooser({ title, entries, placeholder, onClose, children }: { title: string; entries: readonly Entry[]; placeholder?: string; onClose: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [at, setAt] = useState(0)
  useEffect(() => { ref.current!.showModal() }, [])
  const found = useMemo(() => find(search, entries, MOST), [search, entries])
  useEffect(() => { list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at])
  const take = (entry: Entry | undefined) => { if (!entry) return; onClose(); entry.act() }
  const pictures = entries.some((it) => it.wish)
  // Outside of whatever opened it: inside of a label every click would open it again.
  return createPortal(
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }} className="panel mb-auto mt-[10vh] w-[min(640px,calc(100vw-16px))] overflow-hidden p-0">
      <div className="grid max-h-[74dvh] grid-rows-[auto_minmax(0,1fr)_auto]">
        <input autoFocus id="finder" className="field rounded-none border-0 border-b border-line px-4 py-3 text-lg" type="search" role="combobox" aria-expanded aria-controls="found" aria-activedescendant={found[at] ? `found-${at}` : undefined} aria-label={title} placeholder={placeholder ?? title} value={search}
          onChange={(e) => { setSearch(e.target.value); setAt(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((now) => Math.max(0, Math.min(found.length - 1, now + (e.key === 'ArrowDown' ? 1 : -1)))) }
            if (e.key === 'Enter') { e.preventDefault(); take(found[at]) }
          }} />
        <div ref={list} id="found" role="listbox" className="overflow-y-auto p-1.5">
          {found.map((it, i) => (
            <div key={it.key} id={`found-${i}`} role="option" aria-selected={i === at} className={`flex cursor-pointer items-center gap-3 rounded px-2.5 py-1 ${i === at ? 'bg-raised outline outline-1 outline-jade' : ''}`} onPointerMove={() => setAt(i)} onClick={() => take(it)}>
              {pictures && <Snapshot wish={it.wish} className="size-9" />}
              <span className="min-w-0 flex-1 truncate py-1">{it.name}</span><span className="flex-none text-sm text-dim">{it.kind}</span>
            </div>
          ))}
          {found.length === 0 && <p className="p-3 text-dim">Nothing is called that.</p>}
        </div>
        {children}
      </div>
    </dialog>, document.body)
}
