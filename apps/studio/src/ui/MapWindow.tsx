// The scene from above: floor by floor, with what the engine makes of it laid over. Everything can be drawn and moved here.
import { Atlas, drawPicture, factionsOf, groundOf, OVERLAYS, storeyAt, storeysOf, type OverlayName, type Scene } from '@fukuro/crpg'
import type { Hit } from '@fukuro/render'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { pointAt, squaresOfTrap } from '../blocks.ts'
import { listOf, type Picked } from '../several.ts'
import { propAt } from '../hand.ts'
import { catalog, code, content, type Studio } from '../studio.ts'
import { Pick } from './parts.tsx'
import './map.css'

const NAMES: Record<OverlayName, string> = { ground: 'Ground', net: 'Rooms', places: 'Places and rounds', light: 'Light', sight: 'Sight', mind: 'Mind' }
const LIGHT_AT = [{ value: '', label: 'As the scene begins' }, { value: 'day', label: 'By day' }, { value: 'night', label: 'By night' }]
const distance = (a: readonly number[], b: readonly number[], x: number, y: number) => {
  const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!]
  const share = Math.max(0, Math.min(1, ((x - a[0]!) * dx + (y - a[1]!) * dy) / Math.max(1e-6, dx * dx + dy * dy)))
  return Math.hypot(a[0]! + dx * share - x, a[1]! + dy * share - y)
}
/** The scene as it was when nobody had changed anything for a moment: the ground is not measured anew for every step of a drag. */
function useSettled(scene: Scene): Scene {
  const [settled, settle] = useState(scene)
  useEffect(() => {
    if (settled === scene) return
    const timer = setTimeout(() => settle(scene), 130)
    return () => clearTimeout(timer)
  }, [scene, settled])
  return settled
}

const whole = ({ size: [w, h] }: Scene) => { const size = Math.max(w, h) + 2; return { x: (w - size) / 2, y: (h - size) / 2, size } }

export function MapWindow({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const { editor } = studio
  const { scene, tool } = editor
  const { around } = studio
  const settled = useSettled(editor.shown)
  const atlas = useMemo(() => {
    let factions = {}
    try { const story = studio.storyOf(settled); factions = story ? factionsOf(story) : {} } catch { /* The story says it itself. */ }
    return new Atlas(settled, groundOf(settled, catalog.footprint, catalog.land), content, catalog.footprint, { landOf: catalog.land, factions, scripts: code.fights })
  }, [settled, studio])
  const storeys = useMemo(() => storeysOf(scene), [scene])
  const storey = Math.min(storeyAt(storeys, editor.height), atlas.storeys.length - 1)
  const on = (height: number) => storeyAt(storeys, height) === storeyAt(storeys, editor.height)
  const [overlay, setOverlay] = useState<OverlayName | null>(null)
  const [light, setLight] = useState('')
  const [time, setTime] = useState(0)
  const [runs, setRuns] = useState(false)
  const [asked, setAsked] = useState('')
  const [view, setView] = useState(() => whole(scene))
  const about = editor.creature?.key ?? (scene.creatures.some((c) => c.key === asked) ? asked : (scene.creatures.find((c) => !c.hero)?.key ?? scene.creatures[0]?.key ?? ''))
  const [tip, setTip] = useState('')
  const svg = useRef<SVGSVGElement>(null)
  const grip = useRef<{ x: number; y: number; hit: Hit; what: 'thing' | 'map' | 'frame' | null; framing?: { also: readonly Picked[] } } | null>(null)
  /** Two corners of the frame somebody draws around several things. */
  const [frame, setFrame] = useState<[number, number, number, number] | null>(null)
  const step = Math.round(time * 2) / 2
  useEffect(() => {
    if (!runs) return
    const timer = setInterval(() => setTime((t) => t + 0.25), 125)
    return () => clearInterval(timer)
  }, [runs])
  const options = { storey, overlay: overlay ?? undefined, of: overlay === 'sight' || overlay === 'mind' ? about : editor.creature?.key, at: step, light: (light || undefined) as 'day' | undefined }
  const key = JSON.stringify(options)
  const picture = useMemo(() => drawPicture(atlas, JSON.parse(key) as typeof options), [atlas, key])
  const marks = useMemo(() => new Map(overlay ? atlas.overlay(overlay, JSON.parse(key) as typeof options).map((m) => [`${m.x},${m.y}`, m.about]) : []), [atlas, key, overlay])

  const spot = (event: { clientX: number; clientY: number }): [number, number] => {
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return [at.x, at.y]
  }
  const hitAt = (event: { clientX: number; clientY: number }): Hit => {
    const [x, y] = spot(event)
    const inside = x >= 0 && y >= 0 && x < scene.size[0] && y < scene.size[1]
    const { world } = atlas.at(step)
    const someone = scene.creatures.find((c) => { const p = world.places[world.ids[c.key] ?? '']; return p && storeyAt(atlas.storeys, p.height) === storey && Math.hypot(p.x - x, p.y - y) < 0.5 })
    const prop = propAt(scene.props, catalog.footprint, x, y, (p) => on(p.height ?? 0))
    const wall = scene.walls.findIndex((w) => on(w.height ?? 0) && distance(w.from, w.to, x, y) < Math.max(0.3, w.thickness / 2))
    return { point: { x, y }, square: inside ? { x: Math.floor(x), y: Math.floor(y) } : null, actor: someone ? (editor.prepared.ids[someone.key] ?? null) : null, thing: prop >= 0 ? { kind: 'prop', index: prop } : wall >= 0 ? { kind: 'wall', index: wall } : null }
  }
  const down = (event: PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    const hit = hitAt(event)
    const many = tool.type === 'several'
    if (event.button === 0 && ((many && !editor.holds(hit, hit.actor, { on })) || (event.shiftKey && (many || tool.type === 'select')))) return void (grip.current = { x: event.clientX, y: event.clientY, hit, what: null, framing: { also: event.shiftKey ? editor.chosen : [] } })
    grip.current = { x: event.clientX, y: event.clientY, hit, what: event.button === 0 && editor.press(hit, hit.actor, { on }) ? 'thing' : null }
  }
  const move = (event: PointerEvent) => {
    const { current } = grip
    const hit = hitAt(event)
    if (!current) { setTip(hit.square ? `${hit.square.x}, ${hit.square.y}${marks.has(`${hit.square.x},${hit.square.y}`) ? `: ${marks.get(`${hit.square.x},${hit.square.y}`)}` : ''}` : ''); return editor.point(hit) }
    if (current.what === 'thing') return editor.point(hit)
    if (current.what === null && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5) return
    const [x, y] = spot(event)
    if (current.framing) {
      current.what = 'frame'
      const { x: a, y: b } = current.hit.point!
      const [left, top, right, bottom] = [Math.min(a, x), Math.min(b, y), Math.max(a, x), Math.max(b, y)]
      setFrame([left, top, right - left, bottom - top])
      return editor.frame((px, py, height) => px >= left && px <= right && py >= top && py <= bottom && on(height), { drawn: true, also: current.framing.also })
    }
    current.what = 'map'
    setView((v) => ({ ...v, x: v.x + current.hit.point!.x - x, y: v.y + current.hit.point!.y - y }))
  }
  const up = (event: PointerEvent) => {
    const { current } = grip
    grip.current = null
    setFrame(null)
    if (current?.what === 'thing') editor.release()
    else if (current?.what === null && current.framing) editor.toggle(current.hit, current.hit.actor, { on }) || (current.framing.also.length === 0 && !event.shiftKey && editor.choose([]))
    else if (current?.what === null) editor.click(current.hit)
  }
  // React listens to the wheel passively, and then the page scrolls along.
  useEffect(() => {
    const it = svg.current!
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const [x, y] = spot(event)
      setView((v) => { const size = Math.max(5, Math.min(180, v.size * Math.exp(event.deltaY * 0.0012))); const k = size / v.size; return { x: x - (x - v.x) * k, y: y - (y - v.y) * k, size } })
    }
    it.addEventListener('wheel', wheel, { passive: false })
    return () => it.removeEventListener('wheel', wheel)
  }, [])
  const chosen = (kind: string, index: number) => (editor.chosen.some((it) => it.kind === kind && 'index' in it && it.index === index) ? { 'data-on': '' } : {})
  const outlines = editor.chosen.flatMap((it) => (['place', 'patrol', 'camp'].includes(it.kind) || (it.kind === 'creature' && editor.several.length === 0) ? [] : [outlineOf(scene, it)])).filter((it) => it !== null)
  const longest = Math.max(60, ...scene.patrols.map((p) => p.points.length * 30))
  const who = scene.creatures.map((c) => ({ value: c.key, label: editor.prepared.state.creatures[editor.prepared.ids[c.key]!]?.name === undefined ? c.key : `${editor.prepared.state.creatures[editor.prepared.ids[c.key]!]!.name} (${c.key})` }))
  return (
    <section className="panel map" aria-label="Map">
      <header>
        {storeys.length > 1 && <div className="flex gap-1" role="group" aria-label="Floor">{storeys.map((s) => <button key={s.height} className="btn" aria-pressed={on(s.height)} title={`${s.height} ft. What you add goes to this floor`} onClick={() => editor.lookAt(s.height)}>{s.name}</button>)}</div>}
        <Pick label="Overlay" value={overlay ?? ''} empty="Only the scene" options={Object.entries(NAMES).map(([value, label]) => ({ value, label, title: OVERLAYS[value as OverlayName] }))} onPick={(v) => setOverlay((v || null) as OverlayName | null)} />
        {overlay === 'light' && <Pick label="Light" value={light} options={LIGHT_AT} onPick={setLight} />}
        {(overlay === 'sight' || overlay === 'mind') && <Pick label="Of" value={about} options={who} onPick={(v) => { setAsked(v); editor.select({ kind: 'creature', key: v }) }} />}
        <button className="btn" title="The whole scene" onClick={() => setView(whole(scene))}>All</button>
        <button className="btn" aria-pressed={tool.type === 'several'} title="Draw a frame around several things (Shift + drag)" onClick={() => editor.use({ type: 'several' })}>Select several</button>
        <button className="btn ml-auto" title="Back to the scene (M)" onClick={onClose}>Close</button>
      </header>
      <svg ref={svg} viewBox={`${view.x} ${view.y} ${view.size} ${view.size}`} {...(tool.type === 'select' ? {} : { 'data-tool': '' })} onDragOver={(e) => { if (editor.carrying) { e.preventDefault(); editor.point(hitAt(e)) } }} onDrop={(e) => { if (editor.carrying) { e.preventDefault(); editor.drop(hitAt(e)) } }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { if (grip.current?.what === 'thing') editor.release(); grip.current = null; setFrame(null) }} onPointerLeave={() => { if (!grip.current) editor.point(null) }}>
        <defs><marker id="up" viewBox="0 0 4 4" refX="3" refY="2" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L4 2L0 4z" fill="#d8cdb8" /></marker></defs>
        {around && (
          <g opacity={0.55} pointerEvents="none">
            {around.neighbours.map(({ file, name, at: [x, y], size: [w, h] }) => <g key={file}><rect x={x} y={y} width={w} height={h} fill="#4a4640" stroke="#17100f" strokeWidth={0.1} /><text x={x + w / 2} y={y + h / 2} fontSize={1.4} textAnchor="middle" fill="#f3e9d8">{name}</text></g>)}
            {around.scene.walls.slice(scene.walls.length).filter((w) => on(w.height ?? 0)).map((w, i) => <line key={i} x1={w.from[0]} y1={w.from[1]} x2={w.to[0]} y2={w.to[1]} stroke="#a59c8f" strokeWidth={Math.min(w.thickness, 0.6)} strokeLinecap="square" />)}
            {around.scene.props.slice(scene.props.length).filter((p) => on(p.height ?? 0)).map((p, i) => <circle key={i} cx={p.at[0]} cy={p.at[1]} r={0.4} fill="#7d7468" />)}
          </g>
        )}
        <g dangerouslySetInnerHTML={{ __html: picture }} />
        {scene.places.map((p, i) => on(p.height ?? 0) && (
          <g key={p.key} {...chosen('place', i)} transform={`translate(${p.at[0]} ${p.at[1]}) rotate(${-p.turn})`}>
            <rect className="map-place" x={-p.size[0] / 2} y={-p.size[1] / 2} width={p.size[0]} height={p.size[1]} />
            <text y={0.12} fontSize={0.42} textAnchor="middle" fill="#c5f0e4">{p.name ?? p.key}</text>
          </g>
        ))}
        {scene.traps.map((t, i) => on(t.height ?? 0) && (
          <g key={t.key} {...chosen('trap', i)}>
            {squaresOfTrap(scene, t).squares.map((key) => { const [x, y] = key.split(',').map(Number) as [number, number]; return <g key={key}><rect x={x + 0.08} y={y + 0.08} width={0.84} height={0.84} fill="#e0602c33" stroke="#e0602c" strokeWidth={0.07} /><path d={`M${x + 0.3} ${y + 0.3}l.4 .4m0 -.4l-.4 .4`} stroke="#e0602c" strokeWidth={0.07} /></g> })}
            <title>{t.key}</title>
          </g>
        ))}
        {scene.camps.map((c, i) => on(c.height ?? 0) && <g key={c.key} {...chosen('camp', i)}><circle className="map-camp" cx={c.at[0]} cy={c.at[1]} r={c.radius / 5} /><text x={c.at[0]} y={c.at[1] + 0.2} fontSize={0.7} textAnchor="middle" fill="#ff9a4a">⛺</text></g>)}
        {scene.passages.map((p, i) => on(p.height ?? 0) && <g key={p.key} {...chosen('passage', i)}><circle className="map-passage" cx={p.at[0]} cy={p.at[1]} r={0.5} /><text x={p.at[0]} y={p.at[1] + 0.2} fontSize={0.6} textAnchor="middle" fill="#17100f">→</text><title>{p.name}</title></g>)}
        {scene.patrols.map((p, i) => {
          const points = p.points.map((q) => ({ at: pointAt(q.at), shown: on(q.height ?? 0) }))
          return (
            <g key={p.key} {...chosen('patrol', i)}>
              {points.some((q) => q.shown) && <polyline className="map-round" points={[...points, ...(p.route === 'circle' ? [points[0]!] : [])].map((q) => q.at.join(',')).join(' ')} />}
              {points.map((q, n) => q.shown && <g key={n}><circle className="map-point" cx={q.at[0]} cy={q.at[1]} r={0.27} /><text x={q.at[0]} y={q.at[1] + 0.13} fontSize={0.36} textAnchor="middle" fill="#ffe2ae">{n + 1}</text></g>)}
            </g>
          )
        })}
        {scene.groups.map((g, i) => {
          const at = g.members.flatMap((key) => { const c = scene.creatures.find((it) => it.key === key); return c && on(c.height ?? 0) ? [pointAt(c.at)] : [] })
          return at.length > 1 && <g key={g.key} {...chosen('group', i)}>{at.slice(1).map((to, n) => <line key={n} className="map-group" data-ear={g.alarm === 'by-ear' || undefined} x1={at[0]![0]} y1={at[0]![1]} x2={to[0]} y2={to[1]} />)}<title>{`Group ${g.key}`}</title></g>
        })}
        {outlines.map(([x, y, width, height], i) => <rect key={i} className="map-chosen" x={x} y={y} width={width} height={height} />)}
        {frame && <rect className="map-frame" x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]} />}
        {editor.hit?.square && tool.type !== 'select' && tool.type !== 'several' && <rect className="map-chosen" x={editor.hit.square.x} y={editor.hit.square.y} width={1} height={1} opacity={0.6} />}
      </svg>
      <footer>
        {scene.patrols.length > 0 && (
          <>
            <button className="btn px-3" aria-pressed={runs} aria-label={runs ? 'Stop the clock' : 'Let the patrols walk'} onClick={() => setRuns(!runs)}>{runs ? '⏸' : '▶'}</button>
            <input type="range" min={0} max={longest} step={0.5} value={time % longest} aria-label="Time" onChange={(e) => setTime(e.target.valueAsNumber)} />
            <span className="tabular-nums">{Math.floor(time)} s</span>
          </>
        )}
        <p>{hint(tool.type) ?? (tip || (overlay ? OVERLAYS[overlay] : 'Drag things to move them. Drag the ground to look elsewhere. Shift + drag selects several.'))}</p>
      </footer>
    </section>
  )
}
const hint = (tool: string): string | null => ({
  hill: 'Drag a rectangle for the hill, with its slopes.', floor: 'Drag a rectangle for the floor.', stairs: 'Drag from the lower end to the upper end.', door: 'Drag a line for the door.', place: 'Drag a rectangle, or click for a single square.', link: 'Drag from the lower end to the upper end.',
  patrol: 'Every click adds a point to the round. Escape when it is complete.', object: 'Click to put it down.', camp: 'Click where the fire is.', passage: 'Click where the party leaves the scene.', trigger: 'Escape when the area is complete.', territory: 'Escape when it is complete. Amber squares have no danger yet.', several: 'Drag a frame around things. A click adds one or takes it out. Drag one of them to move them all.',
} as Record<string, string>)[tool] ?? null
/** Where the chosen thing is: x, y, width, height. */
function outlineOf(scene: Scene, picked: Picked): [number, number, number, number] | null {
  const { kind } = picked
  if (kind === 'creature') { const at = scene.creatures.find((c) => c.key === picked.key)?.at; return at ? [Math.floor(at[0]), Math.floor(at[1]), 1, 1] : null }
  if (kind === 'music' || kind === 'trigger' || kind === 'territory') return null
  const it = (listOf(scene, kind) as { at?: number[]; from?: number[]; to?: number[]; size?: number[] }[])[picked.index]
  if (!it) return null
  if (it.from && it.to) return [Math.min(it.from[0]!, it.to[0]!) - 0.3, Math.min(it.from[1]!, it.to[1]!) - 0.3, Math.abs(it.from[0]! - it.to[0]!) + 0.6, Math.abs(it.from[1]! - it.to[1]!) + 0.6]
  if (!it.at) return null
  const [w, d] = it.size ?? [1, 1]
  const [x, y] = kind === 'secret' || kind === 'spot' ? pointAt(it.at) : it.at
  return [x! - w! / 2, y! - d! / 2, w!, d!]
}
