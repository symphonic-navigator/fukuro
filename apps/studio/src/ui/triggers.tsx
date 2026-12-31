// Areas that call something when the party comes in.
import type { Trigger } from '@fukuro/crpg'
import type { TriggerPen } from '../editor.ts'
import { barksOf } from '../story/names.ts'
import { library, type Studio } from '../studio.ts'
import { Field, Pick, Section } from './parts.tsx'

const PENS: [TriggerPen, string, string][] = [['box', 'Rectangle', 'Drag a rectangle'], ['squares', 'Squares', 'Paint single squares. Begin on one of its own squares to take some away'], ['outline', 'Outline', 'Every click is another corner. Escape when it is complete']]
/** What one draws with, for a new area or for more of one. */
export function Pens({ studio, area, kind = 'trigger' }: { studio: Studio; area?: string; kind?: 'trigger' | 'territory' }) {
  const { editor } = studio
  return <div className="flex flex-wrap gap-2">{PENS.map(([pen, name, tip]) => <button key={pen} className="btn" title={tip} aria-pressed={editor.tool.type === kind && editor.tool.with === pen} onClick={() => editor.use({ type: kind, with: pen, ...(area === undefined ? {} : { area }) })}>{name}</button>)}</div>
}
type Area = Pick<Trigger, 'key' | 'shapes' | 'squares' | 'outline'>
/** What an area is made of so far, with the pens for more of it. */
export function Drawing({ studio, kind, area, change }: { studio: Studio; kind: 'trigger' | 'territory'; area: Area; change: (edit: (it: Area) => void) => void }) {
  const parts = [[area.shapes.length, 'rectangle'], [area.squares.length, 'square'], [area.outline.length, 'corner']].flatMap(([n, word]) => (n ? [`${n} ${word}${n === 1 ? '' : 's'}`] : []))
  return (
    <Section title={parts.join(', ') || 'Nothing drawn yet'}>
      <Pens studio={studio} area={area.key} kind={kind} />
      <div className="flex flex-wrap gap-2">
        {area.shapes.length > 0 && <button className="btn" onClick={() => change((it) => { it.shapes = [] })}>Clear rectangles</button>}
        {area.squares.length > 0 && <button className="btn" onClick={() => change((it) => { it.squares = [] })}>Clear squares</button>}
        {area.outline.length > 0 && <button className="btn" onClick={() => change((it) => { it.outline.pop() })}>Take back the last corner</button>}
      </div>
    </Section>
  )
}
export function TriggerSection({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { triggers } = editor.scene
  return (
    <Section title={`Triggers (${triggers.length})`}>
      {triggers.map((it, index) => <button key={it.key} className="btn justify-between" onClick={() => editor.select({ kind: 'trigger', index })}><span className="truncate">{it.name ?? it.key}</span><span className="text-sm text-dim">{it.times === 'first' ? 'first time' : 'every time'}</span></button>)}
      <Pens studio={studio} />
    </Section>
  )
}
export function TriggerSheet({ studio, trigger, index }: { studio: Studio; trigger: Trigger; index: number }) {
  const { editor } = studio
  const { scene } = editor
  const change = (edit: (it: Trigger) => void) => editor.edit((s) => edit(s.triggers[index]!))
  const barks = scene.story === undefined ? [] : barksOf(library.find(scene.story))
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">Trigger</h2>
      <p className="text-dim">Calls something when the party comes in. The next time counts once all of them have been outside.</p>
      <Field label="Name"><input id="trigger-name" key={trigger.name} className="field" placeholder={trigger.key} defaultValue={trigger.name} onBlur={(e) => { const name = e.target.value.trim(); if (name !== (trigger.name ?? '')) change((it) => { if (name) it.name = name; else delete it.name }) }} /></Field>
      <Field label="Key"><input id="trigger-key" className="field" title="What the story calls it" defaultValue={trigger.key} onBlur={(e) => {
        const key = e.target.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        if (key === '' || scene.triggers.some((it, i) => i !== index && it.key === key)) e.target.value = trigger.key
        else if (key !== trigger.key) { editor.use({ type: 'select' }); editor.edit((s) => { s.triggers[index]!.key = key }); editor.select({ kind: 'trigger', index }) }
      }} /></Field>
      <Field label="Calls"><Pick label="Calls" value={trigger.times} onPick={(times) => change((it) => { it.times = times as Trigger['times'] })} options={[{ value: 'every', label: 'Every time the party comes in' }, { value: 'first', label: 'Only the first time' }]} /></Field>
      <Field label="Says"><Pick label="Says" value={trigger.says ?? ''} empty="Nothing" onPick={(says) => change((it) => { if (says) it.says = says; else delete it.says })} options={barks} /></Field>
      <p className="text-dim">{scene.story === undefined ? 'Without a story nobody listens to it. Choose one in the panel of the scene.' : <>For anything else, a reaction of the story waits for it: <code>{`{ happened: passed, with: { trigger: ${trigger.key} } }`}</code></>}</p>
      <Drawing studio={studio} kind="trigger" area={trigger} change={change} />
      <div className="flex gap-2"><button className="btn" onClick={() => { editor.use({ type: 'select' }); editor.select(null) }}>Done</button><button className="btn" onClick={() => editor.remove()}>Remove the trigger</button></div>
    </div>
  )
}
