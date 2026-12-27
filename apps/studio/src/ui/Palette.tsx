// Everything that can be put into the scene, with pictures. The list grows with the assets, so it can be searched, filtered, starred and drawn wide.
import { useMemo, useState } from 'react'
import { find } from '../find.ts'
import { keep, recall } from '../storage.ts'
import { catalog, content, isOwn, type Studio } from '../studio.ts'
import { GROUPS, thingsToPlace, type Group, type Thing } from '../things.ts'
import { scenesToGo } from './blocks.tsx'
import { Section } from './parts.tsx'
import { Snapshot } from './Snapshot.tsx'

/** So many of a group are shown at first. */
const PAGE = 60
/** So many are remembered as used lately. */
const LATELY = 6
const names = (key: string): string[] => { const kept = recall<unknown>(key, []); return Array.isArray(kept) ? kept.filter((it) => typeof it === 'string') : [] }

export function Palette({ studio, wide, onWide }: { studio: Studio; wide: boolean; onWide: (wide: boolean) => void }) {
  const { editor } = studio
  const [level, setLevel] = useState(3)
  const [search, setSearch] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [stars, setStars] = useState(() => names('stars'))
  const [lately, setLately] = useState(() => names('lately'))
  const [more, setMore] = useState<Partial<Record<string, number>>>({})
  const story = studio.storyOf(editor.scene)
  const things = useMemo(() => thingsToPlace({ content, catalog, story, level, own: isOwn, scenes: scenesToGo(studio).map(({ value, label }) => ({ file: value, name: label })) }), [story, level, studio.scenes, studio.editor.file])
  const tags = useMemo(() => {
    const count = new Map<string, number>()
    for (const it of things) for (const name of it.tags) count.set(name, (count.get(name) ?? 0) + 1)
    return [...count].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).map(([name]) => name)
  }, [things])
  const tool = JSON.stringify(editor.tool)
  const searching = search.trim() !== '' || tag !== null
  const found = useMemo(() => find(search, tag === null ? things : things.filter((it) => it.tags.includes(tag))), [things, search, tag])
  const star = (key: string) => setStars((now) => { const next = now.includes(key) ? now.filter((it) => it !== key) : [...now, key]; keep('stars', next); return next })
  const use = (it: Thing) => {
    editor.use(it.tool)
    const next = [it.key, ...lately.filter((key) => key !== it.key)].slice(0, LATELY)
    keep('lately', next)
    setLately(next)
  }
  const line = (it: Thing) => {
    const [held, starred] = [tool === JSON.stringify(it.tool), stars.includes(it.key)]
    return (
      <div key={it.key} className="group/thing relative">
        <button className={`btn w-full ${wide ? 'h-full flex-col justify-start gap-1 p-1.5' : 'justify-start gap-2 py-0.5 pl-1 pr-7'}`} title={it.about} aria-pressed={held} onClick={() => use(it)}>
          <Snapshot wish={it.wish} className={wide ? 'size-20' : 'size-9'} />
          <span className={wide ? 'w-full whitespace-normal text-center leading-tight' : 'min-w-0 flex-1 truncate text-left'}>{it.name}</span>
          {it.extra && <span className="text-sm opacity-70">{it.extra}</span>}
        </button>
        <button className={`absolute p-1 leading-none ${wide ? 'right-0.5 top-0.5' : 'right-0.5 top-1/2 -translate-y-1/2'} ${starred ? '' : 'opacity-0 focus-visible:opacity-100 group-hover/thing:opacity-60 [@media(pointer:coarse)]:opacity-40'}`} aria-pressed={starred} aria-label={`Star ${it.name}`} title={starred ? 'Take the star away' : 'Keep it at the top'} onClick={() => star(it.key)}>{starred ? '★' : '☆'}</button>
      </div>
    )
  }
  const lines = (list: Thing[]) => <div className={wide ? 'grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-1.5' : 'grid grid-cols-[minmax(0,1fr)] gap-1'}>{list.map(line)}</div>
  const group = (name: Group) => {
    const all = found.filter((it) => it.group === name)
    if (all.length === 0) return null
    const shown = more[name] ?? PAGE
    return (
      <Section key={`${name}${searching}`} title={<span>{name} <span className="text-sm font-normal text-dim">{all.length}</span></span>} open={searching || GROUPS[name]}>
        {name === 'Heroes' && (
          <div className="flex gap-1" role="group" aria-label="Level">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} className="btn min-w-0 flex-1 px-0" aria-pressed={n === level} aria-label={`Level ${n}`} onClick={() => setLevel(n)}>{n}</button>)}
          </div>
        )}
        {lines(all.slice(0, shown))}
        {all.length > shown && <button className="btn" onClick={() => setMore({ ...more, [name]: shown + PAGE * 4 })}>{all.length - shown} more</button>}
      </Section>
    )
  }
  const by = (keys: string[]) => keys.flatMap((key) => things.find((it) => it.key === key) ?? [])
  const [starred, recent] = [by(stars), by(lately.filter((key) => !stars.includes(key)))]
  return (
    <>
      <div className="sticky -top-3 z-[1] -mx-3 -mt-3 mb-1 grid gap-2 border-b border-line bg-panel p-3">
        <div className="flex gap-1.5">
          <input id="palette-search" className="field" type="search" placeholder="Search" title="By name, kind, tag or description: oak, undead, CR 3" aria-label="Search the palette" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && found[0] && search.trim()) use(found[0]) }} />
          <button className="btn px-2 max-lg:hidden" aria-pressed={wide} title={wide ? 'Back to the narrow list' : 'Wide, with large pictures and filters'} aria-label="Wide" onClick={() => onWide(!wide)}>{wide ? '⇤' : '⇥'}</button>
        </div>
        {(wide || tag !== null) && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filters">
            {(wide ? tags : tags.filter((it) => it === tag)).map((it) => <button key={it} className="btn min-h-0 px-2 py-0.5 text-sm" aria-pressed={it === tag} onClick={() => setTag(it === tag ? null : it)}>{it}</button>)}
          </div>
        )}
      </div>
      {!searching && starred.length > 0 && <Section title="Starred">{lines(starred)}</Section>}
      {!searching && recent.length > 0 && <Section title="Used lately" open={false}>{lines(recent)}</Section>}
      {(Object.keys(GROUPS) as Group[]).map(group)}
      {found.length === 0 && <p className="py-3 text-dim">Nothing is called that. The search looks at names, kinds, tags and descriptions.</p>}
    </>
  )
}
