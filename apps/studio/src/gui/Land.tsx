// The land on the player's map: pictures of the scene, the dark where nobody has been, the way to the quest, and marks. It moves in every picture, without React.
// What stands around it is a page like others: parts/map.tsx.
import { toUi } from '@fukuro/ui'
import type { LandProps } from '@fukuro/game/ui'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Sheet } from '../maps.ts'
import type { Atlas } from '../story/atlas.ts'
import type { Studio } from '../studio.ts'
import { paintFog, paintOn, paintSquares, type Paint } from './land-paint.ts'
import { idOf } from './sheets.ts'
import '../ui/player-map.css'

/** Pixels of the land for each square, before it is made larger or smaller. */
const UNIT = 16
/** So close to the edge of the window a name would be cut. */
const EDGE = 90

export function Land({ studio, marks, sign, children }: LandProps & { studio: Studio }) {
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
      for (const it of layer.children as Iterable<HTMLElement>) {
        const [mx, my] = [Number(it.dataset['x']), Number(it.dataset['y'])]
        it.style.transform = at(mx, my)
        const [left, top] = [width / 2 + (mx - x) * px, height / 2 + (my - y) * px]
        const edge = `${left < EDGE ? 'left' : left > width - EDGE ? 'right' : ''}${top > height - EDGE / 2 ? ' bottom' : ''}`
        if (it.dataset['edge'] !== edge) it.dataset['edge'] = edge
      }
      // What the page lays over the land makes way for what is looked at there.
      const { x: px0, y: py0 } = map.chosen?.at ?? map.place ?? { x: -1, y: -1 }
      box.dataset['corner'] = String(width / 2 + (px0 - x) * px > width * 0.6 && height / 2 + (py0 - y) * px > height * 0.55)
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
  const chosenId = chosen && idOf(chosen)
  const pick = (id: string, at: { x: number; y: number }) => { const mark = map.marks.find((it) => idOf(it) === id); if (mark) map.choose(mark); else map.point(at.x, at.y) }
  return (
    <div ref={world} className="player-map-world" {...drag} onContextMenu={(event) => { event.preventDefault(); const it = (event.target as HTMLElement).closest('button'); const at = squareAt(event.clientX, event.clientY); if (it) pick(it.dataset['id']!, at); else map.point(at.x, at.y); tale.togglePin() }}>
      <div ref={land} className="player-map-land" style={{ width: size[0] * UNIT, height: size[1] * UNIT }}>
        {children ?? <>
          {sheets && <Squares map={map} />}
          {sheets?.map(({ src, at, size: [w, h] }) => <img key={`${at}`} src={src} alt="" draggable={false} data-above={floors[floor]!.height !== 0 || undefined} style={{ left: at[0] * UNIT, top: at[1] * UNIT, width: w * UNIT, height: h * UNIT }} />)}
        </>}
        <Fog map={map} everything={tale.scene.map === 'known'} />
        {route && <svg viewBox={`0 0 ${size[0]} ${size[1]}`}><polyline points={route.points.map((p) => `${p.x},${p.y}`).join(' ')} /></svg>}
      </div>
      <div ref={signs} className="player-map-signs">
        {marks.map((mark) => (
          <button key={mark.id} data-id={mark.id} type="button" tabIndex={-1} data-kind={mark.kind} data-on={mark.id === chosenId || undefined} data-followed={mark.quest?.followed || mark.followed || undefined} data-leads={mark.leads ? '' : undefined} data-x={mark.at.x} data-y={mark.at.y} aria-label={mark.name}
            onClick={() => pick(mark.id, mark.at)} onDoubleClick={() => { pick(mark.id, mark.at); void tale.goOnMap() }}>{sign(mark)}</button>
        ))}
      </div>
      {(studio.pad.active || place) && <div ref={pointer} className="player-map-pointer" />}
    </div>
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
function useCanvas(map: Atlas, draw: (paint: Paint) => void) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    paintOn(ref.current!, draw)
  }, [map, map.floor])
  return { ref, width: map.map.size[0], height: map.map.size[1] }
}
/** What can be told from the rules alone, for where there is no picture. */
function Squares({ map }: { map: Atlas }) {
  return <canvas data-plain {...useCanvas(map, (paint) => paintSquares(map.map, map.floor, paint))} />
}
/** Darker where nobody has been yet. */
function Fog({ map, everything }: { map: Atlas; everything: boolean }) {
  return <canvas data-fog {...useCanvas(map, (paint) => paintFog(map.map, map.floor, everything, paint))} />
}
