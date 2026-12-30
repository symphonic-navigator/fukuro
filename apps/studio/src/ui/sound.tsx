// The sound of a place while editing: what never stops, what is heard now and then, the room with its equalizer and echo, and the weather.
import { roomOf, type Ducking, type Noise, type Room, type RoomChoice, type Soundscape, type Weather } from '@fukuro/crpg'
import { useState, type ReactNode } from 'react'
import { allSounds } from '../recordings.ts'
import { clap, playSound } from '../sound.ts'
import type { Studio } from '../studio.ts'
import { Dialog, Field, Pick, Section, type Choice } from './parts.tsx'

const titleOf = (name: string) => name.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
const SOUNDS: Choice[] = allSounds().map((value) => ({ value, label: titleOf(value) }))
export const percent = (value: number) => `${Math.round(value * 100)} %`
const seconds = (value: number) => `${value} s`
const decibels = (value: number) => `${value > 0 ? '+' : ''}${value} dB`
const hertz = (value: number) => (value >= 1000 ? `${Math.round(value / 100) / 10} kHz` : `${value} Hz`)

/** A slider that counts when it is let go, so that one move is one step to take back. */
export function Slide({ label, value, from, to, step, show = String, title, onTry, onChange }: { label: string; value: number; from: number; to: number; step: number; show?: (value: number) => string; title?: string; /** Called while it moves. */ onTry?: (value: number) => void; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null)
  const now = draft ?? value
  const done = () => { if (draft !== null && draft !== value) onChange(draft); setDraft(null) }
  return (
    <label className="grid grid-cols-[6.5rem_minmax(0,1fr)_4rem] items-center gap-2" title={title}>
      <span className="text-dim">{label}</span>
      <input type="range" className="w-full accent-jade" min={from} max={to} step={step} value={now} aria-valuetext={show(now)} onChange={(e) => { setDraft(e.target.valueAsNumber); onTry?.(e.target.valueAsNumber) }} onPointerUp={done} onKeyUp={done} onBlur={done} />
      <span className="text-right text-sm tabular-nums text-dim">{show(now)}</span>
    </label>
  )
}
const Listen = ({ sound, loud = 1, muffle }: { sound: string; loud?: number; muffle?: number | undefined }) =>
  <button type="button" className="btn px-2.5" aria-label={`Listen to ${titleOf(sound)}`} title="Listen, in the room of what is being heard" disabled={!SOUNDS.some((it) => it.value === sound)} onClick={() => playSound(sound, { loud, ...(muffle === undefined ? {} : { muffle }) })}>▶</button>
const Head = ({ name, children }: { name: string; children?: ReactNode }) => (
  <div className="flex items-center gap-1.5"><b className="min-w-0 flex-1 truncate">{titleOf(name)}</b>{!SOUNDS.some((it) => it.value === name) && <span className="text-sm text-dim">no recording</span>}{children}</div>
)
const Card = ({ children }: { children: ReactNode }) => <div className="grid gap-1 border-l-2 border-line pl-2">{children}</div>
const MUFFLES: Choice[] = [{ value: '', label: 'Clear' }, { value: '3000', label: 'A little dull' }, { value: '1200', label: 'Behind a door' }, { value: '600', label: 'Behind a wall' }]
const HOURS: Choice[] = [{ value: '', label: 'Always' }, { value: '6,20', label: 'By day' }, { value: '20,6', label: 'By night' }]
/** What both kinds of sounds can say. */
function Extras({ muffle, hours, onChange }: { muffle: number | undefined; hours: [number, number] | undefined; onChange: (change: { muffle?: number | undefined; hours?: [number, number] | undefined }) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <Pick label="How clear it is" value={muffle === undefined ? '' : String(muffle)} options={MUFFLES} onPick={(v) => onChange({ muffle: v === '' ? undefined : Number(v), hours })} />
      <Pick label="When it is heard" value={hours?.join() ?? ''} options={HOURS} onPick={(v) => onChange({ muffle, hours: v === '' ? undefined : v.split(',').map(Number) as [number, number] })} />
    </div>
  )
}
/** Without the fields that say nothing. */
const said = <T extends object>(it: T): T => Object.fromEntries(Object.entries(it).filter(([, value]) => value !== undefined)) as T

/** Everything a scene or an area can say. `area`: its key. What it leaves out is as in the scene. */
export function SoundFields({ studio, sound = {}, area, onChange }: { studio: Studio; sound?: Soundscape | undefined; area?: string; onChange: (sound: Soundscape | undefined) => void }) {
  const put = (change: { [K in keyof Soundscape]?: Soundscape[K] | undefined }) => { const next = said({ ...sound, ...change }) as Soundscape; onChange(Object.keys(next).length > 0 ? next : undefined) }
  const { beds, noises } = sound
  const heard = studio.hearing !== null && studio.hearing.area === area
  const empty = area === undefined ? undefined : 'As in the scene'
  const setNoise = (at: number, change: { [K in keyof Noise]?: Noise[K] | undefined }) => put({ noises: noises!.map((it, i) => (i === at ? said({ ...it, ...change }) as Noise : it)) })
  const kind = (has: boolean) => area !== undefined && <span className="text-sm text-dim">{has ? '' : empty}</span>
  return (
    <div className="grid gap-3">
      {studio.mode === 'edit' && <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" aria-pressed={heard} onClick={() => studio.hear(area === undefined ? {} : { area })}>{heard ? '■ Stop' : '▶ Hear the place'}</button>
        <button type="button" className="btn" disabled={studio.hearing === null} title="A clap of the hands shows what a room does to a sound" onClick={clap}>Clap</button>
      </div>}
      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between"><b>Never stops</b>{kind(beds !== undefined)}</div>
        {Object.entries(beds ?? {}).map(([name, bed]) => {
          const { loud, ...more } = typeof bed === 'number' ? { loud: bed } as { loud: number; muffle?: number; hours?: [number, number] } : bed
          const set = (change: { loud?: number; muffle?: number | undefined; hours?: [number, number] | undefined }) => { const next = said({ loud, ...more, ...change }); put({ beds: { ...beds, [name]: Object.keys(next).length === 1 ? next.loud : next } as Soundscape['beds'] }) }
          return (
            <Card key={name}>
              <Head name={name}><button type="button" className="btn px-2" aria-label={`Take ${titleOf(name)} out`} onClick={() => { const { [name]: _, ...rest } = beds!; put({ beds: Object.keys(rest).length > 0 || area !== undefined ? rest : undefined }) }}>Remove</button></Head>
              <Slide label="Loudness" value={loud} from={0} to={1} step={0.05} show={percent} onChange={(value) => set({ loud: value })} />
              <Extras muffle={more.muffle} hours={more.hours} onChange={set} />
            </Card>
          )
        })}
        <Pick label="Add a sound that never stops" value="" empty="Add a sound" options={SOUNDS.filter((it) => beds?.[it.value] === undefined)} onPick={(name) => { if (name) put({ beds: { ...beds, [name]: 0.5 } }) }} />
        {area !== undefined && (beds === undefined ? <button type="button" className="btn" onClick={() => put({ beds: {} })}>Nothing of that here</button> : <button type="button" className="btn" onClick={() => put({ beds: undefined })}>As in the scene again</button>)}
      </div>
      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between"><b>Now and then</b>{kind(noises !== undefined)}</div>
        {(noises ?? []).map((noise, i) => (
          <Card key={i}>
            <Head name={noise.sound}><Listen sound={noise.sound} loud={noise.loud} muffle={noise.muffle} /><button type="button" className="btn px-2" aria-label={`Take ${titleOf(noise.sound)} out`} onClick={() => { const rest = noises!.filter((_, n) => n !== i); put({ noises: rest.length > 0 || area !== undefined ? rest : undefined }) }}>Remove</button></Head>
            <Slide label="Loudness" value={noise.loud} from={0} to={1} step={0.05} show={percent} onChange={(loud) => setNoise(i, { loud })} />
            <Between label="Every" value={noise.every} least={0.5} onChange={(every) => setNoise(i, { every })} />
            <Extras muffle={noise.muffle} hours={noise.hours} onChange={(change) => setNoise(i, change)} />
            <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={noise.fights} onChange={(e) => setNoise(i, { fights: e.target.checked })} />Also in a fight</label>
          </Card>
        ))}
        <Pick label="Add a sound that is heard now and then" value="" empty="Add a sound" options={SOUNDS} onPick={(name) => { if (name) put({ noises: [...(noises ?? []), { sound: name, every: [15, 45], loud: 0.5, fights: false }] }) }} />
        {area !== undefined && (noises === undefined ? <button type="button" className="btn" onClick={() => put({ noises: [] })}>Nothing of that here</button> : <button type="button" className="btn" onClick={() => put({ noises: undefined })}>As in the scene again</button>)}
      </div>
      <RoomFields studio={studio} room={sound.room} empty={empty ?? 'Open air'} onChange={(room) => put({ room })} />
    </div>
  )
}
/** Two numbers of seconds. The second one is never the smaller. */
function Between({ label, value: [from, to], least, onChange }: { label: string; value: [number, number]; least: number; onChange: (value: [number, number]) => void }) {
  const box = (now: number, name: string, put: (value: number) => [number, number]) => <input key={`${name} ${now}`} className="field min-w-0" type="number" min={least} step={0.5} defaultValue={now} aria-label={`${label}, ${name}, in seconds`} onBlur={(e) => { const value = e.target.valueAsNumber; if (value !== now && value >= least) onChange(put(value)) }} />
  return <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-1.5"><span className="text-dim">{label}</span>{box(from, 'at least', (v) => [v, Math.max(v, to)])}<span className="text-dim">to</span>{box(to, 'at most', (v) => [Math.min(v, from), v])}<span className="text-dim">s</span></div>
}

const DIALS: { key: keyof Room; label: string; from: number; to: number; step: number; show: (value: number) => string; title: string }[] = [
  { key: 'low', label: 'Low', from: -24, to: 12, step: 0.5, show: decibels, title: 'The equalizer below 220 Hz: rumble and weight' },
  { key: 'mid', label: 'Middle', from: -24, to: 12, step: 0.5, show: decibels, title: 'The equalizer around 1 kHz: what is close and clear' },
  { key: 'high', label: 'High', from: -24, to: 12, step: 0.5, show: decibels, title: 'The equalizer above 3 kHz. Take it away, and all sounds dull' },
  { key: 'reverb', label: 'Reverb', from: 0, to: 1, step: 0.02, show: percent, title: 'How loud the echo is' },
  { key: 'seconds', label: 'Lasts', from: 0.1, to: 8, step: 0.1, show: seconds, title: 'Until the echo is gone' },
  { key: 'after', label: 'Begins after', from: 0, to: 0.25, step: 0.005, show: (value) => `${Math.round(value * 1000)} ms`, title: 'A large room answers later' },
  { key: 'bright', label: 'Brightness', from: 400, to: 12000, step: 100, show: hertz, title: 'Stone gives back what is high, earth and cloth swallow it' },
]
function RoomFields({ studio, room, empty, onChange }: { studio: Studio; room: RoomChoice | undefined; empty: string; onChange: (room: RoomChoice | undefined) => void }) {
  const { rooms } = studio.mix
  const [saving, setSaving] = useState('')
  const [like, own] = typeof room === 'object' ? [room.like, (({ like: _, ...rest }) => rest)(room)] : [room, {}]
  const now = roomOf(room, rooms)
  const changed = Object.keys(own).length > 0
  const key = saving.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return (
    <div className="grid gap-1.5">
      <b>Room</b>
      <Field label="Kind"><Pick label="Kind of room" value={like ?? ''} empty={room !== undefined && like === undefined ? 'Its own' : empty} options={Object.entries(rooms).map(([value, { name }]) => ({ value, label: name ?? titleOf(value) }))} onPick={(value) => onChange(value === '' ? undefined : value)} /></Field>
      {DIALS.map(({ key: dial, ...rest }) => <Slide key={dial} {...rest} value={now[dial]} onChange={(value) => onChange({ ...(like === undefined ? {} : { like }), ...own, [dial]: value })} />)}
      {changed && <div className="flex flex-wrap gap-1.5">
        <button type="button" className="btn" onClick={() => onChange(like)}>Undo the changes</button>
        <form className="flex min-w-0 flex-1 gap-1.5" onSubmit={(e) => { e.preventDefault(); if (!key) return; void studio.setMix('rooms', key, { name: saving.trim(), ...now }); onChange(key); setSaving('') }}>
          <input className="field min-w-0 flex-1" aria-label="Name for this kind of room" placeholder="Keep it as" title="Then every scene of the game can use it" value={saving} onChange={(e) => setSaving(e.target.value)} />
          <button className="btn" disabled={!key}>Keep</button>
        </form>
      </div>}
      <p className="text-sm text-dim">Steps, fights and weather sound in it. Voices, music and dice stay as they are.</p>
    </div>
  )
}

const STORM: NonNullable<Weather['storm']> = { every: [20, 60], delay: [2, 4.5], jitter: 0.15, strength: 1, thunder: { near: 'thunder-near', middle: 'thunder-middle', far: 'thunder-far' } }
function WeatherFields({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { weather } = editor.scene
  const set = (at: number, change: { [K in keyof Weather]?: Weather[K] | undefined }) => editor.edit((s) => { s.weather[at] = said({ ...s.weather[at]!, ...change }) as Weather })
  return (
    <div className="grid gap-1.5">
      <b>Weather</b>
      {weather.map((it, i) => (
        <Card key={i}>
          <div className="flex items-center gap-1.5"><span className="min-w-0 flex-1 truncate text-dim">{it.when ? `While ${it.when.state} is ${String(it.when.is)}` : 'Always'}</span><button type="button" className="btn px-2" aria-label="Take this weather out" onClick={() => editor.edit((s) => { s.weather.splice(i, 1) })}>Remove</button></div>
          <Field label="Outside"><Pick label="Sound outside" value={it.around ?? ''} empty="Silent" options={SOUNDS} onPick={(around) => set(i, { around: around || undefined })} /></Field>
          <Field label="Under a roof"><Pick label="Sound under a roof" value={it.indoors ?? ''} empty="The same, dull" options={SOUNDS} onPick={(indoors) => set(i, { indoors: indoors || undefined })} /></Field>
          <Slide label="Loudness" value={it.loud} from={0} to={1} step={0.05} show={percent} onChange={(loud) => set(i, { loud })} />
          <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={it.storm !== undefined} onChange={(e) => set(i, { storm: e.target.checked ? structuredClone(STORM) : undefined })} />Lightning and thunder</label>
          {it.storm && <>
            <Between label="Every" value={it.storm.every} least={3} onChange={(every) => set(i, { storm: { ...it.storm!, every } })} />
            <Between label="Thunder after" value={it.storm.delay} least={0} onChange={(delay) => set(i, { storm: { ...it.storm!, delay } })} />
            <Slide label="Strength" value={it.storm.strength} from={0} to={1} step={0.05} show={percent} onChange={(strength) => set(i, { storm: { ...it.storm!, strength } })} />
          </>}
        </Card>
      ))}
      {weather.length === 0 && <button type="button" className="btn" onClick={() => editor.edit((s) => { s.weather.push({ loud: 0.6 }) })}>Add weather</button>}
    </div>
  )
}

/** The sound of the whole scene, and the way to what counts for the whole game. */
export function SoundSection({ studio }: { studio: Studio }) {
  const { editor } = studio
  const [circuit, setCircuit] = useState(false)
  return (
    <Section title="Sound">
      <SoundFields studio={studio} sound={editor.scene.sound} onChange={(sound) => editor.edit((s) => { if (sound) s.sound = sound; else delete s.sound })} />
      <WeatherFields studio={studio} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" aria-pressed={editor.tool.type === 'music'} title="Inside of it everything can sound different" onClick={() => editor.use({ type: 'music' })}>Draw an area</button>
        <button type="button" className="btn" title="Music and surroundings get quieter while somebody speaks" onClick={() => setCircuit(true)}>Ducking</button>
        <button type="button" className="btn" aria-pressed={studio.mixerOpen} title="How loud every sound, every piece of music and every voice is, in the whole game" onClick={() => studio.showMixer(!studio.mixerOpen)}>Mixer</button>
      </div>
      {circuit && <DuckingWindow studio={studio} onClose={() => setCircuit(false)} />}
    </Section>
  )
}
function DuckingWindow({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { ducking } = studio.mix
  const set = <K extends keyof Ducking>(key: K, value: Ducking[K]) => void studio.setMix('ducking', key, value)
  return (
    <Dialog title="Ducking" onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-dim">While one of these is heard, music and surroundings step back. It counts for the whole game. Put only here what is really in front: with steps and blows the music would pump.</p>
        <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={ducking.voices} onChange={(e) => set('voices', e.target.checked)} />Voices</label>
        <label className="flex items-center gap-2" title="They come with every other blow, so the music pumps"><input type="checkbox" className="size-5 accent-jade" checked={ducking.calls} onChange={(e) => set('calls', e.target.checked)} />Calls in a fight</label>
        {ducking.by.map((name) => <Head key={name} name={name}><Listen sound={name} /><button type="button" className="btn px-2" aria-label={`Take ${titleOf(name)} out`} onClick={() => set('by', ducking.by.filter((it) => it !== name))}>Remove</button></Head>)}
        <Pick label="Add a sound that the others step back for" value="" empty="Add a sound" options={SOUNDS.filter((it) => !ducking.by.includes(it.value))} onPick={(name) => { if (name) set('by', [...ducking.by, name]) }} />
        <Slide label="Music" value={ducking.music} from={0} to={1} step={0.05} show={percent} title="What is left of the music" onChange={(value) => set('music', value)} />
        <Slide label="Surroundings" value={ducking.around} from={0} to={1} step={0.05} show={percent} title="What is left of rain, wind and everything that never stops" onChange={(value) => set('around', value)} />
        <Slide label="Attack" value={ducking.down} from={0.02} to={3} step={0.01} show={seconds} title="Seconds until they have stepped back" onChange={(value) => set('down', value)} />
        <Slide label="Release" value={ducking.up} from={0.05} to={6} step={0.05} show={seconds} title="Seconds until they are as loud as before" onChange={(value) => set('up', value)} />
        <p className="text-dim">It is kept in <code>sounds/mix.yaml</code> of the game. Players can turn it off in their options.</p>
      </div>
    </Dialog>
  )
}
