// The player's map: the scene from above, with everything one knows of, and the places where the quests go on.
import { Float, Frame, Glyph, isGlyph, Plank, toUi, type GlyphName } from '@fukuro/ui'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { Sheet } from '../maps.ts'
import type { Atlas, MapMark } from '../story/atlas.ts'
import type { Studio } from '../studio.ts'
import { personOf } from '../ui/people.tsx'
import { FaceOf, Foot } from './parts.tsx'
import '../ui/player-map.css'

const SIGNS: Partial<Record<MapMark['kind'], GlyphName>> = { goal: 'star', person: 'person', camp: 'flame', passage: 'way', pile: 'bag', secret: 'eye' }
const KINDS: Record<MapMark['kind'], string> = { goal: 'A quest goes on here', hero: 'One of you', person: 'Somebody you know of', object: '', camp: 'A place to rest', place: '', secret: 'You have found this', pile: 'Things on the ground', story: 'Worth a look', passage: 'The way to another place', landmark: '' }
/** Pixels of the land for each square, before it is made larger or smaller. */
const UNIT = 16
const INK = '23, 16, 15'
/** How dark it is where nobody has been, and where nobody knows of anything. */
const [UNSEEN, UNKNOWN] = [0.34, 0.97]

export function MapPage({ studio }: { studio: Studio }) {
  const tale = studio.tale!
  const map = tale.map!
  const { chosen, place, floor, map: { floors, size } } = map
  /** Null: they are on their way. */
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const world = useRef<HTMLDivElement>(null)
  const land = useRef<HTMLDivElement>(null)
  const signs = useRef<HTMLDivElement>(null)
  const pointer = useRef<HTMLDivElement>(null)
  /** Pixels for each square right now. */
  const scale = useRef(1)
  const { scene } = tale.game.world
  useEffect(() => { let here = true; void studio.sheets(scene).then((it) => { if (here) setSheets(it) }); return () => { here = false } }, [studio, scene])
  useEffect(() => {
    let frame = requestAnimationFrame(function draw() {
      frame = requestAnimationFrame(draw)
      const [box, ground, layer] = [world.current, land.current, signs.current]
      if (!box || !ground || !layer) return
      const [width, height] = [box.clientWidth, box.clientHeight]
      const whole = Math.min(width / size[0], height / size[1])
      map.fit(width / whole, height / whole)
      const { x, y, zoom } = map.view
      const px = scale.current = whole * zoom
      const at = (sx: number, sy: number) => `translate(${width / 2 + (sx - x) * px}px, ${height / 2 + (sy - y) * px}px)`
      ground.style.transform = `${at(0, 0)} scale(${px / UNIT})`
      layer.dataset['close'] = String(px > 17)
      for (const it of layer.children as Iterable<HTMLElement>) it.style.transform = at(Number(it.dataset['x']), Number(it.dataset['y']))
      if (pointer.current) pointer.current.style.transform = at(map.pointer.x, map.pointer.y)
    })
    return () => cancelAnimationFrame(frame)
  }, [map, size])
  const squareAt = (clientX: number, clientY: number) => {
    const box = world.current!.getBoundingClientRect()
    return { x: map.view.x + toUi(clientX - box.left - box.width / 2) / scale.current, y: map.view.y + toUi(clientY - box.top - box.height / 2) / scale.current }
  }
  // React listens to the wheel passively, and the page would scroll.
  useEffect(() => {
    const box = world.current!
    const wheel = (event: WheelEvent) => { event.preventDefault(); map.zoomBy(Math.exp(-event.deltaY * 0.0015), squareAt(event.clientX, event.clientY)) }
    box.addEventListener('wheel', wheel, { passive: false })
    return () => box.removeEventListener('wheel', wheel)
  }, [map])
  const drag = useDrag(map, scale, squareAt)
  const route = tale.route
  const following = tale.following?.quest ?? null
  const words = chosen && (chosen.note ?? KINDS[chosen.kind])
  const at = chosen?.at ?? place
  const from = tale.leader ? tale.places[tale.leader] : undefined
  const quest = chosen?.quest ? tale.journal.find((q) => q.quest === chosen.quest) : undefined
  const leader = tale.leader && personOf(studio.session!.snapshot.shown, tale.leader)
  return (
    <div className="g-page player-map" data-page="map">
      <div ref={world} className="player-map-world" {...drag}>
        <div ref={land} className="player-map-land" style={{ width: size[0] * UNIT, height: size[1] * UNIT }}>
          {sheets && <Squares map={map} />}
          {sheets?.map(({ src, at, size: [w, h] }) => <img key={`${at}`} src={src} alt="" draggable={false} data-above={floors[floor]!.height !== 0 || undefined} style={{ left: at[0] * UNIT, top: at[1] * UNIT, width: w * UNIT, height: h * UNIT }} />)}
          <Fog map={map} everything={tale.scene.map === 'known'} />
          {route && <svg viewBox={`0 0 ${size[0]} ${size[1]}`}><polyline points={route.points.map((p) => `${p.x},${p.y}`).join(' ')} /></svg>}
        </div>
        <div ref={signs} className="player-map-signs">
          {map.marks.map((mark) => <Sign key={mark.kind + mark.key} mark={mark} on={mark === chosen} followed={mark.quest !== null && mark.quest === following} onPick={() => map.choose(mark)} onGo={() => { map.choose(mark); void tale.goOnMap() }}>{mark.kind === 'hero' && mark.key === tale.leader && leader ? <FaceOf studio={studio} person={leader} /> : null}</Sign>)}
        </div>
        {(studio.pad.active || place) && <div ref={pointer} className="player-map-pointer" />}
      </div>
      <header className="g-map-head">
        <h2>{tale.scene.name}</h2>
        {floors.length > 1 && <nav role="tablist" aria-label="Floors">{floors.map((f, i) => <button key={f.name} type="button" className="btn" role="tab" aria-selected={i === floor} onClick={() => map.turnTo(i)}>{f.name}</button>)}</nav>}
      </header>
      <Frame kind="small" className="g-note" aria-live="polite">
        <h3>{chosen?.name ?? (place ? 'Here' : tale.scene.name)}</h3>
        {quest ? <p className="g-wanted"><Float on={quest.quest === following} /><span><b>{quest.name}</b><br />{words}</span></p> : words ? <p>{words}</p> : !place && <p>Pick a place to go there.</p>}
        {at && from && <p className="g-soft">{Math.round(Math.hypot(at.x - from.x, at.y - from.y)) * 5} feet from here</p>}
        <div data-ui-skip className="flex flex-wrap gap-2">
          {at && <Plank title="Enter, or a double click" onClick={() => void tale.goOnMap()}>Walk there</Plank>}
          {chosen?.quest && <button type="button" className="btn" aria-pressed={chosen.quest === following} title="A small needle shows the way" onClick={() => tale.followMark()}>{chosen.quest === following ? 'Stop following' : 'Follow'}</button>}
        </div>
      </Frame>
      <Foot studio={studio} plain />
    </div>
  )
}

function Sign({ mark, on, followed, onPick, onGo, children }: { mark: MapMark; on: boolean; followed: boolean; onPick: () => void; onGo: () => void; children?: ReactNode }) {
  const glyph = mark.kind === 'landmark' ? (mark.sign && isGlyph(mark.sign) ? mark.sign : 'pin') : SIGNS[mark.kind]
  return (
    <button type="button" tabIndex={-1} data-kind={mark.kind} data-on={on || undefined} data-followed={followed || undefined} data-leads={children ? '' : undefined} data-x={mark.at.x} data-y={mark.at.y} aria-label={mark.name} onClick={onPick} onDoubleClick={onGo}>
      {children ?? (mark.kind === 'goal' ? <Float /> : glyph ? <b><Glyph name={glyph} size={17} /></b> : <i />)}
      <span>{mark.name}</span>
    </button>
  )
}

/** Dragging moves the map, two fingers come closer, and a click on the land picks a place. */
function useDrag(map: Atlas, scale: { current: number }, squareAt: (x: number, y: number) => { x: number; y: number }) {
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(0)
  const away = (event: PointerEvent) => { fingers.current.delete(event.pointerId) }
  return {
    onPointerDown: (event: PointerEvent) => {
      if ((event.target as HTMLElement).closest('button')) return
      event.currentTarget.setPointerCapture(event.pointerId)
      if (fingers.current.size === 0) moved.current = 0
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    },
    onPointerMove: (event: PointerEvent) => {
      const last = fingers.current.get(event.pointerId)
      if (!last) return
      const now = { x: event.clientX, y: event.clientY }
      const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
      if (other) map.zoomBy(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(last.x - other.x, last.y - other.y)), squareAt((now.x + other.x) / 2, (now.y + other.y) / 2))
      else map.pan(-toUi(now.x - last.x) / scale.current, -toUi(now.y - last.y) / scale.current)
      moved.current += Math.hypot(now.x - last.x, now.y - last.y)
      fingers.current.set(event.pointerId, now)
    },
    onPointerUp: (event: PointerEvent) => {
      if (fingers.current.has(event.pointerId) && fingers.current.size === 1 && moved.current < 6) {
        const { x, y } = squareAt(event.clientX, event.clientY)
        if (x >= 0 && y >= 0 && x < map.map.size[0] && y < map.map.size[1]) map.point(x, y)
      }
      away(event)
    },
    onPointerCancel: away,
  }
}

/** Something that is drawn once for each floor, one pixel for each square. */
function useCanvas(map: Atlas, draw: (paint: (x: number, y: number, color: string) => void) => void) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, canvas.width, canvas.height)
    draw((x, y, color) => { context.clearRect(x, y, 1, 1); context.fillStyle = color; context.fillRect(x, y, 1, 1) })
  }, [map, map.floor])
  return { ref, width: map.map.size[0], height: map.map.size[1] }
}
/** What can be told from the rules alone, for where there is no picture. */
function Squares({ map }: { map: Atlas }) {
  return <canvas data-plain {...useCanvas(map, (paint) => { for (const { x, y, kind } of map.map.floors[map.floor]!.squares) paint(x, y, kind === 'wall' ? '#4a3730' : '#a08a68') })} />
}
/** Darker where nobody has been yet. `everything`: the lie of the land is known, and only what nobody can know of stays covered. */
function Fog({ map, everything }: { map: Atlas; everything: boolean }) {
  return <canvas data-fog {...useCanvas(map, (paint) => {
    const [width, height] = map.map.size
    const { squares, hidden } = map.map.floors[map.floor]!
    const dark = new Map<string, number>()
    // A puddle between stones that nobody can get to is no secret.
    const away = new Set(hidden.map(({ x, y }) => `${x},${y}`))
    for (const { x, y } of hidden) if ([-1, 0, 1].reduce((n, dy) => n + [-1, 0, 1].filter((dx) => away.has(`${x + dx},${y + dy}`)).length, 0) > 3) dark.set(`${x},${y}`, UNKNOWN)
    for (const { x, y, seen } of squares) dark.set(`${x},${y}`, seen ? 0 : UNSEEN)
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const own = dark.get(`${x},${y}`)
      // Roofs, walls and water have been seen by whoever stood beside them.
      const beside = () => Math.min(...[-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => dark.get(`${x + dx},${y + dy}`) ?? UNSEEN)))
      paint(x, y, `rgba(${INK}, ${own ?? (everything ? beside() : UNKNOWN)})`)
    }
  })} />
}
