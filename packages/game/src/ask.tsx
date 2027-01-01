// Small questions above a window: how many of a stack, and what to do with something. The buttons stand in the markup, as docs/cookbook/add-a-controller-button.md says.
import { useState, type ReactNode } from 'react'
import { Cap, Frame, hears, Plank, Row, useHand, WayCap, wayKeys, wayProps, type Control, type PadType } from '@fukuro/ui'
import { useHost } from './host.tsx'

/** Lies above everything until it is answered. A click beside it is a no. */
export function Question({ title, note, className = '', onClose, children }: { title: string; note?: string | undefined; className?: string; onClose: () => void; children: ReactNode }) {
  const host = useHost()
  return host.above(
    <div className="g-over" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <Frame kind="small" role="alertdialog" aria-label={title} className={`g-ask g-question ${className}`}>
        <h3>{title}</h3>{note && <p className="g-soft">{note}</p>}
        {children}
        <button type="button" hidden data-ui-key="b" data-ui-words="Back" onClick={onClose} />
        {host.foot()}
      </Frame>
    </div>,
  )
}
const FEW = 3
/** One of a few things to do. Up to three have a button each, as the answers of `Ways` do, and B goes back. */
export const Choose = ({ title, note, rows, onClose }: { title: string; note?: string; rows: { words: string; problem?: string | null | undefined; run: () => void }[]; onClose: () => void }) => {
  // In a longer list a button would mean something else each time: there the light does it, with A.
  const keys = wayKeys(rows.map(() => ({}))).map((key, i) => (i > 0 && rows.length > FEW ? null : key))
  return <Question title={title} note={note} onClose={onClose}>
    <div className="g-choose">{rows.map(({ words, problem, run }, i) => <Row key={words} {...wayProps(keys[i]!, i === 0, '')} data-deed={problem ? '' : 'Choose'} disabled={Boolean(problem)} title={problem ?? undefined} onClick={run}><WayCap of={keys[i]!} /><span>{words}</span>{problem && <small> {problem}</small>}</Row>)}</div>
  </Question>
}
/** How many? Left and right for one, the shoulders for ten, Y for all. */
export function Dial({ name, n, least, most, deed, onTurn, onDone, children }: { name: string; n: number; least: number; most: number; /** What happens with them, in a word or two. */ deed: string; onTurn: (by: number) => void; onDone: (yes: boolean) => void; children?: ReactNode }) {
  const step = (by: 1 | -1) => <button type="button" tabIndex={-1} data-ui-skip disabled={by < 0 ? n <= least : n >= most} aria-label={by < 0 ? 'One less' : 'One more'} onClick={(event) => { event.stopPropagation(); onTurn(by) }}>{by < 0 ? '‹' : '›'}</button>
  return (
    <Question title="How many?" note={name} onClose={() => onDone(false)}>
      <div className="g-dial" role="spinbutton" aria-label={`How many of ${name}`} aria-valuemin={least} aria-valuemax={most} aria-valuenow={n} data-ui-turn data-first data-deed={deed} ref={hears({ 'ui-turn': onTurn })} onClick={(event) => { if (event.target === event.currentTarget) onDone(true) }}>{step(-1)}<b>{n}</b>{step(1)}</div>
      <input type="range" tabIndex={-1} data-ui-skip min={least} max={most} value={n} aria-label="How many" onChange={(event) => onTurn(Number(event.target.value) - n)} />
      {children}
      <Plank data-ui-skip cap="a" onClick={() => onDone(true)}>{deed}</Plank>
      {most > 10 && <><button type="button" hidden data-ui-key="lb" data-ui-words="Ten" onClick={() => onTurn(-10)} /><button type="button" hidden data-ui-key="rb" data-ui-words="Ten" onClick={() => onTurn(10)} /></>}
      <button type="button" hidden data-ui-key="y" data-ui-words={n === most ? 'None' : `All ${most}`} onClick={() => onTurn(n === most ? -most : most)} />
    </Question>
  )
}
const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ-']
/** For whoever has no keys: the letters are picked one by one. X deletes, Y makes a space and RT is done, from anywhere, as on the boards of consoles. `large`: the next one begins a word. */
export const LetterBoard = ({ large, type, space = 'y', onLetter, onErase }: { large: boolean; /** Whose signs stand on the keys. */ type: PadType; /** The button that makes a space. Null: the window needs it for something else, and only the key on the board does it. */ space?: Control | null; onLetter: (c: string) => void; onErase: () => void }) => (
  <div className="g-board">
    {LETTERS.map((c, i) => <button type="button" key={c} data-first={i === 0 ? '' : undefined} data-deed="Write" onClick={() => onLetter(c)}>{large ? c : c.toLowerCase()}</button>)}
    <button type="button" className="wide" data-deed="Write" data-ui-key={space ?? undefined} data-ui-words="Space" onClick={() => onLetter(' ')}>Space {space && <Cap name={space} type={type} />}</button>
    <button type="button" className="wide" data-deed="Delete" data-ui-key="x" data-ui-words="Delete" onClick={onErase}>Delete <Cap name="x" type={type} /></button>
  </div>
)
/** What is written so far, and where the next letter goes. A space at the end would not be seen otherwise. */
export const Written = ({ text, empty = '', label }: { text: string; /** Stands there as long as there is nothing. */ empty?: string; label: string }) => <p className="g-typed" role="status" aria-label={label}>{text}<i aria-hidden />{text === '' && <span>{empty}</span>}</p>
/** What shall it be called? Null: as before. */
export function NameIt({ title, value, most, onDone }: { title: string; value: string; most: number; onDone: (name: string | null) => void }) {
  const [name, setName] = useState(value)
  const picks = useHand() === 'pad'
  const { pad: type } = useHost()
  const large = /(^|[ '-])$/.test(name)
  const erase = () => setName((it) => it.slice(0, -1))
  return (
    <Question title={title} onClose={() => onDone(null)}>
      <form className="g-letters" onSubmit={(event) => { event.preventDefault(); onDone(name) }}>
        {picks ? <Written text={name} label={title} /> : <input type="text" autoFocus data-first="" value={name} maxLength={most} aria-label={title} autoComplete="off" spellCheck={false} onFocus={(event) => event.target.select()} onChange={(event) => setName(event.target.value)} />}
        {picks && <LetterBoard large={large} type={type} onLetter={(c) => setName((it) => (it.length < most ? `${it}${large ? c : c.toLowerCase()}` : it))} onErase={erase} />}
      </form>
      <Plank data-ui-skip data-ui-key="rt" data-ui-words={picks ? 'Done' : ''} cap={picks ? 'rt' : 'a'} onClick={() => onDone(name)}>Done</Plank>
    </Question>
  )
}
