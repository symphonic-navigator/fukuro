// The workshop for movements: look at one on any figure, change it by hand or by numbers, write notes to it, copy it, and say who uses it.
import { isPerson, PEOPLE, recordings, TAIL_KINDS, WING_KINDS } from '@fukuro/assets-heroes'
import { EVERYBODY, EXTRAS, followersOf, keysOf, momentsOf, partOf, PARTS, POSES, stanceAt, type Extra, type Library, type PartId } from '@fukuro/movement'
import { Workbench, type Bench, type Look } from '@fukuro/render'
import { look } from '@fukuro/rules'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from 'react'
import { actorOf } from '../game/looks.ts'
import type { Scope } from '../movements.ts'
import { keep, recall } from '../storage.ts'
import { catalog, content, drawing, type Studio } from '../studio.ts'
import { HOLDS, isHold, type Tab, type Workshop } from '../workshop.ts'
import { Dialog } from './parts.tsx'

interface Model { who: string; name: string; look: Look }
/** The two plain bodies, and whoever in the open scene has one like them. */
function modelsOf({ editor: { scene, prepared } }: Studio): Model[] {
  const plain = Object.entries(PEOPLE).map(([asset, { name, clothes, hair }]): Model => ({ who: asset, name, look: { asset, clothes, style: hair } }))
  const there = look(prepared.state, content, (w) => scene.creatures.flatMap((entry): Model[] => {
    const id = prepared.ids[entry.key]
    if (!id) return []
    const { look, label } = actorOf(w, id, { x: 0, y: 0 })
    if (!isPerson(look.asset)) return []
    // Whatever they usually do, here they do what is being made.
    const { moves: _, movesAt: __, ...rest } = look as Look & { moves?: string; movesAt?: number }
    return [{ who: w.creature(id).name, name: label ?? entry.key, look: rest as Look }]
  }))
  return [...plain, ...there.filter((it, i) => there.findIndex((other) => other.who === it.who) === i)]
}
const shown = (unit: string, value: number) => (unit === '' ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10)
const POSE_WORDS: Record<string, string> = { idle: 'standing', walk: 'walking', run: 'running', talk: 'talking', swing: 'striking', shoot: 'shooting', cast: 'casting', hurt: 'being hit', dodge: 'dodging' }
const SPEEDS: [number, string][] = [[1, '1'], [0.5, '½'], [0.25, '¼'], [0.1, '⅒']]
const kinds = (list: readonly { id: string; name: string }[]) => list.map(({ id, name }) => <option key={id} value={id}>{name}</option>)

/** Draws anew a few times a second while the movement plays, for numbers that go along. */
function useSteps(on: boolean): void {
  const [, step] = useState(0)
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => step((n) => n + 1), 90)
    return () => clearInterval(timer)
  }, [on])
}
async function copy(text: string): Promise<boolean> { try { await navigator.clipboard.writeText(text); return true } catch { return false } }
function Copy({ text, children }: { text: () => string; children: ReactNode }) {
  const [done, setDone] = useState<string | null>(null)
  const act = async () => { const it = text(); if (await copy(it)) { setDone(''); setTimeout(() => setDone(null), 1500) } else setDone(it) }
  return <>
    <button className="btn" onClick={() => void act()}>{done === '' ? 'Copied' : children}</button>
    {done && <Dialog title="Copy this" onClose={() => setDone(null)}><textarea className="field h-64 font-mono text-sm" readOnly value={done} onFocus={(e) => e.target.select()} /></Dialog>}
  </>
}

function Shelf({ ws }: { ws: Workshop }) {
  const { all, state: { scopes } } = ws
  const about = (id: string) => { const it = all[id]!; return it.follows ? `follows ${all[it.follows]?.name}` : it.recording !== undefined ? 'recorded' : 'written' }
  const row = (id: string, deep: number): ReactNode => {
    const open = all[id]!.notes.filter((it) => !it.done).length
    return (
      <li key={id}>
        <button className="block w-full rounded px-2 py-1.5 text-left hover:bg-raised aria-[current=true]:bg-jade aria-[current=true]:text-[#0d211d]" style={{ marginLeft: deep * 14, width: `calc(100% - ${deep * 14}px)` }} aria-current={id === ws.id} onClick={() => ws.pick(id)}>
          <span className="flex items-baseline justify-between gap-2 font-bold"><span className="truncate">{all[id]!.name}{ws.changed(id) && ' •'}</span>{open > 0 && <span className="text-sm font-normal" title="Open notes">{open} ✎</span>}</span>
          <span className="block truncate text-sm opacity-75">{about(id)}{all[id]!.needs.length > 0 && `, with ${all[id]!.needs.join(' and ')}`}</span>
        </button>
      </li>
    )
  }
  const list = (scope: Scope) => {
    const mine = Object.keys(all).filter((id) => scopes[id] === scope)
    const walk = (id: string, deep: number): ReactNode[] => [row(id, deep), ...mine.filter((it) => all[it]!.follows === id).flatMap((it) => walk(it, deep + 1))]
    return mine.filter((id) => !all[id]!.follows || !mine.includes(all[id]!.follows)).flatMap((id) => walk(id, 0))
  }
  return (
    <nav aria-label="Movements" className="overflow-y-auto border-r border-line p-2 max-lg:hidden">
      <h3 className="px-2 pb-1 text-dim">For every game</h3><ul className="grid gap-0.5">{list('every')}</ul>
      {ws.ownGame && <><h3 className="px-2 pb-1 pt-3 text-dim">Only in this game</h3><ul className="grid gap-0.5">{list('game')}</ul>{!Object.values(scopes).includes('game') && <p className="px-2 text-sm text-dim">None yet. Duplicate one, or make a new one.</p>}</>}
    </nav>
  )
}

function Deck({ ws, extras }: { ws: Workshop; extras: readonly Extra[] }) {
  const { now, basis, all, id } = ws
  const pull = useRef<{ from: number; at: number; x: number; tag: string; moved: boolean } | { from: null } | null>(null)
  const percent = (t: number) => `${(t / basis.seconds) * 100}%`
  const timeAt = (e: PointerEvent<HTMLElement>) => { const box = e.currentTarget.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * basis.seconds }
  const down = (part: PartId | null) => (e: PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('[data-note]')) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    if (part) ws.part = part
    const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')
    if (!key) { pull.current = { from: null }; return ws.go(timeAt(e)) }
    const at = Number(key.dataset['key'])
    pull.current = { from: at, at, x: e.clientX, tag: `key ${performance.now()}`, moved: false }
    ws.go(at)
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const it = pull.current
    if (!it) return
    if (it.from === null) return ws.go(timeAt(e))
    if (!it.moved && Math.abs(e.clientX - it.x) < 4) return
    it.moved = true
    it.at = ws.shift(it.at, timeAt(e), it.tag)
  }
  const up = () => { if (pull.current) { pull.current = null; ws.release() } }
  const track = (part: PartId | null, children: ReactNode) => <div className="relative h-6 touch-none rounded bg-ground/70 pointer-coarse:h-9" onPointerDown={down(part)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>{children}</div>
  const marks = basis.marks
  return (
    <div className="relative grid grid-cols-[6rem_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-sm" data-deck>
      <span className="self-center text-dim">Moments</span>
      {track(null, <>
        {marks.map(({ at, name }) => <span key={name} className="absolute inset-y-0 border-l border-blood pl-1 leading-6 text-blood" style={{ left: percent(at) }}>{name}</span>)}
        {now.notes.map((note, i) => <button key={i} data-note title={note.text} aria-label={`Note: ${note.text}`} className={`absolute top-1/2 size-4.5 -translate-1/2 rounded-full border text-[11px] leading-none ${note.done ? 'border-line bg-raised text-dim' : 'border-ground bg-[#d9b45f] font-bold text-ground'}`} style={{ left: percent(note.at) }} onClick={() => ws.lookAt(i)}>{i + 1}</button>)}
      </>)}
      {PARTS.filter((it) => !it.extra || extras.includes(it.extra) || now.needs.includes(it.extra)).map((part) => {
        const own = part.channels.some(({ key }) => now.keys[key])
        return [
          <button key={part.id} className={`truncate rounded px-1 text-left ${ws.part === part.id ? 'bg-raised font-bold' : 'text-dim hover:text-bone'}`} aria-pressed={ws.part === part.id} onClick={() => ws.choose(part.id)}>{part.name}</button>,
          <div key={`${part.id} keys`} data-part={part.id}>{track(part.id, momentsOf(all, id, part.id).map((at, i) => (
            <i key={i} data-key={at} title={`${at.toFixed(2)} s${own ? '' : ', from the original'}`} className="absolute inset-y-0 w-4 -translate-x-1/2 cursor-ew-resize pointer-coarse:w-7" style={{ left: percent(at) }}>
              <span className={`absolute left-1/2 top-1/2 size-2.5 -translate-1/2 rotate-45 rounded-[2px] ${own ? '' : 'opacity-45'} ${ws.part === part.id ? (Math.abs(at - ws.t) < 0.012 ? 'bg-white outline-2 outline-jade' : 'bg-jade') : 'bg-dim'}`} />
            </i>)))}</div>,
        ]
      })}
      <div className="pointer-events-none absolute inset-y-0 left-[6.5rem] right-0"><i data-head className="absolute inset-y-0 w-px bg-blood" /></div>
    </div>
  )
}

function Change({ ws, onDuplicate }: { ws: Workshop; onDuplicate: () => void }) {
  useSteps(ws.playing)
  const { now, basis, all, id } = ws
  const part = partOf(ws.part)!
  const original = now.follows ? all[now.follows] : undefined
  const own = part.channels.some(({ key }) => now.keys[key])
  const recorded = basis.recording !== undefined && !part.extra
  const [mark, setMark] = useState('')
  const [sure, setSure] = useState(false)
  useEffect(() => setSure(false), [id])
  const followers = followersOf(all, id).length
  return (
    <div className="grid content-start gap-2">
      <h3 className="title text-2xl">{part.name}</h3>
      <p className="text-sm text-dim">{recorded ? 'This one is recorded. The numbers are corrections on top, and 0 leaves it as it is. A first correction holds from start to end. Set keys to have it only for a while.'
        : original && !own ? `As in "${original.name}". Change something, and this part has its own way.`
          : isHold(part.id) ? 'Pull at the light point in the picture, or change the numbers. A change makes a key at this moment.' : 'A change makes a key at this moment.'}</p>
      {part.channels.map(({ key, label, unit }) => {
        const [{ least, most }, value] = [ws.range(key), shown(unit, ws.value(key))]
        const told = keysOf(all, id, key) !== undefined
        return (
          <label key={key} className="grid grid-cols-[6.2rem_minmax(0,1fr)_5.3rem] items-center gap-2" title={told ? undefined : 'This movement says nothing about it yet'}>
            <span className={told ? '' : 'text-dim'}>{label}</span>
            <input type="range" className="w-full accent-jade" min={least} max={most} step={unit === '' ? 0.01 : 0.5} value={value} onChange={(e) => ws.slide(key, Number(e.target.value))} onPointerUp={() => ws.release()} onKeyUp={() => ws.release()} onBlur={() => ws.release()} />
            <span className="flex items-center gap-1"><input type="number" aria-label={`${label}, as a number`} className="field px-1 text-right tabular-nums" step={unit === '' ? 0.05 : 1} value={value} onChange={(e) => { if (e.target.value !== '') ws.slide(key, Number(e.target.value)) }} onBlur={() => ws.release()} /><span className="w-5 text-sm text-dim">{unit}</span></span>
          </label>
        )
      })}
      <div className="flex flex-wrap gap-1.5">
        <button className="btn" title="Keeps this part as it is now, at this moment (K)" onClick={() => ws.setKey()}>Set a key</button>
        <button className="btn" title="Takes the key of this moment away (Delete)" onClick={() => ws.dropKey()}>Remove key</button>
        <button className="btn" title={recorded ? 'No corrections for this part' : 'This part stays as it is now, all the time'} onClick={() => ws.flatten()}>{recorded ? 'As recorded' : 'Hold still'}</button>
        {original && own && part.channels.some(({ key }) => keysOf(all, now.follows!, key)) && <button className="btn" onClick={() => ws.followAgain()}>Follow again</button>}
      </div>
      <h3 className="border-t border-line pt-2 text-[17px] font-bold">The whole movement</h3>
      <label className="grid grid-cols-[6.2rem_minmax(0,1fr)] items-center gap-2"><span>Name</span><input key={id} className="field" defaultValue={now.name} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== now.name) ws.set({ name }) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
      {original ? <p className="text-sm text-dim">Length, rhythm and moments come from "{original.name}". <button className="underline" onClick={() => ws.pick(now.follows!)}>Open it</button></p> : <>
        {basis.recording === undefined && <label className="grid grid-cols-[6.2rem_minmax(0,1fr)_5.3rem] items-center gap-2"><span>Length</span>
          <input type="range" className="w-full accent-jade" min={0.2} max={8} step={0.05} value={basis.seconds} onChange={(e) => ws.stretch(Number(e.target.value))} onPointerUp={() => ws.release()} onKeyUp={() => ws.release()} onBlur={() => ws.release()} /><span className="text-right tabular-nums">{basis.seconds.toFixed(2)} s</span></label>}
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4.5 accent-jade" checked={basis.loop} onChange={(e) => ws.set({ loop: e.target.checked })} />Repeats without an end</label>
        <div className="flex flex-wrap items-center gap-1.5">
          {now.marks.map((it) => <button key={it.name} className="btn" title="Take this moment away" onClick={() => ws.set({ marks: now.marks.filter((other) => other !== it) })}>{it.name} {it.at.toFixed(2)} s ×</button>)}
          <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (mark.trim()) { ws.mark(mark.trim()); setMark('') } }}>
            <input className="field w-28" value={mark} placeholder="hits" aria-label="Name of this moment" onChange={(e) => setMark(e.target.value)} /><button className="btn" title='A blow lands at the moment "hits"' disabled={!mark.trim()}>Name this moment</button></form>
        </div>
      </>}
      {basis.recording === undefined && <div className="flex flex-wrap gap-1.5">
        <button className="btn" title="Chest, hands and head arrive a little later than the hips" onClick={() => ws.soften(0.04)}>Softer</button>
        <button className="btn" title="They arrive earlier" onClick={() => ws.soften(-0.04)}>Stiffer</button></div>}
      <div className="flex flex-wrap gap-1.5">
        <button className="btn" onClick={onDuplicate}>Duplicate</button>
        {ws.saved.all[id] && ws.changed(id) && <button className="btn" onClick={() => ws.asSaved()}>As it was saved</button>}
        <button className="btn" onClick={() => { if (sure) ws.remove(); else setSure(true) }}>{sure ? (followers > 0 ? `Really? ${followers} that follow keep what they have` : 'Really? Click again') : 'Delete'}</button>
      </div>
    </div>
  )
}

function Notes({ ws }: { ws: Workshop }) {
  const [text, setText] = useState('')
  const [by, setBy] = useState(() => recall('note-by', 'me'))
  const { now } = ws
  const say = () => { if (text.trim()) { ws.note(text.trim(), by.trim() || 'me'); setText('') } }
  return (
    <div className="grid content-start gap-2">
      <h3 className="title text-2xl">Notes</h3>
      <p className="text-sm text-dim">Say what bothers you, at the moment where it does. Whoever corrects it finds the place.</p>
      <textarea className="field h-20" value={text} placeholder={`At ${ws.t.toFixed(2)} s, ${partOf(ws.part)!.name.toLowerCase()}: …`} onFocus={() => ws.play(false)} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) say() }} />
      <div className="flex gap-1.5">
        <button className="btn btn-main" disabled={!text.trim()} onClick={say}>Add the note</button>
        <label className="flex min-w-0 items-center gap-1.5"><span className="text-dim">from</span><input className="field" value={by} onChange={(e) => { setBy(e.target.value); keep('note-by', e.target.value) }} /></label>
      </div>
      <ol className="grid gap-1.5">
        {now.notes.map((note, i) => (
          <li key={i} className={`grid gap-1 rounded bg-ground/60 p-2 ${note.done ? 'opacity-60' : ''}`}>
            <button className="text-left text-sm text-jade underline-offset-2 hover:underline" onClick={() => ws.lookAt(i)}>{i + 1}. {note.at.toFixed(2)} s, {partOf(note.part)!.name.toLowerCase()}, from {note.by}</button>
            <p className={note.done ? 'line-through' : ''}>{note.text}</p>
            <div className="flex gap-1.5"><button className="btn" onClick={() => { const { done, ...rest } = note; ws.set({ notes: now.notes.map((it, k) => (k === i ? (done ? rest : { ...rest, done: true }) : it)) }) }}>{note.done ? 'Open again' : 'Done'}</button><button className="btn" onClick={() => ws.changeNote(i, null)}>Remove</button></div>
          </li>))}
      </ol>
      {now.notes.length > 0 && <Copy text={() => ws.forClaude()}>Copy for Claude</Copy>}
    </div>
  )
}
function Figures({ ws, models }: { ws: Workshop; models: readonly Model[] }) {
  const { uses } = ws.state
  const people = [{ who: EVERYBODY, name: 'Everybody' }, ...models.map(({ who, name }) => ({ who, name: who in PEOPLE ? `Every ${name.toLowerCase()}` : name }))]
  const others = Object.keys(uses).filter((who) => !people.some((it) => it.who === who)).map((who) => ({ who, name: who }))
  return (
    <div className="grid content-start gap-2">
      <h3 className="title text-2xl">Figures</h3>
      <p className="text-sm text-dim">Who uses "{ws.now.name}", and for what. A name goes before a kind, and that before everybody.{ws.now.needs.length > 0 && ` Whoever has no ${ws.now.needs.join(' and no ')} does the rest of it.`}</p>
      {[...people, ...others].map(({ who, name }) => {
        const mine = Object.entries(uses[who] ?? {}).find(([, id]) => id === ws.id)?.[0] ?? ''
        const rest = Object.entries(uses[who] ?? {}).filter(([, id]) => id !== ws.id)
        return (
          <label key={who} className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-2">
            <span className="min-w-0"><span className="block truncate">{name}</span>{rest.length > 0 && <span className="block text-sm text-dim">{rest.map(([pose, id]) => `${POSE_WORDS[pose] ?? pose}: ${ws.all[id]?.name ?? id}`).join(', ')}</span>}</span>
            <select className="field" value={mine} onChange={(e) => ws.give(who, e.target.value || null)}><option value="">not used</option>{POSES.map((pose) => <option key={pose} value={pose}>{POSE_WORDS[pose] ?? pose}</option>)}</select>
          </label>
        )
      })}
      <p className="text-sm text-dim">Only figures shaped by sliders take movements. Others have clips of their own.</p>
    </div>
  )
}
/** Name, kind and place of a new movement. */
function Making({ ws, copies, onClose }: { ws: Workshop; copies: boolean; onClose: () => void }) {
  const { now, id } = ws
  const [name, setName] = useState(copies ? `${now.name}, copy` : '')
  const [follows, setFollows] = useState(true)
  const [needs, setNeeds] = useState<readonly Extra[]>(now.needs)
  const [scope, setScope] = useState<Scope>(ws.ownGame ? 'game' : 'every')
  // One for every game cannot lean on something that only this game has.
  const tied = copies && follows && ws.state.scopes[id] === 'game'
  const make = () => {
    const [called, where] = [name.trim() || 'New movement', tied ? 'game' : scope]
    if (copies) ws.duplicate({ name: called, follows, needs, scope: where })
    else ws.begin(called, where)
    onClose()
  }
  const has = (it: Extra) => partOf(it)!.channels.some(({ key }) => keysOf(ws.all, id, key))
  return (
    <Dialog title={copies ? `Duplicate "${now.name}"` : 'A new movement'} onClose={onClose}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); make() }}>
        <label className="grid gap-1"><span className="text-dim">Name</span><input className="field" autoFocus value={name} placeholder="Wave with both hands" onChange={(e) => setName(e.target.value)} /></label>
        {copies && <>
          <div className="grid gap-1.5" role="radiogroup" aria-label="The copy">
            <label className="flex gap-2"><input type="radio" className="mt-1 accent-jade" checked={follows} onChange={() => setFollows(true)} /><span><b>Follows its original</b><span className="block text-sm text-dim">You change only what is different. Everything else goes along when the original changes.</span></span></label>
            <label className="flex gap-2"><input type="radio" className="mt-1 accent-jade" checked={!follows} onChange={() => setFollows(false)} /><span><b>Stands on its own</b><span className="block text-sm text-dim">It takes everything with it, and later changes to the original do not reach it.</span></span></label>
          </div>
          <div className="flex flex-wrap gap-4"><span className="text-dim">It also moves</span>{EXTRAS.map((it) => <label key={it} className="flex items-center gap-2"><input type="checkbox" className="size-4.5 accent-jade" checked={has(it) || needs.includes(it)} disabled={has(it)} onChange={(e) => setNeeds(e.target.checked ? [...needs, it] : needs.filter((other) => other !== it))} />{it === 'tail' ? 'a tail' : it}</label>)}</div>
        </>}
        {ws.ownGame && <label className="grid gap-1"><span className="text-dim">For</span><select className="field" disabled={tied} value={tied ? 'game' : scope} onChange={(e) => setScope(e.target.value as Scope)}><option value="game">this game only</option><option value="every">every game</option></select></label>}
        <div><button className="btn btn-main">{copies ? 'Duplicate' : 'Make it'}</button></div>
      </form>
    </Dialog>
  )
}

export default function Movements({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const ws = studio.workshop!
  useSyncExternalStore(ws.subscribe, ws.seen)
  const dialog = useRef<HTMLDialogElement>(null)
  const room = useRef<HTMLDivElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const clock = useRef<HTMLOutputElement>(null)
  const bench = useRef<Workbench | null>(null)
  const models = useMemo(() => modelsOf(studio), [studio])
  const [view, setView] = useState(() => ({ who: 'figure.person-woman', wings: '', tail: '', before: false, path: true, skeleton: false, ...recall<object>('workshop-view', {}) }))
  const [news, setNews] = useState<{ text: string; bad?: boolean } | null>(null)
  const [making, setMaking] = useState<'copy' | 'new' | null>(null)
  const [ready, setReady] = useState(false)
  const [unable, setUnable] = useState(false)
  const set = (more: Partial<typeof view>) => setView((now) => { const next = { ...now, ...more }; keep('workshop-view', next); return next })
  const model = models.find((it) => it.who === view.who) ?? models[0]!
  const extras = EXTRAS.filter((it) => view[it] !== '')
  const wanted: Look = { ...model.look, ...(view.wings ? { wings: view.wings } : {}), ...(view.tail ? { tail: view.tail } : {}) } as Look
  /** What the picture asks for, without waiting for the page. */
  const now = useRef(view)
  now.current = view

  useEffect(() => {
    dialog.current!.showModal()
    let gone = false
    // The scene behind it rests, so that one picture has the graphics chip for itself.
    studio.rest(true)
    const last = recall<{ id: string } | null>('workshop', null)
    if (last) ws.id = last.id
    let clockwork = 0
    let drawn = ''
    const frame = (dt: number): Bench => {
      ws.tick(dt)
      clockwork += dt * (ws.playing ? ws.speed : 0)
      const mover = bench.current?.figure?.mover
      const { path, before, skeleton } = now.current
      if (!mover || !ws.now) return { stance: null, seconds: clockwork, before: null, path: null, holds: [], skeleton: false }
      const { seconds } = ws.basis
      const at = Math.min(ws.t, seconds)
      page.current?.querySelector<HTMLElement>('[data-head]')?.style.setProperty('left', `${(at / seconds) * 100}%`)
      if (clock.current) clock.current.textContent = `${at.toFixed(2)} / ${seconds.toFixed(2)} s`
      const key = `${ws.version} ${path} ${ws.id} ${ws.part} ${bench.current!.built}`
      const fresh = key !== drawn && !ws.playing || (ws.playing && drawn.split(' ').slice(1).join() !== key.split(' ').slice(1).join())
      if (fresh) drawn = key
      return {
        stance: stanceAt(ws.all, ws.id, at, mover), seconds: clockwork, before: before ? ws.before(mover) : null, skeleton,
        path: !fresh ? null : path ? ws.path(mover) : { way: [], keys: [] },
        holds: ws.playing ? [] : HOLDS.map(({ part, bone }) => ({ bone, chosen: part === ws.part })),
      }
    }
    void (async () => {
      await ws.open(await recordings())
      if (gone) return
      setReady(true)
      const made = await Workbench.create(catalog, { forceWebGL: drawing.webgl, onLost: () => setUnable(true) })
      if (gone) return made.dispose()
      bench.current = made
      const partAt = (bone: string) => HOLDS.find((it) => it.bone === bone)!.part
      made.hands = {
        frame, letGo: () => ws.letGo(),
        grab: (bone) => { const mover = made.figure?.mover; if (mover) ws.grab(partAt(bone), mover) },
        pull: (by) => { const mover = made.figure?.mover; if (mover) ws.pull(by, mover) },
      }
      made.enter(room.current!)
      setLook((n) => n + 1)
    })().catch((error: unknown) => { console.error(error); setUnable(true) })
    return () => {
      gone = true
      bench.current?.dispose()
      bench.current = null
      studio.rest(false)
    }
  }, [studio, ws])
  const [looked, setLook] = useState(0)
  const key = JSON.stringify(wanted)
  useEffect(() => { bench.current?.show(wanted) }, [key, looked])
  useEffect(() => { if (ready) keep('workshop', { id: ws.id }) }, [ready, ws.id])
  // What moves a tail shall be seen on one.
  useEffect(() => {
    const more = Object.fromEntries((ws.all[ws.id]?.needs ?? []).filter((it) => view[it] === '').map((it) => [it, it === 'tail' ? 'cat' : 'feather']))
    if (Object.keys(more).length > 0) set(more)
  }, [ws.id, ready])

  const save = async () => { const { ok, text } = await ws.save(); setNews({ text, bad: !ok }) }
  useEffect(() => {
    if (!news || news.bad) return
    const timer = setTimeout(() => setNews(null), 4000)
    return () => clearTimeout(timer)
  }, [news])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement
      const [ctrl, key] = [e.ctrlKey || e.metaKey, e.key.toLowerCase()]
      const act = (what: () => void) => { e.preventDefault(); e.stopPropagation(); what() }
      if (e.type === 'keyup' && key !== ' ') return
      if (ctrl && key === 's') return act(() => void save())
      if (document.querySelectorAll('dialog[open]').length > 1 || at.closest('textarea, select, input:not([type=range]):not([type=checkbox])')) return
      if (ctrl && key === 'z') return act(() => (e.shiftKey ? ws.redo() : ws.undo()))
      if (ctrl && key === 'y') return act(() => ws.redo())
      if (ctrl || e.altKey) return
      if (at.closest('input')) return
      // Buttons are for Enter here, or the last one that was clicked would swallow the space bar.
      if (key === ' ') return act(() => { if (e.type === 'keydown' && !e.repeat) ws.play() })
      if (key === 'arrowleft') return act(() => ws.step(-1))
      if (key === 'arrowright') return act(() => ws.step(1))
      if (key === 'k') return act(() => ws.setKey())
      if (key === 'delete' || key === 'backspace') return act(() => ws.dropKey())
    }
    addEventListener('keydown', keys, true)
    addEventListener('keyup', keys, true)
    return () => { removeEventListener('keydown', keys, true); removeEventListener('keyup', keys, true) }
  }, [ws])
  const close = () => { keep('workshop', null); onClose() }
  const there = ready && ws.now !== undefined
  const lacks = there ? ws.now.needs.filter((it) => !extras.includes(it)) : []
  const silent = there ? ws.silent(extras) : []
  const options = (scope: Scope, all: Library) => Object.keys(all).filter((id) => ws.state.scopes[id] === scope).map((id) => <option key={id} value={id}>{all[id]!.name}</option>)
  const TABS: [Tab, string][] = [['change', 'Change'], ['notes', 'Notes'], ['figures', 'Figures'], ['file', 'File']]
  const toggle = (name: 'before' | 'path' | 'skeleton', text: string, title: string) => <button className="btn" aria-pressed={view[name]} title={title} onClick={() => set({ [name]: !view[name] })}>{text}</button>
  return (
    <dialog ref={dialog} aria-label="Movements" className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-panel p-0" onClose={(e) => { if (e.target === dialog.current) close() }}>
      <div ref={page} className="flex h-full flex-col">
        <header className="flex flex-none flex-wrap items-center gap-1.5 border-b border-line p-2">
          <h2 className="title px-2 text-2xl max-lg:hidden">Movements</h2>
          {there && <>
            <select className="field w-44 lg:hidden" aria-label="Movement" value={ws.id} onChange={(e) => ws.pick(e.target.value)}><optgroup label="For every game">{options('every', ws.all)}</optgroup>{ws.ownGame && <optgroup label="Only in this game">{options('game', ws.all)}</optgroup>}</select>
            <button className="btn" onClick={() => setMaking('new')}>New</button>
            <button className="btn" onClick={() => setMaking('copy')}>Duplicate</button>
            <button className="btn px-2.5" disabled={!ws.canUndo} onClick={() => ws.undo()} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
            <button className="btn px-2.5" disabled={!ws.canRedo} onClick={() => ws.redo()} title="Redo (Ctrl+Y)" aria-label="Redo">↷</button>
            <button className="btn btn-main" disabled={!ws.dirty} title="Ctrl + S" onClick={() => void save()}>Save</button>
          </>}
          <span role="status" className={`min-w-0 flex-1 truncate px-2 ${news?.bad ? 'text-blood' : 'text-dim'}`}>{news?.text ?? (ws.problems.length > 0 ? <span className="text-blood" title={ws.problems.join('\n')}>movements/{ws.problems[0]}</span> : ws.dirty ? 'Not saved yet. The game moves like this once you save.' : '')}</span>
          <button className="btn ml-auto" onClick={close}>Close</button>
        </header>
        <div className="grid min-h-0 flex-1 max-lg:block max-lg:overflow-y-auto lg:grid-cols-[15rem_minmax(0,1fr)_23rem]">
          {there ? <Shelf ws={ws} /> : <span className="max-lg:hidden" />}
          <main className="flex min-h-0 min-w-0 flex-col">
            <div className="flex flex-none flex-wrap items-center gap-1.5 p-2">
              <select className="field w-26" aria-label="Seen on" title="Who does it" value={model.who} onChange={(e) => set({ who: e.target.value })}>{models.map((it) => <option key={it.who} value={it.who}>{it.name}</option>)}</select>
              <select className="field w-29" aria-label="Wings" value={view.wings} onChange={(e) => set({ wings: e.target.value })}><option value="">No wings</option>{kinds(WING_KINDS)}</select>
              <select className="field w-24" aria-label="Tail" value={view.tail} onChange={(e) => set({ tail: e.target.value })}><option value="">No tail</option>{kinds(TAIL_KINDS)}</select>
              <span className="h-6 w-px bg-line max-sm:hidden" />
              {toggle('before', 'Before', 'How it was before your changes, as a pale figure')}{toggle('path', 'Path', 'The way of the chosen hand or foot. Light points are keys.')}{toggle('skeleton', 'Skeleton', 'The bones')}
              <span className="h-6 w-px bg-line max-sm:hidden" />
              {(['front', 'side', 'back'] as const).map((side) => <button key={side} className="btn px-2.5 capitalize" onClick={() => bench.current?.look(side)}>{side}</button>)}
            </div>
            <div ref={room} className="relative min-h-0 flex-1 overflow-hidden bg-[#241a1c] max-lg:h-[46dvh] max-lg:flex-none">
              {unable && <p className="absolute inset-0 grid place-items-center p-6 text-center">The picture could not be drawn, or it was lost. Close this window and open it again.</p>}
              {(lacks.length > 0 || silent.length > 0) && <p className="pointer-events-none absolute inset-x-0 bottom-0 bg-ground/70 px-3 py-1 text-sm">{lacks.length > 0 ? `This movement also moves ${lacks.map((it) => (it === 'tail' ? 'a tail' : it)).join(' and ')}. This figure has none, so that is left out.` : `"${ws.now.name}" says nothing about the ${silent.join(' and the ')}, so ${silent.length > 1 || silent[0] === 'wings' ? 'they move' : 'it moves'} by ${silent.length > 1 || silent[0] === 'wings' ? 'themselves' : 'itself'}. Choose that part below to change it.`}</p>}
            </div>
            {there && <div className="grid flex-none gap-2 border-t border-line p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button className="btn w-20" title="Space" onClick={() => ws.play()}>{ws.playing ? 'Pause' : 'Play'}</button>
                <button className="btn px-2.5" title="One frame back (Left)" aria-label="One frame back" onClick={() => ws.step(-1)}>‹</button><button className="btn px-2.5" title="One frame on (Right)" aria-label="One frame on" onClick={() => ws.step(1)}>›</button>
                <output ref={clock} className="w-28 text-center tabular-nums" />
                {SPEEDS.map(([speed, text]) => <button key={speed} className="btn px-2.5" title={speed === 1 ? 'As fast as in the game' : 'Slower'} aria-pressed={ws.speed === speed} onClick={() => { ws.speed = speed; ws.touch() }}>{text}</button>)}
              </div>
              <Deck ws={ws} extras={extras} />
            </div>}
          </main>
          {there && <aside className="min-h-0 border-l border-line p-3 max-lg:border-l-0 max-lg:border-t lg:overflow-y-auto">
            <div role="tablist" className="mb-3 flex gap-1">{TABS.map(([tab, text]) => <button key={tab} role="tab" className="btn flex-1 px-1" aria-selected={ws.tab === tab} onClick={() => { ws.tab = tab; ws.touch() }}>{text}</button>)}</div>
            {ws.tab === 'change' ? <Change ws={ws} onDuplicate={() => setMaking('copy')} /> : ws.tab === 'notes' ? <Notes key={ws.id} ws={ws} /> : ws.tab === 'figures' ? <Figures ws={ws} models={models} /> : (
              <div className="grid gap-2"><h3 className="title text-2xl">File</h3><p className="text-sm text-dim">movements/{ws.id}.yaml. This is all a movement is. Claude reads and writes the same file.</p>
                <pre className="overflow-x-auto rounded bg-ground p-2 text-[13px] leading-snug">{ws.file()}</pre><div className="flex flex-wrap gap-1.5"><Copy text={() => ws.file()}>Copy the file</Copy><Copy text={() => ws.forClaude()}>Copy for Claude</Copy></div></div>)}
          </aside>}
        </div>
      </div>
      {making && <Making ws={ws} copies={making === 'copy'} onClose={() => setMaking(null)} />}
    </dialog>
  )
}
