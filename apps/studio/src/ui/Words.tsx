// A text that turns into a field with a click. Enter keeps it, Escape does not.
import { useState } from 'react'

export function Words({ text, fixed, label, className = '', empty, title = 'Click to change it', onDone }: { text: string; fixed: boolean; label: string; className?: string; /** What stands there as long as there is nothing. It may also be made empty then. */ empty?: string; title?: string; onDone(text: string): void }) {
  const [draft, setDraft] = useState<string | null>(null)
  if (draft === null) return fixed ? <span className={className}>{text}</span> : <button type="button" className={`rounded text-left hover:bg-raised ${text ? '' : 'italic text-dim'} ${className}`} title={title} onClick={() => setDraft(text)}>{text || empty}</button>
  const done = () => { if ((draft.trim() || empty !== undefined) && draft.trim() !== text) onDone(draft.trim()); setDraft(null) }
  return <textarea autoFocus rows={Math.min(8, Math.ceil(draft.length / 70) + 1)} className="field w-full" aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={done}
    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done() } if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') done(); if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(null) } }} />
}
/** A line to write something new into. */
export function Adder({ label, button = 'Add', onAdd }: { label: string; button?: string; onAdd(words: string): void }) {
  const [words, setWords] = useState('')
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!words.trim()) return; onAdd(words.trim()); setWords('') }}>
      <input className="field flex-1" aria-label={label} placeholder={label} value={words} onChange={(e) => setWords(e.target.value)} /><button className="btn" disabled={!words.trim()}>{button}</button>
    </form>
  )
}
