// What went wrong, in words that can be handed on, and what is shown while there is no picture.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { reportText, type LogState, type Recorder, type Report } from '@fukuro/blackbox'
import { restart } from '../storage.ts'
import type { Studio } from '../studio.ts'
import { Dialog } from './parts.tsx'

/** Puts a text on the clipboard. Where the page may not do that, the marked text in the box is copied the old way. */
async function copy(text: string, box: HTMLTextAreaElement | null): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    box?.focus()
    box?.select()
    return document.execCommand('copy')
  }
}
/** One report, to read, to copy, and on a phone to hand to another app. */
export function ReportBox({ recorder, report }: { recorder: Recorder; report: Report }) {
  const box = useRef<HTMLTextAreaElement>(null)
  const [withGame, setWithGame] = useState(false)
  const [said, setSaid] = useState('')
  const game = recorder.gameOf(report)
  const text = reportText(report, withGame ? game : null)
  const share = typeof navigator.share === 'function' && (navigator.canShare?.({ text }) ?? true)
  useEffect(() => setSaid(''), [report, withGame])
  return (
    <div className="grid gap-2">
      <textarea ref={box} id="report" readOnly aria-label="The report" className="field h-64 resize-y font-mono text-sm" value={text} />
      {game && <label className="flex items-start gap-3"><input id="report-game" type="checkbox" className="mt-1 size-5 accent-jade" checked={withGame} onChange={(e) => setWithGame(e.target.checked)} /><span>With the game as it was then<br /><span className="text-dim">Much longer ({Math.ceil(game.length / 1000)} thousand letters), but whoever gets it can go on from that moment.</span></span></label>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-main" onClick={() => void copy(text, box.current).then((done) => setSaid(done ? 'Copied.' : 'This browser does not let the page copy. The text is marked: copy it by hand.'))}>Copy report</button>
        {share && <button className="btn" onClick={() => void navigator.share({ title: 'Fukuro error report', text }).catch((error: Error) => { if (error.name !== 'AbortError') setSaid('It cannot be shared from here. Copy it instead.') })}>Share …</button>}
        <span role="status">{said}</span>
      </div>
    </div>
  )
}
const NAMES: Record<Report['kind'], string> = { error: 'Error', hang: 'Hang', gone: 'Page vanished', graphics: 'Graphics lost' }
/** Whoever plays has to be able to read that something is written down. */
const LOG_WORDS: Record<LogState, string> = {
  waiting: 'This copy of the game writes a play log for whoever made it. Nothing has been kept yet.', on: 'This copy of the game writes a play log for whoever made it: orders, dice, conversations, errors, and saved games. It is being kept.',
  off: 'This copy of the game would write a play log, but nobody keeps it here, so nothing is sent anywhere.', stuck: 'The play log of this visit could not be kept, and is no longer written.',
}
export function Reports({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { recorder } = studio
  const [chosen, setChosen] = useState<string | null>(null)
  const report = recorder.reports.find((r) => r.id === chosen) ?? recorder.reports[0]
  return (
    <Dialog title="Error reports" onClose={onClose} wide>
      <div className="grid gap-4">
        <p className="text-dim">Reports stay in this browser. {studio.log ? LOG_WORDS[studio.log.state] : 'Nothing is sent anywhere.'} Copy one and give it to whoever is to look into it, such as Claude.</p>
        {!report && <p>Nothing has gone wrong so far.</p>}
        {recorder.reports.length > 1 && (
          <ul className="grid max-h-40 grid-cols-[minmax(0,1fr)] gap-1 overflow-auto">
            {recorder.reports.map((r) => <li key={r.id}><button className="btn w-full justify-between gap-3" aria-pressed={r === report} onClick={() => setChosen(r.id)}><span className="truncate">{NAMES[r.kind]}: {r.text}</span><span className="flex-none text-sm opacity-70">{new Date(r.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span></button></li>)}
          </ul>
        )}
        {report && <ReportBox recorder={recorder} report={report} />}
        <details className="border-t border-line pt-3">
          <summary className="font-bold">Try it out</summary>
          <p className="py-2 text-dim">To see what happens when something goes wrong. The game goes on afterwards.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => { onClose(); studio.stage?.loseGraphics() }}>Lose the graphics</button>
            <button className="btn" onClick={() => { onClose(); studio.recorder.run('trying it out', () => { throw new Error('Made on purpose') }) }}>Make an error</button>
            {report && <button className="btn" onClick={() => { recorder.clear(); studio.news = null; studio.say('The reports are deleted.') }}>Delete all reports</button>}
          </div>
        </details>
      </div>
    </Dialog>
  )
}
/** A small notice. The game goes on behind it. */
export function News({ studio, onShow }: { studio: Studio; onShow: () => void }) {
  const { news } = studio
  if (!news) return null
  const away = () => { studio.news = null; studio.say(studio.notice?.text ?? null, studio.notice?.bad) }
  const words = { error: 'Something went wrong. You can go on.', hang: `Last time the program hung in "${news.step}".`, gone: 'Last time the page ended without being closed.', graphics: '' }[news.kind]
  return (
    <div role="alert" className="panel absolute left-1/2 top-32 z-20 flex w-max max-w-[92vw] -translate-x-1/2 flex-wrap items-center gap-2 border-blood px-4 py-2">
      <span>{words}</span>
      <button className="btn" onClick={() => { away(); onShow() }}>Show report</button>
      <button className="btn" onClick={away}>Close</button>
    </div>
  )
}
/** Covers everything while there is no picture. It cannot be closed: nobody should give orders they can't see. */
export function LostPicture({ studio }: { studio: Studio }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    // Escape pressed twice closes any dialog, whatever the page says.
    const again = () => { if (dialog.isConnected) dialog.showModal() }
    dialog.addEventListener('close', again)
    return () => dialog.removeEventListener('close', again)
  }, [])
  const broken = studio.guard.state === 'broken'
  const report = studio.recorder.reports.find((r) => r.kind === 'graphics')
  return (
    <dialog ref={ref} onCancel={(e) => e.preventDefault()} className="panel max-h-[88dvh] w-[calc(100vw-24px)] max-w-lg overflow-auto p-5">
      <h2 className="title mb-3 text-3xl">The picture is gone</h2>
      {!broken ? <p>The browser has taken the graphics chip away from this page. The game stands still, and the picture comes back in a moment.</p> : (
        <div className="grid gap-3">
          <p>The browser took the graphics chip away three times in a row, most likely because its memory is full. Close other tabs, or choose a lower picture quality in the settings.</p>
          {studio.safe ? <p>Everything that is open has been kept. It is there again when the page has been loaded anew.</p> : <p className="rounded border border-blood p-2">This browser keeps nothing here. Copy the report with the game before you load the page anew, or the game is lost.</p>}
          <button className="btn btn-main" onClick={() => restart()}>Load the page anew</button>
          {report && <ReportBox recorder={studio.recorder} report={report} />}
        </div>
      )}
    </dialog>
  )
}
/** Around everything: if the interface itself breaks, there is still something to read and to copy. */
export class Net extends Component<{ recorder: Recorder; children: ReactNode }, { broken: boolean; report: Report | null }> {
  override state: { broken: boolean; report: Report | null } = { broken: false, report: null }
  override componentDidCatch(error: unknown): void {
    // Whoever played with a controller has no mouse arrow, and what would bring it back has just gone.
    document.documentElement.removeAttribute('data-pad-active')
    this.setState({ report: this.props.recorder.error(error, 'interface') })
  }
  static getDerivedStateFromError() { return { broken: true } }
  override render(): ReactNode {
    const { broken, report } = this.state
    if (!broken) return this.props.children
    return (
      <div className="grid h-full place-items-center overflow-auto p-3">
        <div className="panel grid w-full max-w-2xl gap-3 p-5">
          <h1 className="title text-3xl">The interface broke</h1>
          <p>Load the page anew to go on. A saved game is still there.</p>
          <button className="btn btn-main" onClick={() => restart()}>Load the page anew</button>
          {report && <ReportBox recorder={this.props.recorder} report={report} />}
        </div>
      </div>
    )
  }
}
