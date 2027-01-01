// Somebody rushes at an enemy, faster than the eye: streaks of wind behind them, and pictures of themselves that stay for a moment.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, MathUtils, Mesh, MeshBasicNodeMaterial, Skeleton, SkinnedMesh, Vector3, type Object3D } from 'three/webgpu'
import { abs, attribute, float, normalView, positionViewDirection, pow, uniform, uv, vec3 } from 'three/tsl'

/** What slow motion makes of time, the first time in a run and every time after that. One blow is a great moment, the fourth is in the way. */
export const BULLET = [0.3, 0.55] as const
/** And once the blow has landed, or missed. Everybody has seen it, and time is on its way back. */
export const LANDED = 0.85
/** How long somebody gathers themselves before they are off, in seconds. */
export const WIND_UP = 0.24
/** In slow motion they go on by less than half a square. */
const CREEP = { squares: 0.42, haste: 1.1 }
/** Squares per second the legs are moved for. Faster ones would only be a blur. */
export const LEGS = 8

/** How long a run over so many squares takes: even the longest one is over in a moment. */
export const rushSeconds = (squares: number): number => (squares <= 0 ? 0 : 0.1 + squares * 0.034)
/** How much of the way lies behind them. From a standstill it begins with a jerk, and nobody slows down before the blow. */
export const rushAt = (t: number, standing: boolean): number => (standing ? t ** 1.5 : t)
/** How far somebody has crept on after so long in slow motion, in squares. */
export const creptAfter = (seconds: number): number => CREEP.squares * (1 - Math.exp(-seconds * CREEP.haste))

/** How much of a streak or a picture is left. Each object says so for itself. */
const left = uniform(1).onObjectUpdate(({ object }) => (object?.userData['left'] as number | undefined) ?? 1)
const WIND = new Color('#a9ccff')
const wind = vec3(WIND.r, WIND.g, WIND.b)
/** The same for everybody and kept for good, so that it is only once that the chip has to get to know them. */
let made: { ghost: MeshBasicNodeMaterial; streak: MeshBasicNodeMaterial } | null = null
function materials() {
  if (made) return made
  const ghost = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
  const rim = pow(float(1).sub(abs(normalView.dot(positionViewDirection))), 1.6)
  ghost.colorNode = wind.mul(0.9)
  ghost.opacityNode = rim.mul(0.45).add(0.2).mul(left)
  const streak = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide })
  const [across, along] = [abs(uv().x.sub(0.5)).mul(2), uv().y]
  streak.colorNode = wind.mul(1.25)
  streak.opacityNode = pow(float(1).sub(across), 1.4).mul(pow(float(1).sub(along), 1.3)).mul(attribute<'float'>('bright', 'float')).mul(left)
  for (const it of [ghost, streak]) it.userData['shared'] = true
  return (made = { ghost, streak })
}

const LINES = 18
/** Lines of wind, one unit long and behind whoever runs along z. Always the same ones. */
function lines(wide: number, high: number): BufferGeometry {
  const places: number[] = []
  const uvs: number[] = []
  const bright: number[] = []
  const index: number[] = []
  // No dice: what is seen shall not differ from one time to the next.
  const some = (i: number, k: number) => { const it = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return it - Math.floor(it) }
  for (let i = 0; i < LINES; i++) {
    const [x, y] = [(some(i, 1) - 0.5) * wide, (0.06 + ((i + some(i, 2)) / LINES) * 0.94) * high]
    const [long, half] = [0.45 + some(i, 3) * 0.55, 0.013 + some(i, 4) ** 2 * 0.035]
    // One lies flat and one stands, so that it can be seen from everywhere.
    for (const [dx, dy] of [[half, 0], [0, half]] as const) {
      const at = places.length / 3
      for (const [side, end] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
        places.push(x + dx * side, y + dy * side, -end * long)
        uvs.push((side + 1) / 2, end)
        bright.push(0.45 + some(i, 5) * 0.55)
      }
      index.push(at, at + 1, at + 2, at, at + 2, at + 3)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3))
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2))
  geometry.setAttribute('bright', new BufferAttribute(new Float32Array(bright), 1))
  geometry.setIndex(index)
  return geometry
}

/** A picture of a figure as it stands right now. It has the same shape, but bones that no longer move. */
function pictureOf(figure: Object3D): Group {
  const group = new Group()
  figure.updateWorldMatrix(true, true)
  const { ghost } = materials()
  figure.traverseVisible((child) => {
    if (!(child instanceof Mesh) || child.isMesh !== true) return
    let copy: Mesh
    if (child instanceof SkinnedMesh) {
      const { skeleton } = child as SkinnedMesh
      skeleton.update()
      const still = new Skeleton(skeleton.bones, skeleton.boneInverses)
      still.boneMatrices!.set(skeleton.boneMatrices!.subarray(0, still.boneMatrices!.length))
      still.update = () => {}
      const skin = new SkinnedMesh(child.geometry, ghost)
      skin.bind(still, (child as SkinnedMesh).bindMatrix)
      copy = skin
    } else copy = new Mesh(child.geometry, ghost)
    if (child.morphTargetInfluences) copy.morphTargetInfluences = [...child.morphTargetInfluences]
    copy.matrixAutoUpdate = false
    copy.matrix.copy(child.matrixWorld)
    copy.matrixWorldNeedsUpdate = true
    copy.frustumCulled = false
    copy.renderOrder = 4
    group.add(copy)
  })
  return group
}
/** Lets go of what belongs to a picture alone. Shapes and material are those of others. */
function forget(picture: Group): void {
  picture.removeFromParent()
  for (const child of picture.children) if (child instanceof SkinnedMesh) child.skeleton.dispose()
}

/** How long a picture can be seen, and how long the streaks need to go, in seconds. */
const [STAYS, CLOSES] = [0.42, 0.28]
/** The longest streak, in squares. */
const LONGEST = 5.5
export interface Runner { object: Object3D; figure: { object: Object3D; height: number }; view: { space: number } }

/** What somebody leaves behind in one run, with everything that holds them up on the way. */
export class RushTrail {
  readonly object = new Group()
  #pictures: { it: Group; age: number }[] = []
  #streak: Mesh
  #head = new Vector3()
  #toward = new Vector3()
  #long = 0
  #fades = 0
  #next = 0
  #every: number
  #over = false
  #runner: Runner

  /** `every`: a picture after so many squares. 0: only streaks, for a weak chip. */
  constructor(runner: Runner, every: number) {
    this.#runner = runner
    this.#every = every
    this.#streak = new Mesh(lines(Math.max(0.7, runner.view.space * 0.75), runner.figure.height), materials().streak)
    this.#streak.visible = false
    this.#streak.frustumCulled = false
    this.#streak.renderOrder = 4
    this.object.add(this.#streak)
    this.#next = every
  }
  /** They are there now, and have come so many squares further. */
  run(squares: number): void {
    const { position } = this.#runner.object
    if (this.#long > 0) this.#toward.copy(position).sub(this.#head)
    if (this.#toward.lengthSq() > 1e-8) {
      this.#streak.position.copy(position)
      this.#streak.lookAt(position.clone().add(this.#toward))
    }
    this.#head.copy(position)
    this.#long = Math.min(LONGEST, this.#long + squares)
    this.#fades = 0
    this.#next += squares
    if (this.#every > 0 && this.#next >= this.#every) {
      this.#next = 0
      this.#picture()
    }
  }
  #picture(): void {
    const it = pictureOf(this.#runner.figure.object)
    this.object.add(it)
    this.#pictures.push({ it, age: 0 })
  }
  /** Nobody runs any more. What is there fades. */
  end(): void { this.#over = true }
  /** Says whether anything is left to be seen. */
  step(dt: number): boolean {
    for (const one of this.#pictures) {
      one.age += dt
      const share = MathUtils.clamp(1 - one.age / STAYS, 0, 1) ** 1.3
      for (const child of one.it.children) child.userData['left'] = share
    }
    for (const { it } of this.#pictures.filter((one) => one.age >= STAYS)) forget(it)
    this.#pictures = this.#pictures.filter((one) => one.age < STAYS)
    this.#fades += dt
    const share = MathUtils.clamp(1 - this.#fades / CLOSES, 0, 1)
    this.#streak.visible = this.#long > 0.2 && share > 0
    this.#streak.userData['left'] = share
    this.#streak.scale.z = Math.max(0.01, this.#long * (0.35 + 0.65 * share))
    if (share === 0) this.#long = 0
    return !this.#over || share > 0 || this.#pictures.length > 0
  }
  dispose(): void {
    for (const { it } of this.#pictures) forget(it)
    this.#pictures = []
    this.#streak.geometry.dispose()
    this.object.removeFromParent()
  }
}
