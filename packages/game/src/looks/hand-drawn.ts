// Everything as a comic somebody has drawn by hand: ink, flat colors, hatching, paper. One step, no pass of its own.
import type { PictureLook } from '@fukuro/render'
import type { Node } from 'three/webgpu'
import { abs, dot, float, floor, fract, hash, max, mix, mx_noise_float, screenCoordinate, sin, smoothstep, vec2, vec3 } from 'three/tsl'

type Float = Node<'float'>
type Vec2 = Node<'vec2'>
type Vec3 = Node<'vec3'>
const LIGHT = vec3(0.3, 0.59, 0.11)
const brightness = (color: Vec3): Float => dot(color, LIGHT) as Float
/** The hand that draws is never quite still: it draws the picture anew so many times a second. */
const DRAWINGS = 6

export const HAND_DRAWN: PictureLook = {
  name: 'hand-drawn',
  doc: 'A comic drawn by hand: ink lines that move a little, flat colors, hatched shadows on paper.',
  plain: true,
  paint({ at, depth, uv, pixel, time }) {
    const drawing = floor(time.mul(DRAWINGS)).mod(4)
    // Places on the paper in pixels of the window, the same for every number of pixels drawn.
    const paper = uv.div(pixel) as Vec2
    const tremble = (scale: number, by: number) => vec2(mx_noise_float(vec3(paper.mul(scale), drawing.mul(17.3))), mx_noise_float(vec3(paper.mul(scale), drawing.mul(17.3).add(90)))).mul(by) as Vec2
    const place = uv.add(tremble(0.022, 2.2).mul(pixel)).toVar() as Vec2
    // Thicker and thinner, as a pen does.
    const width = mx_noise_float(vec3(paper.mul(0.012), 3)).mul(0.45).add(1.15) as Float
    const step = pixel.mul(width) as Vec2
    const beside = [vec2(1, 0), vec2(-1, 0), vec2(0, 1), vec2(0, -1)].map((way) => place.add(way.mul(step)) as Vec2)

    // Lines where one thing ends in front of another, and along edges. On a flat surface 1 / distance changes evenly, so there it is zero.
    const near = (where: Vec2) => float(1).div(depth(where)) as Float
    const here = near(place).toVar() as Float
    const around = beside.map(near)
    const bend = abs(around.reduce((sum, it) => sum.add(it) as Float).sub(here.mul(4))).div(here) as Float
    const outline = smoothstep(0.012, 0.03, bend) as Float

    // Lines where the color changes much.
    const color = at(place).toVar() as Vec3
    const [right, left, below, above] = beside.map((where) => at(where)) as [Vec3, Vec3, Vec3, Vec3]
    const change = max(right.sub(left).length(), below.sub(above).length()) as Float
    const detail = smoothstep(0.2, 0.42, change).mul(0.75) as Float

    // Flat colors: the brightness goes in steps, the color itself stays, a little stronger.
    const light = brightness(color.add(right).add(left).add(below).add(above).div(5) as Vec3).toVar() as Float
    const lifted = light.pow(0.72) as Float
    const levels = lifted.mul(5) as Float
    const flat = floor(levels).add(smoothstep(0.42, 0.58, fract(levels))).div(5) as Float
    const hue = color.div(max(light, 0.03)) as Vec3
    const strong = mix(vec3(brightness(hue)), hue, 1.25).clamp(0, 2.6) as Vec3
    const sheet = vec3(0.97, 0.93, 0.84)
    const painted = strong.mul(flat.mul(0.92).add(0.1)).mul(sheet) as Vec3

    // Shadows are hatched, the darkest ones across too.
    const shaky = paper.add(tremble(0.03, 1.6)) as Vec2
    const hatch = (x: number, y: number, apart: number) => smoothstep(0.15, 0.6, sin(shaky.x.mul(x).add(shaky.y.mul(y)).mul((Math.PI * 2) / apart))) as Float
    const shade = max(hatch(0.72, 0.69, 6).mul(smoothstep(0.4, 0.26, lifted)), hatch(-0.6, 0.8, 7).mul(smoothstep(0.24, 0.13, lifted))) as Float

    const ink = vec3(0.075, 0.055, 0.09)
    const grain = hash(screenCoordinate.x.add(screenCoordinate.y.mul(1931))).sub(0.5).mul(0.035) as Float
    const line = max(outline, max(detail, shade.mul(0.62))) as Float
    return mix(painted, ink, line).add(grain).clamp(0, 1) as Vec3
  },
}
