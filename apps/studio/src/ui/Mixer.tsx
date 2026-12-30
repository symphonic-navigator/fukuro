// How loud every group, sound, track and voice is, while one hears it. It counts for the whole game.
import { SOUND_GROUPS, type LevelKind, type SoundGroup } from '@fukuro/crpg'
import { useEffect, useRef, useState } from 'react'
import { stringify } from 'yaml'
import { groupOf } from '../game/sounds.ts'
import { allSounds, allTracks } from '../recordings.ts'
import { heardLately, playSound, type Heard } from '../sound.ts'
import { FOLDER } from '../storage.ts'
import type { Studio } from '../studio.ts'
import { Section } from './parts.tsx'
import { percent, Slide } from './sound.tsx'

const GROUPS: Record<SoundGroup, string> = { voices: 'Voices', music: 'Music', places: 'Weather, places', steps: 'Steps', fights: 'Fights', magic: 'Magic', dice: 'Dice' }
const titleOf = (name: string) => name.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
const keyOf = ({ kind, name }: Pick<Heard, 'kind' | 'name'>) => `${kind} ${name}`
/** So many of those that were heard stay in view. */
const MOST = 14

function Level({ studio, kind, name, label = titleOf(name), title }: { studio: Studio; kind: LevelKind; name: string; label?: string; title?: string }) {
  const value = (studio.mix[kind] as Readonly<Record<string, number>>)[name] ?? 1
  return <Slide label={label} title={title ?? name} value={value} from={0} to={2} step={0.05} show={percent} onTry={(level) => void studio.setLoudness(kind, name, level, false)} onChange={(level) => void studio.setLoudness(kind, name, level)} />
}
/** A sound that is not heard right now can be asked for. */
const Row = ({ studio, kind, name, now }: { studio: Studio; kind: LevelKind; name: string; now?: boolean }) => (
  <div className="grid grid-cols-[1rem_minmax(0,1fr)_2.5rem] items-center gap-1.5">
    <span className={now ? 'text-jade' : 'text-dim'} title={now ? 'Sounds right now' : undefined}>{now === undefined ? '' : now ? '●' : '○'}</span>
    <Level studio={studio} kind={kind} name={name} />
    {kind === 'sounds' ? <button type="button" className="btn px-2" aria-label={`Listen to ${titleOf(name)}`} title="Listen" onClick={() => playSound(name)}>▶</button> : <span />}
  </div>
)

/** What was heard lately. What is in the list keeps its place, so that no slider runs away from under a hand. */
function useHeard(held: { current: boolean }): Heard[] {
  const [heard, setHeard] = useState<Heard[]>(() => heardLately().slice(0, MOST))
  useEffect(() => {
    const look = () => setHeard((before) => {
      const all = heardLately()
      const known = new Set(before.map(keyOf))
      const stay = before.map((it) => ({ ...it, now: all.find((other) => keyOf(other) === keyOf(it))?.now ?? false }))
      return held.current ? stay : [...all.filter((it) => !known.has(keyOf(it))), ...stay].slice(0, MOST)
    })
    const timer = setInterval(look, 400)
    return () => clearInterval(timer)
  }, [held])
  return heard
}

export function Mixer({ studio }: { studio: Studio }) {
  const held = useRef(false)
  const heard = useHeard(held)
  const [sought, setSought] = useState('')
  const [text, setText] = useState<string | null>(null)
  const has = (name: string) => name.replaceAll('-', ' ').includes(sought.trim().toLowerCase().replaceAll('-', ' '))
  const [tracks, sounds] = [allTracks().filter(has), allSounds().filter(has)]
  return (
    <section aria-label="Mixer" className="panel no-keys absolute left-2 top-16 z-10 grid max-h-[calc(100%-72px)] w-[min(420px,calc(100vw-16px))] gap-2 overflow-y-auto p-3">
      <div className="flex items-center gap-2"><h2 className="title flex-1 text-2xl">Mixer</h2><button className="btn" onClick={() => studio.showMixer(false)}>Close</button></div>
      <p className="text-sm text-dim">It counts at once and for the whole game. How loud something is in one place only: in the panel of the scene or of the area.</p>
      <Section title="Heard just now">
        <div className="grid gap-1" onPointerEnter={() => { held.current = true }} onPointerLeave={() => { held.current = false }}>
          {heard.map((it) => <Row key={keyOf(it)} studio={studio} kind={it.kind} name={it.name} now={it.now} />)}
          {heard.length === 0 && <p className="text-dim">Nothing yet. Press Play, or let the place be heard. Whatever sounds then stands here.</p>}
        </div>
      </Section>
      <Section title="Together">{SOUND_GROUPS.map((group) => <Level key={group} studio={studio} kind="groups" name={group} label={GROUPS[group]} />)}</Section>
      <input className="field" type="search" placeholder="Search tracks and sounds" aria-label="Search tracks and sounds" value={sought} onChange={(e) => setSought(e.target.value)} />
      {tracks.length > 0 && <Section title="Music" open={sought !== ''}>{tracks.map((name) => <Row key={name} studio={studio} kind="tracks" name={name} />)}</Section>}
      {SOUND_GROUPS.map((group) => {
        const own = sounds.filter((name) => groupOf(name) === group)
        return own.length > 0 && <Section key={group} title={GROUPS[group]} open={sought !== ''}>{own.map((name) => <Row key={name} studio={studio} kind="sounds" name={name} />)}</Section>
      })}
      {FOLDER ? <p className="text-sm text-dim">Kept in <code>sounds/mix.yaml</code> of the game.</p> : (
        <div className="grid gap-1.5">
          <p className="text-sm text-dim">This page cannot write into the game, so it keeps what you change in this browser. To bring it into the game, copy it into <code>sounds/mix.yaml</code>.</p>
          <button className="btn justify-self-start" onClick={() => { const now = stringify(studio.changedMix); setText(now); navigator.clipboard?.writeText(now).then(() => studio.say('Copied.'), () => {}) }}>Copy what I have changed</button>
          {text !== null && <textarea className="field min-h-32 font-mono text-sm" readOnly aria-label="What was changed" value={text} onFocus={(e) => e.target.select()} />}
        </div>
      )}
    </section>
  )
}
