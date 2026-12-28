// Areas that call something when the party comes in.
import type { Trigger } from '@fukuro/crpg'
import type { TriggerPen } from '../editor.ts'
import { barksOf } from '../story/names.ts'
import { library, type Studio } from '../studio.ts'
import { Field, Pick, Section } from './parts.tsx'

const PENS: [TriggerPen, string, string][] = [['box', 'Rectangle', 'Drag a rectangle'], ['squares', 'Squares', 'Paint single squares. Begin on one of its own squares to take some away'], ['outline', 'Outline', 'Every click is another corner. Escape when it is complete']]
function Pens({ studio, area }: { studio: Studio; area?: string }) {
  const { editor } = studio
  return <div className="flex flex-wrap gap-2">{PENS.map(([pen, name, tip]) => <button key={pen} className="btn" title={tip} aria-pressed={editor.tool.type === 'trigger' && editor.tool.with === pen} onClick={() => editor.use({ type: 'trigger', with: pen, ...(area === undefined ? {} : { area }) })}>{name}</button>)}</div>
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
  const parts = [[trigger.shapes.length, 'rectangle'], [trigger.squares.length, 'square'], [trigger.outline.length, 'corner']].flatMap(([n, word]) => (n ? [`${n} ${word}${n === 1 ? '' : 's'}`] : []))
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
      <Section title={parts.join(', ') || 'Nothing drawn yet'}>
        <Pens studio={studio} area={trigger.key} />
        <div className="flex flex-wrap gap-2">
          {trigger.shapes.length > 0 && <button className="btn" onClick={() => change((it) => { it.shapes = [] })}>Clear rectangles</button>}
          {trigger.squares.length > 0 && <button className="btn" onClick={() => change((it) => { it.squares = [] })}>Clear squares</button>}
          {trigger.outline.length > 0 && <button className="btn" onClick={() => change((it) => { it.outline.pop() })}>Take back the last corner</button>}
        </div>
      </Section>
      <div className="flex gap-2"><button className="btn" onClick={() => { editor.use({ type: 'select' }); editor.select(null) }}>Done</button><button className="btn" onClick={() => editor.remove()}>Remove the trigger</button></div>
    </div>
  )
}
