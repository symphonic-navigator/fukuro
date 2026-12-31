// The sheets of floors, stairs, things, places, patrols, groups, camps and fights, and how somebody thinks.
import { FIGHT_SCRIPTS, meaningId, nightLevels, nightRules, runSettingsOf, type NightLevelName, type SceneCamp, SceneCampSchema, SceneFightSchema, SceneFloorSchema, SceneGroupSchema, SceneHillSchema, SceneLinkSchema, SceneObjectSchema, ScenePassageSchema, ScenePatrolSchema, ScenePlaceSchema, SceneStairsSchema, SceneTrapSchema, settingsFor, storeysOf, tableOf, type Scene, type SceneCreature, type SceneGroup, type SceneHill, type SceneObject } from '@fukuro/crpg'
import { DIALS, dialProblem, type Dial } from '@fukuro/mind'
import { STEEP } from '@fukuro/world'
import { useMemo, useState, type ReactNode } from 'react'
import { parse, stringify } from 'yaml'
import { TRAP_STATES } from '@fukuro/rules'
import { BLOCKS, squaresOfTrap, type BlockKind } from '../blocks.ts'
import { nameIn } from '../scene-file.ts'
import { catalog, code, content, type Studio } from '../studio.ts'
import { mustHave, ParamFields } from './params.tsx'
import { Field, Pick, Section } from './parts.tsx'

interface Read { safeParse(raw: unknown): { success: boolean; data?: unknown; error?: { issues: { path: PropertyKey[]; message: string }[] } } }
const SCHEMAS: Record<BlockKind, Read> = { hill: SceneHillSchema, floor: SceneFloorSchema, stairs: SceneStairsSchema, object: SceneObjectSchema, place: ScenePlaceSchema, patrol: ScenePatrolSchema, camp: SceneCampSchema, trap: SceneTrapSchema, passage: ScenePassageSchema, link: SceneLinkSchema, group: SceneGroupSchema, fight: SceneFightSchema }
const TITLES: Record<BlockKind, string> = { hill: 'Hill', floor: 'Floor', stairs: 'Stairs', object: 'Thing', place: 'Place', patrol: 'Round', camp: 'Camp', trap: 'Trap', passage: 'Way to another scene', link: 'Way up', group: 'Group', fight: 'Plan of a fight' }
const ABOUT: Record<BlockKind, string> = {
  hill: 'Whoever stands higher strikes better. Steep slopes cost double on the way up, and nobody walks up a cliff.',
  floor: 'Whoever is below it does not get wet. Stairs cut their own hole.', stairs: 'From the lower end to the upper end.', object: 'It has a state, and that is saved with the game.',
  place: 'Good for something. Enemies whom it suits use it, nobody has to.', patrol: 'They walk this round while nothing happens.', camp: 'Where the party rests and changes who comes along.',
  trap: 'Nobody of the party knows of it before somebody notices it. Then they stop, and walk around it.',
  passage: 'The party walks there, the picture goes dark, and they arrive in the other scene.',
  link: 'Something to climb, or to jump across.', group: 'Creatures who belong together. Below: who is in the fight when one of them is.', fight: 'What happens in the middle of a fight here.',
}
export function Num({ label, value, min, max, step = 1, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (value: number) => void }) {
  return <Field label={label}><input key={value} className="field" type="number" aria-label={label} min={min} max={max} step={step} defaultValue={value} onBlur={(e) => { const now = e.target.valueAsNumber; if (Number.isFinite(now) && now !== value) onChange(Math.max(min ?? -Infinity, Math.min(max ?? Infinity, now))) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></Field>
}
export function Words({ label, value, empty, onChange }: { label: string; value: string; empty?: string; onChange: (value: string) => void }) {
  return <Field label={label}><input key={value} className="field" aria-label={label} placeholder={empty} defaultValue={value} onBlur={(e) => { const now = e.target.value.trim(); if (now !== value) onChange(now) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></Field>
}
/** Some of many, as buttons. */
function Many({ label, value, options, onChange }: { label: string; value: readonly string[]; options: { value: string; label: string; title?: string | undefined }[]; onChange: (value: string[]) => void }) {
  return (
    <div className="grid gap-1" role="group" aria-label={label}>
      <span className="text-dim">{label}</span>
      <div className="flex flex-wrap gap-1">{options.map((o) => <button key={o.value} type="button" className="btn px-2 py-0.5 text-sm" title={o.title} aria-pressed={value.includes(o.value)} onClick={() => onChange(value.includes(o.value) ? value.filter((v) => v !== o.value) : [...value, o.value])}>{o.label}</button>)}</div>
    </div>
  )
}
const LEVELS: Record<NightLevelName, string> = { engine: 'nobody says otherwise', game: 'from the game', scene: 'from the scene', part: 'from this part of the scene', territory: 'from the territory', camp: 'said here' }
type OwnNight = Pick<SceneCamp, 'risk' | 'supplies' | 'boon' | 'experience'>
/** What a night is like at a place: what it says itself, and what it gets from the levels below. Null as `camp`: in the open. */
export function NightFields({ studio, at, camp, own, change }: { studio: Studio; at: readonly [number, number]; camp: SceneCamp | null; own: OwnNight; change: (edit: (it: OwnNight) => void) => void }) {
  const { rules, from } = nightRules(nightLevels({ scene: studio.editor.scene, settings: { nights: runSettingsOf(studio.usualSettings()).nights } }, at, camp))
  const line = (field: keyof OwnNight, input: ReactNode) => (
    <div className="grid gap-1">
      {input}
      <span className="flex items-center gap-2 text-sm text-dim">{own[field] !== undefined ? 'said here' : LEVELS[from[field] ?? 'engine']}{own[field] !== undefined && <button className="btn px-2 py-0.5 text-sm" title="Take it from the levels below again" onClick={() => change((x) => { delete x[field] })}>Inherit</button>}</span>
    </div>
  )
  const { risk = 0, supplies = false, boon = 'none', experience = 'once-a-level' } = rules
  const boons = content.ofKind('feature').filter((f) => f.kind === 'spell-effect' || (boon !== 'none' && f.id === boon.feature)).map((f) => ({ value: f.id, label: f.name })).sort((a, b) => a.label.localeCompare(b.label))
  return <>
    {line('risk', <Num label="Risk of a raid at night (%)" value={Math.round(risk * 100)} min={0} max={100} step={5} onChange={(n) => change((x) => { x.risk = n / 100 })} />)}
    {line('supplies', <Num label="Nights with food (0: none, 99: always)" value={supplies === true ? 99 : Number(supplies)} min={0} max={99} onChange={(n) => change((x) => { x.supplies = n === 0 ? false : n >= 99 ? true : n })} />)}
    {line('boon', <Field label="What a night gives"><Pick label="What a night gives" value={boon === 'none' ? 'none' : boon.feature} options={[{ value: 'none', label: 'Nothing' }, ...boons]} onPick={(v) => change((x) => { x.boon = v === 'none' ? 'none' : { feature: v, hours: boon === 'none' ? 24 : boon.hours } })} /></Field>)}
    {risk > 0 && line('experience', <Field label="Beating raiders teaches"><Pick label="Beating raiders teaches" value={experience} options={[{ value: 'once-a-level', label: 'Each hero once a level here' }, { value: 'always', label: 'Like any other fight' }, { value: 'never', label: 'Nothing' }]} onPick={(v) => change((x) => { x.experience = v as typeof experience })} /></Field>)}
    {boon !== 'none' && <Num label="For so many hours" value={boon.hours} min={1} max={240} onChange={(n) => change((x) => { x.boon = { feature: boon.feature, hours: n } })} />}
  </>
}
/** Everything about it as it stands in the file, for what has no field of its own. */
export function AsText({ value, schema, onChange, open = false }: { value: unknown; schema: Read; onChange: (value: never) => void; open?: boolean }) {
  const text = stringify(value, { lineWidth: 60 })
  const [wrong, setWrong] = useState<string | null>(null)
  return (
    <Section title="As text" open={open}>
      <textarea key={text} aria-label="As text" spellCheck={false} className="field min-h-48 font-mono text-[13px] leading-snug" rows={Math.min(24, text.split('\n').length + 1)} defaultValue={text} onBlur={(e) => {
        if (e.target.value === text) return setWrong(null)
        let raw: unknown
        try { raw = parse(e.target.value) } catch (error) { return setWrong((error as Error).message.split('\n')[0]!) }
        const read = schema.safeParse(raw)
        if (!read.success) { const issue = read.error!.issues[0]!; return setWrong(`${issue.path.join('.') || 'It'}: ${issue.message}`) }
        setWrong(null)
        onChange(read.data as never)
      }} />
      {wrong && <p className="text-blood" role="alert">{wrong}</p>}
    </Section>
  )
}
const people = (studio: Studio) => studio.editor.scene.creatures.map((c) => ({ value: c.key, label: studio.editor.prepared.state.creatures[studio.editor.prepared.ids[c.key]!]?.name ?? c.key, title: c.key }))
/** The other scenes of the game, by file. Nobody travels into a part of a joined scene. */
export const scenesToGo = (studio: Studio, chosen?: string) => Object.entries(studio.scenes).filter(([file]) => file === chosen || (file !== studio.editor.file && studio.game.scenes.within(file) === null)).map(([file, text]) => ({ value: file, label: nameIn(text) || file }))
const groupsOf = (scene: Scene) => scene.groups.map((g) => ({ value: g.key, label: `Group ${g.key}` }))
const named = (kind: 'action' | 'meaning' | 'kind' | 'trait' | 'trap') => content.ofKind(kind).map((d) => ({ value: d.id, label: d.name, title: 'text' in d ? (d.text as string | undefined) : undefined })).sort((a, b) => (a.label < b.label ? -1 : 1))

export function BlockSheet({ studio, kind, index }: { studio: Studio; kind: BlockKind; index: number }) {
  const { editor } = studio
  const { scene } = editor
  const it = scene[BLOCKS[kind]][index]!
  const change = (edit: (it: never) => void) => editor.edit((s) => edit(s[BLOCKS[kind]][index] as never))
  const replace = (value: never) => editor.edit((s) => { (s[BLOCKS[kind]] as never[])[index] = value })
  return (
    <div className="grid gap-2">
      <h2 className="title text-2xl">{TITLES[kind]}{'key' in it && it.key !== undefined ? <span className="text-base text-dim"> {it.key}</span> : null}</h2>
      <p className="text-dim">{ABOUT[kind]}</p>
      <Fields studio={studio} kind={kind} index={index} change={change as (edit: (it: any) => void) => void} />
      <AsText key={`${kind}${index}`} value={it} schema={SCHEMAS[kind]} onChange={replace} open={kind === 'fight'} />
      <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => editor.remove()}>Remove</button><button className="btn" onClick={() => editor.select(null)}>Back to the scene</button></div>
    </div>
  )
}
/** Scripts that have a say in what somebody does in this fight. */
function OrderFields({ studio, index, change }: { studio: Studio; index: number; change: (edit: (it: any) => void) => void }) {
  const { scene } = studio.editor
  const all = [...code.fights, ...FIGHT_SCRIPTS.filter((it) => !code.fights.some((own) => own.name === it.name))]
  const who = [...people(studio), ...groupsOf(scene)]
  return <>
    <h4 className="font-bold">Scripts that have a say</h4>
    {scene.fights[index]!.orders.map((order, i) => {
      const script = all.find((it) => it.name === order.script)
      return (
        <div key={i} className="grid gap-1.5 border-l-2 border-line pl-2">
          <div className="flex items-center gap-1.5"><b className="min-w-0 flex-1 truncate">{order.script}</b><button type="button" className="btn px-2" aria-label={`Take ${order.script} out`} onClick={() => change((x) => { x.orders.splice(i, 1) })}>Remove</button></div>
          <p className="text-sm text-dim">{script ? script.doc : `There is no fight script "${order.script}" here.`}</p>
          <Field label="For"><Pick label={`For whom ${order.script} is`} value={order.who} options={who} onPick={(v) => { if (v) change((x) => { x.orders[i].who = v }) }} /></Field>
          {order.when && <p className="text-sm text-dim">Only from a moment on. The text below says from which.</p>}
          {script && <ParamFields studio={studio} params={script.params} given={order.with} onChange={(given) => change((x) => { x.orders[i].with = given })} />}
        </div>
      )
    })}
    {who.length > 0 && <Pick label="Add a fight script" value="" empty="Add a script" options={all.map((it) => ({ value: it.name, label: it.name, title: it.doc }))} onPick={(name) => { if (name) change((x) => { x.orders.push({ who: who.at(-1)!.value, script: name, with: mustHave(all.find((it) => it.name === name)!.params) }) }) }} />}
  </>
}
const SIDES = ['right', 'down', 'left', 'up'] as const
function HillFields({ it, change, parts }: { it: SceneHill; change: (edit: (it: any) => void) => void; parts: ReactNode }) {
  const all = Array.isArray(it.slope) ? it.slope : [it.slope, it.slope, it.slope, it.slope]
  const set = (slope: number[]) => change((x) => { x.slope = slope.every((n) => n === slope[0]) ? slope[0] : slope })
  /** How a slope of this width feels. */
  const feels = (wide: number) => (wide === 0 ? 'cliff' : it.height / wide > 6 ? 'too steep to walk' : it.height / wide >= STEEP ? 'steep' : 'easy')
  return (
    <>
      <Num label="Height (ft)" value={it.height} min={0.5} max={200} step={0.5} onChange={(n) => change((x) => { x.height = n })} />
      {parts}
      <label className="flex items-center gap-2"><input type="checkbox" checked={it.round} onChange={(e) => change((x) => { x.round = e.target.checked; if (e.target.checked) x.slope = Math.max(...all) })} />Round</label>
      {it.round ? <Num label={`Slope, squares (${feels(all[0]!)})`} value={all[0]!} min={0} max={60} step={0.5} onChange={(n) => set([n, n, n, n])} />
        : SIDES.map((side, i) => <Num key={side} label={`Slope ${side}, squares (${feels(all[i]!)})`} value={all[i]!} min={0} max={60} step={0.5} onChange={(n) => set(all.map((old, j) => (j === i ? n : old)))} />)}
    </>
  )
}
function Fields({ studio, kind, index, change }: { studio: Studio; kind: BlockKind; index: number; change: (edit: (it: any) => void) => void }) {
  const { editor } = studio
  const { scene } = editor
  const assets = (...groups: ('deck' | 'stairs' | 'door' | 'prop' | 'thing')[]) => catalog.list(...groups).map((a) => ({ value: a.id, label: a.name }))
  const looks = (value: string, ...groups: Parameters<typeof assets>) => <Field label="Looks like"><Pick label="Looks like" value={value} options={assets(...groups)} onPick={(asset) => change((x) => { x.asset = asset })} /></Field>
  const size = (value: readonly number[]) => <>
    <Num label="Width" value={value[0]!} min={0.5} max={80} step={0.5} onChange={(n) => change((x) => { x.size[0] = n })} />
    <Num label="Depth" value={value[1]!} min={0.5} max={80} step={0.5} onChange={(n) => change((x) => { x.size[1] = n })} />
  </>
  const turn = (value: number) => <Field label="Turned"><input className="field accent-jade" type="range" min={0} max={345} step={15} value={value} aria-valuetext={`${value} degrees`} onChange={(e) => change((x) => { x.turn = Number(e.target.value) })} /></Field>
  const height = (value: number, field = 'height', label = 'Height (ft)') => <Num label={label} value={value} min={-60} max={200} step={0.5} onChange={(n) => change((x) => { if (n === 0 && field === 'height' && kind !== 'floor') delete x.height; else x[field] = n })} />
  const name = (value: string | undefined, empty: string) => <Words label="Name" value={value ?? ''} empty={empty} onChange={(v) => change((x) => { if (v) x.name = v; else delete x.name })} />
  const all = [...groupsOf(scene), ...people(studio)]
  switch (kind) {
    case 'hill': return <HillFields it={scene.hills[index]!} change={change} parts={<>{size(scene.hills[index]!.size)}{turn(scene.hills[index]!.turn)}</>} />
    case 'floor': { const f = scene.floors[index]!; return <>{name(f.name, `${f.height} ft`)}{looks(f.asset, 'deck')}{height(f.height)}{size(f.size)}{turn(f.turn)}<Num label="Thickness (ft)" value={f.thickness} min={0.2} max={10} step={0.1} onChange={(n) => change((x) => { x.thickness = n })} /></> }
    case 'stairs': { const s = scene.stairs[index]!; return <>{looks(s.asset, 'stairs')}{height(s.bottom, 'bottom', 'From (ft)')}{height(s.top, 'top', 'Up to (ft)')}<Num label="Width" value={s.width} min={0.5} max={20} step={0.5} onChange={(n) => change((x) => { x.width = n })} /></> }
    case 'object': return <ObjectFields studio={studio} it={scene.objects[index]!} change={change} looks={looks} name={name} turn={turn} height={height} />
    case 'place': {
      const p = scene.places[index]!
      const own = p.means.filter((m) => !content.has(meaningId(m)))
      return <>
        {name(p.name, 'What it is good for')}
        <Many label="Good for" value={p.means.map((m) => (content.has(meaningId(m)) ? meaningId(m) : m))} options={[...named('meaning'), ...own.map((m) => ({ value: m, label: m }))]} onChange={(v) => { if (v.length > 0) change((x) => { x.means = v.map((m) => (m.startsWith('meaning.') ? m.slice(8) : m)) }) }} />
        {size(p.size)}{turn(p.turn)}
        <Num label="Room for" value={p['room-for']} min={1} max={50} onChange={(n) => change((x) => { x['room-for'] = n })} />
        <Field label="Players see it"><Pick label="Players see it" value={p.shown} options={[{ value: 'open', label: 'Always' }, { value: 'found', label: 'Once they find a secret' }, { value: 'never', label: 'Never' }]} onPick={(v) => change((x) => { x.shown = v; if (v !== 'found') delete x.secret })} /></Field>
        {p.shown === 'found' && <Field label="Secret"><Pick label="Secret" value={p.secret ?? ''} empty="None yet" options={scene.secrets.map((s) => ({ value: s.key, label: s.name }))} onPick={(v) => change((x) => { if (v) x.secret = v; else delete x.secret })} /></Field>}
        <Field label="Belongs to"><Pick label="Belongs to" value={p.object ?? ''} empty="Nothing" options={scene.objects.map((o) => ({ value: o.key, label: o.name ?? o.key }))} onPick={(v) => change((x) => { if (v) x.object = v; else delete x.object })} /></Field>
        <Many label="Post of (they stay here)" value={p.post} options={all} onChange={(v) => change((x) => { x.post = v })} />
        {p.post.length > 0 && <Num label="Go away up to (ft)" value={p.reach} min={0} max={200} step={5} onChange={(n) => change((x) => { x.reach = n })} />}
        <Many label={p.who ? 'Only for' : 'For everybody, or only for'} value={p.who ?? []} options={all} onChange={(v) => change((x) => { if (v.length > 0) x.who = v; else delete x.who })} />
      </>
    }
    case 'trap': {
      const t = scene.traps[index]!
      const kindOf = content.has(t.trap) ? content.trap(t.trap) : null
      const own = (field: 'notice' | 'disarm', usual: number | undefined) => (n: number) => change((x) => { if (n === usual) delete x[field]; else x[field] = n })
      return <>
        <Field label="Kind"><Pick label="Kind" value={t.trap} options={named('trap')} onPick={(v) => change((x) => { x.trap = v })} /></Field>
        {kindOf?.text && <p className="text-dim">{kindOf.text}</p>}
        <Field label="Guards"><Pick label="Guards" value={t.guards ?? ''} empty="Nothing: it lies on the ground" options={scene.objects.filter((o) => o.kind === 'chest' || o.kind === 'door').map((o) => ({ value: o.key, label: o.name ?? o.key }))} onPick={(v) => change((x) => { if (v) { x.guards = v; delete x.at; delete x.size; x.squares = [] } else { delete x.guards; x.at = [Math.floor(scene.size[0] / 2) + 0.5, Math.floor(scene.size[1] / 2) + 0.5]; x.size = [1, 1] } })} /></Field>
        {t.at && t.size && <>{size(t.size)}{turn(t.turn)}{height(t.height ?? 0)}<label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={t.round} onChange={(e) => change((x) => { x.round = e.target.checked })} />Round</label></>}
        <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={t.area !== undefined} onChange={(e) => change((x) => { if (e.target.checked) { const [at] = squaresOfTrap(scene, t).squares; x.area = SceneTrapSchema.shape.area.unwrap().parse({ at: at ? at.split(',').map((n: string) => Number(n) + 0.5) : [2.5, 2.5], size: [3, 3] }) } else delete x.area })} />Hits other squares than those that set it off</label>
        {t.area?.at && t.area.size && <>
          <Num label="Its middle, across" value={t.area.at[0]} step={0.5} onChange={(n) => change((x) => { x.area.at[0] = n })} />
          <Num label="Its middle, down" value={t.area.at[1]} step={0.5} onChange={(n) => change((x) => { x.area.at[1] = n })} />
          <Num label="Its width" value={t.area.size[0]} min={0.5} max={80} step={0.5} onChange={(n) => change((x) => { x.area.size[0] = n })} />
          <Num label="Its depth" value={t.area.size[1]} min={0.5} max={80} step={0.5} onChange={(n) => change((x) => { x.area.size[1] = n })} />
        </>}
        <Num label="DC to notice it" value={t.notice ?? kindOf?.notice.dc ?? 20} min={0} max={99} onChange={own('notice', kindOf?.notice.dc)} />
        {kindOf?.disarm && <Num label="DC to disarm it" value={t.disarm ?? kindOf.disarm.dc} min={0} max={99} onChange={own('disarm', kindOf.disarm.dc)} />}
        <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={t.known} onChange={(e) => change((x) => { x.known = e.target.checked })} />Everybody sees it from the beginning</label>
        <Field label="At first"><Pick label="At first" value={t.is} options={TRAP_STATES.map((s) => ({ value: s, label: s }))} onPick={(v) => change((x) => { x.is = v })} /></Field>
      </>
    }
    case 'patrol': {
      const p = scene.patrols[index]!
      return <>
        <Many label="Who walks" value={p.who} options={people(studio)} onChange={(v) => { if (v.length > 0) change((x) => { x.who = v }) }} />
        <Field label="Way"><Pick label="Way" value={p.route} options={[{ value: 'there-and-back', label: 'There and back' }, { value: 'circle', label: 'In a circle' }]} onPick={(v) => change((x) => { x.route = v })} /></Field>
        <Num label="Pace (ft)" value={p.pace} min={5} max={60} step={5} onChange={(n) => change((x) => { x.pace = n })} />
        <h4 className="font-bold">Points</h4>
        {p.points.map((q, i) => (
          <div key={i} className="grid grid-cols-[1.4rem_1fr_4.6rem_auto_auto] items-center gap-1.5">
            <b className="text-dim">{i + 1}</b><span className="tabular-nums">{q.at.join(', ')}{q.height ? ` at ${q.height} ft` : ''}</span>
            <input key={q.wait} className="field px-1.5" type="number" min={0} max={600} defaultValue={q.wait} aria-label={`Seconds of rest at point ${i + 1}`} title="Seconds of rest" onBlur={(e) => { const n = e.target.valueAsNumber; if (n >= 0 && n !== q.wait) change((x) => { x.points[i].wait = n }) }} />
            <button className="btn px-2" aria-pressed={q.do === 'look-around'} title="Looks around while resting" onClick={() => change((x) => { x.points[i].do = q.do === 'stand' ? 'look-around' : 'stand' })}>👁</button>
            <button className="btn px-2" aria-label={`Remove point ${i + 1}`} disabled={p.points.length <= 2} onClick={() => change((x) => { x.points.splice(i, 1) })}>✕</button>
          </div>
        ))}
        <button className="btn" aria-pressed={editor.tool.type === 'patrol'} onClick={() => { editor.use({ type: 'patrol', key: p.key }); if (editor.tool.type !== 'patrol') editor.select({ kind: 'patrol', index }) }}>Add points</button>
      </>
    }
    case 'camp': { const c = scene.camps[index]!; return <>{name(c.name, 'Camp')}<Num label="Around it (ft)" value={c.radius} min={5} max={200} step={5} onChange={(n) => change((x) => { x.radius = n })} /><label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={c.home} onChange={(e) => change((x) => { x.home = e.target.checked })} />Those who stay at home are here</label><NightFields studio={studio} at={c.at} camp={c} own={c} change={change as (edit: (it: OwnNight) => void) => void} /></> }
    case 'passage': {
      const p = scene.passages[index]!
      const there = studio.sceneAt(p.to)
      const ends = there ? [...there.passages, ...there.spots, ...there.camps] : []
      return <>
        {name(p.name, 'A way')}
        <Field label="Leads to"><Pick label="Leads to" value={p.to} options={scenesToGo(studio, p.to)} onPick={(v) => change((x) => { x.to = v; delete x.arrive })} /></Field>
        <Field label="Arrives at"><Pick label="Arrives at" value={p.arrive ?? ''} empty="The way that leads back" options={ends.map((e) => ({ value: e.key, label: `${e.name} (${e.key})` }))} onPick={(v) => change((x) => { if (v) x.arrive = v; else delete x.arrive })} /></Field>
        <Field label="Only while open"><Pick label="Only while open" value={p.through ?? ''} empty="Always" options={scene.objects.filter((o) => o.kind === 'door' || o.kind === 'trapdoor').map((o) => ({ value: o.key, label: o.name ?? o.key }))} onPick={(v) => change((x) => { if (v) x.through = v; else delete x.through })} /></Field>
        <Field label="Hidden until found"><Pick label="Hidden until found" value={p.secret ?? ''} empty="Everybody sees it" options={scene.secrets.map((s) => ({ value: s.key, label: s.name }))} onPick={(v) => change((x) => { if (v) x.secret = v; else delete x.secret })} /></Field>
      </>
    }
    case 'link': { const l = scene.links[index]!; return <>
      <Field label="Kind"><Pick label="Kind" value={l.kind} options={[{ value: 'ladder', label: 'Ladder' }, { value: 'rope', label: 'Rope' }, { value: 'climb', label: 'Something to climb' }, { value: 'jump', label: 'A jump' }, { value: 'teleport', label: 'A portal' }]} onPick={(v) => change((x) => { x.kind = v })} /></Field>
      <Num label="From (ft)" value={l.from[2]} step={0.5} onChange={(n) => change((x) => { x.from[2] = n })} /><Num label="Up to (ft)" value={l.to[2]} step={0.5} onChange={(n) => change((x) => { x.to[2] = n })} />
      <Field label="Only while open"><Pick label="Only while open" value={l.through ?? ''} empty="Always" options={scene.objects.filter((o) => o.kind === 'door' || o.kind === 'trapdoor').map((o) => ({ value: o.key, label: o.name ?? o.key }))} onPick={(v) => change((x) => { if (v) x.through = v; else delete x.through })} /></Field>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={l.oneWay ?? false} onChange={(e) => change((x) => { if (e.target.checked) x.oneWay = true; else delete x.oneWay })} />Only this way</label>
    </> }
    case 'group': {
      const g = scene.groups[index]!
      return <>
        <Many label="Members" value={g.members} options={people(studio)} onChange={(v) => { if (v.length > 0) change((x) => { x.members = v; if (!v.includes(x.leader)) delete x.leader }) }} />
        <Field label="Leader"><Pick label="Leader" value={g.leader ?? ''} empty="Whoever can do it best" options={people(studio).filter((p) => g.members.includes(p.value))} onPick={(v) => change((x) => { if (v) x.leader = v; else delete x.leader })} /></Field>
        <Field label="If one fights"><Pick label="If one fights" value={g.alarm ?? 'together'} options={[{ value: 'together', label: 'All of them do' }, { value: 'by-ear', label: 'Whoever hears it comes' }]} onPick={(v) => change((x) => { if (v === 'by-ear') x.alarm = v; else delete x.alarm })} /></Field>
        <Field label="Towards us"><Pick label="Towards us" value={g.as ?? ''} empty="As its faction says" options={[{ value: 'ally', label: 'Allies' }, { value: 'neutral', label: 'They do not care' }, { value: 'foe', label: 'Enemies' }, { value: 'extreme', label: 'Enemies who hate us' }]} onPick={(v) => change((x) => { if (v) x.as = v; else delete x.as })} /></Field>
        <MannersFields value={g} onChange={change} />
      </>
    }
    case 'fight': return <OrderFields studio={studio} index={index} change={change} />
  }
}
/** Shares of 0 to 1, as people write them. */
const percent = (share: number | undefined): string => (share === undefined ? '' : String(Math.round(share * 100)))
const shareOf = (words: string): number | undefined => (words === '' || !(Number(words) >= 0 && Number(words) <= 100) ? undefined : Number(words) / 100)
function ObjectFields({ studio, it, change, looks, name, turn, height }: { studio: Studio; it: SceneObject; change: (edit: (it: any) => void) => void; looks: (value: string, ...groups: ('door' | 'prop' | 'thing')[]) => ReactNode; name: (value: string | undefined, empty: string) => ReactNode; turn: (value: number) => ReactNode; height: (value: number) => ReactNode }) {
  const { scene } = studio.editor
  const states = { door: ['open', 'closed', 'locked'], trapdoor: ['open', 'closed', 'locked'], chest: ['closed', 'locked', 'open'], lever: ['up', 'down'], barrel: ['ready', 'broken'], device: ['ready', 'broken'] }[it.kind]
  const drop = (field: string, value: unknown) => change((x) => { if (value === '' || value === undefined) delete x[field]; else x[field] = value })
  const locks = it.kind === 'door' || it.kind === 'trapdoor' || it.kind === 'chest'
  const others = scene.objects.filter((o) => o.key !== it.key)
  const items = content.ofKind('item').map((i) => ({ value: i.id, label: i.name })).sort((a, b) => (a.label < b.label ? -1 : 1))
  const put = it['with-item']
  /** What becomes of other things, as a list one can change. */
  const moves = (does: { set: string; to: string }[], of: (it: any) => { set: string; to: string }[], among: SceneObject[]) => <>
    {does.map((d, i) => { const other = scene.objects.find((o) => o.key === d.set); return <div key={i} className="flex items-center gap-2"><span className="flex-1">{other?.name ?? d.set}</span><Pick label={`${d.set} becomes`} value={d.to} options={(!other && scene.traps.some((t) => t.key === d.set) ? [...TRAP_STATES] : other?.kind === 'lever' ? ['up', 'down'] : ['open', 'closed', 'locked']).map((s) => ({ value: s, label: s }))} onPick={(v) => change((x) => { of(x)[i]!.to = v })} /><button className="btn px-2" aria-label="Not any more" onClick={() => change((x) => { of(x).splice(i, 1) })}>✕</button></div> })}
    <Pick label="Moves" value="" empty="It moves something" options={[...among.map((o) => ({ value: o.key, label: o.name ?? o.key })), ...scene.traps.map((t) => ({ value: t.key, label: `Trap ${t.key}` }))]} onPick={(v) => { if (v) change((x) => { of(x).push({ set: v, to: scene.traps.some((t) => t.key === v) ? 'disarmed' : scene.objects.find((o) => o.key === v)?.kind === 'lever' ? 'down' : 'open' }) }) }} />
  </>
  return <>
    {name(it.name, it.key)}
    {looks(it.asset, ...(it.kind === 'door' ? ['door' as const] : ['prop' as const, 'thing' as const]))}
    <Field label="At first"><Pick label="At first" value={it.state} options={states.map((s) => ({ value: s, label: s }))} onPick={(v) => change((x) => { x.state = v })} /></Field>
    {it.kind !== 'door' && turn(it.turn)}{height(it.height ?? 0)}
    {locks && <>
      <Field label="Key"><Pick label="Key" value={it['key-item'] ?? ''} empty="No key" options={items} onPick={(v) => drop('key-item', v)} /></Field>
      <Words label="Pick the lock" value={it.dc === undefined ? '' : String(it.dc)} empty="Nobody can" onChange={(v) => drop('dc', v === '' || !Number.isInteger(Number(v)) ? undefined : Number(v))} />
    </>}
    {it.kind === 'trapdoor' && <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={it.unnoticed ?? false} onChange={(e) => change((x) => { if (e.target.checked) x.unnoticed = true; else delete x.unnoticed })} />Passes for the floor</label>}
    {it.kind === 'chest' && <>
      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={it.stash} onChange={(e) => change((x) => { x.stash = e.target.checked })} />Opens what the party has at home</label>
      <Num label="Money (gp)" value={it.money} min={0} onChange={(n) => change((x) => { x.money = n })} />
      <label className="flex items-center gap-2"><input type="checkbox" className="size-5 accent-jade" checked={it.breaks !== false} onChange={(e) => change((x) => { x.breaks = e.target.checked ? { hp: 15, hardness: 5 } : false })} />Can be smashed while it is locked</label>
      {it.breaks !== false && <>
        <Num label="Hit points" value={it.breaks.hp} min={1} onChange={(n) => change((x) => { x.breaks = { ...x.breaks, hp: n } })} />
        <Num label="Hardness" value={it.breaks.hardness} min={0} onChange={(n) => change((x) => { x.breaks = { ...x.breaks, hardness: n } })} />
        <Words label="Then breaks (%)" value={percent(it.breakage)} empty="As the story says" onChange={(v) => drop('breakage', shareOf(v))} />
      </>}
      <h4 className="font-bold">In it</h4>
      {it.items.map((spec, i) => <div key={i} className="flex items-center justify-between gap-2"><span>{spec.name ?? content.item(spec.item).name}</span>{it.breaks !== false && <Words label="Breaks (%)" value={percent(spec.breakage)} empty="Like the chest" onChange={(v) => change((x) => { const share = shareOf(v); if (share === undefined) delete x.items[i].breakage; else x.items[i].breakage = share })} />}<button className="btn px-2" aria-label="Take it out" onClick={() => change((x) => { x.items.splice(i, 1) })}>✕</button></div>)}
      <Pick label="Put something in" value="" empty="Put something in" options={items} onPick={(v) => { if (v) change((x) => { x.items.push({ item: v }) }) }} />
    </>}
    {(it.kind === 'lever' || it.kind === 'device') && <>
      <Field label="In a fight"><Pick label="In a fight" value={it.action ?? ''} empty={it.kind === 'lever' ? 'Only what it moves' : 'Nothing'} options={named('action')} onPick={(v) => drop('action', v)} /></Field>
      <Field label="Takes"><Pick label="Takes" value={it.cost ?? ''} empty={it.kind === 'lever' ? 'A move action' : 'A standard action'} options={[{ value: 'swift', label: 'A swift action' }, { value: 'move', label: 'A move action' }, { value: 'standard', label: 'A standard action' }, { value: 'full-round', label: 'The whole turn' }, { value: '1-round', label: 'A whole round' }]} onPick={(v) => drop('cost', v)} /></Field>
      <Words label="How often" value={it.uses === undefined ? '' : String(it.uses)} empty="As often as they like" onChange={(v) => drop('uses', Number(v) >= 1 ? Math.round(Number(v)) : undefined)} />
      <Words label="Worth to enemies" value={it.worth === undefined ? '' : String(it.worth)} empty="They work it out" onChange={(v) => drop('worth', v === '' || Number.isNaN(Number(v)) ? undefined : Number(v))} />
    </>}
    {it.kind === 'lever' && <>
      <h4 className="font-bold">When it is pulled</h4>
      {moves(it.does, (x) => x.does, others)}
    </>}
    <Field label="Waits for"><Pick label="Waits for" value={put?.item ?? ''} empty="No item" options={items} onPick={(v) => change((x) => { if (v) x['with-item'] = { does: [], ...x['with-item'], item: v }; else delete x['with-item'] })} /></Field>
    {put && <>
      <Words label="Then one can" value={put.words ?? ''} empty="Use what belongs here" onChange={(v) => change((x) => { if (v) x['with-item'].words = v; else delete x['with-item'].words })} />
      <Words label="Without it" value={put.without ?? ''} empty="Something is missing here" onChange={(v) => change((x) => { if (v) x['with-item'].without = v; else delete x['with-item'].without })} />
      <h4 className="font-bold">When it is used</h4>
      {moves(put.does, (x) => x['with-item'].does, scene.objects.filter((o) => o.kind === 'door' || o.kind === 'trapdoor' || o.kind === 'chest' || o.kind === 'lever'))}
    </>}
    {(it.kind === 'barrel' || it.kind === 'device') && <>
      <Num label="Hit points" value={it.breaks?.hp ?? 0} min={0} onChange={(n) => change((x) => { if (n > 0) x.breaks = { ac: 3, hardness: 0, weak: [], ...x.breaks, hp: n }; else if (it.kind === 'device') delete x.breaks })} />
      {it.breaks && <>
        <Num label="Hardness" value={it.breaks.hardness} min={0} onChange={(n) => change((x) => { x.breaks.hardness = n })} />
        <Field label="When it breaks"><Pick label="When it breaks" value={it.breaks.action ?? ''} empty="Nothing happens" options={named('action')} onPick={(v) => change((x) => { if (v) x.breaks.action = v; else delete x.breaks.action })} /></Field>
      </>}
    </>}
    {it.kind === 'chest' && <Field label="Hidden until found"><Pick label="Hidden until found" value={it.hidden ?? ''} empty="Everybody sees it" options={scene.secrets.map((s) => ({ value: s.key, label: s.name }))} onPick={(v) => drop('hidden', v)} /></Field>}
    {(it.kind === 'lever' || it.kind === 'device' || it.kind === 'barrel') && <Field label="Who knows it"><Pick label="Who knows it" value={it.hidden === true ? 'hidden' : typeof it.hidden === 'string' ? `secret:${it.hidden}` : ''} empty="Everybody" options={[{ value: 'hidden', label: 'Only the enemies' }, ...scene.secrets.map((s) => ({ value: `secret:${s.key}`, label: `Heroes once they find ${s.name}` }))]} onPick={(v) => drop('hidden', v === '' ? undefined : v === 'hidden' ? true : v.slice(7))} /></Field>}
  </>
}

// ---- how somebody thinks ----

/** Kind, traits and settings of a creature or a group. */
export function MannersFields({ value, onChange }: { value: Pick4; onChange: (edit: (it: any) => void) => void }) {
  const values = value.values ?? {}
  const set = (dial: string, now: unknown) => { if (dialProblem(dial, now) === null) onChange((x) => { x.values = { ...x.values, [dial]: now } }) }
  const without = (dial: string) => onChange((x) => { const { [dial]: _, ...rest } = x.values ?? {}; if (Object.keys(rest).length > 0) x.values = rest; else delete x.values })
  return (
    <>
      <Field label="Behaves like"><Pick label="Behaves like" value={value.kind ?? ''} empty="What it is" options={named('kind')} onPick={(v) => onChange((x) => { if (v) x.kind = v; else delete x.kind })} /></Field>
      <Many label="Traits" value={value.traits ?? []} options={named('trait')} onChange={(v) => onChange((x) => { if (v.length > 0) x.traits = v; else delete x.traits })} />
      {Object.entries(values).map(([dial, now]) => {
        const known = (DIALS as Record<string, Dial>)[dial]
        return (
          <div key={dial} className="flex items-center gap-2" title={known?.doc}>
            <span className="w-24 flex-none text-dim">{dial}</span>
            {typeof now === 'number' && known?.range ? <><input type="range" className="min-w-0 flex-1 accent-jade" aria-label={dial} min={known.range[0]} max={known.range[1]} step={known.range[1] > 5 ? 1 : 0.05} value={now} onChange={(e) => set(dial, e.target.valueAsNumber)} /><b className="w-9 tabular-nums">{Math.round(now * 100) / 100}</b></>
              : typeof now === 'boolean' ? <button type="button" className="btn flex-1" aria-pressed={now} onClick={() => set(dial, !now)}>{now ? 'Yes' : 'No'}</button>
              : <span className="flex-1">{String(now)}</span>}
            <button type="button" className="btn px-2" aria-label={`Without ${dial}`} onClick={() => without(dial)}>✕</button>
          </div>
        )
      })}
      <Pick label="Change a setting" value="" empty="Change a setting" options={Object.entries(DIALS as Record<string, Dial>).filter(([dial]) => !(dial in values)).map(([dial, { doc }]) => ({ value: dial, label: dial, title: doc }))} onPick={(dial) => { if (dial) set(dial, (DIALS as Record<string, Dial>)[dial]!.default) }} />
    </>
  )
}
type Pick4 = globalThis.Pick<SceneCreature & SceneGroup, 'kind' | 'traits' | 'values'>

/** How a creature thinks here: what it is told, what comes of it, and from where. */
export function MindSection({ studio, entry }: { studio: Studio; entry: SceneCreature }) {
  const { editor } = studio
  const { scene, prepared } = editor
  const id = prepared.ids[entry.key]!
  const settings = useMemo(() => { try { return settingsFor(tableOf(scene, prepared.ids, content, studio.difficulty(scene.story)), prepared.state, id) } catch { return [] } }, [scene, prepared, id, studio.level])
  const round = scene.patrols.findIndex((p) => p.who.includes(entry.key))
  const group = scene.groups.findIndex((g) => g.members.includes(entry.key))
  return (
    <Section title="Mind" open={false}>
      <MannersFields value={entry} onChange={(edit) => editor.editCreature(entry.key, edit)} />
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => (round >= 0 ? editor.select({ kind: 'patrol', index: round }) : editor.sendOut(entry.key))}>{round >= 0 ? 'Its round' : 'Send on a round'}</button>
        <button className="btn" onClick={() => (group >= 0 ? editor.select({ kind: 'group', index: group }) : editor.makeGroup(entry.key))}>{group >= 0 ? `Group ${scene.groups[group]!.key}` : 'Make a group'}</button>
      </div>
      {group < 0 && scene.groups.length > 0 && <Field label="Fights with"><Pick label="Fights with" value="" empty="Nobody" options={groupsOf(scene)} onPick={(v) => { if (v) editor.edit((s) => { s.groups.find((g) => g.key === v)!.members.push(entry.key) }) }} /></Field>}
      <h4 className="font-bold">Where every setting comes from</h4>
      <div className="origins">{settings.map((s) => (
        <details key={s.name} open={false}>
          <summary title={s.doc}><span className={s.from.length > 1 ? '' : 'text-dim'}>{s.name}</span><b>{s.value}</b></summary>
          <small>{s.doc}</small>
          <ul>{s.from.map((f, i) => <li key={i}><span>{f.from}</span><span>{f.value}</span></li>)}</ul>
          {s.pinned && <small>Pinned by {s.pinned}: the difficulty does not change it.</small>}
        </details>
      ))}</div>
    </Section>
  )
}
/** Everything of the scene that has a sheet of its own and is not a creature, to be picked from a list. */
export function BlockList({ studio }: { studio: Studio }) {
  const { editor } = studio
  const { scene } = editor
  const floors = storeysOf(scene)
  const list = (kind: BlockKind, title: string, label: (it: any) => string, more?: (it: any) => string) => scene[BLOCKS[kind]].length > 0 && (
    <Section title={`${title} (${scene[BLOCKS[kind]].length})`} open={false}>
      {scene[BLOCKS[kind]].map((it, index) => <button key={index} className="btn justify-between" onClick={() => editor.select({ kind, index })}><span className="truncate">{label(it)}</span>{more && <span className="text-sm text-dim">{more(it)}</span>}</button>)}
    </Section>
  )
  return (
    <>
      {list('object', 'Doors, chests and engines', (o) => o.name ?? o.key, (o) => o.state)}
      {list('hill', 'Hills', (h) => h.key ?? (h.round ? 'Round hill' : 'Hill'), (h) => `${h.height} ft`)}
      {list('floor', 'Floors', (f) => f.name ?? floors.find((s) => s.height === f.height)?.name ?? `${f.height} ft`, (f) => `${f.height} ft`)}
      {list('stairs', 'Stairs', (s) => catalog.assets.get(s.asset)?.name ?? s.asset, (s) => `${s.bottom} to ${s.top} ft`)}
      {list('link', 'Ways up', (l) => l.kind)}
      {list('place', 'Places', (p) => p.name ?? p.key, (p) => p.means.join(', '))}
      {list('trap', 'Traps', (t) => t.key, (t) => t.guards ?? (content.has(t.trap) ? content.trap(t.trap).name : t.trap))}
      {list('patrol', 'Rounds', (p) => p.key, (p) => `${p.points.length} points`)}
      {list('group', 'Groups', (g) => g.key, (g) => `${g.members.length}`)}
      {list('camp', 'Camps', (c) => c.name)}
      {list('passage', 'Ways to other scenes', (p) => p.name, (p) => p.to)}
      {list('fight', 'Plans for fights', (f) => f.key)}
    </>
  )
}
