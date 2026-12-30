/** @jsxImportSource react */
// Dice as parts, the twenty-sided one and the pair for a number up to 100: every side painted by what it would mean.
import { useEffect, useRef } from 'react'
import { drawDie, falling, idle, showing, solid, TEN, tenthFaces, tenths, type Paint, type Rgb } from './die.ts'
import { uiScale } from './scale.ts'

/** One letter for each side from 1 to 20: `m` fails, `h` works, `c` works better than that. Without letters the die is plain. */
export type Faces = string
export interface DieProps {
  /** A ten-sided die instead, with 0 to 9, or 00 to 90. `faces` then has a letter for each side from 0 to 9. */
  ten?: 'ones' | 'tens' | undefined
  /** Another die, plain: 2, 3, 4, 6, 8, 10 or 12 sides. */
  sides?: number | undefined
  faces?: Faces | undefined
  size?: number
  /** The number on top. Without it, the die turns slowly in the air. */
  value?: number | undefined
  /** Lets it fall. `from` is where it comes from, in pixels, seen from where it comes to lie. A new `key` throws again. */
  fall?: { from: { x: number; y: number }; seconds: number } | undefined
  label?: string
}
const PLAIN: Rgb = [214, 198, 170]
const GOLD: Rgb = [255, 190, 70]
const DARK = '#1d1110'
/** Room around the die for sparks, as a multiple of its size. */
const ROOM = 3
const hex = (color: string, otherwise: Rgb): Rgb => { const m = /^#(..)(..)(..)$/.exec(color.trim()); return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : otherwise }
/** Sparks and rays start from the same numbers every time. */
const scatter = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x) }

export function Die({ ten, sides = 20, faces, size = 120, value: shown, fall, label }: DieProps) {
  // The ten is the side with the zero.
  const value = sides === 10 && shown === 10 ? 0 : shown
  const plain = !ten && sides !== 20
  const ref = useRef<HTMLCanvasElement>(null)
  const now = useRef({ faces, value })
  now.current = { faces, value }
  const { x = 0, y = 0 } = fall?.from ?? {}
  const seconds = fall?.seconds ?? 0
  const first = ten || sides === 10 ? 0 : 1
  const count = ten ? 10 : sides
  useEffect(() => {
    const canvas = ref.current!
    const shape = ten ? TEN : plain ? solid(sides) ?? undefined : undefined
    const g = canvas.getContext('2d')!
    const style = getComputedStyle(canvas)
    const [good, hot] = [hex(style.getPropertyValue('--ui-good'), [88, 201, 180]), hex(style.getPropertyValue('--ui-hot'), [239, 106, 85])]
    const font = style.getPropertyValue('--ui-title') || 'serif'
    // Failures are dark with light numbers, the rest is light with dark numbers: it can be read without seeing red or green.
    const bad: Rgb = [hot[0] * 0.62, hot[1] * 0.38, hot[2] * 0.4]
    const wanted = (n: number): Rgb => ({ m: bad, h: good, c: GOLD })[now.current.faces?.[n - first] ?? ''] ?? PLAIN
    const colors = Array.from({ length: first + count }, (_, n) => (n >= first ? wanted(n) : PLAIN))
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const length = still ? 0 : seconds
    const begin = performance.now()
    let before = begin
    let frame = requestAnimationFrame(function draw(time) {
      const pixels = Math.round(size * ROOM * uiScale() * Math.min(2, devicePixelRatio))
      if (canvas.width !== pixels) canvas.width = canvas.height = pixels
      const step = Math.min(1, ((time - before) / 1000) * 9)
      before = time
      let moving = false
      for (let n = first; n < first + count; n++) {
        const goal = wanted(n)
        const color = colors[n]!
        if (goal.some((v, k) => Math.abs(v - color[k]!) > 1)) (moving = true, colors[n] = color.map((v, k) => v + (goal[k]! - v) * (still ? 1 : step)) as unknown as Rgb)
      }
      const { value: number } = now.current
      const t = length === 0 ? 1 : Math.max(0, time - begin) / 1000 / length
      const pose = number === undefined ? { matrix: idle(still ? 1.2 : time / 1000), way: 1, height: 0 } : length > 0 ? falling(number, t, { x: -x, y }, shape) : { matrix: showing(number, shape), way: 1, height: 0 }
      /** Seconds since it lies. */
      const lain = number === undefined || length === 0 ? -1 : Math.max(0, (t - 1) * length)
      canvas.style.transform = `translate(${x * (1 - pose.way)}px, ${y * (1 - pose.way)}px)`
      const unit = pixels / ROOM / 2
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, pixels, pixels)
      // The shadow runs away from the die while it is in the air.
      if (number !== undefined) {
        g.setTransform(unit, 0, 0, unit, pixels / 2 + unit * (0.12 + pose.height * 0.9), pixels / 2 + unit * (0.2 + pose.height * 1.3))
        const shade = g.createRadialGradient(0, 0, 0.3, 0, 0, 1.15 + pose.height * 0.5)
        shade.addColorStop(0, `rgba(0,0,0,${0.55 - pose.height * 0.35})`)
        shade.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = shade
        g.fillRect(-2, -2, 4, 4)
      }
      const letter = number === undefined ? undefined : now.current.faces?.[number - first]
      const great = !ten && !plain && number === 20 && letter !== 'm'
      const awful = !ten && !plain && number === 1 && letter === 'm'
      const shake = awful && lain > 0 && lain < 0.35 ? Math.sin(lain * 90) * 0.06 * (1 - lain / 0.35) : 0
      g.setTransform(unit, 0, 0, unit, pixels / 2 + shake * unit, pixels / 2)
      if (lain > 0 && great) rays(g, lain)
      const swell = 1 + pose.height * 0.45 + (great && lain > 0 ? 0.16 * Math.exp(-lain * 4) : 0)
      g.setTransform(unit * swell, 0, 0, -unit * swell, pixels / 2 + shake * unit, pixels / 2 - pose.height * unit * 0.5)
      const gilt = great && lain > 0 ? Math.min(1, lain * 5) : 0
      const ash = awful && lain > 0 ? Math.min(1, lain * 3) : 0
      const paint = (n: number): Paint => {
        const base = colors[n]!
        const side = base.map((v, k) => (v + (GOLD[k]! - v) * gilt) * (1 - 0.45 * ash)) as unknown as Rgb
        return { side, ink: side[0] * 0.3 + side[1] * 0.6 + side[2] * 0.1 > 95 ? DARK : '#ffe4d4' }
      }
      drawDie(g, pose.matrix, paint, { font, sides: shape, ...(ten === 'tens' ? { write: (n: number) => `${n}0` } : plain && sides === 10 ? { write: (n: number) => String(n || 10) } : {}), lit: number !== undefined && lain >= 0 ? { number, amount: Math.min(1, lain * 5) } : undefined })
      if (ash > 0) cracks(g, ash)
      if (lain > 0 && !great) ring(g, lain, letter === 'm' ? hot : letter === 'c' ? GOLD : plain ? PLAIN : good)
      if (lain > 0 && great) sparks(g, lain)
      // Whoever lies still needs no more pictures.
      if (moving || (number === undefined && !still) || t < 1 || (lain >= 0 && lain < 2.5 && !still)) frame = requestAnimationFrame(draw)
      else frame = 0
    })
    return () => cancelAnimationFrame(frame)
    // New letters only change the paint, except on a die that already lies.
  }, [ten, sides, size, seconds, x, y, value === undefined, value !== undefined && seconds === 0 ? `${value}${faces}` : ''])
  return <span className="ui-die" style={{ width: size, height: size }} role="img" aria-label={label ?? (value === undefined ? `A die with ${ten ? 10 : sides} sides` : `A die with ${ten ? 10 : sides} sides shows ${shown}${ten === 'tens' ? 0 : ''}`)}><canvas ref={ref} style={{ width: size * ROOM, height: size * ROOM, left: (size * (1 - ROOM)) / 2, top: (size * (1 - ROOM)) / 2 }} /></span>
}
/** Two ten-sided dice for a number from 1 to 100, side by side. `goal`: what has to be reached at least. */
export function Percent({ value, goal, size = 90, fall, label }: { value: number; goal: number; /** Of each die. */ size?: number; fall?: DieProps['fall']; label?: string }) {
  const [top, faces] = [tenths(value), tenthFaces(value, goal)]
  // The second one lags behind a little, as two dice from one hand do.
  const late = fall && { from: { x: fall.from.x * 1.08, y: fall.from.y * 0.94 }, seconds: fall.seconds * 0.93 }
  return (
    <span className="ui-percent" role="img" aria-label={label ?? `Two ten-sided dice show ${value} of 100`}>
      <Die ten="tens" value={top.tens} faces={faces.tens} size={size} fall={fall} />
      <Die ten="ones" value={top.ones} faces={faces.ones} size={size} fall={late} />
    </span>
  )
}
const rgba = (c: Rgb, a: number) => `rgba(${c.map(Math.round).join()},${a})`
function ring(g: CanvasRenderingContext2D, lain: number, color: Rgb): void {
  const t = lain / 0.55
  if (t >= 1) return
  g.setTransform(g.getTransform().a, 0, 0, g.getTransform().a, g.canvas.width / 2, g.canvas.height / 2)
  g.beginPath()
  g.arc(0, 0, 1 + t * 0.9, 0, 7)
  g.strokeStyle = rgba(color, (1 - t) * 0.9)
  g.lineWidth = 0.16 * (1 - t)
  g.stroke()
}
function rays(g: CanvasRenderingContext2D, lain: number): void {
  const strength = Math.min(1, lain * 6) * Math.max(0, 1 - Math.max(0, lain - 0.9) / 1.4)
  const glow = g.createRadialGradient(0, 0, 0.4, 0, 0, 2.9)
  glow.addColorStop(0, `rgba(255,220,140,${0.85 * strength})`)
  glow.addColorStop(0.45, `rgba(255,170,60,${0.32 * strength})`)
  glow.addColorStop(1, 'rgba(255,140,40,0)')
  g.fillStyle = glow
  g.fillRect(-3, -3, 6, 6)
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + lain * (i % 2 ? 0.35 : -0.22)
    const long = (1.7 + scatter(i) * 1.1) * Math.min(1, lain * 5)
    const wide = 0.05 + scatter(i + 40) * 0.07
    g.beginPath()
    g.moveTo(Math.cos(angle - wide) * 0.7, Math.sin(angle - wide) * 0.7)
    g.lineTo(Math.cos(angle) * long, Math.sin(angle) * long)
    g.lineTo(Math.cos(angle + wide) * 0.7, Math.sin(angle + wide) * 0.7)
    g.fillStyle = `rgba(255,214,130,${0.6 * strength})`
    g.fill()
  }
}
function sparks(g: CanvasRenderingContext2D, lain: number): void {
  const unit = g.canvas.width / ROOM / 2
  g.setTransform(unit, 0, 0, unit, g.canvas.width / 2, g.canvas.height / 2)
  for (let i = 0; i < 46; i++) {
    const life = lain / (0.7 + scatter(i + 7) * 0.9)
    if (life >= 1) continue
    const angle = scatter(i) * Math.PI * 2
    const way = 0.8 + (1 - (1 - life) ** 2.4) * (0.9 + scatter(i + 90) * 1.3)
    const s = 0.07 * (1 - life) * (0.6 + scatter(i + 30))
    const [px, py] = [Math.cos(angle) * way, Math.sin(angle) * way + life * life * 0.7]
    g.beginPath()
    g.moveTo(px, py - s * 1.8); g.lineTo(px + s, py); g.lineTo(px, py + s * 1.8); g.lineTo(px - s, py)
    g.fillStyle = i % 3 ? '#ffd985' : '#fff6dc'
    g.fill()
  }
}
function cracks(g: CanvasRenderingContext2D, amount: number): void {
  g.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    let angle = (i / 6) * Math.PI * 2 + scatter(i) * 0.8
    let [px, py] = [Math.cos(angle) * 0.14, Math.sin(angle) * 0.14]
    g.beginPath()
    g.moveTo(px, py)
    for (let k = 0; k < 4; k++) {
      angle += (scatter(i * 9 + k) - 0.5) * 1.3
      const s = 0.21 * amount
      ;[px, py] = [px + Math.cos(angle) * s, py + Math.sin(angle) * s]
      if (Math.hypot(px, py) < 0.9) g.lineTo(px, py)
    }
    g.strokeStyle = 'rgba(10,4,6,.85)'
    g.lineWidth = 0.035
    g.stroke()
  }
}

/** All twenty sides in a row. */
export const FaceBand = ({ faces, value }: { faces: Faces; value?: number | undefined }) => (
  <span className="ui-faces" aria-hidden>{Array.from(faces, (letter, i) => <i key={i} data-face={letter} data-top={i + 1 === value || undefined}>{i + 1}</i>)}</span>
)
