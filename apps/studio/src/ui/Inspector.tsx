// What is selected, and everything about it that can be changed.
import type { PropAsset } from '@fukuro/render'
import { gapFor } from '../hand.ts'
import type { SceneCreature, SceneSecret } from '@fukuro/crpg'
import { bareId, look, looksOf, type ItemSpec, type Slot } from '@fukuro/rules'
import { Portrait } from '@fukuro/ui'
import { skinCalled, skinNames } from '@fukuro/ui'
import { useState } from 'react'
import { kinOf } from '../game/kin.ts'
import { isBlock } from '../blocks.ts'
import { lookOf } from '../game/looks.ts'
import { faceOf } from '../game/symbols.ts'
import { thingOf, type Picked } from '../several.ts'
import { charactersOf, thingsOf } from '../story/names.ts'
import { catalog, content, library, type Sitter, type Studio } from '../studio.ts'
import { ScreenSection, ShowSection } from './code.tsx'
import { Designer } from './Designer.tsx'
import { HeroSheet } from './HeroSheet.tsx'
import { describeItem, fitsInto, itemsFor, nameOfSlot } from './items.ts'
import { BlockList, BlockSheet, MindSection } from './blocks.tsx'
import { AreaSheet, MusicSection } from './music.tsx'
import { SoundSection } from './sound.tsx'
import { TerritorySection, TerritorySheet } from './territories.tsx'
import { TriggerSection, TriggerSheet } from './triggers.tsx'
import { Numbers } from './Numbers.tsx'
import { Dialog, Field, Pick, Section } from './parts.tsx'
import { PhotoStudio } from '../gui/PhotoStudio.tsx'

export function Inspector({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { selection, creature } = editor
  if (editor.several.length > 0) return <SeveralSheet studio={studio} />
  if (creature) return <CreatureSheet key={creature.key} studio={studio} entry={creature} />
  if (editor.tool.type === 'prop') return <HandSheet studio={studio} />
  if (selection?.kind === 'prop' || selection?.kind === 'wall') return <ThingSheet studio={studio} kind={selection.kind} index={selection.index} />
  if (selection?.kind === 'secret') return <SecretSheet key={editor.scene.secrets[selection.index]!.key} studio={studio} index={selection.index} />
  if (selection?.kind === 'spot') return <SpotSheet key={editor.scene.spots[selection.index]!.key} studio={studio} index={selection.index} />
  if (selection?.kind === 'music') return <AreaSheet key={editor.area!.key} studio={studio} area={editor.area!} index={selection.index} />
  if (selection?.kind === 'territory') return <TerritorySheet key={editor.territory!.key} studio={studio} territory={editor.territory!} index={selection.index} />
  if (selection?.kind === 'trigger') return <TriggerSheet key={editor.trigger!.key} studio={studio} trigger={editor.trigger!} index={selection.index} />
  if (selection && selection.kind !== 'creature' && isBlock(selection.kind)) return <BlockSheet key={`${selection.kind}${selection.index}`} studio={studio} kind={selection.kind} index={selection.index} />
  return <SceneSheet studio={studio} />
}
function SceneSheet({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { scene } = editor
  const lands = catalog.list('land').flatMap((it) => catalog.land(it.id) ?? [])
  /** A landscape brings its own size and its own light. */
  const settle = (id: string) => {
    const land = lands.find((it) => it.id === id)
    const left = lands.find((it) => it.id === scene.land)
    const lightOf = (it: typeof left) => it?.mood ?? 'cave'
    editor.edit((s) => {
      if (!land) {
        delete s.land
        if (s.mood === lightOf(left)) s.mood = 'cellar'
        return
      }
      Object.assign(s, { land: land.id, mood: lightOf(land) })
      s.size = [...land.size]
    })
  }
  const most = scene.regions.length > 0 ? 240 : 80
  const size = (axis: 0 | 1, value: number) => {
    if (!Number.isInteger(value) || value < 4 || value > most) return
    editor.edit((s) => { s.size[axis] = value })
  }
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">Scene</h2>
      <Field label="Name"><input id="scene-name" key={scene.name} className="field" defaultValue={scene.name} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== scene.name) editor.edit((s) => { s.name = name }) }} /></Field>
      <Field label="Place"><Pick label="Place" value={scene.land ?? ''} onPick={settle} options={[{ value: '', label: 'Open ground' }, ...lands.map((it) => ({ value: it.id, label: it.name }))]} /></Field>
      {!scene.land && <>
      <Field label="Width"><input id="scene-width" key={`w${scene.size[0]}`} className="field" type="number" min={4} max={most} defaultValue={scene.size[0]} onBlur={(e) => { if (Number(e.target.value) !== scene.size[0]) size(0, Number(e.target.value)) }} /></Field>
      <Field label="Depth"><input id="scene-depth" key={`d${scene.size[1]}`} className="field" type="number" min={4} max={most} defaultValue={scene.size[1]} onBlur={(e) => { if (Number(e.target.value) !== scene.size[1]) size(1, Number(e.target.value)) }} /></Field>
      <Field label="Floor"><Pick label="Floor" value={scene.floor} onPick={(floor) => editor.edit((s) => { s.floor = floor })} options={catalog.list('floor').map((f) => ({ value: f.id, label: f.name }))} /></Field>
      </>}
      <Field label="Light"><Pick label="Light" value={scene.mood} onPick={(mood) => editor.edit((s) => { s.mood = mood })} options={content.ofKind('mood').map((it) => ({ value: bareId(it.id), label: it.name }))} /></Field>
      <Field label="Begins with"><Pick label="Begins with" value={scene.begins} onPick={(begins) => editor.edit((s) => { s.begins = begins as typeof s.begins })} options={[{ value: 'walking', label: 'Walking around' }, { value: 'fight', label: 'The fight' }]} /></Field>
      <Field label="Story"><Pick label="Story" value={scene.story ?? ''} empty="None" onPick={(story) => editor.edit((s) => { if (story) s.story = story; else delete s.story })} options={library.names.map((name) => ({ value: name, label: name }))} /></Field>
      {scene.story && studio.files && <div className="grid grid-cols-2 gap-1.5"><button className="btn" onClick={() => studio.showQuests()}>Quests</button><button className="btn" onClick={() => { studio.files!.shelf = 'files'; void studio.files!.show(`stories/${scene.story}/settings.yaml`) }}>Files of the story</button></div>}
      <Field label="Thoughts"><Pick label="Thoughts" value={scene['mind-reading'] === undefined ? '' : String(scene['mind-reading'])} empty="As the story says" onPick={(v) => editor.edit((s) => { if (v === '') delete s['mind-reading']; else s['mind-reading'] = Number(v) })} options={[{ value: '0', label: 'Nobody can read them' }, { value: '1', label: 'Heroes read what and whom' }]} /></Field>
      <Field label="Places"><Pick label="Places" value={scene['show-places'] ?? ''} empty="As the story says" onPick={(v) => editor.edit((s) => { if (v === '') delete s['show-places']; else s['show-places'] = v as 'faint' })} options={[{ value: 'clear', label: 'Shown clearly' }, { value: 'faint', label: 'Shown faintly' }, { value: 'off', label: 'Not shown' }]} /></Field>
      <Field label="Interface"><Pick label="Interface" value={scene['interface-at-home'] ?? ''} empty="None belongs here" onPick={(v) => editor.edit((s) => { if (v === '') delete s['interface-at-home']; else s['interface-at-home'] = v })} options={skinNames().map((value) => ({ value, label: skinCalled(value).name }))} /></Field>
      <RegionSection studio={studio} />
      <MusicSection studio={studio} />
      <SoundSection studio={studio} />
      <TerritorySection studio={studio} />
      <TriggerSection studio={studio} />
      <ShowSection studio={studio} />
      <Section title={`On the table (${scene.creatures.length})`}>
        {scene.creatures.map((c) => {
          const { state, ids } = editor.prepared
          const it = state.creatures[ids[c.key]!]!
          return <button key={c.key} className="btn justify-between" onClick={() => editor.select({ kind: 'creature', key: c.key })}><span className="truncate">{it.name}</span><span className={`text-sm ${it.side === 'heroes' ? 'text-jade' : it.side === 'bystanders' ? 'text-[#d9b45f]' : 'text-blood'}`}>{it.side}</span></button>
        })}
        {scene.creatures.length === 0 && <p className="text-dim">Nobody yet. Pick a hero or a monster and click into the scene.</p>}
      </Section>
      <BlockList studio={studio} />
      <button className="btn" title="Reinforcements, phases of a boss, other ways to win" onClick={() => editor.planFight()}>Plan a fight</button>
      {scene.secrets.length > 0 && (
        <Section title={`Hidden (${scene.secrets.length})`}>
          {scene.secrets.map((s, index) => <button key={s.key} className="btn justify-between" onClick={() => editor.select({ kind: 'secret', index })}><span className="truncate">{s.name}</span><span className="text-sm text-dim">DC {s.dc}</span></button>)}
        </Section>
      )}
      {scene.spots.length > 0 && (
        <Section title={`To be looked at (${scene.spots.length})`}>
          {scene.spots.map((s, index) => <button key={s.key} className="btn justify-between" onClick={() => editor.select({ kind: 'spot', index })}><span className="truncate">{s.name}</span></button>)}
        </Section>
      )}
      {scene.items.length > 0 && (
        <Section title="Designed items">
          {scene.items.map((item, i) => <div key={i} className="flex items-center justify-between gap-2"><span className="min-w-0">{describeItem(item)}</span><button className="btn" aria-label={`Delete ${describeItem(item)}`} onClick={() => editor.edit((s) => { s.items.splice(i, 1) })}>Delete</button></div>)}
        </Section>
      )}
      <ScreenSection studio={studio} />
    </div>
  )
}
/** Other scenes that lie in this one, and are played with it as one. */
function RegionSection({ studio }: { studio: Studio }) {
  const { editor, game: { scenes } } = studio
  const { regions, size } = editor.scene
  const within = editor.file === null ? null : scenes.within(editor.file)
  const nameOf = (file: string) => scenes.raw(file)?.name ?? file
  if (within !== null) return (
    <Section title="Part of a larger scene">
      <button className="btn" title={`Open scenes/${within}.yaml`} onClick={() => void studio.go(within)}><span className="truncate">{nameOf(within)}</span></button>
      {studio.around?.neighbours.map(({ file, name }) => <button key={file} className="btn" title={`Open scenes/${file}.yaml, which lies beside this one`} onClick={() => void studio.go(file)}><span className="truncate">{name}</span></button>)}
      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={studio.settings.showAround} onChange={(e) => studio.set({ showAround: e.target.checked })} />Show what lies beside it</label>
    </Section>
  )
  const free = Object.keys(studio.scenes).filter((file) => file !== editor.file && !regions.some((it) => it.scene === file) && scenes.raw(file)?.regions.length === 0)
  /** Beside those that are there. The scene grows if it has to. */
  const add = (file: string) => editor.edit((s) => {
    const { size: [width, height] } = scenes.raw(file)!
    const x = s.regions.reduce((end, it) => Math.max(end, it.at[0] + (scenes.raw(it.scene)?.size[0] ?? 0)), 0)
    s.regions.push({ scene: file, at: [x, 0] })
    s.size = [Math.min(240, Math.max(s.size[0], x + width)), Math.max(s.size[1], height)]
  })
  const move = (i: number, axis: 0 | 1, value: number) => { if (Number.isInteger(value) && value >= 0 && value < size[axis]) editor.edit((s) => { s.regions[i]!.at[axis] = value }) }
  return (
    <Section title={`Regions (${regions.length})`}>
      {regions.map(({ scene: file, at }, i) => (
        <div key={file} className="grid gap-1.5">
          <div className="flex gap-1">
            <button className="btn min-w-0 flex-1" title={`Open scenes/${file}.yaml to change what lies there`} onClick={() => void studio.go(file)}><span className="truncate">{nameOf(file)}</span></button>
            <button className="btn px-2.5" aria-label={`Take out ${nameOf(file)}`} title="Take it out of this scene. Its file stays." onClick={() => editor.edit((s) => { s.regions.splice(i, 1) })}>✕</button>
          </div>
          <div className="flex gap-3">
            {([0, 1] as const).map((axis) => <label key={axis} className="flex min-w-0 flex-1 items-center gap-2 text-dim">{axis === 0 ? 'Across' : 'Down'}<input className="field min-w-0 flex-1 text-bone" type="number" min={0} max={240} key={at[axis]} defaultValue={at[axis]} aria-label={`${axis === 0 ? 'Across' : 'Down'}, ${nameOf(file)}`} onBlur={(e) => { if (Number(e.target.value) !== at[axis]) move(i, axis, Number(e.target.value)) }} /></label>)}
          </div>
        </div>
      ))}
      {free.length > 0 && <Pick label="Add a scene as a region" value="" empty="Add a scene, without a seam" options={free.map((file) => ({ value: file, label: nameOf(file) }))} onPick={(file) => { if (file) add(file) }} />}
    </Section>
  )
}
/** What several things are called, and what can be done with all of them. */
function SeveralSheet({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { scene, several } = editor
  const words = (key: string) => key.replaceAll('-', ' ')
  const nameOf = (it: Picked): string => {
    if (it.kind === 'creature') return editor.prepared.state.creatures[editor.prepared.ids[it.key]!]?.name ?? it.key
    const thing = thingOf(scene, it) as { name?: string; key?: string; asset?: string }
    return thing.name || (thing.asset && catalog.assets.get(thing.asset)?.name) || (thing.key ? words(thing.key) : it.kind)
  }
  return (
    <div className="grid gap-3">
      <h2 className="title text-2xl">{several.length} things</h2>
      <p className="text-dim">Drag one of them to move them all. Shift + click adds one or takes it out.</p>
      <div className="flex flex-wrap gap-2"><button className="btn" title="Ctrl + D" onClick={() => editor.duplicate()}>Duplicate</button><button className="btn" title="Delete" onClick={() => editor.remove()}>Remove all</button><button className="btn" title="Escape" onClick={() => editor.select(null)}>Select nothing</button></div>
      <ul className="grid gap-1">
        {several.map((it) => (
          <li key={it.kind === 'creature' ? it.key : `${it.kind} ${it.index}`} className="flex gap-1">
            <button className="btn min-w-0 flex-1 justify-between gap-2" title="Only this one" onClick={() => editor.select(it)}><span className="truncate">{nameOf(it)}</span><span className="text-sm text-dim">{KINDS[it.kind] ?? it.kind}</span></button>
            <button className="btn px-2.5" aria-label={`Leave out ${nameOf(it)}`} title="Leave this one out" onClick={() => editor.choose(several.filter((other) => other !== it))}>✕</button>
          </li>
        ))}
      </ul>
    </div>
  )
}
const KINDS: Partial<Record<Picked['kind'], string>> = { prop: 'thing', object: 'thing to use', secret: 'hidden', trap: 'trap', spot: 'mark of the story', patrol: 'round', link: 'way up' }
/** Whether it takes a color: things from model files do. */
const canTint = (id: string): boolean => { const asset = catalog.assets.get(id); return asset !== undefined && 'tints' in asset && asset.tints === true }
function TintField({ tint, onTint }: { tint: string | undefined; onTint: (tint: string | undefined) => void }) {
  return (
    <Field label="Color"><span className="flex gap-2"><input id="thing-tint" aria-label="Color" title="Laid over its own colors. White leaves it as it is" className="field h-9 min-w-0 flex-1 p-1" type="color" value={tint ?? '#ffffff'} onChange={(e) => onTint(e.target.value === '#ffffff' ? undefined : e.target.value)} />{tint && <button type="button" className="btn" onClick={() => onTint(undefined)}>Its own</button>}</span></Field>
  )
}
/** What is about to be put down. */
function HandSheet({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { hand, kinds } = editor
  const { strew } = hand
  const slide = (id: string, label: string, value: number, [min, max, step]: [number, number, number], say: string, change: (value: number) => void, off = false) => (
    <Field label={label}><input id={`hand-${id}`} className="field accent-jade disabled:opacity-40" type="range" disabled={off} min={min} max={max} step={step} value={value} aria-valuetext={say} title={say} onChange={(e) => change(Number(e.target.value))} /></Field>
  )
  const check = (label: string, title: string, on: boolean, change: (on: boolean) => void) => <label className="flex items-center gap-2" title={title}><input type="checkbox" className="size-4 accent-jade" checked={on} onChange={(e) => change(e.target.checked)} />{label}</label>
  const name = (id: string) => catalog.assets.get(id)?.name ?? id
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">{kinds.length === 1 ? name(kinds[0]!) : `One of ${kinds.length}`}</h2>
      <p className="text-dim">{strew ? 'In your hand. Drag through the scene to strew it.' : 'In your hand. Click into the scene to put it down, as often as you like.'}</p>
      {kinds.length > 1 && <ul className="flex flex-wrap gap-1">{kinds.map((id) => <li key={id}><button className="btn min-h-0 px-2 py-0.5 text-sm" title="Put this one back" onClick={() => editor.alsoUse(id)}>{name(id)} ✕</button></li>)}</ul>}
      {slide('turn', 'Turned', hand.turn, [0, 355, 5], `${hand.turn} degrees. R turns it too`, (turn) => editor.setHand({ turn }), hand.mixed)}
      {slide('size', 'Size', hand.scale, [0.5, 2, 0.05], `${hand.scale}`, (scale) => editor.setHand({ scale }))}
      {kinds.some(canTint) && <TintField tint={hand.tint} onTint={(tint) => editor.setHand({ tint: tint ?? null })} />}
      {check('Mixed', 'Each one is turned another way, and a little larger or smaller', hand.mixed, (mixed) => editor.setHand({ mixed }))}
      {check('Anywhere', 'Not only in the middle of a square', hand.free, (free) => editor.setHand({ free }))}
      {check('Strew', 'Drag through the scene, and many of them stand there', strew !== null, (on) => editor.setHand(on ? { strew: { gap: gapFor(catalog.list('prop', 'light', 'tree').filter((it) => kinds.includes(it.id)) as PropAsset[]), around: 3 }, mixed: true, free: true } : { strew: null }))}
      {strew && slide('gap', 'Apart', strew.gap, [0.25, 8, 0.25], `${strew.gap} squares from one to the next`, (gap) => editor.setHand({ strew: { ...strew, gap } }))}
      {strew && slide('around', 'Width', strew.around, [0, 8, 0.5], strew.around === 0 ? 'One after the other, along your way' : `${strew.around} squares around the pointer`, (around) => editor.setHand({ strew: { ...strew, around } }))}
      <p className="text-dim">Shift + click in the list takes more kinds into the hand, and chance picks one of them.</p>
      <div><button className="btn" title="Escape" onClick={() => editor.select(null)}>Put away</button></div>
    </div>
  )
}
function ThingSheet({ studio, kind, index }: { studio: Studio; kind: 'wall' | 'prop'; index: number }) {
  const { editor } = studio
  const thing = (kind === 'wall' ? editor.scene.walls : editor.scene.props)[index]!
  const prop = 'at' in thing ? thing : null
  const wall = 'from' in thing ? thing : null
  const { blocks } = catalog.footprint(thing.asset)
  const change = <T extends object>(edit: (it: T) => void) => editor.edit((s) => edit((kind === 'wall' ? s.walls : s.props)[index] as unknown as T))
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">{catalog.assets.get(thing.asset)?.name ?? thing.asset}</h2>
      <p className="text-dim">{{ none: 'In nobody\'s way.', movement: 'Blocks the way, but not the view. Gives cover.', sight: 'Blocks the way and the view.' }[blocks]}</p>
      <Field label="Kind"><Pick label="Kind" value={thing.asset} onPick={(asset) => change<{ asset: string }>((it) => { it.asset = asset })} options={(kind === 'wall' ? catalog.list('wall', 'door') : catalog.list('prop', 'light', 'tree')).map((a) => ({ value: a.id, label: a.name }))} /></Field>
      {prop && <Field label="Turned"><input id="prop-turn" className="field accent-jade" type="range" min={0} max={355} step={5} value={prop.turn} aria-valuetext={`${prop.turn} degrees`} onChange={(e) => change<typeof prop>((it) => { it.turn = Number(e.target.value) })} /></Field>}
      {prop && <Field label="Size"><input id="prop-size" className="field accent-jade" type="range" min={0.5} max={2} step={0.05} value={prop.scale} aria-valuetext={`${prop.scale}`} onChange={(e) => change<typeof prop>((it) => { it.scale = Number(e.target.value) })} /></Field>}
      {prop && canTint(prop.asset) && <TintField tint={prop.tint} onTint={(tint) => change<typeof prop>((it) => { if (tint) it.tint = tint; else delete it.tint })} />}
      {wall && <Field label="Thickness"><input id="wall-thickness" className="field accent-jade" type="range" min={0.2} max={3} step={0.1} value={wall.thickness} aria-valuetext={`${wall.thickness}`} onChange={(e) => change<typeof wall>((it) => { it.thickness = Number(e.target.value) })} /></Field>}
      {prop && editor.seatsOn(index) > 0 && <p className="text-dim">{editor.seatsOn(index) === 1 ? 'One seat.' : `${editor.seatsOn(index)} seats.`} Drag somebody onto it, and they sit down.</p>}
      <div className="flex flex-wrap gap-2"><button className="btn" title="Ctrl + D" onClick={() => editor.duplicate()}>Duplicate</button><button className="btn" onClick={() => editor.remove()}>Remove</button></div>
    </div>
  )
}

function SecretSheet({ studio, index }: { studio: Studio; index: number }) {
  const { editor } = studio
  const secret = editor.scene.secrets[index]!
  const change = (edit: (it: SceneSecret) => void) => editor.edit((s) => edit(s.secrets[index]!))
  const number = (field: 'dc' | 'range', label: string, max: number) => (
    <Field label={label}><input id={`secret-${field}`} key={secret[field]} className="field" type="number" min={0} max={max} defaultValue={secret[field]} onBlur={(e) => { const value = e.target.valueAsNumber; if (Number.isInteger(value) && value >= 0 && value !== secret[field]) change((it) => { it[field] = value }) }} /></Field>
  )
  const skills = content.ofKind('skill').map((s) => ({ value: s.id.slice('skill.'.length), label: s.name })).sort((a, b) => (a.label < b.label ? -1 : 1))
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">Hidden thing</h2>
      <p className="text-dim">In a fight nobody sees it until a hero notices it in passing or searches within 10 feet.</p>
      <Field label="Name"><input id="secret-name" key={secret.name} className="field" defaultValue={secret.name} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== secret.name) change((it) => { it.name = name }) }} /></Field>
      <Field label="What it is"><textarea id="secret-text" key={secret.text} className="field h-20" defaultValue={secret.text} onBlur={(e) => { const text = e.target.value.trim(); if (text !== secret.text) change((it) => { it.text = text }) }} /></Field>
      <Field label="Found with"><Pick label="Found with" value={secret.skill} onPick={(skill) => change((it) => { it.skill = skill })} options={skills} /></Field>
      {number('dc', 'DC', 60)}
      {number('range', 'Seen from (ft)', 400)}
      <p className="text-dim">Every 10 feet of distance add 1 to the DC. 0 feet: only by searching.</p>
      <div><button className="btn" onClick={() => editor.remove()}>Remove</button></div>
    </div>
  )
}

/** A mark on the table that opens a conversation, or is a place of the story. */
function SpotSheet({ studio, index }: { studio: Studio; index: number }) {
  const { editor } = studio
  const spot = editor.scene.spots[index]!
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">Mark of the story</h2>
      <p className="text-dim">Shows as a golden mark while the party walks around, as long as the story has something to say about it.</p>
      <Field label="Name"><input id="spot-name" key={spot.name} className="field" defaultValue={spot.name} onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== spot.name) editor.edit((s) => { s.spots[index]!.name = name }) }} /></Field>
      <Field label="Opens"><Pick label="Opens" value={spot.opens} onPick={(opens) => editor.edit((s) => { s.spots[index]!.opens = opens })} options={thingsOf(studio.storyOf(editor.scene))} /></Field>
      <div><button className="btn" onClick={() => editor.remove()}>Remove</button></div>
    </div>
  )
}

function CreatureSheet({ studio, entry }: { studio: Studio; entry: SceneCreature }) {
  const { editor } = studio
  const { state, ids } = editor.prepared
  const id = ids[entry.key]!
  const creature = state.creatures[id]!
  const change = (edit: (c: SceneCreature) => void) => editor.editCreature(entry.key, edit)
  const side = entry.side ?? (entry.hero ? 'heroes' : 'monsters')
  const others = editor.scene.creatures.filter((c) => c.key !== entry.key && c.belongsTo !== entry.key)
  const sitter = look(state, content, (w): Sitter => ({ id, look: lookOf(w, id), face: faceOf(w, id), asked: looksOf(creature, content.leanings) }))
  const [painting, setPainting] = useState(false)
  const story = studio.storyOf(editor.scene)
  const nameOf = (key: string) => state.creatures[ids[key]!]!.name
  return (
    <div className="grid gap-2">
      <input id="creature-name" key={creature.name} aria-label="Name" className="title w-full rounded border border-transparent bg-transparent py-1 text-3xl hover:border-line focus:border-line" defaultValue={creature.name}
        onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== creature.name) change((c) => { c.name = name; if (c.hero) c.hero.name = name }) }} />
      <button className="flex items-center gap-3 rounded text-left hover:bg-raised" onClick={() => setPainting(true)}>
        <span className="size-20 flex-none overflow-hidden rounded"><Portrait face={sitter.face} picture={studio.pictureFrom(entry.portrait, sitter)} name="" /></span>
        <span className="text-jade underline">Portrait</span>
      </button>
      {painting && (
        <Dialog title={`Portrait of ${creature.name}`} onClose={() => setPainting(false)} wide>
          <PhotoStudio studio={studio} sitter={sitter} name={creature.name} kin={kinOf(state, id, content)} value={entry.portrait ?? null} onChange={(portrait) => studio.setPortraitInScene(entry.key, portrait)} character={entry} />
        </Dialog>
      )}
      <p className="text-dim">{entry.monster ? content.creature(entry.monster).text : `${creature.progressions.map((p) => `${content.progression(p.id).name} ${p.level}`).join(', ')}, ${content.ancestry(creature.ancestry!).name}`}</p>
      {entry.sits && <p className="flex items-center justify-between gap-2"><span className="text-dim">Sits on {entry.sits.on.replaceAll('-', ' ')}, seat {entry.sits.seat}</span><button className="btn" onClick={() => change((c) => { delete c.sits })}>Stand up</button></p>}
      <Field label="Side"><Pick label="Side" value={creature.side} onPick={(v) => change((c) => { c.side = v as 'heroes'; delete c.belongsTo })} options={[{ value: 'heroes', label: 'Heroes' }, { value: 'monsters', label: 'Monsters' }, { value: 'bystanders', label: 'Bystanders' }]} /></Field>
      <Field label="Played by"><Pick label="Played by" value={creature.controller} onPick={(v) => change((c) => { c.controller = v as 'ai' })} options={[{ value: 'player', label: 'Me' }, { value: 'ai', label: 'The computer' }]} /></Field>
      <Field label="Belongs to"><Pick label="Belongs to" value={entry.belongsTo ?? ''} empty="Nobody" onPick={(v) => change((c) => { if (v) c.belongsTo = v; else delete c.belongsTo })} options={others.map((c) => ({ value: c.key, label: nameOf(c.key) }))} /></Field>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={entry.unaware ?? false} onChange={(e) => change((c) => { if (e.target.checked) c.unaware = true; else delete c.unaware })} />Does not see the fight coming</label>
      <label className="flex items-center gap-2" title="Steps do not make it turn round. What is in front of it, it sees"><input type="checkbox" className="size-5 accent-jade" checked={entry.absorbed ?? false} onChange={(e) => change((c) => { if (e.target.checked) c.absorbed = true; else delete c.absorbed })} />Hears nobody coming</label>
      {entry.hero && side === 'heroes' && <label className="flex items-center gap-2" title="In the reserve. The player can bring them along at a camp"><input type="checkbox" className="size-5 accent-jade" checked={entry.reserve ?? false} onChange={(e) => change((c) => { if (e.target.checked) c.reserve = true; else delete c.reserve })} />Waits at home</label>}
      {entry.hero && side === 'heroes' && <label className="flex items-center gap-2" title="Before the game begins the player chooses name, looks and class. Until then this hero stands here"><input type="checkbox" className="size-5 accent-jade" checked={Boolean(entry.chosen)} onChange={(e) => editor.leaveToPlayer(e.target.checked ? entry.key : null)} />The player makes this hero</label>}
      {story && <Field label="In the story"><Pick label="In the story" value={entry.character ?? ''} empty="Nobody special" onPick={(v) => change((c) => { if (v) c.character = v; else { delete c.character; delete c.away } })} options={charactersOf(story)} /></Field>}
      {story && entry.character && studio.files && !entry.character.startsWith('hero:') && <button className="btn" onClick={() => studio.showStory(entry.character!)}>What the story says about them</button>}
      {story && entry.character && <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={entry.away ?? false} onChange={(e) => change((c) => { if (e.target.checked) c.away = true; else delete c.away })} />Not there yet: the story lets them arrive</label>}
      <Section title="Equipment"><Equipment studio={studio} entry={entry} /></Section>
      {entry.hero && <HeroSheet studio={studio} entry={entry} id={id} />}
      <MindSection studio={studio} entry={entry} />
      <Section title="Numbers"><Numbers state={state} id={id} /></Section>
      <div className="flex flex-wrap gap-2 border-t border-line pt-3"><button className="btn" onClick={() => editor.duplicate()}>Duplicate</button><button className="btn" onClick={() => editor.remove()}>Remove</button>
        {entry.monster && entry.equipment && <button className="btn" onClick={() => change((c) => { delete c.equipment })}>Usual equipment</button>}</div>
      {side !== creature.side && <p className="text-dim">Fights on the side of its master.</p>}
    </div>
  )
}

function Equipment({ studio, entry }: { studio: Studio; entry: SceneCreature }) {
  const { editor } = studio
  const [design, setDesign] = useState<{ slot: Slot | null; start: ItemSpec } | null>(null)
  const equipment = editor.equipmentOf(entry)
  const worn = editor.wornBy(entry)
  const inUse = new Set(Object.values(worn))
  const pack = equipment.map((spec, index) => ({ spec, index })).filter(({ index }) => !inUse.has(index))
  const [more, setMore] = useState(false)
  const slots = content.slots.map((it) => bareId(it.id))
  const main: Slot[] = ['main-hand', 'off-hand', 'armor']
  const shown = slots.filter((slot) => more || main.includes(slot) || worn[slot] !== undefined)
  const row = (slot: Slot) => {
    const now = worn[slot] === undefined ? null : equipment[worn[slot]]!
    const plain = now && !now.name && !now.enhancement && !now.masterwork && !now.properties?.length
    const designed = editor.scene.items.map((item, i) => ({ item, value: `design:${i}` })).filter(({ item }) => fitsInto(item.item, slot))
    const value = !now ? '' : plain ? now.item : 'now'
    return (
      <div key={slot} className="grid grid-cols-[4.6rem_minmax(0,1fr)_auto] items-center gap-1.5">
        <span className="text-dim">{nameOfSlot(slot)}</span>
        <Pick label={nameOfSlot(slot)} value={value} empty="Empty" onPick={(v) => { if (v !== 'now') editor.wear(entry.key, slot, v === '' ? null : v.startsWith('design:') ? editor.scene.items[Number(v.slice(7))]! : { item: v }) }}
          options={[...(value === 'now' ? [{ value: 'now', label: describeItem(now!) }] : []), ...designed.map((d) => ({ value: d.value, label: describeItem(d.item) })), ...itemsFor(slot).map((i) => ({ value: i.id, label: i.name }))]} />
        <button className="btn px-2" title="Design an item for this slot" onClick={() => setDesign({ slot, start: now ?? { item: itemsFor(slot)[0]!.id } })}>Design</button>
      </div>
    )
  }
  return (
    <>
      {shown.map(row)}
      {!more && <button className="justify-self-start text-jade underline" onClick={() => setMore(true)}>Rings, belts and the rest</button>}
      <h4 className="mt-1 font-bold">Backpack</h4>
      {pack.map(({ spec, index }) => (
        <div key={index} className="flex items-center justify-between gap-2"><span className="min-w-0">{describeItem(spec)}</span>
          <button className="btn px-2" aria-label={`Remove ${describeItem(spec)}`} onClick={() => editor.setEquipment(entry.key, equipment.filter((_, i) => i !== index))}>Remove</button></div>
      ))}
      <Pick label="Add to the backpack" value="" empty="Add something" onPick={(v) => { if (v) editor.setEquipment(entry.key, [...equipment.map((spec, i) => { const slot = slots.find((s) => worn[s] === i); return slot ? { ...spec, slot } : spec }), { item: v }]) }}
        options={content.ofKind('item').map((i) => ({ value: i.id, label: i.name })).sort((a, b) => (a.label < b.label ? -1 : 1))} />
      {design && (
        <Designer start={design.start} slot={design.slot} owner={editor.prepared.state.creatures[editor.prepared.ids[entry.key]!]!.name} onClose={() => setDesign(null)} onDone={(item, wear) => {
          const { slot } = design
          setDesign(null)
          editor.edit((s) => { s.items = [...s.items.filter((i) => describeItem(i) !== describeItem(item)), item] })
          if (wear && slot) editor.wear(entry.key, slot, item)
        }} />
      )}
    </>
  )
}
