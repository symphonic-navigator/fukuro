// Everything that can be put on the table.
import { hero, HEROES } from '@fukuro/rules-data'
import { useState } from 'react'
import type { Tool } from '../editor.ts'
import { catalog, content, type Studio } from '../studio.ts'
import { thingsOf } from '../story/names.ts'
import { Section } from './parts.tsx'

export function Palette({ studio }: { studio: Studio }) {
  const { editor } = studio
  const [level, setLevel] = useState(3)
  const [search, setSearch] = useState('')
  const fits = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase())
  const tool = JSON.stringify(editor.tool)
  const entry = (name: string, about: string, use: Tool, extra?: string) => fits(name) && (
    <button key={JSON.stringify(use)} className="btn w-full justify-between" title={about} aria-pressed={tool === JSON.stringify(use)} onClick={() => editor.use(use)}>
      <span className="truncate">{name}</span>{extra && <span className="text-sm opacity-70">{extra}</span>}
    </button>
  )
  const assets = (...groups: ('prop' | 'light' | 'tree')[]) => catalog.list(...groups).map((a) => entry(a.name, 'Click into the scene to place it', { type: 'prop', asset: a.id }))
  const things = thingsOf(studio.storyOf(editor.scene))
  const monsters = [...content.ofKind('creature')].sort((a, b) => (a.cr ?? 0) - (b.cr ?? 0) || (a.name < b.name ? -1 : 1))
  return (
    <>
      <input className="field mb-1" type="search" placeholder="Search" aria-label="Search the palette" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Section title="Heroes">
        <div className="flex gap-1" role="group" aria-label="Level">
          {[1, 2, 3, 4, 5].map((n) => <button key={n} className="btn min-w-0 flex-1 px-0" aria-pressed={n === level} aria-label={`Level ${n}`} onClick={() => setLevel(n)}>{n}</button>)}
        </div>
        {Object.entries(HEROES).map(([kind, { name, about }]) => entry(name, about, { type: 'creature', entry: { hero: hero(kind, level) } }, kind === 'two-handed-fighter' ? 'greataxe' : kind))}
      </Section>
      <Section title="Monsters">
        {monsters.map((m) => entry(m.name, m.text ?? '', { type: 'creature', entry: { monster: m.id } }, `CR ${m.cr === 0.5 ? '½' : m.cr === 0.25 ? '¼' : m.cr === undefined ? '?' : m.cr < 1 ? `1/${Math.round(1 / m.cr)}` : m.cr}`))}
      </Section>
      <Section title="Walls and doors">
        {catalog.list('wall', 'door').map((a) => entry(a.name, 'Drag a line through the scene', { type: 'wall', asset: a.id }))}
      </Section>
      <Section title="Lamps">{assets('light')}</Section>
      <Section title="Things and trees">
        {assets('prop', 'tree')}
        {entry('Rough ground', 'Paint squares that cost double to cross', { type: 'rough' })}
        {entry('Music area', 'Drag a rectangle: inside of it another music plays', { type: 'music' })}
        {entry('Hidden thing', 'A secret door, a trap, a treasure: the heroes have to notice it or search for it', { type: 'secret' })}
      </Section>
      {things.length > 0 && <Section title="Of the story">{things.map((t) => entry(t.label, `A mark that opens ${t.value}`, { type: 'spot', opens: t.value }, 'mark'))}</Section>}
    </>
  )
}
