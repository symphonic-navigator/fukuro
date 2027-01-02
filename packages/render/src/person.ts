// People made of one body. The body, clothes and hair come from `@fukuro/body` as numbers; here they get bones, pictures, colors and a light.
import { bonesOf, BodyShaper, expressionOf, EYE, Follower, HEAD, LOOSE, mimicOf, placed, SEAM, settle, SPEAKING, speakingFace, slacken, stoop, type BodyFile, type BodyInfo, type Drawn, type Mimic, type Shape, type Slice, type Surface, type Turn, type Turns, type Vec, type WornInfo } from '@fukuro/body'
import { Bone, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, MeshStandardNodeMaterial, NoColorSpace, QuaternionKeyframeTrack, RepeatWrapping, Skeleton, SkinnedMesh, SRGBColorSpace, Texture, Vector3, Vector4, VectorKeyframeTrack, type Interpolant, type Node, type Object3D } from 'three/webgpu'
import { abs, atan, attribute, Fn, If, cos, cross, dFdx, dFdy, dot, equal, float, fwidth, inverseSqrt, max, min, mix, normalMap, normalView, positionView, select, sin, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { bake, earsAlone, markAt, tailAlone, wingsAlone, type Library, type Mover, type Moves } from '@fukuro/movement'
import { LASTING, type Figure, type PoseName } from './catalog.ts'
import { modelFigure, sampledOf, upright, type Dress, type Learned, type Model, type ModelInfo, type Sampled } from './model.ts'
import { figureGlow, dissolving } from './shared.ts'

/** How many triangles somebody has: all of them close up, fewer at the size they have while playing, and few in a crowd. */
type Detail = 'close' | 'middle' | 'far'
/** Pixels on the screen from which on somebody is drawn with more triangles. */
const CLOSE = 620
const MIDDLE = 190

// ---- pictures ----

/** Pictures come out of the file without the network, so this also works in a page that may not fetch. */
async function pictureOf(file: BodyFile, slice: Slice, color: boolean): Promise<Texture> {
  const image = await createImageBitmap(new Blob([file.picture(slice)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  const picture = new Texture(image)
  picture.flipY = false
  picture.colorSpace = color ? SRGBColorSpace : NoColorSpace
  picture.anisotropy = 4
  picture.generateMipmaps = true
  picture.minFilter = LinearMipmapLinearFilter
  picture.magFilter = LinearFilter
  picture.needsUpdate = true
  return picture
}

// ---- colors ----

/** Colors of one figure. They are told to the shader for each figure, so everybody shares the same materials. */
export interface PersonColors { skin: string; /** The color of scales, if they have any. */ scales?: string; /** What glows in the cracks of the skin. Without it they are cold. */ cracks?: string; /** The left eye, and the right one too unless `otherEye` says otherwise. */ eyes: string; otherEye?: string; hair: string; /** First and second color of the clothes. */ main: string; second: string }
/** What the inside of an eye can look like. The first is what most people have. */
export const IRISES = ['plain', 'rays', 'ringed', 'sunburst', 'glowing', 'infernal'] as const
/** An iris that glows as long as nobody says otherwise. */
export const glowsItself = (iris: string | undefined): boolean => iris === 'glowing' || iris === 'infernal'
export const PUPILS = ['round', 'cat', 'goat', 'star', 'veiled'] as const
/** Where scales can grow. The first is what most people have: none. */
export const SCALES = ['none', 'temples', 'throat', 'stardust', 'one-side'] as const
/** How the skin has cracked, like ground that has burnt. The first is what most people have: not at all. */
export const CRACKS = ['none', 'fine', 'deep'] as const
interface Paint { skin: Vector3; /** What glows in the cracks. Black: nothing. */ embers: Vector3; /** Number of the kind. */ cracked: number; scales: Vector3; /** Number of the kind, how much they shine like metal, and 1 for hands that are claws. */ scaled: Vector3; eyes: Vector3; otherEye: Vector3; /** Number of the iris, number of the pupil, and how bare of make-up the face is. */ gaze: Vector3; /** Age and freckles from 0 to 1, and how much shaved hair shows. */ signs: Vector3; brow: Vector3; hair: Vector3; main: Vector3; second: Vector3; blink: number; /** 1: their own ears are gone, and with them whatever the picture shows there. */ earless: number; /** 1: the eyes give light. */ gleam: number; /** What the expression draws, see `mimicked`. */ lids: Vector4; look: Vector4; creases: Vector4; mouth: Vector4 }
const plain = new Vector3(0.5, 0.5, 0.5)
const told = (key: Exclude<keyof Paint, 'blink' | 'earless' | 'gleam' | 'cracked' | keyof typeof MIMIC>) => uniform(new Vector3()).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.[key] ?? plain)
const PAINT = { skin: told('skin'), embers: told('embers'), scales: told('scales'), scaled: told('scaled'), eyes: told('eyes'), otherEye: told('otherEye'), gaze: told('gaze'), signs: told('signs'), brow: told('brow'), hair: told('hair'), main: told('main'), second: told('second') }
const blink = uniform(0).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.blink ?? 0)
const earless = uniform(0).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.earless ?? 0)
const gleam = uniform(0).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.gleam ?? 0)
const cracked = uniform(0).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.cracked ?? 0)
const none = new Vector4()
const mimed = (key: 'lids' | 'look' | 'creases' | 'mouth') => uniform(new Vector4()).onObjectUpdate(({ object }) => (object?.userData['paint'] as Paint | undefined)?.[key] ?? none)
const MIMIC = { /** Upper lid of the left and the right eye, lower lid of both. */ lids: mimed('lids'), /** Slant of the lids, how wide the eyes are, and where they look. */ look: mimed('look'), /** Between the brows, forehead, beside the eyes, around the mouth. */ creases: mimed('creases'), /** Open upward, downward, to the sides, and which teeth. In meters. */ mouth: mimed('mouth') }
function mimicked({ lids, lower, slant, gaze, frown, forehead, crow, folds, open, teeth, wide }: Drawn): Pick<Paint, keyof typeof MIMIC> {
  const [upper, below] = [lids, lower].map((it) => (typeof it === 'number' ? [it, it] : it)) as [number[], number[]]
  return { lids: new Vector4(upper[0], upper[1], below[0], below[1]), look: new Vector4(slant, wide, ...gaze), creases: new Vector4(frown, forehead, crow, folds), mouth: new Vector4(...open.map((it) => it / 1000), teeth) }
}
/** A color of the list as it looks on a figure: pictures already have their own light and shade. */
const shade = (color: string, share: number) => { const { r, g, b } = new Color(color); return new Vector3(r, g, b).multiplyScalar(share) }
function paintOf({ skin, scales = skin, cracks: embers, eyes, otherEye = eyes, hair, main, second }: PersonColors, { iris = 'plain', pupil = 'round', glows = glowsItself(iris), scales: kind = 'none', metal = false, claws = false, cracks = 'none' }: Pick<PersonLook, 'iris' | 'pupil' | 'glows' | 'scales' | 'metal' | 'claws' | 'cracks'>, bare: number, signs: Vector3, drawn: Drawn): Paint {
  const number = (list: readonly string[], name: string) => Math.max(0, list.indexOf(name))
  return { ...mimicked(drawn), signs, gaze: new Vector3(number(IRISES, iris), number(PUPILS, pupil), bare), otherEye: shade(otherEye, 1), skin: shade(skin, 0.6), scales: shade(scales, 0.5), scaled: new Vector3(number(SCALES, kind), metal ? 1 : 0, claws ? 1 : 0), eyes: shade(eyes, 1), brow: shade(hair, 0.5).lerp(shade('#1a0d08', 1), 0.3), hair: shade(hair, 0.85), main: shade(main, 0.7), second: shade(second, 0.7), blink: 0, earless: 0, gleam: glows ? 1 : 0, embers: embers ? shade(embers, 1) : new Vector3(), cracked: number(CRACKS, cracks) }
}

// ---- materials ----

const fixed = ([r, g, b]: Vec) => vec3(r, g, b)
const bright = (color: Node<'vec3'>) => dot(color, vec3(1 / 3))
const third = ([r, g, b]: Vec) => Math.max(0.004, (r + g + b) / 3)

/** 1 below `from`, 0 above `to`. */
const fall = (from: number | Node<'float'>, to: number | Node<'float'>, x: Node<'float'>) => float(1).sub(smoothstep(from, to, x))
/** The iris of an eye with its pupil and the light in it. It is drawn, so that it stays sharp from as near as one likes. `at` is the place on the eye: 1 is the edge of the iris. `side` is 1 for the left eye. */
function gazeOf(at: Node<'vec2'>, side: Node<'float'>, color: Node<'vec3'>): { color: Node<'vec3'>; inside: Node<'float'>; glow: Node<'float'> } {
  const far = at.length().toVar()
  const angle = atan(at.y, at.x)
  const [kind, hole] = [PAINT.gaze.x, PAINT.gaze.y]
  const is = (which: Node<'float'>, n: number) => select(equal(which, float(n)), float(1), float(0))
  const [rays, ringed, sunburst] = [is(kind, 1), is(kind, 2), is(kind, 3)]
  // Fibers run from the pupil outward, in three widths that never meet at the same places.
  const fibers = sin(angle.mul(17).add(sin(angle.mul(5)).mul(1.3))).mul(0.5).add(sin(angle.mul(31).add(far.mul(5))).mul(0.3)).add(sin(angle.mul(53).sub(far.mul(3))).mul(0.2))
  const strong = mix(float(0.13), float(0.42), max(rays, sunburst.mul(0.6)))
  // Light falls in from above and gathers below.
  const gather = fall(-0.85, 0.75, at.y).mul(1.05).add(0.32)
  let result: Node<'vec3'> = color.mul(gather).mul(fibers.mul(strong).mul(smoothstep(0.2, 0.5, far)).add(1))
  result = mix(result, vec3(0.75, 0.36, 0.05).mul(gather).mul(fibers.mul(0.3).add(1)), sunburst.mul(fall(0.42, 0.72, far.add(fibers.mul(0.09)))))
  result = mix(result, result.mul(0.16), smoothstep(mix(float(0.8), float(0.6), ringed), mix(float(1), float(0.74), ringed), far))
  // Light fills the eye, and whatever is drawn in the iris still shows in it.
  const drawn = max(max(rays, ringed), sunburst)
  result = mix(result, mix(color.mul(1.7).add(0.06), result.mul(2), drawn.mul(0.65)), gleam.mul(fall(0.35, 0.95, far)))
  // How far a place is from the pupil, below 1 in it.
  const [wide, high] = [abs(at.x), abs(at.y)]
  const round = far.div(0.4)
  const cat = wide.div(max(float(0.21).mul(float(1).sub(high.mul(high).div(0.72))), 0.001))
  const goat = max(wide.div(0.62), high.div(0.2)).mul(0.6).add(vec2(wide.div(0.62), high.div(0.2)).length().mul(0.4))
  const star = far.div(float(0.3).add(cos(angle.mul(4)).mul(0.5).add(0.5).pow(3).mul(0.34)))
  const from = select(equal(hole, float(1)), cat, select(equal(hole, float(2)), goat, select(equal(hole, float(3)), star, round)))
  const veiled = is(hole, 4)
  result = mix(result, vec3(0.006, 0.005, 0.007), fall(0.94, 1.14, from).mul(float(1).sub(veiled)))
  result = mix(result, mix(color, vec3(0.62, 0.66, 0.68), 0.72).mul(gather.mul(0.5).add(0.5)), veiled.mul(fall(0.5, 1, far).mul(0.35).add(0.6)))
  // The light is on the same side of both eyes. A small one answers it from below.
  const spark = (x: number, y: number, r: number) => fall(r * 0.55, r, vec2(at.x.mul(side).sub(x), at.y.sub(y)).length())
  result = mix(result, vec3(0.92, 0.95, 1), spark(-0.26, 0.36, 0.23).mul(mix(float(0.92), float(0.35), veiled)))
  result = mix(result, vec3(0.8, 0.86, 0.92), spark(0.3, -0.42, 0.13).mul(0.3))
  return { color: result, inside: fall(0.94, 1.04, far), glow: gleam.mul(fall(0.3, 1, far)) }
}

/** Bends a normal as a picture says that is not laid out like the others: `place` is where it is read, and red and green of `bent` point along its two directions. */
function bend(normal: Node<'vec3'>, place: Node<'vec2'>, bent: Node<'vec2'>): Node<'vec3'> {
  const [across, down] = [dFdx(positionView), dFdy(positionView)]
  const [a, b] = [dFdx(place), dFdy(place)]
  const [q, p] = [cross(down, normalView), cross(normalView, across)]
  const [t, s] = [q.mul(a.x).add(p.mul(b.x)).toVar(), q.mul(a.y).add(p.mul(b.y)).toVar()]
  const size = inverseSqrt(max(max(dot(t, t), dot(s, s)), 1e-20))
  return normal.add(t.mul(bent.x).add(s.mul(bent.y)).mul(size))
}

/** A number between 0 and 1 that belongs to one scale. */
const chanceOf = (column: Node<'float'>, row: Node<'float'>, salt: number) => sin(column.mul(12.9898).add(row.mul(78.233)).add(salt)).mul(43758.5453).fract()
/** So many scales go around the head in one row, and so high is a row in meters. */
const SCALE = { around: 78, high: 0.0052 }
/** The left hand of the woman in the file: its wrist, the way to the fingers, the way across to the thumb, and out of its back. The right one is its mirror. */
const HAND = { wrist: [0.46, 0.995, 0.025], along: [0.595, -0.757, 0.27], across: [-0.167, 0.212, 0.963], back: [0.786, 0.618, 0] } as const satisfies Record<string, Vec>
/** Where scales of each kind grow, from 0 to 1. `turn`: how far a place is from the middle of the face, in radians around the head. `left` is 1 on the left side. All of it in the measures of the woman in the file, as `rest` has them. */
function scaledAt(kind: Node<'float'>, turn: Node<'float'>, y: Node<'float'>, left: Node<'float'>, chance: Node<'float'>): Node<'float'> {
  const is = (n: number) => select(equal(kind, float(n)), float(1), float(0))
  const spot = (a: number, b: number, wide: number, high: number, slant = 0) => { const at = vec2(turn.sub(a), y.sub(b)); const q = vec2(at.x.div(wide), at.y.sub(at.x.mul(slant)).div(high)); return fall(0.45, 1.05, q.length()) }
  // Scales keep clear of the eyes, the lips and the ears.
  const clear = smoothstep(0.95, 1.1, vec2(turn.sub(0.44).div(0.33), y.sub(1.579).div(0.021)).length())
    .mul(smoothstep(0.95, 1.1, vec2(turn.div(0.36), y.sub(1.511).div(0.015)).length()))
    .mul(float(1).sub(smoothstep(1.36, 1.42, turn).mul(smoothstep(1.505, 1.515, y)).mul(fall(1.615, 1.63, y))))
  const temples = max(max(spot(1.08, 1.6, 0.42, 0.036), spot(0.92, 1.55, 0.42, 0.0125, 0.03)), spot(0.72, 1.634, 0.5, 0.017, 0.012))
  // Up the throat and over the edge of the jaw, higher toward the ears.
  const throat = fall(-0.004, 0.018, y.sub(turn.mul(0.021).add(1.48))).mul(fall(1.5, 2.3, turn)).mul(smoothstep(1.335, 1.37, y))
  const dust = max(max(spot(0.62, 1.55, 0.62, 0.024, 0.02), spot(0.85, 1.625, 0.55, 0.034)), max(spot(0, 1.56, 0.3, 0.02), spot(1.1, 1.43, 0.9, 0.05))).mul(step(chance, 0.34))
  const half = left.mul(smoothstep(0.02, 0.26, turn.add(sin(y.mul(95)).mul(0.07)))).mul(fall(1.5, 2.3, turn)).mul(smoothstep(1.34, 1.375, y))
  return temples.mul(is(1)).add(throat.mul(is(2))).add(dust.mul(is(3))).add(half.mul(is(4))).mul(clear)
}
/** Scales on the skin. They lie like tiles of a roof, each whole or not there at all, so that they end one by one and not at a line. `bent` is for `bend`, `place` is where it is read. */
function scalesOf(rest: Node<'vec3'>): { there: Node<'float'>; color: Node<'vec3'>; place: Node<'vec2'>; bent: Node<'vec2'>; gloss: Node<'float'> } {
  const kind = PAINT.scaled.x
  // The neck stands further back than the head.
  const turn = atan(rest.x, rest.z.sub(mix(float(-0.052), float(HEAD.middle), smoothstep(1.41, 1.5, rest.y))))
  const { y } = rest
  // Hands have a measure of their own: along them and across.
  const held = vec3(abs(rest.x), y, rest.z).sub(fixed(HAND.wrist)).toVar()
  const hand = step(0.36, abs(rest.x)).mul(PAINT.scaled.z).toVar()
  const back = smoothstep(-0.004, 0.004, dot(held, fixed(HAND.back)))
  const any = max(step(0.5, kind).mul(step(abs(rest.x), 0.3)), hand.mul(max(back, fall(0, 0.02, dot(held, fixed(HAND.along))))))
  const u = mix(turn.div(Math.PI * 2).add(0.5).mul(SCALE.around), dot(held, fixed(HAND.across)).div(0.0062).add(20), hand)
  const v = mix(float(HEAD.top).sub(y), dot(held, fixed(HAND.along)).add(0.2), hand).div(SCALE.high).toVar()
  // From afar single scales would only flicker. What is left is their color.
  const near = fall(0.3, 0.85, fwidth(v)).toVar()
  // Most people have none, and then none of this is worked out. `drawn`: whether there is a scale, how bright it is, and how it bends.
  const drawn = Fn(() => {
    const result = vec4(0).toVar()
    If(kind.add(PAINT.scaled.z).greaterThan(0.5), () => {
      const row = v.floor().toVar()
      const down = v.fract().toVar()
      /** One scale of a row: how far its tip reaches there, and whether it is there at all. */
      const scale = (which: Node<'float'>, from: Node<'float'>) => {
        const shifted = u.add(which.mod(2).mul(0.5)).toVar()
        const column = shifted.floor().mod(SCALE.around).toVar()
        const across = shifted.fract().sub(0.5).mul(2).toVar()
        const reach = float(1).sub(across.mul(across)).max(0).sqrt().toVar()
        const middle = column.add(0.5).sub(which.mod(2).mul(0.5)).div(SCALE.around).sub(0.5).mul(Math.PI * 2)
        const at = float(HEAD.top).sub(which.add(0.4).mul(SCALE.high))
        const [one, two] = [chanceOf(column, which, 0.3).toVar(), chanceOf(column, which, 4.1).toVar()]
        const face = scaledAt(kind, abs(middle), at, step(0, middle), two.add(column.add(which.div(2).floor()).mod(2)))
        const grows = step(one.mul(0.82).add(0.14), mix(face, smoothstep(0.1, 0.17, which.mul(SCALE.high)), hand)).toVar()
        // From the root, at -0.6, to the tip, at 1.
        const inside = fall(-0.04, 0.04, from.sub(reach)).mul(smoothstep(-0.04, 0.04, from.add(reach.mul(0.62)))).mul(grows)
        return { inside, across, from, reach, two, grows }
      }
      const upper = scale(row, down)
      const under = scale(row.add(1), down.sub(1))
      const top = upper.inside.toVar()
      const pick = (key: 'across' | 'from' | 'reach' | 'two') => mix(under[key], upper[key], top)
      const [across, from, reach, chance] = [pick('across').toVar(), pick('from').toVar(), pick('reach').toVar(), pick('two').toVar()]
      const there = max(top, under.inside).mul(any).toVar()
      const rim = fall(0, 0.28, reach.sub(from))
      const shadow = fall(0, 0.35, down.sub(upper.reach)).mul(float(1).sub(top)).mul(upper.grows).mul(0.6)
      const tone = chance.sub(0.5).mul(0.42).add(1).add(float(1).sub(abs(across)).mul(0.22)).add(rim.mul(0.35)).sub(shadow).sub(fall(-0.1, 0.5, from).mul(0.2))
      result.assign(vec4(there, tone, across.mul(1.1), float(-0.35).sub(rim.mul(1.3))))
    })
    return result
  })().toVar()
  return { there: drawn.x, color: mix(PAINT.scales, PAINT.scales.mul(drawn.y), near), place: vec2(u, v), bent: drawn.zw.mul(near), gloss: float(0.4) }
}

const mixed = (at: Node<'vec3'>) => vec3(dot(at, vec3(127.1, 311.7, 74.7)), dot(at, vec3(269.5, 183.3, 246.1)), dot(at, vec3(113.5, 271.9, 124.6))).sin().mul(43758.5453).fract()
/** How far a place is from the seam between two clods, in sizes of a clod, and a number that belongs to the clod. */
const clodAt = Fn(([at]: [Node<'vec3'>]) => {
  const [cell, inside] = [at.floor().toVar(), at.fract().toVar()]
  const [first, second, which] = [float(9).toVar(), float(9).toVar(), float(0).toVar()]
  const near = [-1, 0, 1]
  for (const a of near) for (const b of near) for (const c of near) {
    const own = mixed(cell.add(vec3(a, b, c))).toVar()
    const far = vec3(a, b, c).add(own.mul(0.9)).sub(inside).length().toVar()
    If(far.lessThan(first), () => { second.assign(first); first.assign(far); which.assign(own.x) }).ElseIf(far.lessThan(second), () => { second.assign(far) })
  }
  return vec2(second.sub(first), which)
})
/** Skin that has dried and cracked like burnt ground. `open`: how deep a place lies in a crack, from 0 to 1. `core`: the middle of it, where it glows. `tone`: how light the clod is. `depth`: the same as `open`, without the finest ones. */
function cracksOf(rest: Node<'vec3'>): { there: Node<'float'>; open: Node<'float'>; core: Node<'float'>; tone: Node<'float'>; depth: Node<'float'> } {
  const there = step(0.5, cracked).toVar()
  const wide = fwidth(rest).length().toVar()
  // Lips and lids are too soft for deep ones.
  const soft = max(fall(0.7, 1.3, vec2(abs(rest.x).div(0.03), rest.y.sub(1.511).div(0.011)).length()), fall(0.8, 1.3, vec2(abs(rest.x).sub(0.0395).div(0.03), rest.y.sub(1.579).div(0.017)).length())).mul(step(0.02, rest.z))
  const drawn = Fn(() => {
    const result = vec4(0, 0, 1, 0).toVar()
    If(there.greaterThan(0.5), () => {
      const deep = step(1.5, cracked)
      // Seams that are not straight: the place itself is pushed about a little.
      const bent = rest.add(vec3(sin(rest.y.mul(190).add(rest.z.mul(90))), sin(rest.z.mul(170).add(rest.x.mul(110))), sin(rest.x.mul(180).add(rest.y.mul(80)))).mul(0.0016)).add(vec3(sin(rest.z.mul(610)), sin(rest.x.mul(570)), sin(rest.y.mul(640))).mul(0.0005)).toVar()
      const large = clodAt(bent.mul(mix(float(74), float(58), deep))).toVar()
      const small = clodAt(bent.mul(170).add(7.3)).toVar()
      // Some seams gape and others are hardly there.
      const gapes = sin(rest.x.mul(43).add(rest.y.mul(17)).add(1.7)).mul(sin(rest.y.mul(39).sub(rest.z.mul(21)))).add(sin(rest.z.mul(47).add(rest.y.mul(29)).add(rest.x.mul(61)))).mul(0.36).add(0.48).clamp(0, 1).toVar()
      const reach = mix(float(0.05), float(0.1), deep).mul(gapes.mul(0.85).add(0.15)).mul(float(1).sub(soft.mul(0.75))).toVar()
      const blur = wide.mul(50).toVar()
      const main = fall(reach.mul(0.2), reach.add(0.015).add(blur), large.x).mul(smoothstep(0, 0.35, gapes).mul(0.65).add(0.35)).mul(mix(float(0.75), float(1), deep))
      const hair = fall(0, blur.mul(3).add(0.07), small.x).mul(0.3).mul(float(1).sub(soft)).mul(smoothstep(0.3, 0.8, gapes))
      // From afar a seam is thinner than a point of the screen, and only part of its dark is left.
      const near = fall(0.0012, 0.006, wide).mul(0.8).add(0.2)
      const core = fall(0, reach.mul(0.45).add(blur.mul(0.4)).add(0.004), large.x).mul(smoothstep(0.5, 0.95, gapes)).mul(near)
      // Ash lies thicker in some places than in others.
      const dust = sin(rest.x.mul(83).add(sin(rest.y.mul(61)).mul(1.9))).mul(sin(rest.y.mul(71).add(sin(rest.z.mul(67)).mul(2.1)))).mul(0.11)
      result.assign(vec4(max(main, hair).mul(near), core, large.y.sub(0.5).mul(0.16).add(small.y.sub(0.5).mul(0.1)).add(dust).add(1), main.mul(near)))
    })
    return result
  })().toVar()
  return { there, open: drawn.x, core: drawn.y, tone: drawn.z, depth: drawn.w }
}
/** Bends a normal as if the skin were lower there, by so many meters. */
function sunk(normal: Node<'vec3'>, depth: Node<'float'>): Node<'vec3'> {
  const [across, down] = [dFdx(positionView), dFdy(positionView)]
  const [a, b] = [cross(down, normalView).toVar(), cross(normalView, across).toVar()]
  const size = dot(across, a).toVar()
  const slope = a.mul(dFdx(depth)).add(b.mul(dFdy(depth))).mul(size.sign())
  return normal.add(slope.div(max(abs(size), 1e-12)))
}

/** Skin, eyes, brows and what is worn below everything. Woman and man are mixed point by point. */
type SkinPictures = Record<keyof Pick<BodyInfo['pictures'], 'womanColor' | 'manColor' | 'womanNormal' | 'manNormal' | 'cloth' | 'face'>, Texture> & Partial<Record<'wrinkles' | 'marks', Texture>>
/** What only some people have on their skin. Each costs the graphics chip a lot before it can draw anything, and on a phone too much, so nobody else has it in their material. */
export interface Rare { cracks: boolean; scales: boolean }
function skinOf(pictures: SkinPictures, usual: BodyInfo['usual'], rare: Rare): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ metalness: 0 })
  const man = attribute<'float'>('man', 'float')
  const both = (a: Node<'vec3'>, b: Node<'vec3'>) => mix(a, b, man)
  const color = both(texture(pictures.womanColor).rgb, texture(pictures.manColor).rgb).toVar()
  const [cloth, face] = [texture(pictures.cloth).rgb, texture(pictures.face).rgb]
  const mean = (part: keyof BodyInfo['usual']['woman']) => both(fixed(usual.woman[part]), fixed(usual.man[part]))
  // How much lighter, darker or redder than usual a place is stays; what is usual changes.
  const own = color.div(mean('skin'))
  const rest = attribute<'vec3'>('rest', 'vec3')
  // The pictures have red lips, red cheeks and dark lids. Without them everything is nearer to the usual skin, and a little red is left.
  const bare = PAINT.gaze.z.mul(smoothstep(HEAD.bottom, HEAD.bottom + 0.05, rest.y))
  const plainer = mix(own, vec3(dot(own, vec3(0.2, 0.6, 0.2))).pow(0.6).mul(vec3(1.02, 0.96, 0.95)), bare.mul(0.78))
  let result: Node<'vec3'> = mix(plainer, vec3(dot(plainer, vec3(0.3, 0.5, 0.2))), 0.12).mul(PAINT.skin)
  // Around the head, for what is drawn on it. The picture of the woman and that of the man share it, because their points are the same.
  const wrapped = vec2(atan(rest.x, rest.z.sub(HEAD.middle)).div(Math.PI * 2).add(0.5), float(HEAD.top).sub(rest.y).div(HEAD.top - HEAD.bottom))
  const upon = smoothstep(HEAD.bottom, HEAD.bottom + 0.03, rest.y)
  const [age, freckled, shaved] = [PAINT.signs.x, PAINT.signs.y, PAINT.signs.z]
  // Creases that a face makes for a moment are the same that the years make for good.
  const aside = abs(rest.x)
  const spot = (x: number, y: number, wide: number, high: number) => { const at = vec2(aside.sub(x).div(wide), rest.y.sub(y).div(high)); return dot(at, at).negate().exp() }
  const { creases } = MIMIC
  const folded = creases.x.mul(spot(0.009, 1.606, 0.012, 0.018)).add(creases.y.mul(smoothstep(1.622, 1.63, rest.y))).add(creases.z.mul(spot(0.069, 1.576, 0.012, 0.022))).add(creases.w.mul(spot(0.03, 1.526, 0.016, 0.026)))
  const lined = max(age, folded).min(1).toVar()
  // Where an ear was, there is skin like everywhere around it, and no fold of the picture.
  const patch = smoothstep(0.063, 0.069, aside).mul(smoothstep(1.505, 1.52, rest.y)).mul(fall(1.608, 1.622, rest.y)).mul(smoothstep(-0.066, -0.054, rest.z)).mul(fall(0.002, 0.014, rest.z)).mul(earless).toVar()
  result = mix(result, PAINT.skin.mul(vec3(1.05, 1.17, 1.32)), patch)
  const wrinkled = pictures.wrinkles && texture(pictures.wrinkles, wrapped).rgb.toVar()
  if (pictures.marks && wrinkled) {
    const marks = texture(pictures.marks, wrapped).rgb.mul(upon).toVar()
    // The blush of the young goes, and the skin gets a little grey and uneven.
    result = mix(result, vec3(dot(result, vec3(0.36, 0.5, 0.14))).mul(vec3(1.06, 0.98, 0.9)), age.mul(0.24))
    result = result.mul(mix(vec3(1), vec3(0.66, 0.5, 0.43), marks.g.mul(age).mul(0.75)))
    result = result.mul(mix(vec3(1), vec3(0.6, 0.42, 0.36), wrinkled.b.mul(upon).mul(lined).mul(0.62)))
    result = result.mul(mix(vec3(1), vec3(0.6, 0.38, 0.25), marks.r.mul(freckled).mul(0.85)))
    // Ears stand out of the shaved side, and nothing grows on them.
    const skull = fall(0.0795, 0.0835, abs(rest.x)).max(step(1.6, rest.y)).max(patch)
    // Without an ear the shaved hair of the skull above goes on there.
    const higher = texture(pictures.marks, wrapped.sub(vec2(0, 0.055 / (HEAD.top - HEAD.bottom)))).b.mul(smoothstep(1.535, 1.56, rest.y.add(aside.sub(0.075))))
    const stubble = mix(marks.b, higher.max(marks.b), patch)
    result = mix(result, mix(PAINT.brow.mul(0.8), result, 0.18), stubble.mul(shaved).mul(skull).mul(0.95))
  }
  // Burnt skin has no blood in it: what is left are light and dark, and the eyes lie deep.
  const cracks = rare.cracks ? cracksOf(rest) : null
  if (cracks) {
    const ashen = PAINT.skin.mul(vec3(dot(own, vec3(0.3, 0.5, 0.2))).pow(1.25)).mul(cracks.tone).mul(float(1).sub(spot(0.037, 1.579, 0.027, 0.017).mul(step(0.02, rest.z)).mul(0.5)))
    result = mix(result, mix(ashen, ashen.mul(0.12), cracks.open), cracks.there)
  }
  const scales = rare.scales ? scalesOf(rest) : null
  if (scales) result = mix(result, mix(scales.color, scales.color.mul(own.clamp(0.5, 1.4)), 0.5), scales.there)
  result = mix(result, min(color.div(mean('brow')), vec3(1.5)).mul(PAINT.brow), mix(face.r, face.g, man))
  // The white of the eye comes from the picture, without the iris that is painted there.
  const left = step(0, rest.x)
  const side = left.mul(2).sub(1)
  // An infernal eye has nothing white, and an iris that nearly fills it, as with a cat.
  const infernal = select(equal(PAINT.gaze.x, float(5)), float(1), float(0))
  const white = mix(mix(color, vec3(0.62, 0.58, 0.55).mul(fall(1.584, 1.594, rest.y).mul(0.5).add(0.5)), face.b), vec3(0.012, 0.004, 0.006), cracks ? max(infernal, cracks.there.mul(0.82)) : infernal)
  // A lid that is pulled up takes the skin of the eye along. The iris stays round, and a little smaller.
  const wide = MIMIC.look.y
  const onEye = vec2(abs(rest.x).sub(EYE.x).sub(MIMIC.look.z.mul(side).mul(0.0094)), rest.y.sub(EYE.y).mul(max(rest.y.sub(EYE.y).sign(), 0).mul(wide).mul(0.22).add(1)).sub(MIMIC.look.w.mul(0.0094)))
  const gaze = gazeOf(onEye.div(0.0094).mul(wide.mul(0.1).add(1)).mul(mix(float(1), float(0.8), infernal)).toVar(), side, mix(PAINT.otherEye, PAINT.eyes, left))
  result = mix(result, mix(white, gaze.color, gaze.inside.mul(smoothstep(0.2, 0.6, cloth.b))), cloth.b)
  const covered = mix(cloth.r, cloth.g, man)
  result = mix(result, min(color.div(0.276), vec3(1.4)).mul(0.32), covered)

  // Lids are drawn, not modelled: an ellipse on each eye, in the coordinates of the body in the file, so they stay where the eyes are whatever the sliders do.
  const from = vec2(abs(rest.x), rest.y).sub(vec2(0.0395, 1.579))
  const q = vec2(from.x, from.y.sub(from.x.mul(0.14))).div(vec2(0.0232, 0.0128)).toVar()
  const [far, across] = [dot(q, q), q.x.mul(q.x)]
  // An expression holds the lids somewhere, and a blink shuts them from there.
  const held = mix(MIMIC.lids.yw, MIMIC.lids.xz, left).toVar()
  const shut = mix(held.x, float(1), blink).toVar()
  const round = max(float(1).sub(across), 0).sqrt().mul(0.97).toVar()
  const edge = mix(round, across.mul(0.42).sub(0.62), shut).add(MIMIC.look.x.mul(q.x).mul(float(1).sub(blink)))
  const brim = mix(round.negate(), across.mul(-0.3).add(0.12), held.y)
  const eye = float(1).sub(smoothstep(0.84, 1, far)).mul(step(0.03, rest.z)).toVar()
  const raised = smoothstep(-0.05, 0.05, brim.sub(q.y)).mul(eye).mul(step(0.02, held.y)).toVar()
  const upper = smoothstep(-0.05, 0.05, q.y.sub(edge)).mul(eye).mul(step(0.02, shut)).toVar()
  const lid = max(upper, raised).toVar()
  const lidded = PAINT.skin.mul(vec3(0.93, 0.8, 0.78)).mul(q.y.mul(0.06).add(0.95))
  // For a blink the color need not fit. A lid that stays down has to be as grey as the skin around it.
  result = mix(result, mix(lidded, vec3(dot(lidded, vec3(0.36, 0.5, 0.14))).mul(vec3(1.06, 0.98, 0.9)), age.mul(0.6).mul(step(0.02, max(held.x, held.y)))), lid)
  result = mix(result, vec3(0.09, 0.035, 0.025), fall(0.03, 0.09, abs(q.y.sub(brim))).mul(raised.max(step(0.02, held.y).mul(eye))).mul(fall(0.86, 1, abs(q.x))).mul(0.6))
  const thick = float(0.15).mul(float(1).sub(across.mul(0.5)))
  const lash = float(1).sub(smoothstep(thick.mul(0.6), thick, abs(q.y.sub(edge)))).mul(float(1).sub(smoothstep(0.86, 1, abs(q.x)))).mul(smoothstep(0.02, 0.3, shut))
  result = mix(result, vec3(0.03, 0.012, 0.01), lash.mul(eye).mul(step(0.02, shut))).toVar()

  // The mouth has no cut and nothing behind it. What one would see there is drawn between the lips.
  const { mouth } = MIMIC
  const along = rest.x.div(max(mouth.z, 0.001)).toVar()
  const bow = max(float(1).sub(along.mul(along)), 0).toVar()
  const above = rest.y.sub(mix(float(SEAM.woman.y), float(SEAM.man.y), man)).sub(mix(float(SEAM.woman.up), float(SEAM.man.up), man).mul(rest.x).mul(rest.x)).toVar()
  // A round mouth has no corners, so those of the picture have to go.
  // Whoever speaks goes from one kind of teeth to the other without a jump.
  const [row, clenched] = [mouth.w.min(1), mouth.w.sub(1).max(0)]
  const corners = smoothstep(mouth.z.mul(0.94), mouth.z.mul(1.1), aside).mul(fall(0.04, 0.046, aside)).mul(fall(0.0045, 0.008, abs(above))).mul(step(0.0001, mouth.y)).mul(float(1).sub(row)).mul(step(0.03, rest.z))
  result = mix(result, PAINT.skin.mul(vec3(1.02, 0.94, 0.9)), corners).toVar()
  // 0 at the lower lip, 1 at the upper one. Around teeth it bends as the lips do, a round mouth less.
  const sag = mix(float(SEAM.woman.up), float(SEAM.man.up), man).mul(rest.x).mul(rest.x).mul(float(1).sub(row)).mul(0.6)
  const between = above.add(sag).add(mouth.y.mul(bow)).div(max(mouth.x.add(mouth.y).mul(bow), 0.00001)).toVar()
  const parted = smoothstep(0, 0.1, between).mul(fall(0.9, 1, between)).mul(smoothstep(0, 0.12, bow)).mul(step(0.03, rest.z)).mul(step(0.0001, mouth.y)).toVar()
  const gaps = fall(0, 0.09, abs(rest.x.div(0.0052).fract().sub(0.5))).mul(0.22)
  // Teeth do not grow with the mouth: a wide open one is dark below them, and there the tongue lies. One that is nearly shut shows none.
  const tall = mouth.x.add(mouth.y)
  const gums = max(float(1).sub(float(0.0045).div(max(tall, 0.0001))), 0.22)
  const tongue = vec3(0.36, 0.085, 0.08).mul(fall(0.05, 0.5, between).mul(0.5).add(0.3)).mul(smoothstep(0.3, 0.75, bow))
  const deep = mix(vec3(0.045, 0.008, 0.008), tongue, fall(0.3, 0.42, between.add(rest.x.mul(rest.x).mul(900))).mul(smoothstep(0.006, 0.0085, tall)).mul(row))
  const bite = mix(smoothstep(mix(float(0.7), gums, row), mix(float(0.76), gums.add(0.1), row), between), float(1).sub(fall(0.03, 0.07, abs(between.sub(0.42))).mul(0.8)), clenched)
  const ivory = vec3(0.78, 0.72, 0.62).mul(float(1).sub(gaps)).mul(smoothstep(0, 0.55, bow)).mul(fall(0.7, 1.05, between).mul(0.45).add(0.55))
  result = mix(result, mix(deep, ivory, bite.mul(smoothstep(0.0012, 0.0028, tall))), parted).toVar()

  material.colorNode = result
  const bareSkin = float(1).sub(covered).mul(float(1).sub(cloth.b)).mul(float(1).sub(lid)).mul(float(1).sub(parted)).toVar()
  const scaly = scales ? scales.there.mul(float(1).sub(covered)).mul(float(1).sub(cloth.b)).mul(float(1).sub(lid)).toVar() : null
  if (scaly) material.metalnessNode = scaly.mul(PAINT.scaled.y).mul(0.65)
  const rough = cracks ? mix(float(0.6), float(0.92), cracks.there) : float(0.6)
  material.roughnessNode = mix(mix(mix(scales && scaly ? mix(rough, scales.gloss, scaly) : rough, float(0.9), covered), float(0.1), cloth.b.mul(float(1).sub(lid))), float(0.35), parted)
  const smooth = mix(normalMap(both(texture(pictures.womanNormal).rgb, texture(pictures.manNormal).rgb)), normalView, max(max(max(lid, parted), corners), patch))
  const creased = (wrinkled ? bend(smooth, wrapped, wrinkled.rg.sub(0.5).mul(2.6).mul(lined).mul(upon).mul(float(1).sub(cloth.b))) : smooth).normalize()
  const tiled = scales && scaly ? bend(creased, scales.place, scales.bent.mul(scaly)) : creased
  material.normalNode = cracks ? sunk(tiled, cracks.depth.mul(bareSkin).mul(cracks.there).mul(0.0005)).normalize() : tiled.normalize()
  const light = figureGlow(result).add(gaze.color.mul(gaze.glow).mul(gaze.inside).mul(cloth.b).mul(float(1).sub(lid)).mul(1.6))
  material.emissiveNode = cracks ? light.add(PAINT.embers.mul(cracks.core).mul(bareSkin).mul(cracks.there).mul(0.7)) : light
  material.userData['shared'] = true
  return dissolving(material)
}
/** Clothes and hair. The third color of the mask says where there is anything at all. */
function clothOf(kind: WornInfo['kind'], pictures: { color: Texture; normal: Texture; mask: Texture; metal?: Texture }, usual: Vec[]): MeshStandardNodeMaterial {
  const material = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.52, metalness: 0 })
  const [color, mask] = [texture(pictures.color).rgb, texture(pictures.mask).rgb]
  const light = bright(color)
  let result: Node<'vec3'>
  if (kind === 'hair') {
    const share = light.div(third(usual[0]!))
    result = mix(PAINT.hair, vec3(bright(PAINT.hair)), smoothstep(1.2, 2, share).mul(0.1)).mul(share.max(0.001).pow(1.25))
  } else {
    const part = (n: number, power: number, most: number) => min(light.div(third(usual[n]!)).max(0.001).pow(power), most)
    result = mix(mix(color, PAINT.main.mul(part(0, 0.75, 2.6)), mask.r), PAINT.second.mul(part(1, 0.8, 2.4)), mask.g.mul(float(1).sub(mask.r)))
    if (pictures.metal) {
      const how = texture(pictures.metal)
      material.roughnessNode = how.g
      material.metalnessNode = how.b
    }
  }
  result = result.toVar()
  material.colorNode = result
  material.normalNode = normalMap(texture(pictures.normal).rgb)
  material.emissiveNode = figureGlow(result)
  dissolving(material)
  const there = mask.b.greaterThan(0.5)
  material.maskNode = (material.maskNode as Node<'bool'>).and(there)
  material.maskShadowNode = there
  material.userData['shared'] = true
  return material
}

// ---- files ----

/** Corners that a list of triangles uses, and everything about them that is the same for everybody. */
interface Cut { points: Uint16Array; index: Uint16Array; uv: Uint16Array; bones: Uint16Array; weights: Uint8Array }
function cutOf(file: BodyFile, triangles: ArrayLike<number>): Cut {
  const { info } = file
  const [point, uv, bones, weights] = [file.raw(info.point), file.raw(info.uv), file.raw(info.bones), file.raw(info.weights)]
  const places = new Map<number, number>()
  const index = Uint16Array.from(triangles, (corner) => { let at = places.get(corner); if (at === undefined) places.set(corner, at = places.size); return at })
  const corners = [...places.keys()]
  return {
    index, points: Uint16Array.from(corners, (c) => point[c]!), uv: Uint16Array.from(corners.flatMap((c) => [uv[c * 2]!, uv[c * 2 + 1]!])),
    bones: Uint16Array.from(corners.flatMap((c) => [0, 1, 2, 3].map((k) => bones[point[c]! * 4 + k]!))), weights: Uint8Array.from(corners.flatMap((c) => [0, 1, 2, 3].map((k) => weights[point[c]! * 4 + k]!))),
  }
}
interface Worn { /** How much shaved hair shows beside this one, 0 to 1. */ shaved: number; follower: Follower; material: MeshStandardNodeMaterial; cuts: Partial<Record<Detail, Cut>> }
/** Everything that people have in common: the body, and the clothes and hair somebody wears. */
export class Wardrobe {
  readonly shaper: BodyShaper
  readonly bones: ReturnType<typeof bonesOf>
  readonly #skinWith: (rare: Rare) => MeshStandardNodeMaterial
  readonly #skins = new Map<string, MeshStandardNodeMaterial>()
  readonly #rest: Float32Array
  readonly #worn = new Map<string, Worn>()
  readonly #cuts = new Map<string, Cut>()
  readonly #clips: { name: string; sampled: Sampled; middle: Record<string, Vec> }[]
  private constructor(file: BodyFile<BodyInfo>, skinWith: (rare: Rare) => MeshStandardNodeMaterial) {
    this.shaper = new BodyShaper(file)
    this.bones = bonesOf(file.info.skeleton)
    this.#skinWith = skinWith
    this.#rest = file.numbers(file.info.woman)
    const { names, woman, man } = file.info.skeleton
    const middle = Object.fromEntries(names.map((name, i) => [name, woman[i]!.map((n, k) => (n + man[i]![k]!) / 2) as Vec]))
    this.#clips = Object.entries(file.info.clips).map(([name, clip]) => {
      const times = file.raw<Float32Array>(clip.times)
      const tracks = Object.entries(clip.turns).map(([bone, slice]) => ({ bone, turn: interpolant(new QuaternionKeyframeTrack(`${bone}.quaternion`, times, file.numbers(slice))) }))
      return { name, middle, sampled: { duration: clip.seconds, tracks, hips: clip.hips ? interpolant(new VectorKeyframeTrack('Hips.position', times, file.numbers(clip.hips))) : null } }
    })
  }
  static async open(file: BodyFile<BodyInfo>): Promise<Wardrobe> {
    const { pictures, usual } = file.info
    const names = Object.keys(pictures) as (keyof typeof pictures)[]
    const all = await Promise.all(names.map((name) => pictureOf(file, pictures[name]!, name.endsWith('Color'))))
    // These go all the way around the head.
    names.forEach((name, i) => { if (name === 'wrinkles' || name === 'marks') all[i]!.wrapS = RepeatWrapping })
    const skin = Object.fromEntries(names.map((name, i) => [name, all[i]!])) as SkinPictures
    return new Wardrobe(file, (rare) => skinOf(skin, usual, rare))
  }
  /** One material for everybody whose skin has the same rare things on it. */
  skin(rare: Rare): MeshStandardNodeMaterial {
    const key = `${rare.cracks} ${rare.scales}`
    const made = this.#skins.get(key) ?? this.#skinWith(rare)
    this.#skins.set(key, made)
    return made
  }
  has(name: string): boolean { return this.#worn.has(name) }
  async add(file: BodyFile<WornInfo>): Promise<void> {
    const { info } = file
    const { color, normal, mask, metal } = info.pictures
    const [a, b, c, d] = await Promise.all([pictureOf(file, color, true), pictureOf(file, normal, false), pictureOf(file, mask, false), metal ? pictureOf(file, metal, false) : undefined])
    this.#worn.set(info.name, { shaved: info.shaved ?? 0, follower: new Follower(file), material: clothOf(info.kind, { color: a, normal: b, mask: c, ...(d ? { metal: d } : {}) }, info.usual), cuts: {} })
  }
  worn(name: string): Worn | undefined { return this.#worn.get(name) }
  /** The part of the body that shows below clothes and hair. */
  bodyCut(clothes: string, hair: string, detail: Detail): Cut {
    const key = `${clothes}+${hair}`
    const { file } = this.shaper
    const made = this.#cuts.get(`${key} ${detail}`)
    if (made) return made
    const simple = detail === 'close' ? undefined : file.info.simple[key]?.[detail]
    const cut = cutOf(file, simple ? file.raw(simple) : this.shaper.showing([clothes, hair].flatMap((name) => this.#worn.get(name)?.follower.file ?? [])))
    this.#cuts.set(`${key} ${detail}`, cut)
    return cut
  }
  wornCut(worn: Worn, detail: Detail): Cut {
    const { file } = worn.follower
    return worn.cuts[detail] ??= cutOf(file, file.raw(detail === 'close' ? file.info.seen : file.info.simple[detail]))
  }
  get rest(): Float32Array { return this.#rest }
  /** What each muscle does that a mouth speaks with. */
  get speaking(): readonly Mimic[] { return this.#speaking ??= SPEAKING.map((name) => mimicOf({ moves: { [name]: 1 } }, this.#rest)) }
  #speaking: Mimic[] | null = null
  /** The clips for these bones. Turns are the same for everybody. The hips go up and down in the measure of the legs, and so far that the feet stay on the ground. */
  clipsFor(joints: Record<string, Vec>): Map<string, Sampled> {
    return new Map(this.#clips.map(({ name, sampled, middle }) => {
      const { hips, tracks, duration } = sampled
      if (!hips) return [name, sampled]
      const moments = [0, 0.2, 0.4, 0.6, 0.8].map((share) => {
        const turns: Turns = new Map(tracks.map(({ bone, turn }) => [bone, [...(turn.evaluate(share * duration) as unknown as ArrayLike<number> as number[])] as Turn]))
        const height = (hips.evaluate(share * duration) as unknown as number[])[1]!
        return [middle, joints].map((all) => {
          const at: Vec = [all['Hips']![0], all['Hips']![1] * height, all['Hips']![2]]
          const stand = placed({ names: this.shaper.file.info.skeleton.names, parents: this.bones.parents }, all, turns, at)
          const [left, right] = [stand.get('LeftFoot')!.at, stand.get('RightFoot')!.at]
          // How far the lower ankle is above where it is while standing.
          return { over: Math.min(left[1] - all['LeftFoot']![1], right[1] - all['RightFoot']![1]), x: all['Hips']![0] - (left[0] + right[0]) / 2, z: all['Hips']![2] - (left[2] + right[2]) / 2 }
        }) as [Step, Step]
      })
      const lift = moments.reduce((sum, [theirs, ours]) => sum + theirs.over - ours.over, 0) / moments.length
      const measured = { evaluate: (t: number) => { const [x, y, z] = hips.evaluate(t) as unknown as Vec; const h = joints['Hips']![1]; return [x * h, y * h + lift, z * h] } } as unknown as Interpolant
      const first = moments[0]![1]
      return [name, { ...sampled, hips: measured, ...(name === 'walk' || name === 'run' ? {} : { stand: new Vector3(first.x, 0, first.z) }) }]
    }))
  }
}
interface Step { over: number; x: number; z: number }
const interpolant = (track: unknown) => (track as { createInterpolant(): Interpolant }).createInterpolant()

// ---- one person ----

export interface PersonLook { shape: Shape; /** The id of one of `EXPRESSIONS`. Without it, and for any other: calm. */ expression?: string; clothes: string; hair: string; colors: PersonColors; /** Some of `IRISES` and `PUPILS`. */ iris?: string; pupil?: string; /** Whether the eyes give light. Without it the iris says so. */ glows?: boolean; /** One of `SCALES`, and whether they shine like metal. */ scales?: string; metal?: boolean; /** Scales on the hands. */ claws?: boolean; /** One of `CRACKS`. */ cracks?: string }
/** Something that grows on the skin and is no part of a file, such as a beard. `moved`: how far each point of the skin is from where it is on the woman. `place`: where it is. `rest`: where it is on the woman, always the same. */
export type Grown = (moved: Float32Array, joints: Record<string, Vec>, scale: number, place: Float32Array, rest: Float32Array) => { bone: string; thing: Object3D; held?: boolean; /** Goes along while the mouth speaks. `push`: how far each point of the skin is from where it was in `moved`. */ speaks?(push: Float32Array): void }
/** Claws are covered with scales, so they need them as well. */
export const rareOf = ({ cracks = 'none', scales = 'none', claws = false }: Pick<PersonLook, 'cracks' | 'scales' | 'claws'>): Rare => ({ cracks: CRACKS.indexOf(cracks as 'none') > 0, scales: claws || SCALES.indexOf(scales as 'none') > 0 })
/** `poses` says which pose is which piece of which clip. */
export function personFigure(wardrobe: Wardrobe, look: PersonLook, poses: Pick<ModelInfo, 'poses' | 'seconds' | 'carry'> & { bones: ModelInfo['bones'] }, held: Parameters<typeof modelFigure>[1] = {}, size = 1, dress: Pick<Dress, 'wears' | 'calm'> & { grown?: Grown[]; /** Movements from the workshop, and which pose is which of them. */ moves?: { all: Library; uses: Moves }; /** All movements there are right now, for a single one in between. */ repertoire?: () => Library; fists?: { right?: boolean; left?: boolean } } = {}): Figure {
  // A hand that holds nothing is a little bent, as hands are.
  const busy = { right: Boolean(held.right || held.both || dress.fists?.right), left: Boolean(held.left || held.both || dress.fists?.left) }
  const closed = { fistRight: busy.right ? 1 : SLACK, fistLeft: busy.left ? 1 : SLACK }
  const body = wardrobe.shaper.shape(look.shape, closed, look.expression)
  const paint = paintOf(look.colors, look, look.shape['bare'] ?? 0, new Vector3(body.aged, look.shape['freckles'] ?? 0, wardrobe.worn(look.hair)?.shaved ?? 0), body.drawn)
  paint.earless = 1 - (look.shape['humanEars'] ?? 1)

  const scene = new Group()
  const bones = wardrobe.bones.names.map((name) => Object.assign(new Bone(), { name }))
  const byName = new Map(bones.map((bone) => [bone.name, bone]))
  wardrobe.bones.parents.forEach((parent, i) => {
    const [bone, at, above] = [bones[i]!, body.joints[wardrobe.bones.names[i]!]!, parent === null ? [0, 0, 0] as Vec : body.joints[parent]!]
    bone.position.set(at[0] - above[0], at[1] - above[1], at[2] - above[2])
    ;(parent === null ? scene : byName.get(parent)!).add(bone)
  })
  const skeleton = new Skeleton(bones, wardrobe.bones.names.map((name) => new Matrix4().makeTranslation(...body.joints[name]!.map((n) => -n) as Vec)))

  const [clothes, hair] = [wardrobe.worn(look.clothes), wardrobe.worn(look.hair)]
  const parts: { mesh: SkinnedMesh; surface: Surface; cut: (detail: Detail) => Cut; skin?: true }[] = []
  const add = (name: string, surface: Surface, material: MeshStandardNodeMaterial, cut: (detail: Detail) => Cut, skin?: true) => {
    const mesh = new SkinnedMesh(new BufferGeometry(), material)
    mesh.name = name
    mesh.userData['paint'] = paint
    mesh.bind(skeleton, new Matrix4())
    mesh.frustumCulled = false
    scene.add(mesh)
    parts.push({ mesh, surface, cut, ...(skin ? { skin } : {}) })
  }
  add('body', body, wardrobe.skin(rareOf(look)), (detail) => wardrobe.bodyCut(clothes ? look.clothes : '', hair ? look.hair : '', detail), true)
  if (clothes) add('clothes', clothes.follower.on(body), clothes.material, (detail) => wardrobe.wornCut(clothes, detail))
  if (hair) add('hair', hair.follower.on(body), hair.material, (detail) => wardrobe.wornCut(hair, detail))

  const grown = (dress.grown ?? []).map((it) => it(body.mimed, body.joints, body.scale, body.place, wardrobe.rest))
  const geometries = new Map<Detail, BufferGeometry[]>()
  let now: Detail | null = null
  const show = (detail: Detail) => {
    if (detail === now) return
    now = detail
    if (!geometries.has(detail)) {
      const made = parts.map(({ surface, cut, skin }) => geometryOf(surface, cut(detail), skin ? { man: body.mixed, rest: wardrobe.rest } : undefined))
      made[0]!.addEventListener('dispose', clearAll)
      geometries.set(detail, made)
    }
    geometries.get(detail)!.forEach((geometry, i) => {
      const { mesh } = parts[i]!
      geometry.boundingSphere = mesh.geometry.boundingSphere
      mesh.geometry = geometry
    })
  }
  /** Whoever clears the figure away sees only the triangles that are shown. The others go along with them. */
  const clearAll = () => {
    const all = [...geometries.values()].flat()
    geometries.clear()
    for (const geometry of all) geometry.dispose()
  }
  show('middle')

  const height = body.scale
  const { at, up, edge } = body.grip
  const grip = (side: 1 | -1) => {
    const mirror = ([x, y, z]: Vec) => new Vector3(x * side, y, z)
    const wrist = body.joints[side === 1 ? 'RightHand' : 'LeftHand']!
    return upright(mirror(up), mirror(edge)).setPosition(mirror(at).sub(new Vector3(...wrist)))
  }
  const clips = wardrobe.clipsFor(body.joints)
  const hang = (turns: Turns) => { if (!busy.right && !busy.left) slacken(turns, body.joints, wardrobe.bones, 0.6) }
  const mover: Mover = {
    bones: { names: wardrobe.shaper.file.info.skeleton.names, parents: wardrobe.bones.parents.slice(0, wardrobe.shaper.file.info.skeleton.names.length) }, joints: body.joints,
    recorded(name, t) {
      const clip = clips.get(name)
      if (!clip) return null
      const at = t < clip.duration ? t : LASTING.has(name as PoseName) ? t % clip.duration : clip.duration
      const turns: Turns = new Map(clip.tracks.map(({ bone, turn }) => [bone, [...(turn.evaluate(at) as unknown as number[])] as Turn]))
      if (name === 'idle') hang(turns)
      const [x, y, z] = body.joints['Hips']!
      return { turns, hips: [clip.stand?.x ?? x, clip.hips ? (clip.hips.evaluate(at) as unknown as number[])[1]! : y, clip.stand?.z ?? z] }
    },
  }
  const info: ModelInfo = { height: height * body.tall, ...withMoves(poses, clips, mover, dress.moves, height * size) }
  scene.updateMatrixWorld(true)
  const model: Model = { scene, lift: 0, scale: height, info, clips, grips: { right: grip(1), left: grip(-1) }, files: new Map(), tinted: new Map() }
  const loose = LOOSE.map(({ name }) => byName.get(name)!)
  let [alive, lately] = [0, 0]
  const posable = [...byName].filter(([name]) => !name.startsWith('Skirt') && !name.startsWith('Hair'))
  const figure = modelFigure(model, held, size, {
    ...(dress.calm === undefined ? {} : { calm: dress.calm }), ...(dress.repertoire ? { learn: learnerOf(dress.repertoire, mover) } : {}), wears: [...dress.wears ?? [], ...grown], single: true, mover,
    settle(pose, seconds, sits, clip) {
      const turns: Turns = new Map(posable.map(([name, bone]) => [name, bone.quaternion.toArray() as Turn]))
      stoop(turns, body.aged)
      if (pose === 'idle' && !sits && !clip?.whole) hang(turns)
      settle(turns, body, wardrobe.bones, { coat: clothes !== undefined })
      for (const side of ['LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', ...(body.aged > 0 ? ['Spine01', 'Spine', 'neck', 'Head'] : [])]) byName.get(side)!.quaternion.fromArray(turns.get(side) ?? [0, 0, 0, 1])
      for (const bone of loose) bone.quaternion.fromArray(turns.get(bone.name) ?? [0, 0, 0, 1])
      paint.blink = lidsAt(seconds)
      // Wings, a tail and animal ears that nobody tells anything go on by themselves, also when the pose changes.
      const gone = seconds - lately
      ;[alive, lately] = [alive + (gone >= 0 && gone < 0.25 ? gone : 1 / 60), seconds]
      const told = new Set(clip?.tracks.map((it) => it.bone))
      for (const [first, alone] of [['Tail0', tailAlone], ['WingLeft', wingsAlone], ['EarLeft', earsAlone]] as const) if (scene.getObjectByName(first) && !told.has(first)) for (const [name, turn] of alone(alive)) scene.getObjectByName(name)?.quaternion.fromArray(turn)
    },
  })
  const still = { open: body.drawn.open, teeth: body.drawn.teeth }
  /** How far the skin is from where it is while they are silent. */
  let push: Float32Array | null = null
  /** These have a mouth that is not silent. */
  const spoken = new Set<Detail>()
  const speak: Figure['speak'] = (mouth, much) => {
    const { moves, open, teeth } = speakingFace(mouth, expressionOf(look.expression), still.open, still.teeth, much)
    paint.mouth.set(open[0] / 1000, open[1] / 1000, open[2] / 1000, teeth)
    push ??= new Float32Array(wardrobe.rest.length)
    for (const { points } of wardrobe.speaking) for (const p of points) push[p * 3] = push[p * 3 + 1] = push[p * 3 + 2] = 0
    wardrobe.speaking.forEach(({ points, by }, n) => {
      const share = moves[SPEAKING[n]!] * body.face
      if (share !== 0) for (let j = 0; j < points.length; j++) for (let k = 0; k < 3; k++) push![points[j]! * 3 + k]! += by[j * 3 + k]! * share
    })
    for (const it of grown) it.speaks?.(push)
    // Whoever comes closer while they speak has more triangles, and the others must not keep an open mouth.
    for (const detail of new Set([...spoken, now!])) {
      const geometry = geometries.get(detail)?.[0]
      if (!geometry) continue
      const position = geometry.getAttribute('position') as BufferAttribute
      for (const [corner, point] of facesOf(detail)) for (let k = 0; k < 3; k++) position.array[corner * 3 + k] = body.place[point * 3 + k]! + push[point * 3 + k]!
      position.needsUpdate = true
    }
    if (much > 0) spoken.add(now!); else spoken.clear()
  }
  const faces = new Map<Detail, [corner: number, point: number][]>()
  /** Which corners of the skin speak. */
  const facesOf = (detail: Detail) => {
    if (!faces.has(detail)) {
      const all = new Set(wardrobe.speaking.flatMap(({ points }) => [...points]))
      faces.set(detail, [...parts[0]!.cut(detail).points].flatMap((point, corner): [number, number][] => (all.has(point) ? [[corner, point]] : [])))
    }
    return faces.get(detail)!
  }
  return { ...figure, speak, seen: (pixels) => show(pixels > (now === 'close' ? CLOSE * 0.9 : CLOSE) ? 'close' : pixels > (now === 'far' ? MIDDLE * 1.1 : MIDDLE) ? 'middle' : 'far') }
}
/** Between its marks "stays" and "rises" somebody can stay in a movement. */
function staysOf(all: Library, movement: string): Pick<Learned, 'stays'> {
  const [from, to] = [markAt(all, movement, 'stays'), markAt(all, movement, 'rises')]
  return from === undefined ? {} : { stays: [from, Math.max(from, to ?? from)] }
}
/** Bakes single movements when they are needed, each once, until the movements of the game change. */
function learnerOf(repertoire: () => Library, mover: Mover): (movement: string) => Learned | null {
  let from: Library | null = null
  const known = new Map<string, Learned>()
  return (movement) => {
    const all = repertoire()
    if (all !== from) known.clear()
    from = all
    if (!Object.hasOwn(all, movement)) return null
    const baked = known.has(movement) ? null : bake(all, movement, mover)
    if (baked) known.set(movement, { clip: sampledOf(baked), seconds: baked.seconds, ...staysOf(all, movement) })
    return known.get(movement) ?? null
  }
}
/** Bakes the movements that this figure uses, and puts them where the clips of its poses were. */
function withMoves<T extends Pick<ModelInfo, 'poses' | 'seconds'>>(info: T, clips: Map<string, Sampled>, mover: Mover, moves: { all: Library; uses: Moves } | undefined, scale: number): T {
  if (!moves) return info
  const [poses, seconds] = [{ ...info.poses }, { ...info.seconds }]
  for (const [pose, id] of Object.entries(moves.uses) as [PoseName, string][]) {
    const baked = moves.all[id] ? bake(moves.all, id, mover) : null
    if (!baked) continue
    clips.set(`movement:${id}`, sampledOf(baked))
    poses[pose] = { clip: `movement:${id}`, ...(baked.hit === undefined ? {} : { hit: baked.hit }) }
    if (pose === 'walk' || pose === 'run' || pose === 'sneak') {
      // So that the feet do not slide: the time for one square is that in which they go so far.
      const square = 1 / (baked.speed * scale)
      if (square > 0.1 && square < 4) seconds[pose] = square
    } else if (!LASTING.has(pose)) seconds[pose] = baked.seconds
  }
  return { ...info, poses, seconds }
}
const SLACK = 0.3
/** How far the eyes are shut at a moment: every few seconds for a tenth of one, sometimes twice. */
export function lidsAt(t: number): number {
  const round = Math.floor(t / 3.7)
  const at = t - round * 3.7 - 0.4 - (((round * 7919) % 97) / 97) * 2.6
  const shut = (from: number) => Math.max(0, 1 - Math.abs(at - from) / 0.085)
  return Math.min(1, 1.3 * Math.max(shut(0.085), round % 4 === 1 ? shut(0.36) : 0))
}
function geometryOf({ place, normal }: Surface, { points, index, uv, bones, weights }: Cut, skin?: { man: Float32Array; rest: Float32Array }): BufferGeometry {
  const three = (from: Float32Array) => { const to = new Float32Array(points.length * 3); points.forEach((p, i) => { to[i * 3] = from[p * 3]!; to[i * 3 + 1] = from[p * 3 + 1]!; to[i * 3 + 2] = from[p * 3 + 2]! }); return new BufferAttribute(to, 3) }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', three(place))
  geometry.setAttribute('normal', three(normal))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2, true))
  geometry.setAttribute('skinIndex', new BufferAttribute(bones, 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4, true))
  if (skin) {
    geometry.setAttribute('man', new BufferAttribute(Float32Array.from(points, (p) => skin.man[p]!), 1))
    geometry.setAttribute('rest', three(skin.rest))
  }
  geometry.setIndex(new BufferAttribute(index, 1))
  return geometry
}
