// Parts of the country: how dangerous they are, what kind of country it is, and who comes there at night.
import { bandsFor, dangerGaps, placeKind, saysDanger, type Territory } from '@fukuro/crpg'
import { content, type Studio } from '../studio.ts'
import { NightFields } from './blocks.tsx'
import { Field, Section } from './parts.tsx'
import { Drawing, Pens } from './triggers.tsx'

const inWords = (danger: number | null): string => (danger === null ? 'nobody has said' : danger === 0 ? 'safe' : `danger ${danger}`)
/** The number of a field. Empty means that it says nothing of its own. */
const read = (text: string): number | undefined | null => { if (text.trim() === '') return undefined; const n = Number(text); return Number.isFinite(n) && n >= 0 && n <= 40 ? n : null }
function Danger({ id, value, empty, onChange }: { id: string; value: number | undefined; empty: string; onChange: (value: number | undefined) => void }) {
  return <Field label="Danger"><input id={id} key={value ?? ''} className="field" type="number" min={0} max={40} step="any" title="The challenge rating of a whole group that comes at night. 0: nobody comes" placeholder={empty} defaultValue={value} onBlur={(e) => { const next = read(e.target.value); if (next === null) e.target.value = String(value ?? ''); else if (next !== value) onChange(next) }} /></Field>
}
const tagsIn = (text: string): string[] => [...new Set(text.toLowerCase().split(/[,;]/).map((it) => it.trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')).filter(Boolean))]
function Tags({ id, value, empty, onChange }: { id: string; value: readonly string[]; empty: string; onChange: (tags: string[]) => void }) {
  return <Field label="Tags"><input id={id} key={value.join()} className="field" title="What kind of country it is, such as forest, or who lives there, such as undead" placeholder={empty} defaultValue={value.join(', ')} onBlur={(e) => { const tags = tagsIn(e.target.value); if (tags.join() !== value.join()) onChange(tags) }} /></Field>
}
export function TerritorySection({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { scene } = editor
  const gaps = saysDanger(scene) || scene.territories.length > 0 ? dangerGaps(scene) : []
  const open = gaps.reduce((sum, gap) => sum + gap.squares.length, 0)
  return (
    <Section title={`Territories (${scene.territories.length})`}>
      <Danger id="scene-danger" value={scene.danger} empty="As the territories say" onChange={(danger) => editor.edit((s) => { if (danger === undefined) delete s.danger; else s.danger = danger })} />
      <Tags id="scene-tags" value={scene.tags} empty="forest, wolves" onChange={(tags) => editor.edit((s) => { s.tags = tags })} />
      {scene.territories.map((it, index) => <button key={it.key} className="btn justify-between" onClick={() => editor.select({ kind: 'territory', index })}><span className="truncate">{it.name ?? it.key}</span><span className="text-sm text-dim">{it.danger === undefined ? 'no danger' : inWords(it.danger)}</span></button>)}
      {open > 0 && <p className="text-blood">{open} square{open === 1 ? ' has' : 's have'} no danger. In the game the lowest danger beside them counts.</p>}
      <Pens studio={studio} kind="territory" />
    </Section>
  )
}
/** Some square of it, to ask what counts there. */
function counted(studio: Studio, index: number) {
  const { scene } = studio.editor
  const [width, height] = scene.size
  const { key } = scene.territories[index]!
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const kind = placeKind(scene, { x, y }); if (kind.territory === key) return { kind, at: [x + 0.5, y + 0.5] as const } }
  return null
}
export function TerritorySheet({ studio, territory, index }: { studio: Studio; territory: Territory; index: number }) {
  const { editor } = studio
  const { scene } = editor
  const change = (edit: (it: Territory) => void) => editor.edit((s) => edit(s.territories[index]!))
  const somewhere = counted(studio, index)
  const kind = somewhere?.kind ?? null
  const bands = kind ? bandsFor(content, kind) : []
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">Territory</h2>
      <p className="text-dim">How dangerous a part of the country is, and what kind of country. Where several lie on top of each other the smallest one counts.</p>
      <Field label="Name"><input id="territory-name" key={territory.name} className="field" placeholder={territory.key} defaultValue={territory.name} onBlur={(e) => { const name = e.target.value.trim(); if (name !== (territory.name ?? '')) change((it) => { if (name) it.name = name; else delete it.name }) }} /></Field>
      <Field label="Key"><input id="territory-key" className="field" title="What scripts call it" defaultValue={territory.key} onBlur={(e) => {
        const key = e.target.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
        if (key === '' || scene.territories.some((it, i) => i !== index && it.key === key)) e.target.value = territory.key
        else if (key !== territory.key) { editor.use({ type: 'select' }); editor.edit((s) => { s.territories[index]!.key = key }); editor.select({ kind: 'territory', index }) }
      }} /></Field>
      <Danger id="territory-danger" value={territory.danger} empty={kind && kind.from !== null ? `${kind.danger}, from around it` : 'Nobody has said it'} onChange={(danger) => change((it) => { if (danger === undefined) delete it.danger; else it.danger = danger })} />
      {kind?.from === 'beside' && <p className="text-blood">Nobody has said how dangerous it is here. In the game the lowest danger beside it counts: {inWords(kind.danger)}.</p>}
      <Tags id="territory-tags" value={territory.tags ?? []} empty={kind && kind.tags.length > 0 ? `${kind.tags.join(', ')}, from around it` : 'forest, wolves'} onChange={(tags) => change((it) => { if (tags.length === 0) delete it.tags; else it.tags = tags })} />
      <Section title="Who could come at night">
        {bands.map(({ creature, count }) => <p key={creature}>{count} × {content.creature(creature).name}</p>)}
        {bands.length === 0 && <p className="text-dim">{kind?.danger === 0 ? 'Nobody: it is safe.' : kind && kind.tags.length === 0 ? 'Without tags only those the scene names as raiders, or whom a script sends.' : 'Nobody with these tags fits this danger. Raiders of the scene and scripts can still send somebody.'}</p>}
      </Section>
      {somewhere && <Section title="What a night is like here" open={territory.nights !== undefined}>
        <NightFields studio={studio} at={somewhere.at} camp={null} own={territory.nights ?? {}} change={(edit) => change((it) => { const nights = it.nights ?? {}; edit(nights); if (Object.keys(nights).length > 0) it.nights = nights; else delete it.nights })} />
      </Section>}
      <Drawing studio={studio} kind="territory" area={territory} change={change as (edit: (it: Pick<Territory, 'key' | 'shapes' | 'squares' | 'outline'>) => void) => void} />
      <div className="flex gap-2"><button className="btn" onClick={() => { editor.use({ type: 'select' }); editor.select(null) }}>Done</button><button className="btn" onClick={() => editor.remove()}>Remove the territory</button></div>
    </div>
  )
}
