// The land around whoever goes first: a round window that moves along with them, and turns with the camera if the player likes that.
// What stands around it, such as the compass, is a part like others: parts/minimap.tsx.
import type { LandAroundProps } from '@fukuro/game/ui'
import { useEffect, useRef, useState } from 'react'
import type { Sheet } from '../maps.ts'
import type { Around } from '../story/tale.ts'
import type { Studio } from '../studio.ts'
import { INK, paintFog, paintOn, paintSquares } from './land-paint.ts'
import { turnOfMap } from './screen.ts'
import { markFor } from './sheets.ts'

/** Pixels for each square of the picture that is kept. The small map never shows more of it. */
const FINE = 12
/** From here to the edge, as a share, a sign would be cut. */
const INSIDE = 0.86

/** The scene as it lies there, once for each floor: loading it again for every picture would be slow. */
async function pictureOf({ map }: Around, sheets: readonly Sheet[]): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [map.size[0] * FINE, map.size[1] * FINE]
  const context = canvas.getContext('2d')!
  const high = map.floors[map.here]!.height !== 0
  const plain = plainOf(map)
  context.imageSmoothingEnabled = false
  if (sheets.length === 0 || high) context.drawImage(plain, 0, 0, canvas.width, canvas.height)
  context.imageSmoothingEnabled = true
  // On an upper floor the picture shows only faintly, as on the large map.
  context.globalAlpha = high ? 0.3 : 1
  for (const { src, at, size } of sheets) {
    const image = new Image()
    image.src = src
    try { await image.decode() } catch { continue }
    context.drawImage(image, at[0] * FINE, at[1] * FINE, size[0] * FINE, size[1] * FINE)
  }
  return canvas
}
function small({ size }: Around['map']): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = size
  return canvas
}
function plainOf(map: Around['map']): HTMLCanvasElement {
  const canvas = small(map)
  paintOn(canvas, (paint) => paintSquares(map, map.here, paint))
  return canvas
}

export function LandAround({ studio, sign, reach = 14 }: LandAroundProps & { studio: Studio }) {
  const tale = studio.tale!
  const [around, setAround] = useState(() => tale.landAround)
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const signs = useRef<HTMLSpanElement>(null)
  /** What the canvas is drawn from. `version` counts, so that a picture that would be the same is not drawn again. */
  const kept = useRef<{ land: HTMLCanvasElement | null; fog: HTMLCanvasElement | null; version: number }>({ land: null, fog: null, version: 0 })
  const { scene } = tale.game.world
  const everything = tale.scene.map === 'known'
  useEffect(() => { let here = true; void studio.sheets(scene).then((it) => { if (here) setSheets(it) }); return () => { here = false } }, [studio, scene])
  const floor = around?.map.here
  const drawn = sheets !== null && sheets.length > 0 && around?.map.floors[floor!]!.height === 0
  // A drawing made from the squares grows with what the party gets to know. A picture stays as it is.
  const grows = drawn ? null : around?.map
  useEffect(() => {
    if (!around || !sheets) return
    let here = true
    void pictureOf(around, sheets).then((land) => { if (here) { kept.current.land = land; kept.current.version++ } })
    return () => { here = false }
  }, [tale, scene, sheets, floor, grows])
  useEffect(() => {
    if (!around) return
    const { map } = around
    const fog = small(map)
    paintOn(fog, (paint) => paintFog(map, map.here, everything, paint))
    kept.current.fog = fog
    kept.current.version++
  }, [around, everything])
  useEffect(() => {
    let last = ''
    let frame = requestAnimationFrame(function draw() {
      frame = requestAnimationFrame(draw)
      const [board, layer, { leader }] = [canvas.current, signs.current, tale]
      const at = leader === null ? null : tale.standing(leader)
      if (!board || !layer || !at) return
      setAround(tale.landAround)
      const { land, fog, version } = kept.current
      const [wide, turn] = [board.clientWidth, turnOfMap(studio)]
      const pixels = Math.round(wide * Math.min(2, devicePixelRatio))
      const [sin, cos, px] = [Math.sin(turn), Math.cos(turn), wide / 2 / reach]
      for (const it of layer.children as Iterable<HTMLElement>) {
        const { x, y } = (it.dataset['who'] === undefined ? null : tale.standing(it.dataset['who'])) ?? { x: Number(it.dataset['x']), y: Number(it.dataset['y']) }
        const [dx, dy] = [x - at.x, y - at.y]
        const inside = Math.hypot(dx, dy) < reach * INSIDE
        it.style.visibility = inside ? '' : 'hidden'
        if (inside) it.style.transform = `translate(${(dx * cos - dy * sin) * px}px, ${(dx * sin + dy * cos) * px}px) translate(-50%, -50%)`
      }
      const now = `${at.x.toFixed(2)} ${at.y.toFixed(2)} ${turn.toFixed(3)} ${pixels} ${version}`
      if (now === last || pixels === 0) return
      last = now
      if (board.width !== pixels) board.width = board.height = pixels
      const context = board.getContext('2d')!
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.fillStyle = `rgb(${INK})`
      context.fillRect(0, 0, pixels, pixels)
      if (!land || !fog) return
      const scale = pixels / 2 / reach
      context.translate(pixels / 2, pixels / 2)
      context.rotate(turn)
      context.scale(scale, scale)
      context.translate(-at.x, -at.y)
      context.drawImage(land, 0, 0, fog.width, fog.height)
      context.drawImage(fog, 0, 0)
    })
    return () => cancelAnimationFrame(frame)
  }, [studio, tale, reach])
  return (
    <span className="g-land-around" aria-hidden="true">
      <canvas ref={canvas} />
      <span ref={signs}>{around?.marks.map((it) => markFor(tale, it)).filter((it) => !it.leads).map((mark) => {
        const shown = sign(mark)
        // People walk around: they are asked where they are, in every picture.
        const who = mark.hero ?? (mark.kind === 'person' ? mark.id.slice('person '.length) : undefined)
        return shown && <span key={mark.id} data-kind={mark.kind} data-who={who} data-followed={mark.quest?.followed || mark.followed || undefined} data-x={mark.at.x} data-y={mark.at.y}>{shown}</span>
      })}</span>
    </span>
  )
}
