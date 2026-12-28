// The window for a painted portrait: a picture of one's own, a painted one, looks, the album, and the card.
import { fit, modelOf, PAINTERS, resize, STYLES, USUAL_FRAME, wordsFor, wordsToChange, writeCard, type Frame, type Portrait as Likeness } from '@fukuro/portraits'
import type { SceneCreature } from '@fukuro/crpg'
import { PartyCard, Portrait, type Face, type Picture } from '@fukuro/ui'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { blobOf, openPicture, takePart, tooLong, toPng } from '../intake.ts'
import { canPaint, connectElsewhere, connection, credit, disconnect, giveKey, paint, signIn, type Connection } from '../painter.ts'
import { fileName } from '../scene-file.ts'
import { download, keep, recall } from '../storage.ts'
import { looksToPaint } from '../game/looks.ts'
import { content, type Studio } from '../studio.ts'
import { Dialog, Field, Pick, Section } from './parts.tsx'

const dollars = (n: number) => `$${n < 0.1 ? n.toFixed(3).replace(/0$/, '') : n.toFixed(2)}`
const FILES = 'image/png,image/jpeg,image/webp,image/avif'

export function PortraitWindow({ studio, name, kin, face, back, portrait, standing, photo, character, onDone, onClose }: {
  studio: Studio; name: string; kin: string; face: Face; back?: string; portrait: Likeness | null; character?: SceneCreature | undefined
  /** What stands there until now, if it is no painted one. */
  standing?: Picture | undefined
  /** Takes a photo of the figure that can be a picture like any other. */
  photo?: () => Promise<string | null>
  onDone: (portrait: Likeness | null) => void; onClose: () => void
}) {
  const { album } = studio
  const [draft, setDraft] = useState(portrait)
  /** The picture as it was opened, as long as something of it is cut off. */
  const [raw, setRaw] = useState<{ bitmap: ImageBitmap; along: number } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const latest = useRef(draft)
  latest.current = draft
  const open = useRef(true)
  useEffect(() => { open.current = true; return () => { open.current = false } }, [])

  const say = (error: unknown) => setProblem(error instanceof Error ? error.message : String(error))
  /** Changes the portrait only as long as it still has the same first picture: painting takes a while. */
  const change = (edit: (now: Likeness) => Likeness) => { const now = latest.current; if (now) setDraft((latest.current = edit(now))) }
  const begin = (next: Likeness) => { setRaw(null); setDraft((latest.current = next)); setProblem(null) }

  const bringPicture = async (bitmap: ImageBitmap, along: number) => {
    const picture = await album.add(takePart(bitmap, along))
    const words = latest.current?.words
    begin({ picture, frame: raw?.bitmap === bitmap && latest.current ? latest.current.frame : USUAL_FRAME, ...(words ? { words } : {}) })
    if (tooLong(bitmap)) setRaw({ bitmap, along })
  }
  const bringFile = async (file: File) => {
    try {
      const card = file.type === 'image/png' ? await studio.readCard(new Uint8Array(await file.arrayBuffer())) : null
      if (card) return begin(card.portrait)
      const bitmap = await openPicture(file)
      // Faces are rather at the top.
      await bringPicture(bitmap, tooLong(bitmap) === 'high' ? 0.15 : 0.5)
    } catch (error) { say(error) }
  }
  const bringPhoto = async () => {
    try {
      const picture = await photo!()
      if (!picture) throw new Error('There is no photo of this figure.')
      begin({ picture: await album.add(picture), frame: USUAL_FRAME })
    } catch (error) { say(error) }
  }
  const bringLatest = useRef(bringFile)
  bringLatest.current = bringFile
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      if (file) { event.preventDefault(); void bringLatest.current(file) }
    }
    addEventListener('paste', paste)
    return () => removeEventListener('paste', paste)
  }, [])
  const saveCard = async (now: Likeness) => {
    try {
      const { key: _key, at: _at, portrait: _portrait, belongsTo: _belongs, ...rest } = character ?? ({} as SceneCreature)
      const pictures = Object.fromEntries([now.picture, ...Object.values(now.looks ?? {})].flatMap((id) => { const p = album.find(id); return p ? [[id, p]] : [] }))
      const card = writeCard(await toPng(pictures[now.picture]!), { name, portrait: now, pictures, ...(character ? { character: rest } : {}) })
      download(`${fileName(name)}.png`, new Blob([card], { type: 'image/png' }))
    } catch (error) { say(error) }
  }
  const shown = draft && album.find((draft.wearing && draft.looks?.[draft.wearing]) || draft.picture)

  return (
    <Dialog title={`Portrait of ${name}`} onClose={onClose} wide>
      <div className="grid items-start gap-6 md:grid-cols-[250px_minmax(0,1fr)]" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const [file] = e.dataTransfer.files; if (file) void bringFile(file) }}>
        <div className="grid gap-3 md:sticky md:top-0">
          {draft && shown
            ? <FrameEditor src={shown} frame={draft.frame} onChange={(frame) => change((p) => ({ ...p, frame }))} />
            : <div className="aspect-[5/7] overflow-hidden rounded"><Portrait face={face} picture={standing} name={name} {...(back ? { back } : {})} /></div>}
          {raw && <Field label={tooLong(raw.bitmap) === 'wide' ? 'Left or right' : 'Up or down'}><input id="portrait-part" type="range" min={0} max={1} step={0.05} value={raw.along} className="w-full accent-jade" onChange={(e) => { const along = Number(e.target.value); setRaw({ ...raw, along }); void bringPicture(raw.bitmap, along).catch(say) }} /></Field>}
          {draft && shown && (
            <div className="flex items-end gap-2" inert>
              <PartyCard id="preview" name={name} face={face} picture={{ src: shown, frame: draft.frame }} health={1} hp="" />
              <span className="h-[58px] w-[52px] flex-none overflow-hidden rounded"><Portrait face={face} picture={{ src: shown, frame: draft.frame }} name="" /></span>
              <span className="text-sm text-dim">In the party and in the order of turns</span>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-main flex-1" disabled={!draft} onClick={() => { if (draft) void album.remember(name, draft); onDone(draft) }}>Use this portrait</button>
            <button className="btn" disabled={!draft || !shown} title="A picture with the character inside. Open it here, or give it to a friend." onClick={() => { if (draft) void saveCard(draft) }}>Save as card</button>
            {portrait && <button className="btn" onClick={() => onDone(null)}>Back to the photo</button>}
          </div>
        </div>
        <div className="grid min-w-0 gap-1">
          {problem && <p role="alert" className="rounded border border-blood p-2">{problem}</p>}
          {photo && (
            <Section title="The photo from the portrait studio">
              <p className="text-dim">As a picture it stays as it is, whatever the figure looks like later. The painter can work on it, and a card can hold it.</p>
              <button className="btn justify-self-start" onClick={() => void bringPhoto()}>Begin with the photo</button>
            </Section>
          )}
          <Section title="A picture of your own">
            <p className="text-dim">Drop a picture here, paste it, or open a file. A portrait card works too. The picture stays on this computer.</p>
            <input id="portrait-file" type="file" className="max-w-full text-dim file:mr-3 file:min-h-[34px] file:cursor-pointer file:rounded file:border file:border-solid file:border-line file:bg-raised file:px-3 file:text-bone" accept={FILES} aria-label="Open a picture" onChange={(e) => { const [file] = e.target.files ?? []; if (file) void bringFile(file); e.target.value = '' }} />
          </Section>
          <Easel studio={studio} name={name} kin={kin} draft={draft} latest={latest} open={open} begin={begin} change={change} onProblem={setProblem} />
          {album.entries.length > 0 && (
            <Section title={`Album (${album.entries.length})`}>
              <ul className="flex flex-wrap gap-2">
                {album.entries.map((entry) => {
                  const src = album.find(entry.portrait.picture)
                  return src && (
                    <li key={entry.id} className="group/entry relative">
                      <button className="block h-[88px] w-[84px] overflow-hidden rounded aria-pressed:outline-2 aria-pressed:outline-jade" aria-pressed={draft?.picture === entry.portrait.picture} title={entry.name} aria-label={`Take the portrait of ${entry.name}`} onClick={() => begin(entry.portrait)}><Portrait face={face} picture={{ src, frame: entry.portrait.frame }} name="" /></button>
                      <button className="absolute right-0 top-0 grid size-6 place-items-center rounded-bl bg-ground/80 opacity-0 focus-visible:opacity-100 group-hover/entry:opacity-100" aria-label={`Take ${entry.name} out of the album`} onClick={() => void album.forget(entry.id).then(() => studio.say(null))}>×</button>
                    </li>
                  )
                })}
              </ul>
              {!album.lasting && <p className="text-dim">This browser keeps nothing here. Save a card to keep a portrait.</p>}
            </Section>
          )}
        </div>
      </div>
    </Dialog>
  )
}

/** The picture with the square over the face. Drag it, or use the arrow keys. */
function FrameEditor({ src, frame, onChange }: { src: string; frame: Frame; onChange: (frame: Frame) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const from = useRef<{ x: number; y: number; frame: Frame } | null>(null)
  const move = (x: number, y: number, start = frame) => onChange(fit({ ...start, x: start.x + x, y: start.y + y }))
  const STEPS: Record<string, [number, number]> = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.015], ArrowDown: [0, 0.015] }
  return (
    <>
      <div ref={box} className="relative aspect-[5/7] select-none overflow-hidden rounded">
        <img src={src} alt="" draggable={false} className="size-full object-cover" />
        <div
          role="group" tabIndex={0} aria-label="Square over the face. Move it with the arrow keys." className="absolute aspect-square cursor-move touch-none rounded-sm outline-2 outline-bone shadow-[0_0_0_999px_#0a050577] focus-visible:outline-jade"
          style={{ left: `${frame.x * 100}%`, top: `${frame.y * 100}%`, width: `${frame.side * 100}%` }}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY, frame } }}
          onPointerMove={(e) => { const start = from.current; if (!start) return; const size = box.current!.getBoundingClientRect(); move((e.clientX - start.x) / size.width, (e.clientY - start.y) / size.height, start.frame) }}
          onPointerUp={() => { from.current = null }} onPointerCancel={() => { from.current = null }}
          onKeyDown={(e) => { const step = STEPS[e.key]; if (step) { e.preventDefault(); move(...step) } }}
        />
      </div>
      <Field label="Size of the face"><input id="portrait-side" type="range" min={0.2} max={1} step={0.01} value={frame.side} className="w-full accent-jade" onChange={(e) => onChange(resize(frame, Number(e.target.value)))} /></Field>
    </>
  )
}

/** Painting: a new face, the same face changed, and looks. */
function Easel({ studio, name, kin, draft, latest, open, begin, change, onProblem }: {
  studio: Studio; name: string; kin: string; draft: Likeness | null; latest: { current: Likeness | null }; open: { current: boolean }
  begin: (portrait: Likeness) => void; change: (edit: (now: Likeness) => Likeness) => void; onProblem: (problem: string | null) => void
}) {
  const { album } = studio
  const [painterId] = useState(PAINTERS[0]!.id)
  const painter = PAINTERS.find((p) => p.id === painterId)!
  const { state, left, address, refresh, connect, take, leave } = useConnection(painterId, onProblem)
  const [order, setOrder] = useState(() => ({ style: STYLES[0]!.id, model: painter.models[0]!.id, count: 1, ...recall<object>('painting', {}) }))
  const set = (part: Partial<typeof order>) => { const next = { ...order, ...part }; setOrder(next); keep('painting', next) }
  const model = modelOf(painter, order.model) ?? painter.models[0]!
  const [words, setWords] = useState(draft?.words ?? '')
  const [same, setSame] = useState(false)
  const [tries, setTries] = useState<string[]>([])
  const [spent, setSpent] = useState(0)
  /** What is being painted right now: how many tries, and which looks. */
  const [busy, setBusy] = useState<string[]>([])
  const canKeep = draft !== null && model.priceAfter !== null
  const keeping = same && canKeep
  const price = keeping ? model.priceAfter! : model.price

  /** One picture, cut to size and in the album. Null if there was a problem. */
  const make = async (job: string, text: string, after?: string): Promise<string | null> => {
    setBusy((b) => [...b, job])
    onProblem(null)
    try {
      const { picture, cost } = await paint(painter.id, { model: model.id, words: text, ...(after ? { after } : {}) })
      if (cost !== null) setSpent((s) => s + cost)
      return await album.add(takePart(await openPicture(await blobOf(picture)), 0.5))
    } catch (error) {
      if (open.current) onProblem((error as Error).message)
      return null
    } finally {
      setBusy((b) => { const at = b.indexOf(job); return b.filter((_, i) => i !== at) })
      refresh()
    }
  }
  const paintNew = () => {
    const start = latest.current
    const after = keeping && start ? album.find(start.picture) : undefined
    const text = after ? wordsToChange(words) : wordsFor({ kin, words, style: order.style })
    for (let i = 0; i < order.count; i++) void make('try', text, after).then((picture) => {
      if (!picture) return
      const next: Likeness = { picture, frame: after && start ? start.frame : USUAL_FRAME, ...(words.trim() ? { words: words.trim() } : {}) }
      // What has been paid for is never lost, even if the window is closed meanwhile.
      void album.remember(name, next)
      if (!open.current) return
      setTries((t) => [...t, picture])
      begin(next)
    })
  }
  const all = looksToPaint(content)
  const paintLook = (id: string) => {
    const start = latest.current
    const after = start && album.find(start.picture)
    if (!start || !after) return
    void make(id, wordsToChange(all.find((l) => l.id === id)!.words), after).then((picture) => {
      if (!picture) return
      const add = (now: Likeness): Likeness => ({ ...now, looks: { ...now.looks, [id]: picture } })
      const entry = album.entries.find((e) => e.portrait.picture === start.picture)
      void album.remember(entry?.name ?? name, add(entry?.portrait ?? start))
      if (open.current && latest.current?.picture === start.picture) change(add)
    })
  }
  const missing = all.filter((l) => !draft?.looks?.[l.id] && !busy.includes(l.id))

  let easel: ReactNode
  if (!canPaint) easel = <p className="text-dim">Painting with AI works in the desktop program (<code>pnpm studio</code>) and with <code>pnpm dev</code>. On this page you can use pictures of your own.</p>
  else if (!state) easel = <p className="text-dim">Looking for the painter…</p>
  else if (!state.connected) easel = (
    <>
      <p>With {painter.name} you pay by the picture, a few cents each, from your own credit.</p>
      <p className="text-dim">{painter.privacy}</p>
      <div className="flex flex-wrap items-center gap-2">
        {(painter.signIn || connectElsewhere()) && <button className="btn btn-main" onClick={() => void connect()}>Connect with {painter.name}</button>}
        {address && <span className="text-dim">Agree in the page that has opened. No page? <a className="text-jade underline" href={address} target="_blank" rel="noreferrer">Open it here</a></span>}
      </div>
      {state.problem && <p>{state.problem}</p>}
      {!connectElsewhere() && <details><summary className="text-jade underline">Use a key instead</summary>
        <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; void take(String(new FormData(form).get('key'))).then(() => form.reset()) }}>
          <input id="painter-key" name="key" type="password" autoComplete="off" className="field" aria-label={`Key of ${painter.name}`} /><button className="btn">Connect</button>
        </form>
        <p className="pt-1 text-dim">You get one at <a className="text-jade underline" href={painter.site} target="_blank" rel="noreferrer">{new URL(painter.site).host}</a>. It stays on this computer, outside of scenes and saves.</p>
      </details>}
    </>
  )
  else easel = (
    <>
      {canKeep && <label className="flex items-center gap-2"><input id="same-face" type="checkbox" className="size-5 accent-jade" checked={same} onChange={(e) => setSame(e.target.checked)} />Keep this face and change something about it</label>}
      <label className="grid gap-1"><span className="text-dim">{keeping ? 'What shall change?' : `What do they look like? The painter already hears: ${kin}.`}</span>
        <textarea id="portrait-words" className="field h-24" value={words} maxLength={2000} placeholder={keeping ? 'She smiles, and wears a fur collar.' : 'A woman of forty, weathered face, copper braid, a scar through the left eyebrow.'} onChange={(e) => setWords(e.target.value)} /></label>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {!keeping && <Pick label="Style" value={order.style} onPick={(style) => set({ style })} options={STYLES.map((s) => ({ value: s.id, label: s.name }))} />}
        <div className="order-last sm:col-span-2"><Pick label="Model" value={model.id} onPick={(id) => set({ model: id })} options={painter.models.map((m) => ({ value: m.id, label: `${m.name}, ${dollars(keeping ? (m.priceAfter ?? m.price) : m.price)}, about ${m.seconds} s`, ...(m.note ? { title: m.note } : {}) }))} /></div>
        <Pick label="How many" value={String(order.count)} onPick={(n) => set({ count: Number(n) })} options={['1', '2', '3', '4'].map((n) => ({ value: n, label: n === '1' ? 'One picture' : `${n} to choose from` }))} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-main" disabled={busy.includes('try') || (keeping && !words.trim())} onClick={paintNew}>Paint for about {dollars(price * order.count)}</button>
        {busy.includes('try') && <Waiting count={busy.filter((b) => b === 'try').length} seconds={model.seconds} />}
      </div>
      {tries.length > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="Painted just now">{tries.map((id) => <button key={id} className="h-28 w-20 overflow-hidden rounded aria-pressed:outline-2 aria-pressed:outline-jade" aria-pressed={draft?.picture === id} aria-label="Take this one" onClick={() => { const entry = album.entries.find((e) => e.portrait.picture === id); if (entry) begin(entry.portrait) }}><img src={album.find(id)} alt="" className="size-full object-cover" /></button>)}</div>}
      <p className="text-dim">{painter.privacy}</p>
      <p className="flex flex-wrap items-center gap-x-3 text-dim"><span>{left === null ? 'Connected.' : `${dollars(left)} left at ${painter.name}.`}{spent > 0 && ` Spent here: ${dollars(spent)}.`}</span>{state.connected === 'kept' && <button className="text-jade underline" onClick={() => void leave()}>Disconnect</button>}</p>
    </>
  )
  const paintable = state?.connected && model.priceAfter !== null
  return (
    <>
      <Section title="Paint one with AI">{easel}</Section>
      {draft && (paintable || draft.looks) && (
        <Section title="Looks of the same face">
          <ul className="grid gap-2 sm:grid-cols-2">
            {all.filter((look) => paintable || draft.looks?.[look.id]).map((look) => {
              const id = draft.looks?.[look.id]
              const src = id && album.find(id)
              const worn = draft.wearing === look.id
              return (
                <li key={look.id} className="flex items-center gap-3 rounded bg-ground/60 p-1.5" data-look={look.id}>
                  <span className="grid h-16 w-14 flex-none place-items-center overflow-hidden rounded bg-raised">{src ? <Portrait face={{}} picture={{ src, frame: draft.frame }} name={look.name} /> : busy.includes(look.id) ? '…' : ''}</span>
                  <span className="grid min-w-0 gap-1"><b>{look.name}</b>
                    {busy.includes(look.id) ? <Waiting count={1} seconds={model.seconds} /> : src
                      ? <button className="btn px-2" aria-pressed={worn} onClick={() => change(({ wearing: _old, ...p }) => (worn ? p : { ...p, wearing: look.id }))}>{worn ? 'Shown always' : 'Show always'}</button>
                      : <button className="btn px-2" onClick={() => paintLook(look.id)}>Paint for {dollars(model.priceAfter!)}</button>}
                    {look.when && <span className="text-sm text-dim">Comes by itself when badly hurt</span>}
                  </span>
                </li>
              )
            })}
          </ul>
          {paintable && missing.length > 1 && <button className="btn justify-self-start" onClick={() => { for (const look of missing) paintLook(look.id) }}>Paint all {missing.length} for about {dollars(missing.length * model.priceAfter!)}</button>}
        </Section>
      )}
    </>
  )
}
function Waiting({ count, seconds }: { count: number; seconds: number }) {
  const [gone, setGone] = useState(0)
  useEffect(() => { const timer = setInterval(() => setGone((g) => g + 1), 1000); return () => clearInterval(timer) }, [])
  return <span role="status" className="text-dim">Painting{count > 1 ? ` ${count} pictures` : ''}, {gone} of about {seconds} s</span>
}

function useConnection(painter: string, onProblem: (problem: string | null) => void) {
  const [state, setState] = useState<Connection | null>(null)
  const [left, setLeft] = useState<number | null>(null)
  const [address, setAddress] = useState<string | null>(null)
  const refresh = () => { credit(painter).then(setLeft, () => setLeft(null)) }
  const see = (next: Connection) => {
    setState(next)
    if (next.connected) { setAddress(null); refresh() }
  }
  const fail = (error: unknown) => onProblem((error as Error).message)
  useEffect(() => { if (canPaint) connection(painter).then(see, () => setState({ connected: null, waiting: false, problem: 'The painter does not answer. Start the Studio anew.' })) }, [painter])
  // While the player is on the page of the service, look now and then whether they have agreed.
  useEffect(() => {
    if (!address) return
    const timer = setInterval(() => { connection(painter).then((next) => { if (!next.waiting) setAddress(null); see(next) }, () => {}) }, 1500)
    return () => clearInterval(timer)
  }, [address, painter])
  const connect = async () => {
    try {
      const elsewhere = connectElsewhere()
      if (elsewhere) return see(await elsewhere(painter))
      const page = await signIn(painter)
      setAddress(page)
      window.open(page, '_blank', 'noopener')
    } catch (error) { fail(error) }
  }
  return { state, left, address, refresh, connect, take: (key: string) => giveKey(painter, key).then(see, fail), leave: () => disconnect(painter).then(see, fail) }
}
