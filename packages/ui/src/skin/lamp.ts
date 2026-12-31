// Light instead of a cursor: the frames shine where the player is, at the mouse or at the marked button. The same loop cuts the frames
// of a look with two sides, along one line that goes through the whole screen.
import { toUi, uiHeight, uiWidth } from '../scale.ts'
import { unitSize } from './room.ts'
import { onScenery, scenery } from './scenery.ts'
import { seamAt, skinCalled } from './skins.ts'

/** Which side a frame shows whatever the seam says: 0, 1, or null for whatever lies there. */
export type Own = 0 | 1 | null
interface Piece extends Lights { own: Own }
const pieces = new Map<HTMLElement, Piece>()
let mouse: { x: number; y: number } | null = null
const lamp = { x: 0, y: 0 }
let seam = 0.5
let until = 0
let running = false
/** The teeth of the seam: shares of a unit, from the top of the screen to the bottom. */
const TEETH = Array.from({ length: 64 }, (_, i) => { const x = Math.sin(i * 91.7 + 3) * 43758.5; return ((x - Math.floor(x)) - 0.5) * 2 * (i % 2 ? 1 : 0.45) })
/** How far the light reaches, in units. The same number is in skin.css. */
const REACH = 27

/** The pictures of a frame that shine, and where the light fell when they were last told. */
export interface Lights { parts: readonly Pick<HTMLElement, 'style'>[]; at: string | null }
/** Tells the shining pictures of one frame where the light is, or null: too far away. Only them: said at the frame, it would be worked out anew for everything that stands inside. */
export function shine(lights: Lights, to: { x: number; y: number } | null): void {
  const [x, y] = to ? [`${to.x.toFixed(1)}px`, `${to.y.toFixed(1)}px`] : ['-9999px', '-9999px']
  if (lights.at === `${x} ${y}`) return
  lights.at = `${x} ${y}`
  for (const { style } of lights.parts) (style.setProperty('--lx', x), style.setProperty('--ly', y))
}
export function join(element: HTMLElement, own: Own): () => void {
  pieces.set(element, { own, parts: [...element.querySelectorAll<HTMLElement>(':scope > .ui-skin > .ui-side > .lit')], at: null })
  stir()
  return () => { pieces.delete(element) }
}
/** Something moved: look again for a moment. */
export function stir(ms = 700): void {
  until = Math.max(until, performance.now() + ms)
  if (!running) { running = true; requestAnimationFrame(tick) }
}
/** Where the light wants to be, in pixels of the window. */
function goal(unit: number): { x: number; y: number } {
  if (scenery().hand === 'mouse' && mouse) return mouse
  const box = document.querySelector('[data-pad-on]')?.getBoundingClientRect()
  return box?.width ? { x: box.left + Math.min(box.width / 2, 9 * unit), y: box.top + box.height / 2 } : { x: innerWidth / 2, y: innerHeight / 2 }
}
const line = (points: [number, number][]): string => points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')

function tick(now: number): void {
  const { lean, skin } = scenery()
  const u = unitSize()
  const quick = matchMedia('(prefers-reduced-motion: reduce)').matches
  const to = goal(u * (innerWidth / uiWidth()))
  const at = { x: toUi(to.x), y: toUi(to.y) }
  lamp.x += (at.x - lamp.x) * (quick ? 1 : 0.2)
  lamp.y += (at.y - lamp.y) * (quick ? 1 : 0.2)
  const want = seamAt(lean)
  seam += (want - seam) * (quick ? 1 : 0.12)
  const moving = Math.hypot(at.x - lamp.x, at.y - lamp.y) > 0.6 || Math.abs(want - seam) > 0.0008
  const split = skinCalled(skin).sides.length === 2
  const [W, H] = [uiWidth(), uiHeight()]
  const [step, jag, out] = [Math.max(2.4 * u, H / 60), 0.75 * u, 3 * u]
  // All measured first, then all written, or the browser lays everything out again for each.
  const boxes = [...pieces].map(([element, piece]) => { const b = element.getBoundingClientRect(); return { element, piece, left: toUi(b.left), top: toUi(b.top), width: toUi(b.width), height: toUi(b.height) } })
  for (const { element, piece, left, top, width, height } of boxes) {
    if (!width || top + height < -90 || top > H + 90) continue
    const [x, y] = [lamp.x - left, lamp.y - top]
    const near = Math.hypot(Math.max(0, -x, x - width), Math.max(0, -y, y - height)) < REACH * u
    shine(piece, near ? { x, y } : null)
    if (!split) { if (element.dataset['cut']) delete element.dataset['cut']; continue }
    const cut = seam * W - left
    if (piece.own === 0 || (piece.own === null && cut > width + out + jag)) { element.dataset['cut'] = '0'; continue }
    if (piece.own === 1 || cut < -out - jag) { element.dataset['cut'] = '1'; continue }
    element.dataset['cut'] = 'both'
    const edge: [number, number][] = []
    for (let i = Math.max(0, Math.floor((top - out) / step)); i * step < top + height + out + step; i++) edge.push([cut + TEETH[i % 64]! * jag, i * step - top])
    const [first, last] = [edge[0]![1], edge.at(-1)![1]]
    const beyond = width + out * 2
    element.style.setProperty('--cut-0', `polygon(${line([[-out * 2, first], ...edge, [-out * 2, last]])})`)
    element.style.setProperty('--cut-1', `polygon(${line([[beyond, first], ...edge, [beyond, last]])})`)
    const thick = 0.09 * u
    element.style.setProperty('--cut-seam', `polygon(${line([...edge.map(([a, b]): [number, number] => [a - thick, b]), ...[...edge].reverse().map(([a, b]): [number, number] => [a + thick, b])])})`)
  }
  if (moving || now < until) requestAnimationFrame(tick)
  else running = false
}

/** Follows the mouse and everything else that moves. Once for the whole page. */
export function startLamp(): () => void {
  const end = new AbortController()
  const { signal } = end
  const other = () => stir()
  addEventListener('pointermove', (event) => { mouse = { x: event.clientX, y: event.clientY }; if (pieces.size > 0) stir(120) }, { signal, passive: true })
  document.addEventListener('scroll', other, { signal, capture: true, passive: true })
  for (const name of ['click', 'transitionend', 'animationend']) document.addEventListener(name, other, { signal })
  addEventListener('resize', other, { signal })
  const quiet = onScenery(other)
  // The mark of a controller moves without any event.
  const marks = new MutationObserver(other)
  marks.observe(document.documentElement, { subtree: true, attributeFilter: ['data-pad-on'] })
  const slow = setInterval(() => { if (pieces.size > 0 && !document.hidden) stir(60) }, 500)
  stir()
  return () => { end.abort(); quiet(); marks.disconnect(); clearInterval(slow) }
}
