// Everything somebody has to say, by speaker: what is recorded, what is missing, and what says something else by now.
import { voiceInventory, type VoiceLine, type VoiceSpeaker, type VoiceState } from '@fukuro/crpg'
import { hasRecording } from '@fukuro/assets-heroes'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { spoken, voices } from '../recordings.ts'
import type { Look } from '@fukuro/render'
import { boothOf, leaveBooth } from '../gui/Mirror.tsx'
import { shotOf } from '../faces.ts'
import { mouthNow, playFile } from '../sound.ts'
import { lookOfSpeaker } from '../speakers.ts'
import { content, library, type Studio } from '../studio.ts'
import { Dialog } from './parts.tsx'

const STATES: Record<VoiceState, { mark: string; word: string; look: string }> = {
  recorded: { mark: '✓', word: 'Recorded', look: 'text-jade' },
  changed: { mark: '~', word: 'The text has changed since it was recorded', look: 'text-[#d9b45f]' },
  missing: { mark: '○', word: 'Not recorded yet. Until then it is shown as text', look: 'text-dim' },
}
const SHOWN = [['all', 'All lines'], ['open', 'What is to be recorded'], ['recorded', 'What is recorded']] as const
type Shown = typeof SHOWN[number][0]
const fits = (line: VoiceLine, shown: Shown, words: string) => (shown === 'all' || (line.state === 'recorded') === (shown === 'recorded')) && `${line.text} ${line.id} ${line.in}`.toLowerCase().includes(words)

function Line({ line, playing, onPlay, onShow }: { line: VoiceLine; playing: boolean; onPlay: () => void; onShow: (() => void) | null }) {
  const { mark, word, look } = STATES[line.state]
  return (
    <li className="grid grid-cols-[1.25rem_minmax(0,1fr)_2.75rem] items-start gap-1.5 border-t border-line/50 py-1.5 first:border-0">
      <span className={`${look} font-bold`} title={word} role="img" aria-label={word}>{mark}</span>
      <div className="min-w-0">
        {onShow ? <button type="button" className="text-left underline decoration-line underline-offset-4 hover:decoration-jade" title={`${line.story}, ${line.in}: open it in the story`} onClick={onShow}>{line.text}</button> : line.text}
        {line.kind !== 'line' && <span className="ml-2 text-sm text-dim">{line.kind === 'answer' ? 'answer' : 'remark'}</span>}
        {line.said !== undefined && <p className="text-sm text-dim">Recorded was: {line.said}</p>}
        {line.varies && <p className="text-sm text-[#d9b45f]">This text is another one for every hero, so no recording fits.</p>}
      </div>
      {line.here ? <button type="button" className="btn px-2" aria-pressed={playing} aria-label={playing ? 'Stop' : 'Listen'} title={playing ? 'Stop' : 'Listen'} onClick={onPlay}>{playing ? '■' : '▶'}</button> : <span />}
    </li>
  )
}
function Speaker({ speaker: { name, voice, note, lines: many, recorded, changed }, open, children }: { speaker: VoiceSpeaker; open: boolean; children: () => ReactNode }) {
  const [seen, setSeen] = useState(open)
  useEffect(() => { if (open) setSeen(true) }, [open])
  return (
    <details open={open} className="group border-t border-line py-1 first:border-0" onToggle={(e) => { if (e.currentTarget.open) setSeen(true) }}>
      <summary className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-1.5 py-1">
        <span className={recorded === many ? 'font-bold text-jade' : 'text-dim'} aria-hidden>{recorded === many ? '✓' : '○'}</span>
        <span className="min-w-0"><b className="text-[17px]">{name}</b>{voice && <span className="ml-2 text-sm text-dim" title={note ?? undefined}>{voice}</span>}</span>
        <span className="tabular-nums text-dim">{recorded} of {many}{changed > 0 && `, ${changed} changed`} <span className="inline-block transition-transform group-open:rotate-90">›</span></span>
        <span className="col-span-3 h-1 rounded bg-line" aria-hidden><span className="block h-full rounded bg-jade" style={{ width: `${(100 * recorded) / many}%` }} /></span>
      </summary>
      {seen && <ul>{children()}</ul>}
    </details>
  )
}

/** Whoever is heard, close up. Lips and jaw go by the recording. */
function Face({ studio, look, name }: { studio: Studio; look: Look; name: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = ref.current!
    let here = true
    // Whoever looks around while they speak cannot be judged. Without a picture one still hears them.
    boothOf(studio).then((made) => { if (here) { made.show({ ...look, calm: true }); made.enter(element, { shot: shotOf({ turn: 8 }), frame: null, mouth: mouthNow }) } }, () => {})
    return () => { here = false; leaveBooth(element) }
  }, [studio, studio.picture, look])
  return <div ref={ref} className="mirror sticky top-0 z-10 h-72" role="img" aria-label={`${name}, speaking`} />
}
export function Voices({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { speakers, lines } = useMemo(() => voiceInventory({ stories: library.names.map((name) => ({ name, content: library.find(name)!.content })), voices, spoken, here: hasRecording }), [])
  const [shown, setShown] = useState<Shown>('all')
  const [sought, setSought] = useState('')
  const [playing, setPlaying] = useState<string | null>(null)
  const [face, setFace] = useState<{ look: Look; name: string } | null>(null)
  const looks = useRef(new Map<string, Look | null>())
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])
  const play = ({ recording, speaker, text }: VoiceLine) => {
    stop.current?.()
    stop.current = null
    if (playing === recording) return setPlaying(null)
    setPlaying(recording)
    if (!looks.current.has(speaker)) looks.current.set(speaker, lookOfSpeaker(speaker, { scenes: studio.scenes, voices, content }))
    const look = looks.current.get(speaker)
    setFace(look ? { look, name: speakers.find((it) => it.speaker === speaker)!.name } : null)
    stop.current = playFile(`${recording}.mp3`, studio.settings.volume || 1, () => setPlaying((now) => (now === recording ? null : now)), speaker, 'voices', text)
  }
  const { files } = studio
  const show = ({ story, in: at, id }: VoiceLine) => {
    const source = library.folders[story]?.definitions.find((it) => (it.data as { id?: unknown } | null)?.id === at)?.source
    if (!files || source === undefined) return null
    return () => { onClose(); void files.show(`stories/${source.replaceAll('\\', '/')}`, id) }
  }
  const words = sought.trim().toLowerCase()
  const found = lines.filter((it) => fits(it, shown, words))
  const recorded = lines.filter((it) => it.state === 'recorded').length
  return (
    <Dialog title="Voices" onClose={onClose} wide>
      <div className="grid gap-3">
        <p>{lines.length === 0 ? 'No story here has a line yet.' : <><b>{recorded} of {lines.length}</b> lines are recorded.</>} <span className="text-dim">The list comes from the stories, so a new line is in it at once.</span></p>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <input className="field" type="search" placeholder="Search lines" aria-label="Search lines" value={sought} onChange={(e) => setSought(e.target.value)} />
          <select className="field" aria-label="Which lines" value={shown} onChange={(e) => setShown(e.target.value as Shown)}>{SHOWN.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        </div>
        {face && <Face studio={studio} look={face.look} name={face.name} />}
        <div>
          {speakers.map((speaker) => {
            const own = found.filter((it) => it.speaker === speaker.speaker)
            return own.length > 0 && <Speaker key={speaker.speaker} speaker={speaker} open={words !== ''}>{() => own.map((line) => <Line key={line.recording} line={line} playing={playing === line.recording} onPlay={() => play(line)} onShow={show(line)} />)}</Speaker>
          })}
          {found.length === 0 && lines.length > 0 && <p className="text-dim">No line fits.</p>}
        </div>
      </div>
    </Dialog>
  )
}
