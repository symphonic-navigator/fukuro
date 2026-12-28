// Small questions above a window: how many of a stack, and what to do with something. The buttons stand in the markup, as docs/cookbook/add-a-controller-button.md says.
import { Frame, hears, Plank, Row } from '@fukuro/ui'
import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Studio } from '../studio.ts'
import { Foot } from './parts.tsx'

/** Lies above everything until it is answered. A click beside it is a no. */
export function Question({ studio, title, note, className = '', onClose, children }: { studio: Studio; title: string; note?: string | undefined; className?: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div className="g-over" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <Frame kind="small" role="alertdialog" aria-label={title} className={`g-ask g-question ${className}`}>
        <h3>{title}</h3>{note && <p className="g-soft">{note}</p>}
        {children}
        <button type="button" hidden data-ui-key="b" data-ui-words="Back" onClick={onClose} />
        <Foot studio={studio} plain />
      </Frame>
    </div>, document.querySelector('.gui') ?? document.body)
}
/** One of a few things to do. */
export const Choose = ({ studio, title, note, rows, onClose }: { studio: Studio; title: string; note?: string; rows: { words: string; problem?: string | null | undefined; run: () => void }[]; onClose: () => void }) => (
  <Question studio={studio} title={title} note={note} onClose={onClose}>
    <div className="g-choose">{rows.map(({ words, problem, run }, i) => <Row key={words} data-first={i === 0 ? '' : undefined} data-deed={problem ? '' : 'Choose'} disabled={Boolean(problem)} title={problem ?? undefined} onClick={run}>{words}{problem && <small> {problem}</small>}</Row>)}</div>
  </Question>
)
/** How many? Left and right for one, the shoulders for ten, Y for all. */
export function Dial({ studio, name, n, least, most, deed, onTurn, onDone, children }: { studio: Studio; name: string; n: number; least: number; most: number; /** What happens with them, in a word or two. */ deed: string; onTurn: (by: number) => void; onDone: (yes: boolean) => void; children?: ReactNode }) {
  const step = (by: 1 | -1) => <button type="button" tabIndex={-1} data-ui-skip disabled={by < 0 ? n <= least : n >= most} aria-label={by < 0 ? 'One less' : 'One more'} onClick={(event) => { event.stopPropagation(); onTurn(by) }}>{by < 0 ? '‹' : '›'}</button>
  return (
    <Question studio={studio} title="How many?" note={name} onClose={() => onDone(false)}>
      <div className="g-dial" role="spinbutton" aria-label={`How many of ${name}`} aria-valuemin={least} aria-valuemax={most} aria-valuenow={n} data-ui-turn data-first data-deed={deed} ref={hears({ 'ui-turn': onTurn })} onClick={(event) => { if (event.target === event.currentTarget) onDone(true) }}>{step(-1)}<b>{n}</b>{step(1)}</div>
      <input type="range" tabIndex={-1} data-ui-skip min={least} max={most} value={n} aria-label="How many" onChange={(event) => onTurn(Number(event.target.value) - n)} />
      {children}
      <Plank data-ui-skip onClick={() => onDone(true)}>{deed}</Plank>
      {most > 10 && <><button type="button" hidden data-ui-key="lb" data-ui-words="Ten" onClick={() => onTurn(-10)} /><button type="button" hidden data-ui-key="rb" data-ui-words="Ten" onClick={() => onTurn(10)} /></>}
      <button type="button" hidden data-ui-key="y" data-ui-words={n === most ? 'None' : `All ${most}`} onClick={() => onTurn(n === most ? -most : most)} />
    </Question>
  )
}
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ-']
/** For whoever has no keys: the letters are picked one by one. `large`: the next one begins a word. */
export const LetterBoard = ({ large, onLetter, onErase }: { large: boolean; onLetter: (c: string) => void; onErase: () => void }) => (
  <div className="g-board">
    {LETTERS.map((c, i) => <button type="button" key={c} data-first={i === 0 ? '' : undefined} data-deed="Write" onClick={() => onLetter(c)}>{large ? c : c.toLowerCase()}</button>)}
    <button type="button" className="wide" data-deed="Write" onClick={() => onLetter(' ')}>Space</button>
    <button type="button" className="wide" data-deed="Delete" onClick={onErase}>Delete</button>
  </div>
)
/** What shall it be called? Null: as before. */
export function NameIt({ studio, title, value, most, onDone }: { studio: Studio; title: string; value: string; most: number; onDone: (name: string | null) => void }) {
  const [name, setName] = useState(value)
  const picks = studio.pad.active && !studio.pad.keys
  const large = /(^|[ '-])$/.test(name)
  const erase = () => setName((it) => it.slice(0, -1))
  return (
    <Question studio={studio} title={title} onClose={() => onDone(null)}>
      <form className="g-letters" onSubmit={(event) => { event.preventDefault(); onDone(name) }}>
        <input type="text" autoFocus={!picks} data-first={picks ? undefined : ''} data-ui-skip={picks || undefined} value={name} maxLength={most} aria-label={title} autoComplete="off" spellCheck={false} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />
        {picks && <LetterBoard large={large} onLetter={(c) => setName((it) => (it.length < most ? `${it}${large ? c : c.toLowerCase()}` : it))} onErase={erase} />}
      </form>
      <Plank data-ui-skip data-ui-key="y" data-ui-words={picks ? 'Done' : ''} onClick={() => onDone(name)}>Done</Plank>
      {picks && <button type="button" hidden data-ui-key="x" data-ui-words="Delete" disabled={name === ''} onClick={erase} />}
    </Question>
  )
}
