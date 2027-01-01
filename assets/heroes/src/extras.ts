// Wings, tails, animal ears, horns and a halo for people. They hang on bones of their own, `WingLeft`, `WingRight`, `EarLeft`, `EarRight` and `Tail0` to `Tail7`, which movements can turn. Whoever is told nothing about them moves them alone.
import { figureSkin, type Grown } from '@fukuro/render'
import { EARS, TAIL } from '@fukuro/movement'
import { Bone, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Matrix4, Mesh, MeshStandardMaterial, Object3D, Shape, ShapeGeometry, Skeleton, SkinnedMesh, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const WING_KINDS = [{ id: 'feather', name: 'Feathers' }, { id: 'bat', name: 'Leather' }, { id: 'gossamer', name: 'Gossamer' }] as const
export const TAIL_KINDS = [{ id: 'cat-sleek', name: 'Sleek' }, { id: 'cat', name: 'Ringed' }, { id: 'cat-bushy', name: 'Bushy' }, { id: 'fox', name: 'Fox' }, { id: 'imp', name: 'Imp' }] as const
/** Ears on top of the head. Whoever has them has none of a human. */
export const EAR_KINDS = [{ id: 'cat', name: 'Upright' }, { id: 'cat-tufted', name: 'Tufted' }, { id: 'cat-folded', name: 'Folded' }] as const
type WingKind = (typeof WING_KINDS)[number]['id']
type TailKind = (typeof TAIL_KINDS)[number]['id']
type EarKind = (typeof EAR_KINDS)[number]['id']

const materials = new Map<string, Material>()
/** One for all. Colors are in the corners, so that ten people share it. */
function materialOf(kind: 'solid' | 'clear'): Material {
  if (!materials.has(kind)) {
    const made = figureSkin(new MeshStandardMaterial({ vertexColors: true, roughness: kind === 'clear' ? 0.25 : 0.85, side: DoubleSide }))
    if (kind === 'clear') Object.assign(made, { transparent: true, opacity: 0.5, depthWrite: false })
    made.userData['shared'] = true
    materials.set(kind, made)
  }
  return materials.get(kind)!
}
/** Gives a flat shape a color that changes from its root to its tip, and lets it bend backward. */
function painted(shape: ShapeGeometry, root: Color, tip: Color, long: number, bend: number): BufferGeometry {
  const at = shape.getAttribute('position')
  const colors = new Float32Array(at.count * 3)
  const mixed = new Color()
  for (let i = 0; i < at.count; i++) {
    const share = Math.min(1, Math.hypot(at.getX(i), at.getY(i)) / long)
    at.setZ(i, at.getZ(i) - bend * share * share)
    mixed.lerpColors(root, tip, share).toArray(colors, i * 3)
  }
  shape.setAttribute('color', new BufferAttribute(colors, 3))
  shape.deleteAttribute('uv')
  return shape
}
/** A feather that hangs down from the origin. */
function feather(long: number, wide: number, root: Color, tip: Color): BufferGeometry {
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(wide * 0.7, -long * 0.15, wide * 0.65, -long * 0.75, wide * 0.05, -long)
  shape.bezierCurveTo(-wide * 0.45, -long * 0.8, -wide * 0.45, -long * 0.2, 0, 0)
  return painted(new ShapeGeometry(shape, 7), root, tip, long, long * 0.05)
}
/** A bone in the skin of a wing: it goes up from the origin. */
const finger = (root: number, tip: number, long: number, color: Color): BufferGeometry =>
  painted(new ShapeGeometry(new Shape([[-root, 0], [root, 0], [tip, long], [-tip, long]].map(([x, y]) => new Vector2(x, y)))), color, color, long, 0.02)
/** The left wing: it leaves the back at the origin and reaches to +x and up. The right one is its mirror. */
function wing(kind: WingKind, color: string): BufferGeometry {
  const [main, dark, light] = [new Color(color), new Color(color).multiplyScalar(0.55), new Color(color).lerp(new Color('#ffffff'), 0.5)]
  const parts: BufferGeometry[] = []
  const put = (it: BufferGeometry, x: number, y: number, z: number, tilt: number) => { parts.push(it.applyMatrix4(new Matrix4().makeRotationZ(tilt).setPosition(x, y, z))) }
  // The arm of the wing goes up to its wrist and then out.
  const arm = (t: number): [number, number] => t < 0.45 ? [0.04 + (t / 0.45) * 0.2, 0.02 + (t / 0.45) * 0.3] : [0.24 + ((t - 0.45) / 0.55) * 0.38, 0.32 + Math.sin(((t - 0.45) / 0.55) * 1.5) * 0.06]
  if (kind === 'feather') {
    // Three rows: long ones below, short ones above them, nearer to the front.
    for (const [row, count, long, wide] of [[0, 17, 0.72, 0.1], [1, 15, 0.42, 0.085], [2, 13, 0.22, 0.07]] as const) for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const [x, y] = arm(t)
      put(feather(long * (0.62 + 0.38 * Math.sin(0.5 + t * 1.5)), wide, row === 0 ? main : light, row === 0 ? dark.clone().lerp(main, 0.55) : main), x, y, 0.012 * row + 0.0015 * i, 0.1 + t * t * 1.15)
    }
  } else if (kind === 'bat') {
    const [ends, wrist] = [[[0.86, 0.2], [0.78, -0.22], [0.52, -0.5], [0.2, -0.52]] as const, arm(0.45)]
    const skin = new Shape()
    skin.moveTo(0.03, 0.02)
    skin.lineTo(...wrist)
    skin.lineTo(...ends[0])
    ends.slice(1).forEach(([x, y], i) => { const [a, b] = ends[i]!; skin.quadraticCurveTo((a + x) / 2 * 0.86, (b + y) / 2 + 0.1, x, y) })
    skin.quadraticCurveTo(0.12, -0.2, 0.03, 0.02)
    parts.push(painted(new ShapeGeometry(skin, 8), main, dark, 0.9, 0.08))
    for (const [x, y] of ends) {
      const [dx, dy] = [x - wrist[0], y - wrist[1]]
      const long = Math.hypot(dx, dy)
      put(finger(0.014, 0.003, long, dark), wrist[0], wrist[1], 0.008, Math.atan2(dy, dx) - Math.PI / 2)
    }
    put(finger(0.022, 0.014, Math.hypot(wrist[0] - 0.03, wrist[1] - 0.02), dark), 0.03, 0.02, 0.008, Math.atan2(wrist[1] - 0.02, wrist[0] - 0.03) - Math.PI / 2)
  } else for (const [long, wide, tilt, y] of [[0.86, 0.34, 2.25, 0.02], [0.6, 0.26, 1.2, -0.03]] as const) put(feather(long, wide * 1.6, light, main), 0.02, y, -0.01, tilt)
  const all = mergeGeometries(parts.map((it) => it.index ? it.toNonIndexed() : it))!
  all.computeVertexNormals()
  for (const it of parts) it.dispose()
  return all
}
const text = (value: unknown, usual: string): string => (typeof value === 'string' && value !== '' ? value : usual)
/** Two wings on the back, between the shoulder blades. */
export const wingsOn = (kind: WingKind, color: string): Grown[] => (['Left', 'Right'] as const).map((side) => (_moved, joints) => {
  const sign = side === 'Left' ? 1 : -1
  const pivot = Object.assign(new Object3D(), { name: `Wing${side}` })
  const [, y, z] = joints['Spine']!
  pivot.position.set(0.035 * sign, y - 0.02, z - 0.085)
  const mesh = new Mesh(wing(kind, color), materialOf(kind === 'gossamer' ? 'clear' : 'solid'))
  mesh.scale.x = sign
  mesh.frustumCulled = false
  pivot.add(mesh)
  return { bone: 'Spine', thing: pivot }
})
const RINGS = 40
const AROUND = 9
/** How long a tail is, how thick along its way, and its colors. */
const TAILS: Record<TailKind, { long: number; thick: (t: number) => number; paint: (t: number, main: Color, dark: Color, light: Color) => Color }> = {
  cat: { long: 0.86, thick: (t) => 0.02 + 0.012 * Math.sin(Math.min(1, t * 1.15) * Math.PI), paint: (t, main, dark, light) => (t > 0.9 ? light : t > 0.12 && (t * 9) % 1 < 0.38 ? dark : main) },
  'cat-sleek': { long: 0.9, thick: (t) => 0.017 + 0.009 * Math.sin(Math.min(1, t * 1.1) * Math.PI), paint: (t, main, dark) => main.clone().lerp(dark, Math.max(0, (t - 0.7) / 0.3)) },
  'cat-bushy': { long: 0.8, thick: (t) => 0.02 + 0.048 * Math.sin(Math.min(1, t * 1.03) ** 1.3 * Math.PI) ** 0.8, paint: (t, main, dark, light) => (t > 0.5 && (t * 7) % 1 < 0.4 ? main.clone().lerp(dark, 0.45) : main.clone().lerp(light, 0.05)) },
  fox: { long: 0.78, thick: (t) => 0.018 + 0.062 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 1.2, paint: (t, main, _, light) => (t > 0.72 ? light : main) },
  imp: { long: 0.9, thick: (t) => (t > 0.86 ? 0.045 * (1 - (t - 0.86) / 0.14) + 0.002 : 0.02 - 0.013 * t), paint: (_, main) => main },
}
/** A tail at the end of the spine: one tube around eight bones. */
export const tailOn = (kind: TailKind, color: string): Grown => (_moved, joints) => {
  const { long, thick, paint } = TAILS[kind]
  const [main, dark, light] = [new Color(color), new Color(color).multiplyScalar(0.5), new Color(color).lerp(new Color('#fff6e8'), 0.75)]
  const link = long / TAIL.length
  const bones = TAIL.map((name, i) => { const bone = Object.assign(new Bone(), { name }); if (i > 0) bone.position.z = -link; return bone })
  bones.forEach((bone, i) => bones[i - 1]?.add(bone))
  const [, y, z] = joints['Hips']!
  bones[0]!.position.set(0, y + 0.035, z - 0.085)
  const [count, places, colors, near, shares, index] = [(RINGS + 1) * AROUND, [] as number[], [] as number[], [] as number[], [] as number[], [] as number[]]
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < AROUND; j++) {
    const t = i / RINGS
    const [angle, r] = [(j / AROUND) * 2 * Math.PI, i === RINGS ? 0.002 : thick(t)]
    places.push(Math.cos(angle) * r, Math.sin(angle) * r, -long * t)
    colors.push(...paint(t, main, dark, light).toArray())
    // Between the middles of two bones both of them carry the skin.
    const along = Math.max(0, Math.min(TAIL.length - 1, t * TAIL.length - 0.5))
    const [first, share] = [Math.floor(along), along % 1]
    near.push(first, Math.min(TAIL.length - 1, first + 1), 0, 0)
    shares.push(1 - share, share, 0, 0)
    if (i < RINGS) { const [a, b] = [i * AROUND + j, i * AROUND + ((j + 1) % AROUND)]; index.push(a, b, a + AROUND, b, b + AROUND, a + AROUND) }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(near), 4))
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(shares), 4))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  if (count !== geometry.getAttribute('position').count) throw new Error('a tail has lost some of its points')
  const mesh = new SkinnedMesh(geometry, materialOf('solid'))
  // The skin is counted from the root of the tail.
  mesh.bind(new Skeleton(bones, bones.map((_, i) => new Matrix4().makeTranslation(0, 0, link * i))), new Matrix4())
  mesh.frustumCulled = false
  const thing = new Object3D()
  thing.add(bones[0]!, mesh)
  return { bone: 'Hips', thing }
}
/** How an ear stands: how high, half its width, how far it bends forward in the end, in degrees, and how long the hair at its tip is. */
const EAR_FORMS: Record<EarKind, { high: number; wide: number; bend: number; /** How round the edge runs to the tip: 1 is a straight line. */ round: number; tuft: number }> = {
  cat: { high: 0.114, wide: 0.041, bend: 6, round: 1.45, tuft: 0 }, 'cat-tufted': { high: 0.114, wide: 0.039, bend: -6, round: 1.45, tuft: 0.042 }, 'cat-folded': { high: 0.114, wide: 0.047, bend: 122, round: 1.15, tuft: 0 },
}
const smooth = (from: number, to: number, x: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t) }
/** The left ear, open to the front, with its root at the origin: a leaf rolled into a cup. The outside has the color of the hair, the inside that of skin with light hair in it. */
function ear(kind: EarKind, color: string, skin: string): BufferGeometry {
  const { high, wide, bend, round, tuft } = EAR_FORMS[kind]
  const [main, dark] = [new Color(color), new Color(color).multiplyScalar(0.45)]
  const [light, flesh] = [new Color(color).lerp(new Color('#fff2e2'), 0.6), new Color(skin).lerp(new Color('#d9776f'), 0.45).multiplyScalar(0.72)]
  const [across, along] = [18, 16]
  // The middle of the ear from its root to its tip, and which way it points there.
  const spine: { y: number; z: number; lean: number }[] = [{ y: 0, z: 0, lean: 0 }]
  for (let i = 1; i <= along; i++) {
    const [before, t] = [spine[i - 1]!, i / along]
    const lean = ((bend * Math.PI) / 180) * (Math.abs(bend) > 45 ? smooth(0.32, 0.72, t) : t)
    spine.push({ lean, y: before.y + (Math.cos(lean) * high) / along, z: before.z + (Math.sin(lean) * high) / along })
  }
  const at = (u: number, row: number, inner: boolean): Vector3 => {
    const [t, { y, z, lean }] = [row / along, spine[row]!]
    // Only the rim has the same place inside and outside.
    const thin = inner ? 0.86 + 0.14 * Math.abs(u) ** 5 : 1
    const width = wide * (0.88 + 0.35 * t) * (1 - t ** round) * thin + 0.0008
    const angle = u * 1.75
    // Toward the tip the cup becomes flat.
    const back = (Math.cos(angle) * 0.72 - 0.1) * width
    return new Vector3(Math.sin(angle) * width * (0.92 + 0.08 * Math.cos(angle)), y + Math.sin(lean) * back, z - Math.cos(lean) * back)
  }
  const [places, colors, index] = [[] as number[], [] as number[], [] as number[]]
  const mixed = new Color()
  for (const inner of [false, true]) {
    const first = places.length / 3
    for (let row = 0; row <= along; row++) for (let i = 0; i <= across; i++) {
      const [u, t] = [(i / across) * 2 - 1, row / along]
      places.push(...at(u, row, inner).toArray())
      if (inner) mixed.lerpColors(flesh, main, Math.max(Math.abs(u) ** 4, t ** 3)).multiplyScalar(0.55 + 0.45 * smooth(0, 0.6, Math.max(t, Math.abs(u))))
      else mixed.lerpColors(main, dark, smooth(0.62, 1, t) * (tuft > 0 ? 1 : 0.55))
      colors.push(...mixed.toArray())
      if (row < along && i < across) { const [a, b] = [first + row * (across + 1) + i, first + (row + 1) * (across + 1) + i]; index.push(...(inner ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b])) }
    }
  }
  const hair = (from: Vector3, to: Vector3, thick: number, root: Color, tip: Color) => {
    const first = places.length / 3
    const way = to.clone().sub(from)
    const side = new Vector3(way.y, -way.x, 0).normalize().multiplyScalar(thick)
    const middle = from.clone().lerp(to, 0.5).add(new Vector3(0, 0, way.length() * 0.12))
    for (const [p, share] of [[from.clone().add(side), 0], [from.clone().sub(side), 0], [middle.clone().add(side.clone().multiplyScalar(0.7)), 0.5], [middle.clone().sub(side.clone().multiplyScalar(0.7)), 0.5], [to, 1]] as const) { places.push(...p.toArray()); colors.push(...mixed.lerpColors(root, tip, share).toArray()) }
    index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4)
  }
  // Light hair grows from both edges into the ear.
  for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
    const row = 1 + i
    if (Math.abs(bend) > 45 && row > 5) break
    const from = at(side * 0.8, row, true).add(new Vector3(0, 0, 0.003))
    const to = at(side * (0.1 + 0.05 * (i % 3)), Math.min(along - 2, row + 4 + (i % 2)), true).lerp(from, 0.22).add(new Vector3(0, 0, 0.007))
    hair(from, to, 0.0028, light, light)
  }
  if (tuft > 0) for (let i = 0; i < 7; i++) {
    const [from, spread] = [at(0, along - 1, false), (i - 3) / 3]
    hair(from.clone().add(new Vector3(spread * 0.003, -0.004, 0)), from.clone().add(new Vector3(spread * 0.011, tuft * (1 - 0.3 * Math.abs(spread)), -0.012 + 0.004 * (i % 2))), 0.0024, dark, dark)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}
/** Two ears on top of the head, a little to the side. `size`: 1 is as usual. */
export const earsOn = (kind: EarKind, color: string, skin: string, size = 1): Grown[] => EARS.map((name, i) => (_moved, joints, _scale, place) => {
  const sign = i === 0 ? 1 : -1
  const { top, at } = crownOf(place, joints)
  // From the middle of the skull up and out, until the skin comes.
  const [middle, way, there, best] = [new Vector3(0, top - 0.1, at - 0.012), new Vector3(0.66 * sign, 0.75, 0).normalize(), new Vector3(), { point: new Vector3(), along: -1 }]
  for (let p = 0; p < place.length; p += 3) {
    if (place[p + 1]! < middle.y) continue
    there.set(place[p]!, place[p + 1]!, place[p + 2]!).sub(middle)
    const along = there.dot(way) / there.length()
    if (along > best.along) { best.along = along; best.point.copy(there) }
  }
  const pivot = Object.assign(new Object3D(), { name })
  pivot.position.copy(best.point.add(middle)).addScaledVector(way, -0.006)
  const mesh = new Mesh(ear(kind, color, skin), materialOf('solid'))
  mesh.rotation.set(0.1, 0.38 * sign, -0.3 * sign, 'ZYX')
  mesh.scale.setScalar(size)
  mesh.frustumCulled = false
  pivot.add(mesh)
  return { bone: 'Head', thing: pivot }
})
/** Light over the head. */
const halo: Grown = (_moved, joints, _scale, skin) => {
  const { top, at } = crownOf(skin, joints)
  const ring = new Mesh(new TorusGeometry(0.105, 0.0075, 10, 56), new MeshStandardMaterial({ color: '#ffd873', emissive: '#ffc850', emissiveIntensity: 2.6, roughness: 0.4 }))
  ring.position.set(0, top + 0.042, at - 0.03)
  ring.rotation.x = Math.PI / 2 - 0.22
  ring.frustumCulled = false
  return { bone: 'Head', thing: ring }
}
/** Two horns that leave the forehead, go back and up again. */
const horns: Grown = (_moved, joints, _scale, skin) => {
  const { top, at } = crownOf(skin, joints)
  const thing = new Object3D()
  for (const side of [1, -1]) {
    const way = new CatmullRomCurve3(([[0.05, -0.05, 0.05], [0.078, -0.012, 0.045], [0.1, 0.02, 0.012], [0.108, 0.06, -0.012], [0.092, 0.098, 0.004]] as const).map(([x, y, z]) => new Vector3(x * side, top + y, at + z)))
    const [dark, light] = [new Color('#2a1210'), new Color('#7d5a48')]
    // Thinner to the tip, with a ridge now and then.
    thing.add(tapered(way, 26, 10, 0.0165, (t, ring) => (1 - t ** 1.4) * (1 + 0.09 * Math.sin(ring * 2.1)) + 0.03, (t) => dark.clone().lerp(light, t ** 2)))
  }
  return { bone: 'Head', thing }
}
/** The tips of the left fingers on the woman in the file, the thumb first. The right ones are their mirror. */
const TIPS = [[0.481, 0.914, 0.131], [0.559, 0.855, 0.103], [0.56, 0.837, 0.079], [0.543, 0.838, 0.052], [0.522, 0.853, 0.027]] as const
const CLAW = { long: 0.03, thick: 0.0058, rings: 7, around: 7 }
/** One claw at each tip, curved toward the palm. */
const clawsOn = (color: string): Grown[] => (['Left', 'Right'] as const).map((side) => (_moved, _joints, _scale, place, rest) => {
  const sign = side === 'Left' ? 1 : -1
  const thing = new Object3D()
  const [dark, light] = [new Color(color), new Color(color).lerp(new Color('#e8dcc8'), 0.35)]
  for (const [x, y, z] of TIPS) {
    const [tip, root, palm] = [new Vector3(), new Vector3(), new Vector3(-0.786 * sign, -0.618, 0)]
    let [count, behind] = [0, 0]
    for (let i = 0; i < rest.length; i += 3) {
      const far = Math.hypot(rest[i]! - x * sign, rest[i + 1]! - y, rest[i + 2]! - z)
      if (far < 0.006) { tip.add(new Vector3(place[i]!, place[i + 1]!, place[i + 2]!)); count++ } else if (far > 0.01 && far < 0.017) { root.add(new Vector3(place[i]!, place[i + 1]!, place[i + 2]!)); behind++ }
    }
    if (count === 0 || behind === 0) continue
    tip.divideScalar(count)
    const way = tip.clone().sub(root.divideScalar(behind)).normalize()
    const from = tip.clone().addScaledVector(way, -0.004)
    const middle = from.clone().addScaledVector(way, CLAW.long * 0.55).addScaledVector(palm, -0.002)
    const claw = tapered(new CatmullRomCurve3([from, middle, from.clone().addScaledVector(way, CLAW.long).addScaledVector(palm, 0.01)]), CLAW.rings, CLAW.around, CLAW.thick, (t) => (1 - t ** 1.5) + 0.02, (t) => dark.clone().lerp(light, t * t))
    thing.add(claw)
  }
  return { bone: `${side}Hand`, thing }
})
/** A tube along a curve that is thinner here and there, with a color along its way. */
function tapered(way: CatmullRomCurve3, rings: number, around: number, radius: number, thick: (t: number, ring: number) => number, paint: (t: number) => Color): Mesh {
  const tube = new TubeGeometry(way, rings, radius, around)
  const [place, colors, middle] = [tube.getAttribute('position'), [] as number[], new Vector3()]
  for (let i = 0; i <= rings; i++) {
    way.getPointAt(i / rings, middle)
    const share = thick(i / rings, i)
    const color = paint(i / rings).toArray()
    for (let j = 0; j <= around; j++) {
      const k = i * (around + 1) + j
      place.setXYZ(k, middle.x + (place.getX(k) - middle.x) * share, middle.y + (place.getY(k) - middle.y) * share, middle.z + (place.getZ(k) - middle.z) * share)
      colors.push(...color)
    }
  }
  tube.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
  tube.deleteAttribute('uv')
  tube.computeVertexNormals()
  const mesh = new Mesh(tube, materialOf('solid'))
  mesh.frustumCulled = false
  return mesh
}
/** How high the bare head reaches, and where its middle is from front to back. */
function crownOf(skin: Float32Array, joints: Record<string, readonly number[]>): { top: number; at: number } {
  let [top, front, behind] = [0, -9, 9]
  const chin = joints['Head']![1]!
  for (let i = 0; i < skin.length; i += 3) {
    if (skin[i + 1]! > top) top = skin[i + 1]!
    if (skin[i + 1]! > chin + 0.1) { front = Math.max(front, skin[i + 2]!); behind = Math.min(behind, skin[i + 2]!) }
  }
  return { top, at: (front + behind) / 2 }
}
/** Whether somebody has ears on top of the head, and which. */
export const earsIn = (look: Readonly<Record<string, unknown>>): EarKind | undefined => EAR_KINDS.find((it) => it.id === look['ears'])?.id
/** The color of somebody's claws, or null: they have hands like everybody. */
export const clawsIn = (look: Readonly<Record<string, unknown>>): string | null => { const color = text(look['claws'], 'none'); return color === 'none' ? null : color }
/** What a look says about claws, wings, a tail, ears, and a halo or horns. `earSize`: that of the slider, from -1 to 1. */
export function extrasOf(look: Readonly<Record<string, unknown>>, hair: string, earSize = 0): Grown[] {
  const ears = earsIn(look)
  const [wings, tail] = [WING_KINDS.find((it) => it.id === look['wings'])?.id, TAIL_KINDS.find((it) => it.id === look['tail'])?.id]
  const claws = clawsIn(look)
  return [...(claws ? clawsOn(claws) : []), ...(wings ? wingsOn(wings, text(look['wingColor'], wings === 'bat' ? '#6d2a24' : wings === 'gossamer' ? '#7fd8e8' : '#efe8d8')) : []), ...(tail ? [tailOn(tail, text(look['tailColor'], hair))] : []), ...(ears ? earsOn(ears, hair, text(look['skin'], '#e0ab88'), 1 + earSize * 0.28) : []), ...(look['grown'] === 'halo' ? [halo] : look['grown'] === 'horns' ? [horns] : [])]
}
