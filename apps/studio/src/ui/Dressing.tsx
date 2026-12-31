// The window "Interface": the look, the pieces that are always on the screen, and the pages a game shows its own way. The game goes on beside it, so that every choice is seen at once.
import { PIECES, PIECE_IDS, type PieceId, type PieceLayout, type PiecePlace } from '@fukuro/game'
import { skinCalled, skinNames, skinOf } from '@fukuro/ui'
import { useEffect, useState } from 'react'
import type { Dressing as Desk } from '../dressing.ts'
import { toldIn } from '../gui/look.ts'
import { docOf, ORIGINALS } from '../originals.ts'
import type { Studio } from '../studio.ts'
import { Field, Section } from './parts.tsx'

const PLACES: Record<PiecePlace, string> = { 'top-left': 'Top left', top: 'Top', 'top-right': 'Top right', left: 'Left', right: 'Right', 'bottom-left': 'Bottom left', bottom: 'Bottom', 'bottom-right': 'Bottom right' }
const NAMES: Record<PieceId, string> = { party: 'Party', bar: 'Action bar', acting: 'Large picture', orders: 'Orders of the party', ready: 'Ready or not', turns: 'Order of turns', score: 'Score', quest: 'Quest', minimap: 'Small map', moment: 'This moment', pointer: 'Way to the quest', news: 'News', banner: 'Beginning and end of a fight', edge: 'Edge of the picture in a fight', aim: 'Card while aiming', hint: 'Words beside the pointer', keys: 'Line with the keys', messages: 'Messages' }

function Looks({ studio, desk }: { studio: Studio; desk: Desk }) {
  const now = desk.look ?? desk.saved
  const told = toldIn(studio)
  return (
    <div className="grid gap-1.5" role="group" aria-label="Look">
      {skinNames().map((id) => {
        const { name, doc, colors } = skinCalled(id)
        return (
          <button key={id} className="btn h-auto justify-start gap-2.5 py-2 text-left" aria-pressed={id === now} onClick={() => desk.wear(id)}>
            <i className="size-5 flex-none rounded-full border-2" style={{ background: colors?.night ?? '#0b1719', borderColor: colors?.lamp ?? '#ffcf7a' }} />
            <span className="min-w-0 whitespace-normal"><b>{name}</b>{id === desk.saved && <small className="ml-1.5 opacity-70">the game begins with it</small>}{doc && <small className="block opacity-80">{doc}</small>}</span>
          </button>
        )
      })}
      {desk.look === null && told !== null && skinOf(told) !== desk.saved && <p className="text-sm text-dim">The story has put on "{skinCalled(told).name}" by now. Restart shows how the game begins.</p>}
    </div>
  )
}
const summary = ({ at, size, hide }: PieceLayout): string => (hide ? 'hidden' : [at && PLACES[at].toLowerCase(), size && `${Math.round(size * 100)} %`].filter(Boolean).join(', ') || 'as it comes')
function Piece({ id, desk }: { id: PieceId; desk: Desk }) {
  const about: { doc: string; places: readonly PiecePlace[]; flows?: boolean; hides?: readonly string[] | null } = PIECES[id]
  const it = desk.piece(id)
  const set = (change: PieceLayout) => desk.place(id, change)
  const [x, y] = it.by ?? [0, 0]
  const number = (label: string, value: number, put: (value: number) => void) => <input type="number" className="field min-w-0" aria-label={`${NAMES[id]}: ${label}`} title={label} min={-60} max={60} step={0.5} value={value} onChange={(e) => { const n = e.target.valueAsNumber; if (Number.isFinite(n)) put(Math.max(-60, Math.min(60, n))) }} />
  return (
    <details className="rounded bg-ground/60 px-2.5 py-1.5" data-piece={id} onPointerEnter={() => desk.point(id)} onPointerLeave={() => desk.point(null)}>
      <summary className="flex items-baseline justify-between gap-2" title={about.doc}><span>{NAMES[id]}</span><small className="text-dim">{summary(it)}</small></summary>
      <div className="grid gap-1.5 pt-1.5">
        <p className="text-sm text-dim">{about.doc}.</p>
        {about.hides !== null && <label className="flex items-center gap-2"><input type="checkbox" checked={!it.hide} onChange={(e) => set({ hide: !e.target.checked })} />On the screen</label>}
        {about.places.length > 0 && !it.hide && <>
          <Field label="Place"><select className="field" value={it.at ?? ''} onChange={(e) => set({ at: (e.target.value || undefined) as PiecePlace | undefined })}><option value="">As it comes</option>{about.places.map((at) => <option key={at} value={at}>{PLACES[at]}</option>)}</select></Field>
          {it.at && <Field label="From there"><span className="grid grid-cols-2 gap-1.5">{number('Letters to the right', x, (n) => set({ by: [n, y] }))}{number('Letters down', y, (n) => set({ by: [x, n] }))}</span></Field>}
          {it.at && about.flows && <Field label="Lined up"><select className="field" value={it.flow ?? ''} onChange={(e) => set({ flow: (e.target.value || undefined) as PieceLayout['flow'] })}><option value="">As fits the place</option><option value="row">Beside each other</option><option value="column">Below each other</option></select></Field>}
          <Field label={`Size ${Math.round((it.size ?? 1) * 100)} %`}><input type="range" min={0.5} max={2} step={0.05} value={it.size ?? 1} onChange={(e) => set({ size: e.target.valueAsNumber })} /></Field>
        </>}
      </div>
    </details>
  )
}
function Page({ id, studio, desk, live }: { id: string; studio: Studio; desk: Desk; live: boolean }) {
  const { now, file, old } = desk.partOf(id, live && studio.parts.some((it) => it.id === id))
  return (
    <article className="grid gap-1.5 rounded bg-ground/60 px-2.5 py-2" data-part={id}>
      <div className="flex flex-wrap items-center gap-1.5">
        <h3 className="min-w-0 flex-1 font-bold">{id}</h3>
        {file ? (
          <>
            <button className="btn px-2.5" aria-pressed={now === 'ours'} disabled={!desk.canWrite || desk.busy} onClick={() => { if (now !== 'ours') void desk.choose(id, 'ours') }}>Ours</button>
            <button className="btn px-2.5" aria-pressed={now === 'own'} disabled={!desk.canWrite || desk.busy} onClick={() => { if (now !== 'own') void desk.choose(id, 'own') }}>Own</button>
            <button className="btn px-2.5" title={file} onClick={() => void studio.files?.show(file)}>File</button>
          </>
        ) : now === 'own' ? <small className="text-dim">own, from the code of the game or a mod</small> : desk.canWrite && <button className="btn px-2.5" disabled={desk.busy} title={`Writes ${`code/parts/${id}.tsx`} into the game and shows it instead of ours`} onClick={() => void desk.copy(id)}>Copy</button>}
      </div>
      <p className="text-sm text-dim">{docOf(id)}</p>
      {old && <p className="text-sm text-[#d9b45f]">Ours has changed since this copy was made. "pnpm check" says how to catch up.</p>}
    </article>
  )
}
/** `live`: whatever is saved shows by itself. */
export default function Dressing({ studio, desk, live }: { studio: Studio; desk: Desk; live: boolean }) {
  useEffect(() => { void desk.show() }, [desk])
  const [room, setRoom] = useState('')
  useEffect(() => {
    const look = () => setRoom(document.documentElement.dataset['room'] ?? '')
    look()
    addEventListener('resize', look)
    return () => removeEventListener('resize', look)
  }, [])
  const small = /\b(narrow|low)\b/.test(room)
  return (
    <section aria-label="Interface" className="panel no-keys absolute bottom-2 right-2 top-16 z-10 flex w-[min(380px,calc(100vw-16px))] flex-col gap-2 p-3">
      <div className="flex items-center gap-2"><h2 className="title flex-1 text-2xl">Interface</h2><button className="btn" onClick={() => desk.hide()}>Close</button></div>
      {studio.mode === 'edit' && <p className="flex items-center gap-2 text-dim"><span className="flex-1">The interface shows while the game is played.</span><button className="btn btn-main" onClick={() => studio.play()}>{studio.walks(studio.editor.scene) ? 'Play' : 'Fight'}</button></p>}
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <Section title="Look"><Looks studio={studio} desk={desk} /></Section>
        <Section title="Always on the screen">
          {desk.fault ? <p role="alert" className="rounded border-l-4 border-blood bg-ground/60 px-2.5 py-1.5">{desk.fault} <button className="underline" onClick={() => void studio.files?.show('interface/layout.yaml')}>Open the file</button></p> : <>
            {small && <p className="text-sm text-[#d9b45f]">This window is small. In small windows everything stands where the engine puts it, only what is hidden is hidden.</p>}
            {PIECE_IDS.map((id) => <Piece key={id} id={id} desk={desk} />)}
          </>}
        </Section>
        <Section title="Pages and windows" open={desk.pages}>
          <p className="text-sm text-dim">A copy is a file of the game that looks like ours until somebody changes it. What you choose here is written at once.</p>
          {!live && desk.canWrite && <p className="text-sm text-dim">Pages are code. They show when the Studio runs with "pnpm dev".</p>}
          {ORIGINALS.map((id) => <Page key={id} id={id} studio={studio} desk={desk} live={live} />)}
        </Section>
      </div>
      {desk.news && <p role="status" className="max-h-28 overflow-y-auto break-words rounded border-l-4 border-jade bg-ground/60 px-2.5 py-1.5 text-sm">{desk.news}</p>}
      {desk.dirty && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-sm text-dim">{desk.canWrite ? 'Only tried on so far.' : 'Only tried on. Nothing can be saved here.'}</span>
          <button className="btn" onClick={() => desk.takeBack()}>Take back</button>
          {desk.canWrite && <button className="btn btn-main" disabled={desk.busy} title="Writes game.yaml and interface/layout.yaml" onClick={() => void desk.save()}>Save</button>}
        </div>
      )}
    </section>
  )
}
