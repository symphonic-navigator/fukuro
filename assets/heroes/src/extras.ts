// Wings, tails, horns and a halo for people. Wings and tails hang on bones of their own, `WingLeft`, `WingRight` and `Tail0` to `Tail7`, which movements can turn. Whoever is told nothing about them moves them alone.
import { figureSkin, type Grown } from '@fukuro/render'
import { TAIL } from '@fukuro/movement'
import { Bone, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Matrix4, Mesh, MeshStandardMaterial, Object3D, Shape, ShapeGeometry, Skeleton, SkinnedMesh, TorusGeometry, TubeGeometry, Vector2, Vector3, type Material } from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const WING_KINDS = [{ id: 'feather', name: 'Feathers' }, { id: 'bat', name: 'Leather' }, { id: 'gossamer', name: 'Gossamer' }] as const
export const TAIL_KINDS = [{ id: 'cat', name: 'Cat' }, { id: 'fox', name: 'Fox' }, { id: 'imp', name: 'Imp' }] as const
type WingKind = (typeof WING_KINDS)[number]['id']
type TailKind = (typeof TAIL_KINDS)[number]['id']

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
/** Light over the head of somebody whom heaven likes. */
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
    const [rings, around] = [26, 10]
    const horn = new TubeGeometry(way, rings, 0.0165, around)
    const [place, colors, middle, dark, light] = [horn.getAttribute('position'), [] as number[], new Vector3(), new Color('#2a1210'), new Color('#7d5a48')]
    for (let i = 0; i <= rings; i++) {
      way.getPointAt(i / rings, middle)
      // Thinner to the tip, with a ridge now and then.
      const thick = (1 - (i / rings) ** 1.4) * (1 + 0.09 * Math.sin(i * 2.1)) + 0.03
      for (let j = 0; j <= around; j++) {
        const k = i * (around + 1) + j
        place.setXYZ(k, middle.x + (place.getX(k) - middle.x) * thick, middle.y + (place.getY(k) - middle.y) * thick, middle.z + (place.getZ(k) - middle.z) * thick)
        colors.push(...dark.clone().lerp(light, (i / rings) ** 2).toArray())
      }
    }
    horn.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3))
    horn.deleteAttribute('uv')
    horn.computeVertexNormals()
    const mesh = new Mesh(horn, materialOf('solid'))
    mesh.frustumCulled = false
    thing.add(mesh)
  }
  return { bone: 'Head', thing }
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
/** What a look says about wings, a tail, and a halo or horns. */
export function extrasOf(look: Readonly<Record<string, unknown>>, hair: string): Grown[] {
  const [wings, tail] = [WING_KINDS.find((it) => it.id === look['wings'])?.id, TAIL_KINDS.find((it) => it.id === look['tail'])?.id]
  return [...(wings ? wingsOn(wings, text(look['wingColor'], wings === 'bat' ? '#6d2a24' : wings === 'gossamer' ? '#7fd8e8' : '#efe8d8')) : []), ...(tail ? [tailOn(tail, text(look['tailColor'], hair))] : []), ...(look['grown'] === 'halo' ? [halo] : look['grown'] === 'horns' ? [horns] : [])]
}
