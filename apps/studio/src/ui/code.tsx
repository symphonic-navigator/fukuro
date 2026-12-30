// Code of the game while editing: the look of a scene, its shows, and the screens of the game.
import { SHOW_MODES, type SceneShow, type ShowMode } from '@fukuro/crpg'
import { HOOK_POINTS } from '@fukuro/game'
import { useState } from 'react'
import { code, type Studio } from '../studio.ts'
import { ParamField, START } from './music.tsx'
import { Field, Pick, Section } from './parts.tsx'

const titleOf = (name: string) => name.replaceAll('-', ' ').replace(/^./, (first) => first.toUpperCase())
export const LOOK_CHOICES = code.looks.map((look) => ({ value: look.name, label: titleOf(look.name), title: look.doc }))
const WHEN: Record<ShowMode, string> = { calm: 'While nobody fights', fight: 'In a fight', talk: 'While people talk' }

/** The shows of a scene, and the look it wants. */
export function ShowSection({ studio }: { studio: Studio }) {
  const { editor, backstage } = studio
  const { scene } = editor
  const change = (index: number, edit: (it: SceneShow) => void) => editor.edit((s) => edit(s.shows[index]!))
  const start = (name: string): SceneShow['with'] => Object.fromEntries(Object.entries(code.shows.find((it) => it.name === name)?.params ?? {}).filter(([, param]) => param.default === undefined).map(([key, param]) => [key, START[param.kind]]))
  return (
    <Section title={`Look and shows (${scene.shows.length})`} open={scene.shows.length > 0}>
      <Field label="Look"><Pick label="Look of this scene" value={scene.look ?? ''} empty="As usual" options={LOOK_CHOICES} onPick={(look) => editor.edit((s) => { if (look) s.look = look; else delete s.look })} /></Field>
      {scene.shows.map((it, index) => {
        const show = code.shows.find((known) => known.name === it.show)
        const on = backstage.trying?.show === it.show
        return (
          <div key={index} className="grid gap-1.5 border-l-2 border-line pl-2">
            <div className="flex items-center gap-1.5"><b className="min-w-0 flex-1 truncate">{titleOf(it.show)}</b>
              {show && <button className="btn px-2.5" aria-pressed={on} aria-label={`${on ? 'Stop' : 'Try'} ${titleOf(it.show)}`} title={on ? 'Stop' : 'Try it here, without a fight'} onClick={() => backstage.try({ show: it.show, with: it.with })}>{on ? '■' : '▶'}</button>}
              <button className="btn px-2" aria-label={`Remove ${titleOf(it.show)}`} onClick={() => { backstage.try(null); editor.edit((s) => { s.shows.splice(index, 1) }) }}>Remove</button>
            </div>
            <p className="text-sm text-dim">{show ? show.doc : `There is no show "${it.show}" in the code of this game.`}</p>
            <Field label="Runs"><Pick label="When it runs" value={it.during ?? ''} empty="Always" options={SHOW_MODES.map((mode) => ({ value: mode, label: WHEN[mode] }))} onPick={(mode) => change(index, (s) => { if (mode) s.during = mode as ShowMode; else delete s.during })} /></Field>
            {scene['music-areas'].length > 0 && <Field label="Where"><Pick label="Where it runs" value={it.area ?? ''} empty="Everywhere" options={scene['music-areas'].map(({ key, name }) => ({ value: key, label: name ?? key }))} onPick={(area) => change(index, (s) => { if (area) s.area = area; else delete s.area })} /></Field>}
            {it.when && <p className="text-sm text-dim">Only while {it.when.state} is {String(it.when.is)}.</p>}
            {show && Object.entries(show.params ?? {}).map(([key, param]) => <ParamField key={key} studio={studio} param={param} value={it.with[key] ?? param.default ?? START[param.kind]} onChange={(value) => change(index, (s) => { s.with = { ...s.with, [key]: value } })} />)}
          </div>
        )
      })}
      {code.shows.length > 0
        ? <Pick label="Add a show" value="" empty="Add a show" options={code.shows.map((it) => ({ value: it.name, label: titleOf(it.name), title: it.doc }))} onPick={(name) => { if (name) editor.edit((s) => { s.shows.push({ show: name, with: start(name) }) }) }} />
        : <p className="text-sm text-dim">This game brings no shows yet. They are written in its folder "code".</p>}
    </Section>
  )
}
/** The title, the credits and so on. They belong to the game, not to one scene. */
export function ScreenSection({ studio }: { studio: Studio }) {
  const [missing, setMissing] = useState(false)
  const { screens } = studio.backstage
  const names = screens.all.map((it) => it.name)
  const others = Object.entries(HOOK_POINTS).filter(([name]) => !names.includes(name))
  return (
    <Section title={`Screens of the game (${names.length})`} open={false}>
      {screens.all.map((it) => <button key={it.name} className="btn justify-between" title={it.doc} onClick={() => screens.open(it.name)}><span className="truncate">{titleOf(it.name)}</span><span>▶</span></button>)}
      {others.length > 0 && <button className="btn" aria-pressed={missing} onClick={() => setMissing(!missing)}>What else is possible</button>}
      {missing && <dl className="grid gap-1 text-sm">{others.map(([name, when]) => <div key={name}><dt className="font-bold">{titleOf(name)}</dt><dd className="text-dim">{when}</dd></div>)}</dl>}
    </Section>
  )
}
