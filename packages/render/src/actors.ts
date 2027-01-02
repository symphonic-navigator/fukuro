// One creature on the stage: a figure on a round base, like a miniature on a board.
import { RESTING, type Mouth } from '@fukuro/body'
import { CylinderGeometry, Color, Group, MathUtils, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, RingGeometry, SkinnedMesh, TorusGeometry, Vector3, type Object3D } from 'three/webgpu'
import { time, uniform } from 'three/tsl'
import type { Catalog, Figure, Gesture, LandAsset, PoseName } from './catalog.ts'
import { ashes } from './burning.ts'
import { ORDER } from './hollows.ts'
import { boundFigure } from './shared.ts'
import { landed, USUAL } from './steps.ts'
import { FateRing } from './fate.ts'
import type { ActorView, Mark, Seat } from './view.ts'

/** A foot, where a square is one unit. */
export const FOOT = 0.2
const LEVEL = [0, 0] as const
const UP = new Vector3(0, 1, 0)
const NORMAL = new Vector3()
const FALLEN = { standing: 0, prone: 1, lying: 1, dead: 1, sitting: 0 }
/** The stand is the same for all. */
const DARK = new MeshStandardNodeMaterial({ color: '#2a2d35', roughness: 0.55 })

/** Squares per second below which nobody runs any more, and above which they begin to. */
const RUNS = [2.5, 2.9] as const
/** How much of its height somebody loses who crouches. */
const DUCKS = 0.24
export class Actor {
  readonly object = new Group()
  view: ActorView
  figure: Figure
  /** Turns and falls; the base stays. */
  readonly body = new Group()
  yaw = 0
  fallen = 0
  /** Running pose; idle when null. */
  acting: { name: PoseName; t: number; clip?: string } | null = null
  /** A single movement in between, such as a curtsy. */
  #gesture: { movement: string; seconds: number; pose: (t: number) => void; gone: number } | null = null
  /** A movement it stays in. `rises`: it does the rest of it and is done. */
  /** `free`: what it holds is out of sight, from the way down until it is nearly up again. */
  #stay: { movement: string; gesture: Gesture; gone: number; rises: boolean; free: boolean } | null = null
  walking = false
  /** Leans into it, in radians, and is drawn longer by this share: whoever rushes at somebody. */
  lean = 0
  #leans = 0
  /** No name over them for a while, because there is something better to see. */
  nameless = false
  /** Off the ground, in squares, and drawn taller than it is: for whoever is flung into the air. */
  hop = 0
  tall = 1
  /** What is left of it, in its place. */
  #ashes: Mesh | null = null
  /** Says something right now. */
  talking = false
  /** What the mouth does right now, as long as they speak and somebody can hear it. */
  mouth: (() => Mouth | null) | null = null
  /** How much the mouth speaks, 0 to 1, so that it neither jumps open nor shut. */
  #speaks = 0
  /** Feet above the ground, for whoever stands on a floor. */
  lift = 0
  /** Feet below the ground, in a hole. */
  down = 0
  /** On a wall: nothing to stand on. */
  hangs = false
  /** Squares per second, for whoever is moved from outside. Their steps fit to it. */
  pace: number | null = null
  /** On a floor that has made way for the view. */
  hidden = false
  /** Where it sits, or is just getting up from, and how far it has sat down. */
  seat: Seat | null = null
  sits = false
  #sat = 0
  /** On tiptoe, and how far it has crouched. */
  sneaks = false
  #low = 0
  #stride = 0
  /** Called when a foot comes down. */
  onStep: ((gait: 'walk' | 'run' | 'sneak') => void) | null = null
  /** What it walked like in the last picture, and how far it was in that. */
  #trod = { gait: '', t: 0 }
  #runs = false
  #lookKey: string
  #catalog: Catalog
  #base: Mesh
  #rim: Mesh
  #glow: Mesh
  #rimColor = uniform(new Color())
  #rimLevel = uniform(0.35)
  #glowLevel = uniform(0)
  #glowColor = uniform(new Color('#fff3c4'))
  #offset = Math.random() * 10
  #space = 0
  #gone = false
  /** What is there belongs to what it looks like now, and does not only stand in. */
  #real = false
  /** The file of its figure is still on its way. */
  #coming = false

  constructor(view: ActorView, catalog: Catalog) {
    this.view = view
    this.#catalog = catalog
    this.#lookKey = JSON.stringify(view.look)
    this.figure = this.#build()
    const rim = new MeshStandardNodeMaterial({ roughness: 0.4 })
    rim.colorNode = this.#rimColor
    rim.emissiveNode = this.#rimColor.mul(this.#rimLevel)
    // A little closer to the camera than it is, or uneven ground swallows a part of it.
    const glow = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60 })
    glow.colorNode = this.#glowColor.mul(1.6)
    glow.opacityNode = this.#glowLevel.mul(time.mul(3.5).sin().mul(0.2).add(0.8))
    this.#base = new Mesh(new CylinderGeometry(0.4, 0.42, 0.06, 40).translate(0, 0.03, 0), DARK)
    this.#rim = new Mesh(new TorusGeometry(0.405, 0.022, 8, 48).rotateX(Math.PI / 2).translate(0, 0.05, 0), rim)
    this.#glow = new Mesh(new RingGeometry(0.44, 0.52, 48).rotateX(-Math.PI / 2).translate(0, 0.045, 0), glow)
    this.#base.receiveShadow = this.#base.castShadow = true
    this.#glow.renderOrder = 3
    this.object.add(this.#base, this.#rim, this.#glow, this.body)
    this.body.add(this.figure.object)
    this.body.rotation.order = 'YXZ'
    this.fallen = FALLEN[view.posture]
    // Whoever is dead when somebody comes does not die again.
    this.#dying = this.#lies ? 1 : 0
    this.yaw = MathUtils.degToRad(view.facing ?? 0)
    this.apply(view)
    this.place(view.at)
    // It has been like this for a while.
    if (this.#stay) this.#stay.gone = this.#stay.gesture.stays?.[0] ?? this.#stay.gesture.seconds
  }
  #build(): Figure {
    const asset = this.#catalog.get(this.view.look.asset, 'figure')
    if (!asset) throw new Error(`there is no figure "${this.view.look.asset}"`)
    const key = this.#lookKey
    const coming = asset.loading?.(this.view.look) ?? null
    this.#coming = coming !== null
    this.#real = coming === null
    coming?.then(() => { if (!this.#gone && this.#lookKey === key) this.#replace() }, (reason: unknown) => {
      if (this.#gone || this.#lookKey !== key) return
      console.warn(`${asset.id} stays a stand-in:`, reason)
      this.#coming = false
      this.figure.object.visible = true
    })
    const figure = asset.build(this.view.look)
    // Nobody sees a stand-in turn into somebody else.
    figure.object.visible = !this.#coming
    figure.object.traverse((child: Object3D) => { child.castShadow = child.receiveShadow = true })
    boundFigure(figure.object, figure.height, figure.room)
    return figure
  }
  /** The figure it should have is not there yet. */
  get coming(): boolean { return this.#coming }
  get center(): { x: number; y: number } { return { x: this.object.position.x, y: this.object.position.z } }
  get height(): number { return this.figure.height * (1 - DUCKS * this.#low) }
  get #crouches(): boolean { return this.sneaks && !this.sits && this.view.posture === 'standing' }
  /** Puts it on a corner square. */
  place({ x, y, height, down, hangs = false }: ActorView['at']): void {
    this.object.position.set(x + this.view.space / 2, this.object.position.y, y + this.view.space / 2)
    this.lift = height ?? 0
    this.down = down ?? 0
    this.hangs = hangs
    this.pace = null
    this.sits = false
    this.sneaks = false
    if (!this.view.seat) return
    this.sitOn(this.view.seat)
    this.#sat = 1
    this.settle(this.center.x, this.center.y)
  }
  /** Sits down there, or gets up. */
  sitOn(seat: Seat | null): void {
    this.sits = seat !== null
    if (seat) this.seat = seat
    if (seat) this.yaw = MathUtils.degToRad(seat.facing)
  }
  /** Stands at a place of the ground, or as far away from it as it has sat down elsewhere. */
  settle(x: number, y: number): void {
    const [tx, ty] = this.seat?.at ?? [x, y]
    this.object.position.x = x + (tx - x) * this.#sat
    this.object.position.z = y + (ty - y) * this.#sat
  }
  apply(view: ActorView): void {
    const key = JSON.stringify(view.look)
    const stayed = this.view.stays
    this.view = view
    if (key !== this.#lookKey) {
      this.#lookKey = key
      this.#change(key)
    }
    if (view.space !== this.#space) {
      this.#space = view.space
      const wide = Math.max(0.6, view.space)
      for (const part of this.#feet) part.scale.set(wide, 1, wide)
    }
    if (view.stays !== undefined && (view.stays !== stayed || !this.#stay)) this.#stayIn(view.stays)
    if (view.stays === undefined && this.#stay) this.#stay.rises = true
    this.#showStand()
    this.#showGlow()
    this.showAshes(view.remains === 'ashes' ? 1 : 0)
    ;(this.#rimColor.value as Color).set(view.posture === 'dead' ? '#444444' : view.color ?? '#444444')
    this.#fade()
  }
  /** So much of a heap of ashes, 0 to 1. The figure is still there until `view` says that nothing else remains. */
  showAshes(share: number): void {
    if (share <= 0) return void (this.#ashes?.removeFromParent(), this.#ashes = null)
    const heap = this.#ashes ??= ashes(this.view.space)
    if (!heap.parent) this.object.add(heap)
    const wide = Math.max(0.7, this.view.space)
    heap.scale.set(wide * (0.5 + share * 0.5), wide * share, wide * (0.5 + share * 0.5))
    heap.position.y = this.view.color === undefined ? 0 : 0.06
  }
  /** Its figure is not drawn: there are only ashes. */
  get #isAshes(): boolean { return this.view.remains === 'ashes' }
  #fade(): void { this.figure.object.traverse((child) => { child.userData['solid'] = this.view.faint ? 0.45 : 1 }) }
  /** Somebody puts something else on. Until its file is there they stay as they are. */
  #change(key: string): void {
    const coming = this.#real ? this.#catalog.get(this.view.look.asset, 'figure')?.loading?.(this.view.look) : null
    if (!coming) return this.#replace()
    this.#coming = true
    const go = () => { if (!this.#gone && this.#lookKey === key) this.#replace() }
    coming.then(go, go)
  }
  #replace(): void {
    this.figure.object.removeFromParent()
    dispose(this.figure.object)
    this.figure = this.#build()
    this.body.add(this.figure.object)
    this.#fade()
    this.#lit = null
    // The new body has to bake the movement for itself, and goes on where the old one was.
    if (this.#gesture) this.#gesture.pose = this.figure.gesture?.(this.#gesture.movement)?.pose ?? (() => {})
    const gesture = this.#stay && this.figure.gesture?.(this.#stay.movement)
    if (gesture) this.#stay!.gesture = gesture
    else if (this.view.stays !== undefined) { this.#stayIn(this.view.stays); if (this.#stay) this.#stay.gone = this.#stay.gesture.stays?.[0] ?? this.#stay.gesture.seconds }
  }
  #stayIn(movement: string): void {
    const gesture = this.figure.gesture?.(movement)
    // From one movement into the next the hands stay empty.
    this.#stay = gesture ? { movement, gesture, gone: 0, rises: false, free: this.#stay?.free ?? false } : null
  }
  /** One picture of the movement it stays in. */
  #staysOn(dt: number): void {
    const it = this.#stay!
    const { seconds, stays: [from, to] = [seconds, seconds] } = it.gesture
    it.gone += dt
    if (it.rises) it.gone = Math.max(it.gone, to)
    else if (it.gone >= to) it.gone = to > from ? from + ((it.gone - from) % (to - from)) : from
    it.free = it.rises ? it.gone < to + (seconds - to) * 0.65 : it.free || it.gone >= Math.min(0.6, from * 0.35)
    it.gesture.pose(Math.min(1, it.gone / seconds), it.rises ? 'rises' : '', it.free)
    if (it.rises && it.gone >= seconds) this.#stay = null
  }
  /** Does a movement once and then goes on with what it did before. Null if it cannot right now: it sits, lies, walks or fights, or its body takes no movements. */
  gesture(movement: string): { seconds: number; stop(): void } | null {
    if (this.sits || this.#sat > 0.01 || this.view.posture !== 'standing' || this.acting || this.walking || this.pace || this.#stay) return null
    const found = this.figure.gesture?.(movement)
    if (!found) return null
    const own = { movement, ...found, gone: 0 }
    this.#gesture = own
    return { seconds: found.seconds, stop: () => { if (this.#gesture === own) this.#gesture = null } }
  }
  #fate: FateRing | null = null
  /** The parts that lie on the ground around the feet. */
  get #feet(): Mesh[] { return [this.#base, this.#rim, this.#glow, ...(this.#fate ? [this.#fate.mesh] : [])] }
  /** What a skill would do to them. */
  mark(mark: Mark | null, colors: { good: string; bad: string }): void {
    if (!mark?.fate) return void (this.#fate && (this.#fate.mesh.visible = false))
    if (!this.#fate) {
      this.#fate = new FateRing()
      this.#fate.mesh.scale.copy(this.#glow.scale)
      this.object.add(this.#fate.mesh)
    }
    this.#fate.show(mark, colors)
  }
  highlight(active: boolean, marked: boolean, hovered: boolean): void {
    this.#glowLevel.value = marked ? 1 : active ? 0.9 : hovered ? 0.55 : 0
    ;(this.#glowColor.value as Color).set(marked ? '#ff5a4a' : '#fff0b8')
    this.#rimLevel.value = active || hovered || marked ? 0.9 : 0.3
    this.#showGlow()
  }
  /** Whoever sits has no stand under the bench. */
  #showStand(): void { for (const part of [this.#base, this.#rim]) part.visible = this.view.color !== undefined && this.#sat < 0.5 && !this.hangs && !this.#stay }
  /** What does not glow is not drawn. */
  #showGlow(): void { this.#glow.visible = this.view.color !== undefined && !this.#stay && this.#glowLevel.value > 0 }
  /** Its shadow changes from picture to picture, more than by breathing. */
  get moving(): boolean { return this.acting !== null || this.figure.stirs?.() === true || this.hop !== 0 || this.tall !== 1 || this.lean !== 0 || this.#leans !== 0 || this.#gesture !== null || this.#stay !== null || this.walking || Boolean(this.pace) || this.talking || this.#speaks > 0 || (this.#sat > 0.01 && this.#sat < 0.99) || this.#dying !== (this.#lies ? 1 : 0) || this.#low !== (this.#crouches || (this.view.posture === 'sitting' && this.figure.seconds?.sit === undefined) ? 1 : 0) || Math.abs(FALLEN[this.view.posture] - this.fallen) > 0.01 || Math.abs(this.#turning) > 0.02 }
  #turning = 0
  /** How far somebody has gone down by themselves, 0 to 1. */
  #dying = 0
  get #lies(): boolean { return this.view.posture === 'dead' || this.view.posture === 'lying' }
  turnTo(x: number, y: number): void {
    const { x: cx, y: cy } = this.center
    if (Math.hypot(x - cx, y - cy) > 0.01) this.yaw = Math.atan2(x - cx, y - cy)
  }
  face(dx: number, dy: number): void { if (dx !== 0 || dy !== 0) this.yaw = Math.atan2(dx, dy) }
  update(dt: number, now: number): void {
    const far = MathUtils.euclideanModulo(this.yaw - this.body.rotation.y + Math.PI, Math.PI * 2) - Math.PI
    this.#turning = far
    this.body.rotation.y += far * (1 - Math.exp(-dt * 12))
    this.fallen += (FALLEN[this.view.posture] - this.fallen) * (1 - Math.exp(-dt * 7))
    const [aside, limp] = [this.figure.falls === 'side', this.figure.falls === 'limp']
    // Some know how to die. Then nobody lays them down. Whoever only lies on the ground for a moment is laid down like all others.
    const { fall } = this.figure.seconds ?? {}
    this.#dying = fall === undefined ? (this.#lies ? 1 : 0) : MathUtils.clamp(this.#dying + (this.#lies ? dt : -dt * 2) / fall, 0, 1)
    const falls = fall !== undefined && this.#dying > 0
    const laid = falls || limp ? 0 : this.fallen
    this.#leans += (this.lean - this.#leans) * (1 - Math.exp(-dt * 30))
    if (Math.abs(this.#leans) < 0.001) this.#leans = 0
    this.body.scale.z = 1 + Math.max(0, this.#leans) * 0.7
    // Whoever runs on four feet stays level.
    this.body.rotation.x = aside || limp ? 0 : (-Math.PI / 2) * laid * 0.98 + this.#leans * (1 - laid)
    this.body.rotation.z = aside ? (Math.PI / 2) * laid * 0.94 : 0
    this.body.visible = !this.#isAshes
    this.body.position.y = this.hop + (this.view.color === undefined ? 0 : 0.06) + laid * (aside ? this.figure.height * 0.42 : 0.13 * Math.max(1, this.figure.height))
    // Lying down pivots around the feet, so move the body back over its base.
    const back = aside ? 0 : laid * this.figure.height * 0.45
    this.body.position.x = Math.sin(this.body.rotation.y) * back
    this.body.position.z = Math.cos(this.body.rotation.y) * back
    this.#sat = MathUtils.clamp(this.#sat + (this.sits && this.fallen < 0.01 ? dt : -dt) * 2.5, 0, 1)
    this.#showStand()
    const sitting = this.seat && this.#sat > 0 ? { height: Math.max(0, this.seat.height * FOOT - this.body.position.y), share: MathUtils.smoothstep(this.#sat, 0, 1) } : undefined
    const crouches = this.#crouches && this.#sat < 0.5
    const rests = this.view.posture === 'sitting' && !this.walking && !this.pace
    const settles = rests && this.figure.seconds?.sit !== undefined
    this.#low = MathUtils.clamp(this.#low + (crouches || (rests && !settles) ? dt : -dt) * 4, 0, 1)
    const { walk = 0.16, run, sneak } = this.figure.seconds ?? {}
    // A body that cannot bend its knees is drawn lower.
    this.body.scale.y = this.tall * (sneak === undefined ? 1 - DUCKS * this.#low : 1)
    const low = crouches && sneak !== undefined
    this.#speak(dt)
    this.figure.lie?.(this.fallen < 0.005 ? 0 : this.fallen)
    // Whatever is meant seriously goes before a gesture.
    if (this.#gesture && (this.acting || this.pace || this.walking || this.sits || this.fallen > 0.5 || (this.#gesture.gone += dt) >= this.#gesture.seconds)) this.#gesture = null
    if (this.#stay && (this.acting || this.pace || this.walking || this.sits || this.fallen > 0.5)) this.#stay = null
    if (this.#gesture) this.#gesture.pose(this.#gesture.gone / this.#gesture.seconds)
    else if (falls) this.figure.pose('fall', this.#dying)
    else if (this.#stay) this.#staysOn(dt)
    else if (this.acting) this.figure.pose(this.acting.name, this.acting.t, undefined, this.acting.clip)
    else if (this.pace || this.walking) {
      const pace = this.pace ?? 0
      // While time stands still, they stay as they are in the middle of a stride.
      if (pace > 0) this.#runs = !crouches && run !== undefined && pace > (this.#runs ? RUNS[0] : RUNS[1])
      const gait = low ? 'sneak' : this.#runs ? 'run' : 'walk'
      this.figure.pose(gait, this.#stride += dt * pace * (low ? sneak : this.#runs ? run! : walk))
      this.#tread(gait, this.#stride, crouches)
    }
    else if (settles) this.figure.pose('sit', now + this.#offset)
    else if (low) this.figure.pose('crouch', now + this.#offset)
    else if (this.talking && this.fallen < 0.5) this.figure.pose('talk', now, sitting)
    else this.figure.pose('idle', this.fallen > 0.5 ? 0 : now + this.#offset, sitting)
  }
  #speak(dt: number): void {
    const mouth = this.talking ? this.mouth?.() ?? null : null
    const before = this.#speaks
    this.#speaks = MathUtils.clamp(before + (mouth ? dt : -dt) * 9, 0, 1)
    if (before > 0 || this.#speaks > 0) this.figure.speak?.(mouth ?? RESTING, this.#speaks)
  }
  #tread(gait: 'walk' | 'run' | 'sneak', t: number, crouches: boolean): void {
    const before = this.#trod
    this.#trod = { gait, t }
    if (!this.onStep || this.hangs || before.gait !== gait) return
    if (landed(this.figure.tread?.(gait) ?? USUAL, before.t, t)) this.onStep(crouches ? 'sneak' : gait)
  }
  #lit: { land: LandAsset | undefined; x: number; y: number } | null = null
  readonly #glowHere = new Vector3()
  readonly #glowFrom = new Vector3(0, 1, 0)
  /** Height of the ground, and how much it rises to the right and down. In shallow water the figure wades, but its stand stays above the surface. */
  stand(land: number, lean: readonly [number, number] = LEVEL): void {
    const ground = (this.lift > 0.05 ? Math.max(land, this.lift * FOOT) : land) - this.down * FOOT
    this.#sinkIn()
    this.object.position.y = ground
    for (const part of this.#feet) {
      part.position.y = this.down > 0 ? 0 : Math.max(0, -ground)
      // On a slope the stand leans with it, or half of it would be in the ground.
      const [x, y] = Math.abs(ground - land) > 0.05 ? LEVEL : lean
      part.quaternion.setFromUnitVectors(UP, NORMAL.set(-x, 1, -y).normalize())
    }
  }
  /** Whoever is in a hole is drawn before the ground, or the ground would lie over them. */
  #sinkIn(): void {
    const down = this.down > 0.05
    if (!down && !this.#sunk) return
    this.#sunk = down
    this.object.traverse((child) => { if (child !== this.#glow && child !== this.#fate?.mesh) child.renderOrder = down && child instanceof Mesh ? ORDER.down : 0 })
  }
  #sunk = false
  /** Light of the landscape where it stands. */
  light(land: LandAsset | undefined): void {
    const { x, y } = this.center
    if (this.#lit && this.#lit.land === land && this.#lit.x === x && this.#lit.y === y) return
    this.#lit = { land, x, y }
    const glow = land?.glow?.(x, y)
    this.#glowHere.fromArray(glow?.light ?? [0, 0, 0])
    this.#glowFrom.fromArray(glow?.from ?? [0, 1, 0])
    this.figure.object.traverse((child) => { Object.assign(child.userData, { glow: this.#glowHere, glowFrom: this.#glowFrom }) })
  }
  dispose(): void {
    this.#gone = true
    this.object.removeFromParent()
    dispose(this.object)
    for (const { material } of [this.#rim, this.#glow, ...(this.#fate ? [this.#fate.mesh] : [])]) (material as MeshBasicNodeMaterial).dispose()
  }
}
function dispose(object: Object3D): void {
  object.traverse((child) => {
    // The places of the bones lie in a texture of their own.
    if (child instanceof SkinnedMesh) child.skeleton.dispose()
    if (child instanceof Mesh && child.geometry.userData['shared'] !== true) child.geometry.dispose()
  })
}
