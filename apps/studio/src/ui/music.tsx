// Music while editing: what sounds where, areas with music of their own, and lists of tracks.
import { beginsAt, MUSIC_SCRIPTS, SILENCE, type MusicArea, type MusicChoice, type MusicList, type MusicSlot, type Param, type ParamKind, type ParamValue as Value, type SceneMusic } from '@fukuro/crpg'
import { useState } from 'react'
import { trackName } from '../game/lists.ts'
import { allTracks, hasTrack } from '../recordings.ts'
import { content, type Studio } from '../studio.ts'
import { Dialog, Field, Pick, Section, type Choice } from './parts.tsx'
import { percent, Slide, SoundFields } from './sound.tsx'

const TRACKS = allTracks()
const titleOf = (name: string) => name.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
const listTitle = (key: string, list: MusicList) => list.name ?? titleOf(key)
const namesIn = (studio: Studio): Choice[] => [
  { value: SILENCE, label: 'Silence' },
  ...Object.entries(studio.music.lists).map(([key, list]) => ({ value: key, label: `List: ${listTitle(key, list)}` })),
  ...TRACKS.filter((track) => !Object.hasOwn(studio.music.lists, track)).map((track) => ({ value: track, label: titleOf(track) })),
]
const scriptsOf = (studio: Studio) => [...new Map([...MUSIC_SCRIPTS, ...studio.music.scripts].map((script) => [script.name, script])).values()]

export function Listen({ studio, name }: { studio: Studio; name: string }) {
  if (name === '' || name === SILENCE || studio.mode !== 'edit') return null
  if (studio.music.box.now(name) === null) return <span className="text-sm text-dim">no recording</span>
  const on = studio.music.heard === name
  return <button type="button" className="btn px-2.5" aria-pressed={on} aria-label={`${on ? 'Stop' : 'Listen to'} ${titleOf(name)}`} title={on ? 'Stop' : 'Listen'} onClick={() => studio.listen(name)}>{on ? '■' : '▶'}</button>
}
function NamePick({ studio, label, value, empty, more = [], onPick }: { studio: Studio; label: string; value: string; empty?: string; more?: Choice[]; onPick: (value: string) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="min-w-0 flex-1"><Pick label={label} value={value} {...(empty === undefined ? {} : { empty })} options={[...namesIn(studio), ...more]} onPick={onPick} /></div>
      <Listen studio={studio} name={value.startsWith('script:') ? '' : value} />
    </div>
  )
}
export const START: Record<ParamKind, Value> = { music: SILENCE, text: '', number: 0, 'yes-no': false, color: '#ffffff', who: '' }
/** A field for something that code wants to know. */
export function ParamField({ studio, param, value, onChange }: { studio: Studio; param: Param; value: Value; onChange: (value: Value) => void }) {
  if (param.kind === 'yes-no') return <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={value === true} onChange={(e) => onChange(e.target.checked)} />{param.doc}</label>
  if (param.kind === 'music') return <Field label={param.doc}><NamePick studio={studio} label={param.doc} value={String(value)} onPick={onChange} /></Field>
  if (param.kind === 'color') return <Field label={param.doc}><input type="color" className="field p-1" aria-label={param.doc} value={String(value)} onChange={(e) => onChange(e.target.value)} /></Field>
  if (param.kind === 'who') return <Field label={param.doc}><Pick label={param.doc} value={String(value)} empty="Nobody" options={studio.editor.scene.creatures.map((c) => ({ value: c.key, label: studio.editor.prepared.state.creatures[studio.editor.prepared.ids[c.key] ?? '']?.name ?? c.key }))} onPick={onChange} /></Field>
  const number = param.kind === 'number'
  return <Field label={param.doc}><input key={String(value)} className="field" type={number ? 'number' : 'text'} step="any" defaultValue={String(value)} onBlur={(e) => { const now = number ? e.target.valueAsNumber : e.target.value; if (now !== value && !Number.isNaN(now)) onChange(now) }} /></Field>
}
/** One of the three kinds of music: a track, a list, silence, or a script with what it wants to know. */
function MusicPick({ studio, label, choice, empty, onChange }: { studio: Studio; label: string; choice: MusicChoice | undefined; empty: string; onChange: (choice: MusicChoice | undefined) => void }) {
  const scripts = scriptsOf(studio)
  const chosen = typeof choice === 'object' ? choice : null
  const script = chosen && scripts.find((it) => it.name === chosen.script)
  const pick = (value: string) => {
    if (!value.startsWith('script:')) return onChange(value === '' ? undefined : value)
    const { name, params } = scripts.find((it) => `script:${it.name}` === value)!
    onChange({ script: name, params: Object.fromEntries(Object.entries(params).map(([key, param]) => [key, param.default ?? START[param.kind]])) })
  }
  return (
    <>
      <Field label={label}><NamePick studio={studio} label={label} empty={empty} value={chosen ? `script:${chosen.script}` : (choice as string | undefined) ?? ''} onPick={pick} more={scripts.map((it) => ({ value: `script:${it.name}`, label: `Script: ${it.name}`, title: it.doc }))} /></Field>
      {chosen && (
        <div className="grid gap-1.5 border-l-2 border-line pl-2">
          <p className="text-sm text-dim">{script ? script.doc : `There is no script "${chosen.script}" here.`}</p>
          {script && Object.entries(script.params).map(([key, param]) => <ParamField key={key} studio={studio} param={param} value={chosen.params[key] ?? param.default ?? START[param.kind]} onChange={(value) => onChange({ ...chosen, params: { ...chosen.params, [key]: value } })} />)}
        </div>
      )}
    </>
  )
}
const SLOTS: [MusicSlot, string][] = [['calm', 'Calm'], ['fight', 'In a fight'], ['around', 'Always']]
function MusicFields({ studio, music = {}, empty, onChange }: { studio: Studio; music?: SceneMusic | undefined; empty: string; onChange: (slot: MusicSlot, choice: MusicChoice | undefined) => void }) {
  return SLOTS.map(([slot, label]) => <MusicPick key={slot} studio={studio} label={label} choice={music[slot]} empty={empty} onChange={(choice) => onChange(slot, choice)} />)
}

/** The music of the whole scene, its areas, and the way to the lists. */
export function MusicSection({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { scene } = editor
  const [lists, setLists] = useState(false)
  const areas = scene['music-areas']
  return (
    <Section title="Music">
      <MusicFields studio={studio} music={scene.music} empty="None" onChange={(slot, choice) => editor.edit((s) => {
        const { [slot]: _, ...rest } = s.music ?? {}
        const music = choice === undefined ? rest : { ...rest, [slot]: choice }
        if (Object.keys(music).length > 0) s.music = music
        else delete s.music
      })} />
      <Slide label="Loudness" title="How loud the music of this scene is" value={scene.music?.loud ?? 1} from={0} to={2} step={0.05} show={percent} onChange={(loud) => editor.edit((s) => { s.music = { ...s.music, loud } })} />
      <Field label="Begins at"><input id="scene-hour" key={scene.hour ?? 'none'} className="field" type="number" min={0} max={24} step={0.5} placeholder={String(beginsAt({ mood: scene.mood }, content))} defaultValue={scene.hour} title="What time it is when the game begins, 0 to 24" onBlur={(e) => {
        const hour = e.target.value === '' ? undefined : e.target.valueAsNumber
        if (hour === scene.hour || (hour !== undefined && !(hour >= 0 && hour <= 24))) return
        editor.edit((s) => { if (hour === undefined) delete s.hour; else s.hour = hour })
      }} /></Field>
      {areas.map((area, index) => <button key={area.key} className="btn justify-between" onClick={() => editor.select({ kind: 'music', index })}><span className="truncate">{area.name ?? titleOf(area.key)}</span><span className="text-sm text-dim">area</span></button>)}
      <div className="flex flex-wrap gap-2">
        <button className="btn" aria-pressed={editor.tool.type === 'music'} onClick={() => editor.use({ type: 'music' })}>Draw an area</button>
        <button className="btn" onClick={() => setLists(true)}>Lists of tracks</button>
        <button className="btn" aria-pressed={studio.mixerOpen} title="How loud each track is, in the whole game" onClick={() => studio.showMixer(!studio.mixerOpen)}>Mixer</button>
      </div>
      {lists && <MusicLists studio={studio} onClose={() => setLists(false)} />}
    </Section>
  )
}

export function AreaSheet({ studio, area, index }: { studio: Studio; area: MusicArea; index: number }) {
  const { editor } = studio
  const change = (edit: (it: MusicArea) => void) => editor.edit((s) => edit(s['music-areas'][index]!))
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">Music and sound area</h2>
      <p className="text-dim">What is said here counts while the leader of the party is inside. Where areas overlap, the smallest one counts. Drag it to move it, drag a corner to stretch it.</p>
      <Field label="Name"><input id="area-name" key={area.name} className="field" placeholder={titleOf(area.key)} defaultValue={area.name} onBlur={(e) => { const name = e.target.value.trim(); if (name !== (area.name ?? '')) change((it) => { if (name) it.name = name; else delete it.name }) }} /></Field>
      <MusicFields studio={studio} music={area.music} empty="As in the scene" onChange={(slot, choice) => change((it) => { if (choice === undefined) delete it.music[slot]; else it.music[slot] = choice })} />
      <Slide label="Loudness" title="How loud the music is in here. Until it is moved, as in the scene" value={area.music.loud ?? editor.scene.music?.loud ?? 1} from={0} to={2} step={0.05} show={percent} onChange={(loud) => change((it) => { it.music.loud = loud })} />
      <Section title="Sound"><SoundFields studio={studio} sound={area.sound} area={area.key} onChange={(sound) => change((it) => { if (sound) it.sound = sound; else delete it.sound })} /></Section>
      <Section title={`Pieces (${area.shapes.length})`}>
        {area.shapes.map((shape, i) => (
          <div key={i} className="flex items-center justify-between gap-2">
            <span className="text-dim">{shape.round ? `${shape.size[0]} across` : `${shape.size[0]} × ${shape.size[1]}`}</span>
            <label className="flex items-center gap-1.5"><input type="checkbox" className="size-5 accent-jade" checked={shape.round ?? false} onChange={(e) => change((it) => { if (e.target.checked) it.shapes[i]!.round = true; else delete it.shapes[i]!.round })} />Round</label>
            <button className="btn px-2" disabled={area.shapes.length === 1} aria-label={`Remove piece ${i + 1}`} onClick={() => change((it) => { it.shapes.splice(i, 1) })}>Remove</button>
          </div>
        ))}
        <div><button className="btn" onClick={() => editor.use({ type: 'music', area: area.key })}>Draw another piece</button></div>
      </Section>
      <div className="flex gap-2"><button className="btn" onClick={() => editor.select(null)}>Done</button><button className="btn" onClick={() => editor.remove()}>Remove the area</button></div>
    </div>
  )
}

export function MusicLists({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { lists } = studio.music
  const [open, setOpen] = useState<string | null>(Object.keys(lists)[0] ?? null)
  const [sure, setSure] = useState(false)
  const [name, setName] = useState('')
  const list = open === null ? undefined : lists[open]
  const put = (change: Partial<MusicList>) => void studio.setList(open!, { ...list!, ...change })
  const key = trackName(name)
  const taken = Object.hasOwn(lists, key) || TRACKS.includes(key) || key === SILENCE
  const show = (which: string | null) => { setOpen(which); setSure(false) }
  const add = () => {
    if (!key || taken) return
    void studio.setList(key, { name: name.trim(), order: 'in-turn', tracks: [] })
    show(key)
    setName('')
  }
  const move = (from: number, to: number) => { const tracks = [...list!.tracks]; tracks.splice(to, 0, ...tracks.splice(from, 1)); put({ tracks }) }
  return (
    <Dialog title="Lists of tracks" onClose={onClose} wide>
      <div className="grid gap-5 sm:grid-cols-[14rem_minmax(0,1fr)]">
        <div className="grid content-start gap-1.5">
          {Object.entries(lists).map(([it, { tracks, ...rest }]) => <button key={it} className="btn justify-between" aria-pressed={it === open} onClick={() => show(it)}><span className="truncate">{listTitle(it, { tracks, ...rest })}</span><span className="text-sm opacity-70">{tracks.length}</span></button>)}
          <form className="mt-1 flex gap-1.5" onSubmit={(e) => { e.preventDefault(); add() }}>
            <input className="field min-w-0 flex-1" aria-label="Name of a new list" placeholder="New list" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" disabled={!key || taken}>Add</button>
          </form>
          {key && taken && <p className="text-sm text-dim">Something else is called that already.</p>}
        </div>
        {open !== null && list ? (
          <div className="grid content-start gap-2">
            <div className="flex items-center gap-2"><h3 className="title min-w-0 flex-1 truncate text-2xl">{listTitle(open, list)}</h3><Listen studio={studio} name={open} /></div>
            <Field label="Order"><Pick label="Order" value={list.order} onPick={(order) => put({ order: order as MusicList['order'] })} options={[{ value: 'in-turn', label: 'One after the other' }, { value: 'shuffle', label: 'Shuffle' }]} /></Field>
            <ol className="grid gap-1.5">
              {list.tracks.map((track, i) => (
                <li key={`${i} ${track}`} className="flex items-center gap-1.5">
                  <span className="w-6 text-right tabular-nums text-dim">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{titleOf(track)}</span>
                  {hasTrack(track) ? null : <span className="text-sm text-dim">no recording</span>}
                  <button className="btn px-2.5" disabled={i === 0} aria-label={`${titleOf(track)} earlier`} onClick={() => move(i, i - 1)}>↑</button>
                  <button className="btn px-2.5" disabled={i === list.tracks.length - 1} aria-label={`${titleOf(track)} later`} onClick={() => move(i, i + 1)}>↓</button>
                  <button className="btn px-2" aria-label={`Take ${titleOf(track)} out`} onClick={() => put({ tracks: list.tracks.filter((_, n) => n !== i) })}>Remove</button>
                </li>
              ))}
            </ol>
            <Pick label="Add a track" value="" empty="Add a track" options={TRACKS.map((track) => ({ value: track, label: titleOf(track) }))} onPick={(track) => { if (track) put({ tracks: [...list.tracks, track] }) }} />
            <p className="text-dim">Recordings lie in the folder "music" of the game. New ones show when the Studio starts again.</p>
            <div><button className="btn" onClick={() => { if (!sure) return setSure(true); void studio.setList(open, null); show(Object.keys(lists).find((it) => it !== open) ?? null) }}>{sure ? 'Really delete this list' : 'Delete the list'}</button></div>
          </div>
        ) : <p className="text-dim">No list yet. Give one a name on the left. A list plays one track after the other, or shuffled, wherever a scene or an area names it.</p>}
      </div>
    </Dialog>
  )
}
