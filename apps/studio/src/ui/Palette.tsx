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
      <Section title="Floors and ways up" open={false}>
        {catalog.list('deck').map((a) => entry(a.name, 'Drag a rectangle: a floor above the ground, on which one can stand and walk', { type: 'floor', asset: a.id }, 'floor'))}
        {catalog.list('stairs').filter((a) => !a.id.endsWith('ladder') && !a.id.endsWith('rope')).map((a) => entry(a.name, 'Drag from the lower end to the upper end', { type: 'stairs', asset: a.id }))}
        {entry('Ladder', 'Drag from the lower end to the upper end', { type: 'link', kind: 'ladder' })}
        {entry('Rope', 'Drag from the lower end to the upper end', { type: 'link', kind: 'rope' })}
        {entry('A jump', 'Drag from here to there: whoever is told to can jump across', { type: 'link', kind: 'jump' })}
      </Section>
      <Section title="Doors, chests and engines" open={false}>
        {catalog.list('door').map((a) => entry(a.name, 'Drag a line. It opens, shuts and can be locked', { type: 'door', asset: a.id }, 'opens'))}
        {entry('Trapdoor', 'Click into the scene. Whoever stands on it when it opens falls', { type: 'object', kind: 'trapdoor', asset: 'door.hatch' })}
        {entry('Chest', 'With what you put into it, or with what the party has at home', { type: 'object', kind: 'chest', asset: 'prop.chest' })}
        {entry('Lever', 'Opens or shuts something else, or does something in a fight', { type: 'object', kind: 'lever', asset: 'prop.lever' })}
        {entry('Barrel to break', 'Whoever breaks it gets what is in it', { type: 'object', kind: 'barrel', asset: 'prop.barrel' })}
        {entry('Catapult', 'Whoever stands beside it can use it in a fight', { type: 'object', kind: 'device', asset: 'prop.catapult' })}
        {entry('Altar', 'For a ritual that takes several rounds', { type: 'object', kind: 'device', asset: 'prop.altar' })}
      </Section>
      <Section title="Places for enemies" open={false}>
        {[...content.ofKind('meaning')].map((m) => entry(m.name, m.text ?? '', { type: 'place', means: m.id.slice('meaning.'.length) }, 'place'))}
        {entry('Camp', 'Where the party rests and changes who comes along', { type: 'camp' })}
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
