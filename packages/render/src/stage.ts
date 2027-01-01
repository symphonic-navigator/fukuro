// The stage: everything you see, and a way to ask what is under the pointer.
import type { Mouth } from '@fukuro/body'
import {
  ACESFilmicToneMapping, Box3, Timer, Color, DataUtils, DirectionalLight, EquirectangularReflectionMapping, Fog, Frustum, Group, HalfFloatType, HemisphereLight, MathUtils, Matrix4, Mesh, MeshBasicNodeMaterial, BoxGeometry, OrthographicCamera, PCFShadowMap, Plane,
  PlaneGeometry, PMREMGenerator, PointLight, Raycaster, RenderPipeline, Scene, Sphere, Vector2, Vector3, WebGPURenderer, type BufferGeometry, type Material, type Node, type Object3D, RenderTarget,
} from 'three/webgpu'
import { clamp, float, max, min, mix, pass, perspectiveDepthToViewZ, renderOutput, screenUV, smoothstep, time, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { Actor, FOOT } from './actors.ts'
import { Bearers, CARRIED_LIGHTS, type Glow } from './carried.ts'
import { blacken, Blaze, BURNING, faceOf, PANIC, scorchedAt, SINGED } from './burning.ts'
import { aimOf, type Aim } from './aim.ts'
import { TableCamera, type CameraReport, type Cover } from './camera.ts'
import type { Place } from './framing.ts'
import { groundSeen, lampTurns, nearestLamps, sunRound, type LampTurns, type Ray, type Round } from './nearby.ts'
import type { Catalog, LampInfo, LandAsset, LandScape, PoseName, PropAsset } from './catalog.ts'
import { BOLT, HAZE_LIGHT, NO_LIGHTNING, skyLight, type SkyLight, type Strike } from './lightning.ts'
import { aura, beam, burst, disposeAll, gleam, motes, projectile, ripple, sparks } from './effects.ts'
import { GroundSheets, type GroundPaint } from './grounds.ts'
import { Due } from './due.ts'
import { edgeLine } from './edge.ts'
import { Guest, GUEST_LIGHTS, together } from './guest.ts'
import { Labels } from './labels.ts'
import type { PictureLook } from './looks.ts'
import { SquareOverlay } from './overlays.ts'
import { waveAt } from './range.ts'
import { Clearing, clearing, SEEN, type Looked } from './clearing.ts'
import { openSide } from './sides.ts'
import { Calm } from './calm.ts'
import { chipDone } from './chip.ts'
import { Pace, type Level, type Quality, type QualityChoice } from './pace.ts'
import { GroundPointer } from './pointer.ts'
import { paceFor, smoothWay } from './walk.ts'
import { setOnAll } from './shared.ts'
import { Slices, strips } from './slices.ts'
import { isSlim, sameSpend, spendOf, type OwnQuality, type Spend } from './spend.ts'
import { sways } from './land/sway.ts'
import { BULLET, creptAfter, LANDED, LEGS, rushAt, rushSeconds, RushTrail, WIND_UP } from './rush.ts'
import { Tempo } from './tempo.ts'
import { atLeast, flightOf, keepInside, GREAT, NEAR, rateFor, SHORT, type Criticals, type Staging } from './flight.ts'
import { Steady } from './steady.ts'
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js'
import { upscale, type Small } from './upscale.ts'
import { heardFrom, platformAt, type Heard } from './steps.ts'
import type { ActorView, Cue, CueSound, Follow, Hit, Mood, Overlays, Point2, Pose, PropView, SceneView, Staged, ThingKind, WallView } from './view.ts'

const LEVEL = [0, 0] as const
/** A floor above the ground, or stairs: a rectangle along its own axes, with a height that may rise along the first one. */
interface Storey { object: Object3D; at: Vector2; along: Vector2; half: [number, number]; low: number; high: number; solid: number; surface: string | undefined }

/** `surface`: what it comes down on, if anybody has said so. `leads`: the player goes along with them. */
export interface Step extends Heard { who: ActorView; gait: 'walk' | 'run' | 'sneak'; surface: string | undefined; leads: boolean }
export interface StageOptions { quality?: QualityChoice; upscale?: boolean; /** A picture with a memory: edges hold still. */ steady?: boolean; /** Where the automatic quality begins. High, unless the device is known to be weak. */ autoFrom?: Level; onQuality?(quality: Level): void; /** Pictures a second at most. 0 or nothing: as many as the screen shows. */ limit?: number; /** Called when a cue begins, for sounds. */ onCue?(cue: Cue): void; /** Something to hear, where it is, see `CueSound`. */ onSound?(sound: CueSound, heard: Heard): void; /** A foot of somebody who is seen comes down. Only while time goes on. */ onStep?(step: Step): void; forceWebGL?: boolean
  /** A look or a guest went wrong. */
  onProblem?(text: string): void
  /** The browser has taken the graphics chip away. Nothing moves here any more: dispose this stage and make a new one. */
  onLost?(why: string): void
  /** Goes around each part of a picture, so that an error in one can be caught and traced. */
  run?(part: string, work: () => void): void
  /** The stage that was lost. The new one takes over its camera and whom that follows. */
  after?: Stage | null }

/** Seconds that the camera stays at a shot after everything about it is over. */
const LINGER = 0.6
/** Seconds that something found glows, and the camera shows it. */
const GLEAM_SECONDS = 2.4
/** How long a song takes to its edge and to fade there. */
const WAVE_SECONDS = 1.4
/** Soft corners are worked out with this share of the points on each side. */
const CORNERS = 0.5
/** Nothing in the scene shines brighter than this, in the light of the scene. Fires and lamps reach about 20. */
const BRIGHTEST = 64
/** What the renderer of three.js keeps to itself. If it is called something else one day, nothing is let go, and nothing breaks. */
interface Drawn {
  _objects?: { _renderObjects?: Set<{ object: Object3D & { isQuadMesh?: boolean }; geometry: BufferGeometry | null; vertexBuffers: object[] | null; dispose(): void }> } | null
  _attributes?: { delete(list: object): unknown } | null
}
/** How far past the edge of a scene the sun still throws shadows. */
const EDGE = 4
const corner = new Vector3()
/** For the shadows: what the camera sees. */
const [seen, sight, room] = [new Frustum(), new Matrix4(), new Sphere()]
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
const BLUE = new Color(BOLT)
/** Somebody who rushes at somebody. `dash`: which way. `creeps`: time holds its breath, and they go on by a hair from there. `go` ends that. */
interface Rushing { trail: RushTrail; dash: { x: number; y: number }; creeps: { x: number; y: number; for: number } | null; go: (() => void) | null; /** Stopped for good: they do not run on. */ halted?: true }
/** How far a blow out of a rush has got when they arrive, as a share of it. It lands at half. */
const RAISED = 0.28

export class Stage {
  readonly camera: TableCamera
  #cover: Cover = { left: 0, right: 0, top: 0, bottom: 0 }
  /** Playing speed of cues; Infinity skips them. */
  speed = 1
  /** How fast people move in a fight, in squares a second at ordinary playing speed. Only for the eyes: nobody gets any further by it. */
  march = 4
  readonly backend: 'WebGPU' | 'WebGL 2'
  readonly element: HTMLElement
  #renderer: WebGPURenderer
  #catalog: Catalog
  /** What the picture is drawn with, and the level it is, or comes from. */
  #spend: Spend
  #quality: Level
  #choice: QualityChoice
  #autoFrom: Level
  #onQuality: ((quality: Level) => void) | undefined
  #onCue: ((cue: Cue) => void) | undefined
  #onSound: StageOptions['onSound']
  #onStep: StageOptions['onStep']
  /** What is still to be heard, and in how many seconds. */
  #sounds: { left: number; sound: CueSound; at: () => Vector3 }[] = []
  #pace: Pace
  /** The automatic quality makes the picture smaller by this before it takes anything away. */
  #fit = 1
  /** Pictures a second at most; 0 is no limit. */
  limit: number
  /** A window or a conversation is open: half as many pictures as usual are enough. */
  calm = false
  /** Something dark lies over all of it: nothing is drawn, and nobody moves. */
  covered = false
  #calm = new Calm()
  #due = new Due()
  #slices = new Slices()
  /** The picture that is being drawn in slices. Whoever changes what a picture consists of sets it to null, and the rest is left out. */
  #turn: object | null = null
  #timed = false
  /** Draws the scene itself, without what is done to the picture afterwards. `rows`: only this strip of it. */
  #drawScene: (rows?: readonly [top: number, height: number], first?: boolean) => void = () => {}
  #scene = new Scene()
  #pipeline: RenderPipeline | null = null
  /** What belongs to the pipeline and holds memory of the graphics chip. three.js lets go of none of it by itself. */
  #held: { dispose(): void }[] = []
  /** Sets how many pixels are drawn, without building anything anew. */
  #setShare: (share: number) => void = () => {}
  #share = 1
  #labels = new Labels()
  #overlay = new SquareOverlay()
  #overlays: Overlays = {}
  #sheets = new GroundSheets()
  #pointer = new GroundPointer()
  /** Somebody points without a mouse. */
  pointing = false
  #world = new Group()
  #effects = new Group()
  #walls: { object: Object3D; caps: Object3D[]; from: Vector2; to: Vector2; half: number; bottom: number; height: number; cut: number }[] = []
  /** Things of the scene that wait for their files. */
  #awaited = { all: 0, coming: 0 }
  #ghost: { key: string; object: Object3D } | null = null
  #props: { object: Object3D; at: Vector2; radius: number; bottom: number; height: number; solid: number }[] = []
  #storeys: Storey[] = []
  /** Parts of objects that turn, and how far they have. */
  #swings: { key: string; parts: Object3D[]; share: number; object: Object3D; rubble: Object3D | null }[] = []
  #states: Record<string, string> = {}
  /** Where the camera looks at, above the ground. */
  #level = 0
  /** The lights that shine. `at`: the number of the lamp, `share`: how much of it, while one goes out and another one on. */
  #lamps: { light: PointLight; info: LampInfo; phase: number; at: number; share: number }[] = []
  /** Every lamp of the scene. Only the nearest have a light. */
  #allLamps: { x: number; y: number; info: LampInfo }[] = []
  /** Where the sun throws shadows, and how high the scene is there. */
  #sunny: { now: Round | null; whole: Round; top: number; from: readonly [number, number, number] } = { now: null, whole: { x: 0, y: 0, reach: 1 }, top: 0, from: [0, 1, 0] }
  #actors = new Map<string, Actor>()
  /** So many squares around the middle of the picture no things stand, such as while somebody is looked at closely. Their light stays. */
  clear = 0
  /** Whom the camera goes along with. */
  follow: Follow = 'target'
  /** How critical hits are shown that do not say it themselves. */
  criticals: Criticals = 'short'
  /** The blow in slow motion, and when its picture is over. Nothing else that needs the camera begins before. */
  #staged: Blow | null = null
  /** The picture shakes by itself for a moment, 0 to 1. */
  #punch = 0
  /** Something that was ordered is still being done. The camera waits with coming back until it is over. */
  acting = false
  /** Somebody else moves the camera, such as a conversation: what is found meanwhile only glows. */
  busy = false
  /** Whom and what the camera shows besides whoever leads. Seconds until it comes back. */
  #aim: { left: number } | null = null
  #glance: { who: string; at: Point2; left: number; /** Whoever has found it is too far away to be in the picture as well. */ alone: boolean } | null = null
  /** The camera is at something that was found, and not at the party. Nobody should walk on meanwhile. */
  get elsewhere(): boolean { return this.#glance?.alone === true }
  #leading: string | null = null
  /** How fast time goes on the table. Whoever wants slow motion holds it back: `tempo.hold(0.2)`. */
  readonly tempo = new Tempo()
  /** Those who rush at somebody. */
  #rushes = new Map<string, Rushing>()
  #sun = new DirectionalLight()
  #sky = new HemisphereLight()
  #view: SceneView | null = null
  #clearing = new Clearing()
  /** Whom the landscape makes way for besides the party: whoever fights, or talks. Everybody else stays behind their walls. */
  others: ReadonlySet<string> = new Set()
  /** The landscape stays while only things on it change. */
  /** Grass or leaves in the wind. */
  #swaying = false
  #land: { asset: LandAsset; quality: Quality; scape: LandScape; parts: string } | null = null
  #clock = new Timer()
  #tweens = new Set<Tween>()
  /** Those who carry a light, and the lights they have. They stay, dark, when nobody needs them any more. */
  #bearers = new Bearers()
  #carried: { light: PointLight; shine: ReturnType<typeof aura> }[] = []
  #hovered: string | null = null
  #ray = new Raycaster()
  #size = new Vector2(1, 1)
  #drawing = new Vector2(1, 1)
  #observer: ResizeObserver
  /** Somebody or something has left the scene since the last picture. */
  #left = false
  #lists = new Map<Object3D, Set<object>>()
  /** What metal mirrors, by mood. */
  #rooms = new Map<Mood, RenderTarget>()
  #frames = 0
  #effort = 0
  #upscale = false
  #wantsSteady = false
  #steady: Steady | null = null
  /** The small picture that FSR enlarges, while there is one. */
  #small: Small | null = null
  /** Pictures since the shadows were drawn, and whose lamp is next. */
  #shade: { age: number; lamps: LampTurns; all: boolean } = { age: 0, lamps: { inside: [], last: -1 }, all: true }
  #guests = new Set<Guest>()
  /** Lights of guests that are in the scene. */
  #guestLights = 0
  /** How bright the lights of the scene are. */
  #house = 1
  #look: PictureLook | null = null
  #onProblem: ((text: string) => void) | undefined
  /** What the last step of the picture knows. */
  #flash = { color: uniform(new Color('#ffffff')), level: uniform(0) }
  #lens = { near: uniform(1), far: uniform(200), pixel: uniform(new Vector2(0.001, 0.001)) }
  #disposed = false
  #lost = false
  #run: (part: string, work: () => void) => void
  /** The camera was there before, so it stays where it is. */
  #inherited: boolean

  /** Builds the renderer; WebGPU if there is any, otherwise WebGL 2. */
  static async create(element: HTMLElement, catalog: Catalog, options: StageOptions = {}): Promise<Stage> {
    const renderer = new WebGPURenderer({ antialias: false, forceWebGL: options.forceWebGL ?? false, powerPreference: 'high-performance' })
    await renderer.init()
    return new Stage(element, catalog, renderer, options)
  }
  private constructor(element: HTMLElement, catalog: Catalog, renderer: WebGPURenderer, options: StageOptions) {
    this.element = element
    this.#catalog = catalog
    this.#renderer = renderer
    const { after } = options
    this.camera = after?.camera ?? new TableCamera()
    this.#inherited = Boolean(after)
    this.#leading = after ? after.#leading : null
    this.#run = options.run ?? ((_, work) => work())
    const usual = renderer.onDeviceLost.bind(renderer)
    renderer.onDeviceLost = (info) => {
      const { message, reason } = info
      usual(info)
      if (this.#lost || this.#disposed) return
      this.#lost = true
      // Otherwise it is a white or grey sheet.
      this.canvas.style.visibility = 'hidden'
      options.onLost?.([message, reason].filter(Boolean).join(', '))
    }
    this.#choice = options.quality ?? 'auto'
    this.#autoFrom = options.autoFrom ?? 'high'
    this.#pace = new Pace(this.#autoFrom)
    const first = this.#choice === 'auto' ? this.#autoFrom : this.#choice
    this.#quality = levelOf(first)
    this.#spend = spendOf(first)
    this.limit = options.limit ?? 0
    this.#onQuality = options.onQuality
    this.#onCue = options.onCue
    this.#onSound = options.onSound
    this.#onStep = options.onStep
    this.#upscale = options.upscale ?? false
    this.#wantsSteady = options.steady ?? false
    this.#onProblem = options.onProblem
    this.#sheets.onProblem = (text) => options.onProblem?.(text)
    this.#sheets.onShape = () => { this.#shade.all = true }
    this.backend = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    // Time stands still while a picture is drawn in slices.
    renderer.frameAutoUpdate = false
    if (getComputedStyle(element).position === 'static') element.style.position = 'relative'
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none'
    element.append(renderer.domElement, this.#labels.element)
    this.#scene.add(this.#world, this.#effects, this.#sheets.object, this.#overlay.object, this.#pointer.object, this.#sun, this.#sun.target, this.#sky)
    this.#observer = new ResizeObserver(() => { this.#due.resized = true })
    this.#observer.observe(element)
    this.#buildPipeline()
    this.#resize()
    void renderer.setAnimationLoop(() => this.#frame())
  }
  get canvas(): HTMLCanvasElement { return this.#renderer.domElement }
  get frames(): number { return this.#frames }
  get quality(): Level { return this.#quality }
  /** How many figures stand here, and for how many the file is still on its way. Files of the landscape count as well. */
  get figures(): { all: number; coming: number } {
    const land = this.#land?.scape.files?.() ?? { all: 0, coming: 0 }
    return { all: land.all + this.#awaited.all + this.#actors.size, coming: land.coming + this.#awaited.coming + [...this.#actors.values()].filter((it) => it.coming).length }
  }
  /** The quality for assets and guests, who only know three. */
  get art(): Quality { return this.#spend.art }
  /** How many pixels the scene is drawn with, before it is enlarged to the window. */
  get drawn(): { width: number; height: number } {
    const share = this.#small ? this.#spend.upscale * this.#fit : 1
    const { width, height } = this.canvas
    return { width: Math.round(width * share), height: Math.round(height * share) }
  }
  /** Milliseconds the program itself needs per picture, without the work of the graphics chip. */
  get effort(): number { return this.#effort }
  /** In how many strips the scene is drawn. 1: in one go, because the chip is fast enough. */
  get sliced(): number { return this.#slices.count }
  /** Panels over the picture: the camera centers on what is left free. */
  setCover(cover: Cover): void {
    this.#cover = cover
    this.camera.setPicture(this.#size.x, this.#size.y, cover)
  }
  setQuality(choice: QualityChoice): void {
    this.#choice = choice
    this.#pace = new Pace(this.#autoFrom)
    this.#calm.forget()
    this.#useQuality(choice === 'auto' ? this.#autoFrom : choice, 1)
  }
  /** FSR 1: the scene is drawn with fewer pixels and enlarged with sharp edges. */
  setUpscale(on: boolean): void {
    if (on === this.#upscale) return
    this.#upscale = on
    this.#buildPipeline()
    this.#resize()
  }
  /** A picture with a memory in place of smooth edges: several pictures add up to one that is finer and holds still. */
  setSteady(on: boolean): void {
    if (on === this.#wantsSteady) return
    this.#wantsSteady = on
    this.#buildPipeline()
    this.#resize()
  }
  /** Paints the whole picture in another way. Null: as usual. */
  setLook(look: PictureLook | null): void {
    if (look === this.#look) return
    this.#look = look
    this.#buildPipeline()
    this.#resize()
  }
  get look(): string | null { return this.#look?.name ?? null }
  /** How many passes the last picture took, shadows included. */
  get passes(): number { return this.#passes }
  #passes = 0
  /** Somebody who brings things of their own onto the stage, until they leave. */
  guest(): Guest {
    let mine = 0
    const guest: Guest = new Guest({
      lights: () => {
        if (this.#guestLights >= GUEST_LIGHTS[this.art]) return false
        this.#guestLights++
        mine++
        return true
      },
      left: () => {
        this.#guests.delete(guest)
        this.#guestLights -= mine
      },
    })
    this.#guests.add(guest)
    this.#scene.add(guest.group)
    return guest
  }
  #bolt: { strike: Strike; seconds: number } | null = null
  /** Lightning, now. One that comes while another one still shines takes its place. */
  strike(strike: Strike): void { this.#bolt = { strike, seconds: 0 } }
  /** How bright it is right now, 0 to 1. */
  get lightning(): number { return this.#bright }
  #storm(dt: number): SkyLight {
    const bolt = this.#bolt
    if (!bolt) return NO_LIGHTNING
    bolt.seconds += dt
    const light = skyLight(bolt.seconds, bolt.strike)
    if (light.level === 0) this.#bolt = null
    return light
  }
  /** Lands paint themselves, so they are told. Lamps, people and built things get it from the lights of the scene. */
  #lighten(light: SkyLight, inside: boolean): void {
    const mood = this.#view?.mood
    if (!mood || (light.level === 0 && this.#bright === 0)) return
    this.#bright = light.level
    this.#land?.scape.setSky?.(light)
    const here = light.level * (inside ? 0.15 : 1)
    this.#sky.color.set(mood.sky).lerp(BLUE, Math.min(1, here * 1.5))
    this.#sky.intensity += here * 2.2
    this.#sun.color.set(mood.sun).lerp(BLUE, Math.min(1, here * 1.5))
    this.#sun.intensity += here * 1.6
    this.#haze.set(mood.fog).lerp(BLUE, light.level * HAZE_LIGHT)
    this.#scene.fog!.color.copy(this.#haze)
  }
  #bright = 0
  /** What guests do to the lights and to the picture. */
  #host(dt: number, now: number): void {
    for (const guest of [...this.#guests]) guest.step(dt, now)
    const { house, shake, flash } = together(this.#guests)
    const mood = this.#view?.mood ?? null
    const inside = this.#bolt?.strike.inside ?? false
    const light = this.#storm(dt)
    if (mood && (house !== 1 || this.#house !== 1 || light.level > 0 || this.#bright > 0)) {
      this.#sun.intensity = mood.sunLevel * house
      this.#sky.intensity = mood.ambient * house
      this.#scene.environmentIntensity = this.#mirrored * house
    }
    this.#house = house
    this.#lighten(light, inside)
    this.#punch = Math.max(0, this.#punch - dt * 5)
    const throws = Math.max(shake, this.#punch * 0.6)
    const throw_ = throws * throws * this.#size.y * 0.02
    this.camera.jolt.set(Math.sin(now * 71) * throw_, Math.sin(now * 83 + 1.3) * throw_)
    this.#flash.color.value.set(flash.color)
    this.#flash.level.value = flash.level
  }
  #useQuality(of: Level | OwnQuality, fit: number): void {
    const [quality, before] = [levelOf(of), this.#spend]
    const smaller = fit !== this.#fit
    this.#fit = fit
    this.#spend = spendOf(of)
    if (quality !== this.#quality) {
      this.#quality = quality
      this.#onQuality?.(quality)
    }
    // Only another number of pixels: nothing has to be built anew.
    const { upscale, scale } = this.#spend
    if (sameSpend({ ...before, upscale, scale }, this.#spend)) {
      if (smaller || before.upscale !== upscale || before.scale !== scale) this.#resize()
      return
    }
    this.#buildPipeline()
    this.#resize()
    if (this.#view) this.setScene(this.#view)
  }

  // ---- what to show ----

  setScene(view: SceneView): void {
    const fresh = !this.#view || this.#view.size[0] !== view.size[0] || this.#view.size[1] !== view.size[1]
    this.#view = structuredClone(view)
    this.#turn = null
    this.#slices.forget()
    const { mood } = view
    this.#remember()
    for (const child of [...this.#world.children]) disposeAll(child)
    this.#shade.all = true
    this.#walls = []
    this.#props = []
    this.#awaited = { all: 0, coming: 0 }
    this.#storeys = []
    this.#swings = []
    this.#states = {}
    this.#lamps = []
    const [width, height] = view.size

    this.#scene.background = this.#haze.set(mood.fog)
    this.#scene.fog = new Fog(mood.fog, 60, 150)
    this.#renderer.toneMappingExposure = mood.exposure
    this.#sky.color.set(mood.sky)
    this.#sky.groundColor.set(mood.ground)
    this.#sky.intensity = mood.ambient
    this.#setSun(mood, width, height)
    this.#setEnvironment(mood)

    this.#setLand(view.land)
    this.setParts(view.parts ?? {})
    const floor = this.#land ? undefined : this.#catalog.get(view.floor, 'floor') ?? (this.#catalog.list('floor')[0] as { build(): Material } | undefined)
    if (floor) {
      const slab = new Mesh(new BoxGeometry(width, 0.4, height).translate(width / 2, -0.2, height / 2), floor.build())
      slab.receiveShadow = true
      this.#world.add(slab)
    }
    this.#world.add(this.#roughGround(view.difficult))
    if (view.edge) this.#world.add(edgeLine(view.size, this.#height))
    for (const { index, ...wall } of view.walls.flatMap((wall, index) => this.#pieces(wall).map((piece) => ({ ...piece, index })))) {
      const asset = this.#catalog.get(wall.asset, 'wall', 'door')
      if (!asset) continue
      const [from, to] = [new Vector2(...wall.from), new Vector2(...wall.to)]
      const object = asset.build(Math.max(0.2, from.distanceTo(to)) + wall.longer, wall.thickness)
      const height = new Box3().setFromObject(object).max.y
      const bottom = (wall.height ?? 0) * FOOT
      object.position.set((from.x + to.x) / 2, bottom, (from.y + to.y) / 2)
      object.rotation.y = -Math.atan2(to.y - from.y, to.x - from.x)
      this.#own(object, 'wall', index)
      this.#walls.push({ object, caps: capsOf(object), from, to, half: wall.thickness / 2, bottom, height, cut: 99 })
    }
    this.#setStoreys(view)
    this.#setObjects(view)
    const lamps: { x: number; y: number; info: LampInfo }[] = []
    view.props.forEach((prop, index) => {
      const asset = this.#catalog.get(prop.asset, 'prop', 'light', 'tree')
      if (!asset) return
      const object = this.#thing(asset, prop.tint, 'prop')
      const ground = this.#standsAt(prop.at, prop.height)
      object.position.set(prop.at[0], ground, prop.at[1])
      object.rotation.y = -MathUtils.degToRad(prop.turn)
      object.scale.setScalar(prop.scale)
      this.#own(object, 'prop', index)
      this.#props.push({ object, at: new Vector2(...prop.at), radius: (asset.group === 'tree' ? 1 : asset.footprint.x) * prop.scale, bottom: ground, height: asset.height * prop.scale, solid: 1 })
      // A lamp does not stand in its own light.
      if (asset.lamp) object.traverse((child) => { child.castShadow = false })
      if (asset.lamp) lamps.push({ x: prop.at[0], y: prop.at[1], info: { ...asset.lamp, height: ground + asset.lamp.height * prop.scale } })
    })
    for (const { at: [x, y], info } of [...(this.#land?.asset.lamps ?? [])].reverse()) lamps.unshift({ x, y, info })
    this.#allLamps = lamps
    lamps.slice(0, this.#spend.lamps).forEach(({ x, y, info }, i) => {
      const light = new PointLight(info.color, info.intensity * mood.lamps, info.distance, 1.8)
      light.position.set(x, info.height, y)
      if (i < this.#spend.lampShadows) {
        light.castShadow = true
        light.shadow.mapSize.set(512, 512)
        light.shadow.autoUpdate = false
        light.shadow.camera.near = 0.25
        light.shadow.bias = -0.004
        light.shadow.normalBias = 0.03
      }
      this.#world.add(light)
      // Out, until the first picture knows which ones are near.
      this.#lamps.push({ light, info, phase: i * 7.3, at: i, share: lamps.length > this.#spend.lamps ? 0 : 1 })
    })
    this.#sunny.top = Math.max(3, this.#land?.asset.top ?? 0, ...[...this.#walls, ...this.#props].map((it) => it.bottom + it.height))
    const land = this.#land?.asset
    this.#overlay.setSize(view.size, land ? { height: this.#height, open: (x, y) => land.blocks(x + 0.5, y + 0.5) === 'none' } : null)
    this.#overlay.set(this.#overlays)
    this.#sheets.setSize(view.size, land ? { height: this.#height, open: () => true } : null, this.art)
    this.camera.setBounds(view.size)
    if (fresh && !this.#inherited) {
      this.camera.yaw = MathUtils.degToRad(view.rotation ?? 45)
      this.camera.frame(view.size)
      this.camera.jump()
    }
    this.#inherited = false
  }
  /** A door opens, a table falls over: only that part of the land is made anew. */
  setParts(parts: Record<string, string>): void {
    const [land, key] = [this.#land, JSON.stringify(parts)]
    if (!land || land.parts === key) return
    land.parts = key
    land.scape.setParts?.(parts)
  }
  #setStoreys({ floors = [], stairs = [] }: SceneView): void {
    floors.forEach((floor, index) => {
      const asset = this.#catalog.get(floor.asset, 'deck')
      if (!asset) return
      const object = asset.build(floor.size, floor.thickness * FOOT, floor.height * FOOT)
      object.position.set(floor.at[0], floor.height * FOOT, floor.at[1])
      object.rotation.y = -MathUtils.degToRad(floor.turn)
      this.#own(object, 'floor', index)
      const a = MathUtils.degToRad(floor.turn)
      this.#storeys.push({ object, at: new Vector2(...floor.at), along: new Vector2(Math.cos(a), Math.sin(a)), half: [floor.size[0] / 2, floor.size[1] / 2], low: floor.height * FOOT, high: floor.height * FOOT, solid: 1, surface: asset.surface })
    })
    stairs.forEach((flight, index) => {
      const asset = this.#catalog.get(flight.asset, 'stairs')
      if (!asset) return
      const [from, to] = [new Vector2(...flight.from), new Vector2(...flight.to)]
      const long = Math.max(0.05, from.distanceTo(to))
      const object = asset.build(long, flight.width, (flight.top - flight.bottom) * FOOT)
      const along = long > 0.06 ? to.clone().sub(from).normalize() : new Vector2(0, 1)
      object.position.set((from.x + to.x) / 2, flight.bottom * FOOT, (from.y + to.y) / 2)
      object.rotation.y = -Math.atan2(along.y, along.x)
      this.#own(object, 'stairs', index)
      this.#storeys.push({ object, at: from.add(to).multiplyScalar(0.5), along, half: [long / 2, flight.width / 2], low: flight.bottom * FOOT, high: flight.top * FOOT, solid: 1, surface: asset.surface })
    })
  }
  #setObjects({ objects = [] }: SceneView): void {
    objects.forEach((thing, index) => {
      const wall = this.#catalog.get(thing.asset, 'wall', 'door')
      const asset = wall ?? this.#catalog.get(thing.asset, 'thing', 'prop')
      if (!asset) return
      const object = 'height' in asset ? this.#thing(asset, undefined, 'object') : asset.build(thing.size[0], thing.size[1])
      const bottom = wall ? thing.height * FOOT : this.#standsAt(thing.at, thing.height)
      const a = MathUtils.degToRad(thing.turn)
      if (wall) {
        const [dx, dy] = [(Math.cos(a) * thing.size[0]) / 2, (Math.sin(a) * thing.size[0]) / 2]
        const [x, y] = thing.at
        this.#walls.push({ object, caps: capsOf(object), from: new Vector2(x - dx, y - dy), to: new Vector2(x + dx, y + dy), half: thing.size[1] / 2, bottom, height: new Box3().setFromObject(object).max.y, cut: 99 })
      } else object.scale.set(thing.size[0], 1, thing.size[1])
      object.position.set(thing.at[0], bottom, thing.at[1])
      object.rotation.y = -a
      this.#own(object, 'object', index)
      const parts: Object3D[] = []
      object.traverse((child) => { if (child.userData['swing']) parts.push(child) })
      this.#states[thing.key] = thing.state
      this.#swings.push({ key: thing.key, parts, share: ajar(thing.state), object, rubble: null })
      swing(parts, ajar(thing.state))
    })
  }
  /** Doors open and close softly. "broken" leaves rubble, "unseen" nothing at all. */
  setStates(states: Readonly<Record<string, string>>): void { this.#states = { ...this.#states, ...states } }
  /** How much a hill rises here for each square, to the right and down. Cliffs do not count. */
  #lean(x: number, y: number): readonly [number, number] {
    if (!this.#land || this.#land.asset.plain?.(x, y) === false) return LEVEL
    const rise = (dx: number, dy: number) => { const it = (this.#height(x + dx, y + dy) - this.#height(x - dx, y - dy)) / 0.3; return Math.abs(it) > 1.3 ? 0 : it }
    return [rise(0.15, 0), rise(0, 0.15)]
  }
  /** Where something stands: on the ground, however high the land is there, or higher up at its own height in feet. */
  #standsAt([x, y]: readonly [number, number], height = 0): number { return Math.max(height * FOOT, height ? 0 : -9, this.#height(x, y)) }
  #height = (x: number, y: number): number => this.#land?.asset.height(x, y) ?? 0
  /** A wall without a height of its own follows the ground. Where that is uneven it goes up in steps. */
  #pieces(wall: WallView): (WallView & { longer: number })[] {
    const { from, to, thickness } = wall
    const count = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1])))
    const on = (share: number): [number, number] => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]
    const plain = this.#land?.asset.plain
    const heights = wall.height !== undefined || !plain ? [0] : Array.from({ length: count * 2 + 1 }, (_, i) => { const at = on(i / count / 2); return plain(...at) ? this.#height(...at) / FOOT : 0 })
    if (heights.every((it) => it === heights[0])) return [{ ...wall, height: wall.height ?? heights[0]!, longer: thickness }]
    return Array.from({ length: count }, (_, i) => ({ ...wall, from: on(i / count), to: on((i + 1) / count), height: Math.min(...heights.slice(i * 2, i * 2 + 3)), longer: i === 0 || i === count - 1 ? thickness : 0 }))
  }
  #setLand(id: string | undefined): void {
    if (this.#land && this.#land.asset.id === id && this.#land.quality === this.art) return
    const swaying = this.#swaying
    this.#swaying = false
    if (this.#land) {
      this.#land.scape.object.removeFromParent()
      this.#land.scape.dispose()
      this.#land = null
    }
    const asset = id === undefined ? undefined : this.#catalog.land(id)
    if (!asset) return void (swaying && this.#anew())
    this.#land = { asset, quality: this.art, scape: asset.build(this.art), parts: '{}' }
    this.#land.scape.resize?.(this.#share)
    clearing(this.#land.scape.object)
    this.#scene.add(this.#land.scape.object)
    this.#swaying = sways(this.#land.scape.object)
    if (this.#swaying !== swaying) this.#anew()
  }
  #anew(): void {
    this.#buildPipeline()
    this.#resize()
  }
  setActors(views: ActorView[]): void {
    this.#next = null
    const wanted = new Set(views.map((view) => view.id))
    for (const [id, actor] of this.#actors) {
      if (wanted.has(id)) continue
      this.#left = true
      actor.dispose()
      this.#actors.delete(id)
    }
    for (const view of views) {
      const actor = this.#actors.get(view.id)
      if (actor) {
        actor.apply(view)
        actor.place(view.at)
        if (view.facing !== undefined) actor.yaw = MathUtils.degToRad(view.facing)
      } else this.#addActor(view)
    }
    this.#highlight()
  }
  #next: readonly Pose[] | null = null
  /** Puts figures where they are at this moment, for walking that is not planned ahead. */
  pose(poses: readonly Pose[]): void {
    // A picture is on its way, strip by strip. Whoever moved now would be in two places in it, with their ears ahead of their head.
    if (this.#turn) { this.#next = poses; return }
    this.#next = null
    for (const { id, x, y, height, facing, pace, seat = null, sneaks = false, light } of poses) {
      const actor = this.#actors.get(id)
      if (!actor) continue
      actor.settle(x, y)
      actor.lift = height
      actor.down = 0
      actor.hangs = false
      actor.pace = pace
      actor.yaw = MathUtils.degToRad(facing)
      actor.sitOn(seat)
      actor.sneaks = sneaks
      if (light !== undefined) actor.view = { ...actor.view, light }
      if (!this.#glance && this.#accompanied(id)) this.camera.follow(x, y)
    }
  }
  /** How high the floors are, for squares that lie on them. In feet. */
  setFloors(floorAt: (x: number, y: number, near: number) => number): void { this.#overlay.floorAt = this.#sheets.floorAt = floorAt }
  /** How ground of the game's own looks. */
  setPaints(paints: readonly GroundPaint[]): void { this.#sheets.setPaints(paints) }
  /** The squares spread from a place, in squares: a fight begins there. Null: they are everywhere. */
  spread(ring: { at: Point2; reach: number } | null): void { this.#overlay.spread(ring) }
  setOverlays(overlays: Overlays): void {
    this.#overlays = overlays
    if (this.#view) {
      this.#overlay.set(overlays)
      this.#sheets.set(overlays.ground ?? [], overlays.raised ?? {})
    }
    this.#highlight()
  }
  hover(actor: string | null): void {
    if (actor === this.#hovered) return
    this.#hovered = actor
    this.#highlight()
  }
  /** A ring on the ground, for whoever points without a mouse. */
  setPointer(at: Point2 | null): void {
    this.#pointer.set(at)
    if (!at) this.pointing = false
  }
  /** Looks at somebody. `along`: and goes along with them from now on. */
  focus(actor: string, along = true): void {
    const found = this.#actors.get(actor)
    if (!found) return
    if (along) this.#leading = actor
    this.#glance = null
    this.camera.loose = false
    this.camera.glide(found.center.x, found.center.y)
  }
  /** Who says something right now. `mouth` is asked before each picture what their lips do. */
  setTalking(actor: string | null, mouth: (() => Mouth | null) | null = null): void {
    for (const [id, other] of this.#actors) [other.talking, other.mouth] = [id === actor, id === actor ? mouth : null]
  }
  /** Somebody does a movement of the game once. Null if they are not there or cannot do it, see `Actor.gesture`. */
  gesture(who: string, movement: string): { seconds: number; stop(): void } | null { return this.#actors.get(who)?.gesture(movement) ?? null }
  /** Somebody has set the picture with care: it stays, whoever moves. */
  still = false
  /** The camera goes along with them. */
  #accompanied(actor: string): boolean {
    return actor === this.#leading && this.follow !== 'never' && (this.follow !== 'mine' || this.#actors.get(actor)?.view.ours === true)
  }
  /** Back to whoever has the turn, as soon as they do something. Whoever looks around while others act is left alone until the next turn. */
  #accompany(actor: string): void {
    if (this.still || !this.#accompanied(actor) || (this.camera.loose && !this.#actors.get(actor)?.view.ours)) return
    this.focus(actor)
  }
  #placeOf(id: string): Place | null {
    const actor = this.#actors.get(id)
    return actor ? { x: actor.center.x, y: actor.center.y, height: Math.max(actor.lift * FOOT, this.#height(actor.center.x, actor.center.y)), tall: actor.height } : null
  }
  /** Shows somebody together with what they aim at. Nothing happens if all of it can be seen already. */
  aim({ who, at }: Aim): void {
    if (this.follow !== 'target' || this.still || this.camera.loose) return
    const from = who.map((id) => this.#placeOf(id)).filter((it) => it !== null)
    const to = at.map((it): Place | null => typeof it === 'string' ? this.#placeOf(it) : { ...it, height: Math.max((it.height ?? 0) * FOOT, this.#height(it.x, it.y)) }).filter((it) => it !== null)
    // Of whoever cannot be seen the camera gives nothing away.
    if (from.length === 0 || to.length === 0) return
    this.#glance = null
    this.#aim = { left: LINGER }
    this.camera.include([from[0]!, ...from.slice(1), ...to])
  }
  /** How high the ground is that the camera looks at. */
  #groundOf(x: number, y: number): number { return Math.max(0, this.#level, this.#height(x, y)) }
  #below(at: Point2, finder: Place | null) { return this.camera.below({ x: at.x, y: at.y, height: Math.max((at.height ?? 0) * FOOT, this.#height(at.x, at.y)), tall: 0.6 }, finder, (x, y) => this.#groundOf(x, y)) }
  /** After a shot, and after a glance at what was found, it is as the player had it. */
  #comeBack(dt: number): void {
    const lead = this.#leading === null ? null : this.#actors.get(this.#leading)
    if (this.#glance) {
      const { who, at } = this.#glance
      const place = this.#placeOf(who)
      this.#glance.left -= dt
      if (this.still || this.camera.loose || this.busy) this.#glance = null
      else if (this.#glance.left > 0) {
        const { x, y } = this.#below(at, place).at
        this.camera.glide(x, y)
      }
      else {
        this.#glance = null
        this.camera.comeBack()
        if (lead) this.camera.glide(lead.center.x, lead.center.y)
      }
      return
    }
    if (!this.#aim || this.acting || !lead?.view.ours) return
    this.#aim.left -= dt * (Number.isFinite(this.speed) ? this.speed : 1)
    if (this.#aim.left > 0) return
    this.#aim = null
    if (this.still || this.camera.loose) return
    this.camera.comeBack()
    this.camera.glide(lead.center.x, lead.center.y)
  }

  // ---- what happens ----

  /** Plays cues: the steps one after the other, the cues inside a step together. `on`: asked before every step whether it shall still go on, for whoever may want to see something else meanwhile. */
  async play(steps: Cue[][], on: () => boolean = () => true): Promise<void> {
    for (const [i, step] of steps.entries()) {
      if (this.#disposed || !on()) return
      if (this.#staged && step.some((cue) => WAITS.has(cue.type))) await this.#staged.over
      const aim = aimOf(steps, i)
      if (aim) (aim.who.forEach((id) => this.#accompany(id)), this.aim(aim))
      await Promise.all(step.map((cue) => this.#cue(cue)))
    }
    await this.#staged?.over
  }
  /** Ends every running animation at once. */
  skip(): void {
    this.#sounds = []
    this.tempo.free()
    for (const id of [...this.#rushes.keys()]) this.#endRush(id)
    this.#staged?.end()
    for (const tween of [...this.#tweens]) this.#finish(tween)
  }
  /** Everybody stops where they are right now. */
  halt(): void {
    this.#sounds = []
    this.#staged?.end()
    for (const [id, rush] of [...this.#rushes]) (rush.halted = true, this.#endRush(id))
    for (const tween of [...this.#tweens]) {
      this.#tweens.delete(tween)
      tween.done()
    }
  }
  /** Where a figure is on the ground at this moment, by its middle. */
  where(actor: string): Point2 | null {
    const found = this.#actors.get(actor)
    return found ? { x: found.center.x, y: found.center.y, height: found.lift } : null
  }
  /** `real`: so much faster than a clock on the wall, whatever the speed of the game and however slow time is on the table. */
  #tween(seconds: number, step: (t: number) => void, real?: number): Promise<void> {
    return new Promise((resolve) => {
      const tween: Tween = { t: 0, length: seconds, step, done: resolve, ...(real === undefined ? {} : { real }) }
      if (!Number.isFinite(this.speed)) {
        step(1)
        resolve()
      } else this.#tweens.add(tween)
    })
  }
  #finish(tween: Tween): void {
    this.#tweens.delete(tween)
    tween.step(1)
    tween.done()
  }
  async #act(actor: Actor, name: PoseName, usual: number, onHalf?: () => void, clip?: string, from = 0): Promise<void> {
    const seconds = (actor.figure.seconds?.[name] ?? usual) * (1 - from)
    let half = false
    const pose = { name, t: from, ...(clip === undefined ? {} : { clip }) }
    actor.acting = pose
    await this.#tween(seconds, (share) => {
      const t = pose.t = from + (1 - from) * share
      if (t >= 0.5 && !half) {
        half = true
        onHalf?.()
      }
    })
    if (actor.acting === pose) actor.acting = null
  }
  /** Says when the sounds of a cue are due that takes so long, counted from now. */
  #sound({ sounds = [] }: Cue, seconds: number, at: () => Vector3): void {
    if (this.#onSound && Number.isFinite(this.speed)) for (const sound of sounds) this.#sounds.push({ left: sound.at * seconds, sound, at })
  }
  #heard(at: Vector3): Heard {
    const { target, camera } = this.camera
    return heardFrom(at.clone().project(camera).x, Math.hypot(at.x - target.x, at.z - target.z), camera.position.distanceTo(target))
  }
  /** How a sound from there arrives, height in squares. */
  hears({ x, y, height }: { x: number; y: number; height: number }): Heard { return this.#heard(new Vector3(x, height, y)) }
  /** What somebody stands on: what lies there, then a floor above the ground, then the ground. */
  #underfoot({ center: { x, y }, lift }: Actor): string | undefined {
    const above = lift > 0.05 ? platformAt(this.#storeys, { x, y }, lift * FOOT) : null
    const square = `${Math.floor(x)},${Math.floor(y)}`
    for (const { steps, squares } of [...(this.#overlays.ground ?? [])].reverse()) if (steps !== undefined && squares.some((it) => above ? it.startsWith(`${square},`) : it === square)) return steps
    if (above) return above.surface
    const { asset } = this.#land ?? {}
    return asset?.surface?.(x, y) ?? this.#catalog.get(this.#view?.floor ?? '', 'floor')?.surface
  }
  async #cue(cue: Cue): Promise<void> {
    if (Number.isFinite(this.speed)) this.#onCue?.(cue)
    if (cue.type === 'fate') return
    if (cue.type === 'wait') return this.#tween(cue.seconds, () => {})
    if (cue.type === 'burst') {
      const spots = cue.squares.map((it) => it.split(',').map(Number))
      const middle = new Vector3(...([0, 1] as const).map((i) => spots.reduce((sum, spot) => sum + spot[i]! + 0.5, 0) / Math.max(1, spots.length)) as [number, number], 0)
      this.#sound(cue, 0.75, () => new Vector3(middle.x, 0, middle.y))
      const light = burst(cue.squares, cue.color, (x, y) => Math.max((cue.height ?? 0) * FOOT, this.#height(x, y)))
      this.#effects.add(light.object)
      await this.#tween(0.75, light.set)
      return disposeAll(light.object)
    }
    if (cue.type === 'appear') {
      this.#left = true
      this.#actors.get(cue.actor.id)?.dispose()
      const actor = this.#addActor(cue.actor)
      return this.#tween(0.5, (t) => actor.object.scale.setScalar(Math.max(0.01, ease(t))))
    }
    if (cue.type === 'projectile') return this.#shoot(cue)
    if (cue.type === 'gleam') {
      const light = gleam(cue.color)
      this.#sound(cue, 0, () => light.object.position)
      light.object.position.set(cue.at.x, Math.max((cue.at.height ?? 0) * FOOT, this.#overlay.floorAt(cue.at.x, cue.at.y, 0) * FOOT, this.#height(cue.at.x, cue.at.y)), cue.at.y)
      this.#effects.add(light.object)
      if (this.follow !== 'never' && !this.still && !this.busy && !this.camera.loose && Number.isFinite(this.speed)) {
        const finder = this.#placeOf(cue.who)
        this.#glance = { who: cue.who, at: cue.at, left: GLEAM_SECONDS, alone: !this.#below(cue.at, finder).both }
      }
      // It is there for the eye, so it does not go faster with a faster game.
      await this.#tween(GLEAM_SECONDS * (Number.isFinite(this.speed) ? Math.max(1, this.speed) : 1), light.set)
      return disposeAll(light.object)
    }
    const actor = this.#actors.get(cue.who)
    if (!actor) return
    const early = cue.type === 'strike' && cue.rush ? RAISED : 0
    // Whoever rushes off is heard when they are off.
    if (cue.type !== 'move' || !cue.rush) this.#sound(early > 0 ? { ...cue, sounds: cue.sounds?.map((it) => ({ ...it, at: Math.max(0, it.at - early) })) ?? [] } : cue, cue.type === 'strike' ? actor.figure.seconds?.[cue.style] ?? (cue.style === 'shoot' ? 0.55 : 0.5) : cue.type === 'cast' ? 0.8 : cue.type === 'posture' ? 0.35 : cue.type === 'burnt' ? BURNING.over * Math.max(1, Number.isFinite(this.speed) ? this.speed : 1) : 0, () => actor.object.position)
    if (cue.type === 'move' && !cue.push) this.#accompany(cue.who)
    switch (cue.type) {
      case 'moment': {
        const speed = Number.isFinite(this.speed) ? this.speed : 1
        const looks = this.follow !== 'never' && !this.still && !this.busy && !this.camera.loose && Number.isFinite(this.speed)
        if (looks) (this.#glance = null, this.camera.glide(actor.center.x, actor.center.y))
        const go = this.tempo.hold(cue.slow)
        // It is there to be felt, so it does not go by faster in a faster game.
        await this.#tween(cue.seconds, () => {}, Math.min(1, speed))
        go()
        const lead = this.#leading === null ? null : this.#actors.get(this.#leading)
        if (looks && lead && !this.camera.loose && !this.still) this.camera.glide(lead.center.x, lead.center.y)
        return
      }
      case 'focus':
        this.#leading = cue.who
        this.#aim = null
        if (this.still || !this.#accompanied(cue.who)) return
        // Between others it stays back, or the picture would pump. The player has it as they left it.
        if (actor.view.ours) this.camera.comeBack()
        this.focus(cue.who)
        return
      case 'turn': {
        const to = typeof cue.to === 'string' ? this.#actors.get(cue.to)?.center : cue.to
        if (to) actor.turnTo(to.x, to.y)
        return
      }
      case 'rush': return this.#bullet(cue.who, actor, cue.slow, cue.again ?? false)
      case 'shove': {
        const target = this.#actors.get(cue.target)
        if (!target) return
        actor.turnTo(target.center.x, target.center.y)
        const from = actor.object.position.clone()
        const toward = target.object.position.clone().sub(from).setY(0).normalize().multiplyScalar(0.5)
        // Whoever comes running has gathered themselves long ago.
        if (!this.#rushes.has(cue.who)) await this.#tween(0.16, () => { actor.lean = -0.14 })
        actor.lean = 0.5
        await this.#tween(0.1, (t) => actor.object.position.copy(from).addScaledVector(toward, t))
        actor.lean = 0
        // They come back by themselves while the other one flies.
        void this.#tween(0.25, (t) => actor.object.position.copy(from).addScaledVector(toward, 1 - ease(t)))
        return
      }
      case 'move': {
        if (cue.rush && !cue.push && !cue.to.hangs && !cue.to.down && !actor.down) return this.#dash(actor, cue)
        const half = actor.view.space / 2
        const { x, z } = actor.object.position
        const steps = [...(cue.through ?? []), cue.to]
        const way = smoothWay([{ x, y: z }, ...steps.map((p) => ({ x: p.x + half, y: p.y + half }))])
        const heights = [actor.lift, ...steps.map((p) => p.height ?? 0)]
        const [deep, down] = [actor.down, cue.to.down ?? 0]
        actor.hangs = cue.to.hangs ?? false
        actor.walking = !cue.push
        // A fall is quick, and climbing takes its time.
        const steep = down > deep ? (down - deep) * 0.045 : (deep - down) * 0.09
        const seconds = Math.max(way.length * (cue.push ? 0.09 : 1 / paceFor(this.march, actor.figure.seconds?.walk, actor.view.ours ?? false)), steep)
        // The legs go with the ground, also where a climb takes longer than the way is.
        const pace = cue.push || seconds === 0 ? null : Math.max(1, way.length / seconds)
        await this.#tween(seconds, (t) => {
          actor.pace = pace === null || !Number.isFinite(this.speed) ? null : pace * this.speed
          // Off the edge and then down; up the wall and then over the edge.
          const flat = down > deep ? Math.min(1, t / 0.4) : deep > down ? Math.max(0, (t - 0.6) / 0.4) : t
          const drop = way.length === 0 ? t : down > deep ? Math.max(0, (t - 0.3) / 0.7) : Math.min(1, t / 0.7)
          const here = way.at((way.length > 0 ? flat : t) * way.length)
          actor.object.position.set(here.x, actor.object.position.y, here.y)
          const at = t * (heights.length - 1)
          const [low, high] = [heights[Math.floor(at)]!, heights[Math.min(heights.length - 1, Math.floor(at) + 1)]!]
          actor.lift = low + (high - low) * (at - Math.floor(at))
          actor.down = deep + (down - deep) * (down > deep ? drop * drop : drop)
          if (!cue.push) actor.face(here.dx, here.dy)
          if (!this.#glance && this.#accompanied(cue.who)) this.camera.follow(here.x, here.y)
        })
        actor.walking = false
        actor.pace = null
        return
      }
      case 'strike': {
        const target = this.#actors.get(cue.target)
        if (target) actor.turnTo(target.center.x, target.center.y)
        if (cue.style === 'shoot' || !target) return this.#act(actor, cue.style, 0.55)
        const from = actor.object.position.clone()
        const toward = target.object.position.clone().sub(from).setY(0)
        const lunge = toward.normalize().multiplyScalar(cue.rush ? 0.4 : 0.22)
        const seconds = actor.figure.seconds?.[cue.style] ?? 0.5
        const how = this.#stagingOf(cue.staged)
        let landed = () => {}
        const hit = new Promise<void>((done) => { landed = done })
        const swing = this.#act(actor, cue.style, 0.5, () => { landed(); this.#landed(cue.target) }, cue.clip, early)
        const goes = this.#tween(seconds * (1 - early), (t) => actor.object.position.copy(from).addScaledVector(lunge, Math.sin(Math.PI * Math.min(1, t * 1.15)))).then(() => { actor.object.position.copy(from) })
        const whole = Promise.all([swing, goes])
        if (!how) return void await whole
        // What follows happens when the blow lands, and not when the arm is down again.
        const pose = actor.acting
        const between = () => ({ x: actor.center.x * 0.4 + target.center.x * 0.6, y: actor.center.y * 0.4 + target.center.y * 0.6 })
        this.#stageBlow(how, actor, target, () => Math.max(0, 0.5 - (pose?.t ?? 1)) * seconds, between, hit, whole)
        return Promise.race([hit, whole]).then(() => {})
      }
      case 'cast': {
        if (cue.at) actor.turnTo(cue.at.x, cue.at.y)
        const lights = motes(cue.color)
        lights.object.position.copy(actor.object.position)
        lights.object.scale.setScalar(Math.max(1, actor.height / 1.3))
        this.#effects.add(lights.object)
        await Promise.all([this.#act(actor, 'cast', 0.8), this.#tween(0.8, lights.set)])
        return disposeAll(lights.object)
      }
      case 'hurt': return this.#act(actor, 'hurt', 0.3)
      case 'dodge': return this.#act(actor, 'dodge', 0.35)
      case 'flash': {
        const glow = new PointLight(cue.color, 0, 5, 1.5)
        glow.position.copy(actor.object.position).setY(actor.object.position.y + actor.height * 0.7)
        const lights = motes(cue.color)
        lights.object.position.copy(actor.object.position)
        this.#effects.add(lights.object)
        await this.#tween(0.55, lights.set)
        glow.dispose()
        return disposeAll(lights.object)
      }
      case 'wave': {
        const from = { ...actor.center }
        const ring = this.#overlay.wave({ ...cue, from })
        this.#effects.add(ring.object)
        const waiting = cue.reached.flatMap((who) => { const it = this.#actors.get(who); return it && who !== cue.who ? [{ who, far: Math.hypot(it.center.x - from.x, it.center.y - from.y) }] : [] })
        const flashes: Promise<void>[] = []
        await this.#tween(WAVE_SECONDS, (t) => {
          ring.set(t)
          // Nothing begins any more when all is skipped.
          if (t < 1) for (const { who } of waiting.filter((it) => it.far <= waveAt(t) * (cue.reach + 1.5))) (waiting.splice(waiting.findIndex((it) => it.who === who), 1), flashes.push(this.#cue({ type: 'flash', who, color: cue.color })))
        })
        disposeAll(ring.object)
        await Promise.all(flashes)
        return
      }
      case 'posture':
        actor.apply({ ...actor.view, posture: cue.posture })
        return this.#tween(0.35, () => {})
      case 'burnt': return this.#burn(actor, cue)
      case 'health':
        actor.apply({ ...actor.view, health: cue.health })
        return
      case 'vanish':
        await this.#tween(0.5, (t) => actor.object.scale.setScalar(Math.max(0.01, 1 - ease(t))))
        this.#actors.delete(cue.who)
        this.#left = true
        return actor.dispose()
      case 'text':
        if (Number.isFinite(this.speed)) this.#labels.say(new Vector3(actor.object.position.x, actor.object.position.y + actor.height + 0.2, actor.object.position.z), cue.text, cue.tone, this.speed)
        return
    }
  }
  /** In lava, as in an early cartoon. */
  async #burn(actor: Actor, cue: Extract<Cue, { type: 'burnt' }>): Promise<void> {
    const end = () => {
      actor.pace = actor.acting = null
      actor.hop = 0
      actor.tall = 1
      const { remains: _, ...view } = actor.view
      actor.apply(cue.stays ? { ...view, posture: cue.stays } : { ...view, posture: 'dead', remains: 'ashes' })
    }
    // Whoever skips only wants to know how it ends.
    if (!Number.isFinite(this.speed)) return end()
    const looks = this.follow !== 'never' && !this.still && !this.busy && !this.camera.loose
    const { distance, raise } = this.camera
    // Close enough to see the eyes, with room above for the leap and the words, and later for the heap.
    if (looks) (this.#glance = null, this.camera.glide(actor.center.x, actor.center.y), this.camera.distance = Math.min(distance, Math.max(7, actor.height * 4.5)), this.camera.raise = raise + actor.height * 0.4)
    actor.nameless = true
    const from = actor.object.position.clone()
    const blaze = new Blaze(actor.height, this.art === 'low' ? 7 : 16)
    this.#effects.add(blaze.object)
    const [here, seat] = [new Vector3(), new Vector3()]
    let before = 0
    const soot: { wash?: () => void } = {}
    const cries = [...(cue.cries ?? [])]
    const say = (high: number) => { const text = cries.shift(); if (text) this.#labels.say(here.copy(actor.object.position).setY(actor.object.position.y + high), text, 'grave', 1) }
    const over = cue.stays ? SINGED : BURNING.over
    // It is there to be laughed at, so it does not go by faster in a faster game.
    await this.#tween(over, (t) => {
      const now = t * over
      const at = scorchedAt(now)
      const passed = now - before
      actor.object.position.set(from.x + at.x, actor.object.position.y, from.z + at.y)
      actor.hop = at.up
      actor.tall = at.tall
      actor.pace = at.does === 'runs' ? PANIC : null
      actor.acting = at.does === 'flies' ? { name: 'hurt', t: 0.5 } : null
      if (at.does === 'runs') actor.face(at.way.x, at.way.y)
      const eye = this.camera.camera.position
      if (at.does === 'stares') actor.turnTo(eye.x, eye.z)
      if (before < BURNING.leaps && now >= BURNING.leaps) say(actor.height + 0.5)
      if (now >= BURNING.black && !soot.wash) {
        soot.wash = blacken(actor.figure.object)
        if (looks) this.camera.raise = raise
        blaze.poof(here.copy(actor.object.position).setY(actor.object.position.y + actor.height * 0.35))
      }
      if (before < BURNING.falls && now >= BURNING.falls && !cue.stays) blaze.poof(here.copy(actor.object.position).setY(actor.object.position.y + 0.1), 9, 0.34)
      if (before < BURNING.heap && now >= BURNING.heap) say(0.75)
      actor.showAshes(at.heap)
      if (at.does === 'is-gone') actor.tall = 0.001
      const back = actor.body.rotation.y + Math.PI
      const ground = here.copy(actor.object.position).setY(actor.object.position.y + at.up)
      blaze.burn(ground, at.burns ? { x: Math.sin(back), y: Math.cos(back) } : null, now)
      blaze.step(passed, at.burns ? seat.copy(ground).setY(ground.y + actor.figure.height * 0.6) : null)
      // The eyes come down with the face, and lie on the heap in the end.
      const face = faceOf(actor, eye)
      const top = actor.object.position.y + 0.27 * Math.max(0.7, actor.view.space)
      if (at.heap > 0) face.set(actor.object.position.x, Math.max(top, MathUtils.lerp(actor.object.position.y + actor.figure.height * 0.94, top, Math.min(1, (now - BURNING.falls) / 0.22))), actor.object.position.z).addScaledVector(seat.copy(eye).sub(face).setY(0).normalize(), MathUtils.lerp(actor.figure.height * 0.19, 0.24, at.heap))
      blaze.look(face, at.eyes, eye)
      before = now
    }, Math.min(1, this.speed))
    soot.wash?.()
    actor.object.position.set(from.x, actor.object.position.y, from.z)
    disposeAll(blaze.object)
    actor.nameless = false
    end()
    // Whoever has taken the camera meanwhile keeps it.
    if (!looks) return
    this.camera.raise = raise
    if (this.camera.loose || this.still) return
    this.camera.distance = distance
    const lead = this.#leading === null ? null : this.#actors.get(this.#leading)
    if (lead) this.camera.glide(lead.center.x, lead.center.y)
  }
  /** A charge: they gather themselves, and then they are there. */
  async #dash(actor: Actor, cue: Extract<Cue, { type: 'move' }>): Promise<void> {
    const half = actor.view.space / 2
    const { x, z } = actor.object.position
    const steps = [...(cue.through ?? []), cue.to]
    const way = smoothWay([{ x, y: z }, ...steps.map((p) => ({ x: p.x + half, y: p.y + half }))])
    const heights = [actor.lift, ...steps.map((p) => p.height ?? 0)]
    const rush = this.#rushOf(cue.who, actor)
    const standing = rush.creeps === null
    const first = way.at(0)
    rush.dash = { x: first.dx, y: first.dy }
    actor.face(first.dx, first.dy)
    const run = rushSeconds(way.length)
    const speed = Number.isFinite(this.speed) ? Math.max(0.1, this.speed) : 1
    // The die that falls meanwhile goes by the clock on the wall, and this by time on the table.
    const waits = Math.max(standing ? WIND_UP / speed : 0, (cue.arrives ?? 0) - run / speed)
    if (waits > 0) {
      if (standing) actor.lean = -0.16
      const long = Math.hypot(first.dx, first.dy) || 1
      const back = standing ? 0.14 : 0
      await this.#tween(waits, (t) => { if (back > 0) actor.object.position.set(x - (first.dx / long) * back * ease(Math.min(1, t * 1.4)), actor.object.position.y, z - (first.dy / long) * back * ease(Math.min(1, t * 1.4))) }, 1)
    }
    if (rush.halted) return
    const { x: fromX, z: fromZ } = actor.object.position
    this.#awake(rush)
    this.#sound(cue, 0, () => actor.object.position)
    actor.lean = 0.42
    let gone = 0
    await this.#tween(run, (t) => {
      const far = rushAt(t, standing)
      const here = way.at(far * way.length)
      // From where they have crept to, or leaned back to.
      const rest = Math.max(0, 1 - far * 4)
      actor.object.position.set(here.x + (fromX - x) * rest, actor.object.position.y, here.y + (fromZ - z) * rest)
      const at = far * (heights.length - 1)
      const [low, high] = [heights[Math.floor(at)]!, heights[Math.min(heights.length - 1, Math.floor(at) + 1)]!]
      actor.lift = low + (high - low) * (at - Math.floor(at))
      actor.pace = LEGS
      actor.face(here.dx, here.dy)
      if (here.dx !== 0 || here.dy !== 0) rush.dash = { x: here.dx, y: here.dy }
      if (Number.isFinite(this.speed)) rush.trail.run((far - gone) * way.length)
      gone = far
      if (!this.#glance && this.#accompanied(cue.who)) this.camera.follow(here.x, here.y)
    })
    actor.pace = null
    actor.lean = 0
    rush.trail.end()
  }
  #rushOf(who: string, actor: Actor): Rushing {
    const old = this.#rushes.get(who)
    if (old) return old
    const made: Rushing = { trail: new RushTrail(actor, this.art === 'low' ? 0 : this.art === 'medium' ? 1.6 : 1), dash: { x: 0, y: 0 }, creeps: null, go: null }
    this.#effects.add(made.trail.object)
    this.#rushes.set(who, made)
    return made
  }
  /** Time goes on as usual. */
  #awake(rush: Rushing): void {
    rush.go?.()
    rush.go = rush.creeps = null
  }
  /** The blow at somebody who rushes past is over. Time picks up again. */
  #landed(who: string): void {
    const rush = this.#rushes.get(who)
    if (!rush?.go) return
    const before = rush.go
    rush.go = this.tempo.hold(LANDED)
    before()
  }
  async #bullet(who: string, actor: Actor, slow: boolean, again: boolean): Promise<void> {
    if (slow) {
      if (!Number.isFinite(this.speed)) return
      const rush = this.#rushOf(who, actor)
      this.#awake(rush)
      rush.go = this.tempo.hold(BULLET[again ? 1 : 0])
      rush.creeps = { ...actor.center, for: 0 }
      return
    }
    const rush = this.#rushes.get(who)
    if (!rush?.creeps) return
    const { x, y } = rush.creeps
    const from = { ...actor.center }
    this.#awake(rush)
    rush.trail.end()
    actor.pace = null
    actor.lean = 0
    // Nobody rushes on: back to the square they have got to.
    return this.#tween(0.15, (t) => actor.object.position.set(from.x + (x - from.x) * t, actor.object.position.y, from.y + (y - from.y) * t))
  }
  #endRush(who: string): void {
    const rush = this.#rushes.get(who)
    if (!rush) return
    this.#awake(rush)
    rush.trail.dispose()
    this.#rushes.delete(who)
    const actor = this.#actors.get(who)
    if (actor) (actor.pace = null, actor.lean = 0)
  }
  #runOn(dt: number): void {
    for (const [who, rush] of this.#rushes) {
      const actor = this.#actors.get(who)
      if (!actor) { this.#endRush(who); continue }
      if (rush.creeps) {
        const { creeps, dash } = rush
        const long = Math.hypot(dash.x, dash.y)
        const standing = actor.view.posture === 'standing'
        creeps.for += standing ? dt : 0
        const far = long === 0 ? 0 : creptAfter(creeps.for) / long
        actor.object.position.x = creeps.x + dash.x * far
        actor.object.position.z = creeps.y + dash.y * far
        actor.pace = standing && long > 0 ? LEGS : null
        actor.lean = standing ? 0.3 : 0
      }
      if (!rush.trail.step(dt) && !rush.creeps) this.#endRush(who)
    }
  }
  async #shoot(cue: Extract<Cue, { type: 'projectile' }>): Promise<void> {
    const shooter = this.#actors.get(cue.from)
    if (!shooter) return
    const target = typeof cue.to === 'string' ? this.#actors.get(cue.to) : null
    const from = new Vector3(shooter.object.position.x, shooter.object.position.y + shooter.height * 0.65, shooter.object.position.z)
    const to = target ? new Vector3(target.object.position.x, target.object.position.y + target.height * 0.55 * (1 - target.fallen * 0.7), target.object.position.z)
      : typeof cue.to === 'string' ? from.clone() : new Vector3(cue.to.x, 0.4 + Math.max((cue.to.height ?? 0) * FOOT, this.#height(cue.to.x, cue.to.y)), cue.to.y)
    if (cue.look === 'ray') {
      this.#sound(cue, 0, () => to)
      const ray = beam(from, to, cue.color)
      this.#effects.add(ray.object)
      await this.#tween(0.4, (t) => ray.fade(1 - t * t))
      return disposeAll(ray.object)
    }
    const thing = projectile(cue.look, cue.color)
    this.#effects.add(thing)
    const arc = cue.look === 'orb' ? 0.4 : 0.12
    const length = from.distanceTo(to)
    const next = new Vector3()
    const at = (t: number, out: Vector3) => out.lerpVectors(from, to, t).setY(MathUtils.lerp(from.y, to.y, t) + Math.sin(Math.PI * t) * arc * Math.min(4, length * 0.4))
    // What burns or drips is thrown, not shot: one shall see it come.
    const seconds = Math.max(0.15, length * (cue.look === 'orb' ? 0.065 : 0.035))
    this.#sound(cue, seconds, () => to)
    const how = target ? this.#stagingOf(cue.staged) : null
    let gone = 0
    let waves = 0
    const flies = this.#tween(seconds, (t) => {
      gone = t
      at(t, thing.position)
      if (t < 0.99) thing.lookAt(at(Math.min(1, t + 0.02), next))
      if (how && t * length > (waves + 1) * 0.55 && t < 1) (waves++, this.#ripple(thing))
    })
    if (how) this.#stageBlow(how, shooter, target!, () => (1 - gone) * seconds, () => ({ x: thing.position.x, y: thing.position.z }), flies, flies)
    await flies
    disposeAll(thing)
  }

  #ripple(behind: Object3D): void {
    const ring = ripple()
    ring.object.position.copy(behind.position)
    ring.object.quaternion.copy(behind.quaternion)
    this.#effects.add(ring.object)
    void this.#tween(0.16, ring.set).then(() => disposeAll(ring.object))
  }
  /** What is to be done with a blow that asks for it. Null: nothing. */
  #stagingOf(staged: Staged | undefined): Staging | null {
    if (staged === undefined || this.#staged || !Number.isFinite(this.speed)) return null
    if (typeof staged === 'object') return staged
    if (this.criticals === 'none') return null
    const how = staged === 'near' ? NEAR : this.criticals === 'great' ? GREAT : SHORT
    // The long one is there to be enjoyed. The others keep up with a faster game.
    return how === GREAT ? how : { ...how, seconds: how.seconds / Math.max(1, this.speed), after: how.after / Math.max(1, this.speed) }
  }
  /** A blow in slow motion, with the camera around it. `left`: how long it still takes until it lands, in the time of the table. `hit`: it lands. `rest`: the arm is down again. */
  #stageBlow(how: Staging, from: Actor, to: Actor, left: () => number, middle: () => { x: number; y: number }, hit: Promise<unknown>, rest: Promise<unknown>): void {
    const { camera } = this
    const wanted = this.follow !== 'never' && (this.follow !== 'mine' || from.view.ours === true)
    const back = wanted && !this.still && !this.busy && !camera.loose && !camera.held ? camera.push(true) : null
    const fly = back && flightOf(camera.shown(), this.#placeOf(from.view.id) ?? from.center, this.#placeOf(to.view.id) ?? to.center, how, [...this.#actors.values()].filter((it) => it !== from && it !== to && it.object.visible).map((it) => it.center), (at, rotation) => this.#freeAt(at.x, at.y, rotation, how.tilt))
    const seconds = atLeast(how.seconds, left() / this.speed)
    let gone = 0
    let [last, near] = [0, Infinity]
    const look = (share: number) => {
      if (!fly) return
      const shot = fly(share, middle())
      const time = performance.now() / 1000
      near = keepInside(shot.zoom, this.#freeAt(shot.at[0], shot.at[1], shot.rotation, shot.tilt), Math.min(near, shot.zoom), last === 0 ? 0 : time - last)
      last = time
      if (share > 0.5) now.around = { x: shot.at[0], y: shot.at[1] }
      shot.zoom = near
      // On a slope it must not get into the ground.
      for (let more = 0; more < 12 && this.#inGround(shot); more++) shot.tilt = Math.min(70, shot.tilt + 5)
      camera.put(shot)
    }
    let go = this.tempo.hold(() => rateFor(left() / this.speed, (1 - gone) * seconds))
    let ended = false
    const now: Blow = { over: rest, around: null, end: () => { ended = true; now.around = null; go(); back?.() } }
    this.#staged = now
    const approach = this.#tween(seconds, (t) => { if (!ended && t < 1) look(gone = t) }, 1)
    const over = (async () => {
      await hit
      go()
      if (ended) return
      const at = new Vector3(to.object.position.x, to.object.position.y + to.height * 0.6, to.object.position.z)
      const along = at.clone().sub(from.object.position).setY(0).normalize()
      at.addScaledVector(along, -0.25)
      const light = sparks('#ffd9a0', along)
      light.object.position.copy(at)
      this.#effects.add(light.object)
      void this.#tween(0.4, light.set).then(() => disposeAll(light.object))
      this.#punch = 0.8
      go = this.tempo.hold(0.3)
      const share = gone
      await this.#tween(how.after, (t) => { if (!ended) look(share + t * 0.35) }, 1)
      go()
      back?.()
      now.around = null
      await Promise.all([rest, approach])
    })().finally(() => { if (this.#staged === now) this.#staged = null })
    now.over = over
  }
  /** A thing right before the camera, while it looks at a blow: a lamp, a pillar. */
  #beforeBlow({ x, y }: { x: number; y: number }): boolean {
    const around = this.#staged?.around
    if (!around) return false
    const eye = this.camera.camera.position
    const [wx, wy] = [eye.x - around.x, eye.z - around.y]
    const long = Math.hypot(wx, wy)
    const ahead = ((x - around.x) * wx + (y - around.y) * wy) / long
    return ahead > 0.9 && ahead < long + 0.5 && Math.abs((x - around.x) * wy - (y - around.y) * wx) / long < 0.8
  }
  /** How far the camera can go back from there until a wall is in its way, in squares along its line of sight. */
  #freeAt(x: number, y: number, rotation: number, tilt: number): number {
    const [turn, down] = [MathUtils.degToRad(rotation), MathUtils.degToRad(tilt)]
    const [dx, dy, floor] = [Math.sin(turn), Math.cos(turn), this.#groundOf(x, y) + 0.5]
    let free = Infinity
    for (const { from, to, bottom, height } of this.#walls) {
      const [wx, wy] = [to.x - from.x, to.y - from.y]
      const cross = dx * wy - dy * wx
      if (Math.abs(cross) < 1e-6) continue
      const far = ((from.x - x) * wy - (from.y - y) * wx) / cross
      const along = ((from.x - x) * dy - (from.y - y) * dx) / cross
      const up = floor + far * Math.tan(down)
      if (far > 0 && along >= -0.02 && along <= 1.02 && up >= bottom && up < bottom + height) free = Math.min(free, far / Math.cos(down))
    }
    return free
  }
  #inGround({ at, rotation, tilt, zoom }: CameraReport | Omit<CameraReport, 'eye'>): boolean {
    const [turn, down] = [MathUtils.degToRad(rotation), MathUtils.degToRad(tilt)]
    const flat = Math.cos(down) * zoom
    return this.#groundOf(at[0], at[1]) + Math.sin(down) * zoom < this.#height(at[0] + Math.sin(turn) * flat, at[1] + Math.cos(turn) * flat) + 0.5
  }

  // ---- what is under the pointer ----

  pick(clientX: number, clientY: number, things = false): Hit {
    const box = this.canvas.getBoundingClientRect()
    this.#ray.setFromCamera(new Vector2(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1), this.camera.camera)
    const hit: Hit = { square: null, point: null, actor: null, thing: null }
    const bare = this.#onGround()
    const ground = this.#onStorey(bare)
    if (ground && this.#view) {
      hit.point = ground.y > 0.05 && ground !== bare ? { x: ground.x, y: ground.z, height: ground.y / FOOT } : { x: ground.x, y: ground.z }
      if (ground.x >= 0 && ground.z >= 0 && ground.x < this.#view.size[0] && ground.z < this.#view.size[1]) hit.square = { x: Math.floor(ground.x), y: Math.floor(ground.z) }
    }
    let nearest = Infinity
    const bounds = new Box3()
    const at = new Vector3()
    for (const actor of this.#actors.values()) {
      if (actor.hidden) continue
      const { x, y, z } = actor.object.position
      const r = actor.view.space * 0.36
      const h = Math.max(0.35, actor.height * (1 - actor.fallen * 0.75))
      if (!this.#ray.ray.intersectBox(bounds.set(new Vector3(x - r, y, z - r), new Vector3(x + r, y + h, z + r)), at)) continue
      // The dead are only found when nobody else is there.
      const distance = at.distanceTo(this.#ray.ray.origin) + (actor.view.posture === 'dead' ? 100 : 0)
      if (distance < nearest) {
        nearest = distance
        hit.actor = actor.view.id
      }
    }
    if (things) {
      const objects = [...new Set([...this.#walls.map((w) => w.object), ...this.#props.map((p) => p.object), ...this.#storeys.filter((s) => s.solid > 0.6).map((s) => s.object), ...this.#world.children.filter((c) => (c.userData['thing'] as Hit['thing'] | undefined)?.kind === 'object')])]
      for (const { object, point } of this.#ray.intersectObjects(objects, true)) {
        let owner: Object3D | null = object
        while (owner && !owner.userData['thing']) owner = owner.parent
        if (!owner || point.y - owner.position.y > ((object.userData['cut'] as number | undefined) ?? 99)) continue
        hit.thing = owner.userData['thing'] as Hit['thing']
        break
      }
    }
    return hit
  }
  /** The floor that is hit first, if it is not one that has made way. */
  #onStorey(ground: Vector3 | null): Vector3 | null {
    const { ray } = this.#ray
    let best = ground
    for (const [hit] of this.#storeys.filter((s) => s.solid > 0.6).map((s) => this.#ray.intersectObject(s.object, true).filter((h) => (h.face?.normal.y ?? 0) > 0.5))) {
      if (hit && (!best || hit.point.distanceTo(ray.origin) < best.distanceTo(ray.origin))) best = hit.point
    }
    return best
  }
  /** Where the ray meets the ground. On hilly land it walks along the ray until it is below. */
  #onGround(): Vector3 | null {
    const { ray } = this.#ray
    const flat = (y: number) => ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -y), new Vector3())
    if (!this.#land) return flat(0)
    const [from, to] = [flat(3), flat(-0.4)]
    if (!from || !to) return null
    const [at, steps] = [new Vector3(), 60]
    for (let i = 0; i <= steps; i++) {
      at.lerpVectors(from, to, i / steps)
      // The water carries the pointer, and squares are found on its surface.
      if (at.y > Math.max(0, this.#height(at.x, at.z))) continue
      // Between this step and the one before it goes in. Halved a few times, that is exact.
      let [above, below] = [Math.max(0, i - 1) / steps, i / steps]
      for (let j = 0; j < 7; j++) {
        const middle = (above + below) / 2
        at.lerpVectors(from, to, middle)
        if (at.y <= Math.max(0, this.#height(at.x, at.z))) below = middle
        else above = middle
      }
      return at.lerpVectors(from, to, below)
    }
    return at
  }
  /** Where a creature is on the screen, for HTML beside it. */
  screenOf(actor: string): { x: number; y: number } | null {
    const found = this.#actors.get(actor)
    if (!found) return null
    const at = new Vector3(found.object.position.x, found.object.position.y + found.height * 0.6, found.object.position.z).project(this.camera.camera)
    const box = this.canvas.getBoundingClientRect()
    return { x: box.left + (at.x * 0.5 + 0.5) * box.width, y: box.top + (-at.y * 0.5 + 0.5) * box.height }
  }
  /** The place just above the head of a creature in the window, for what it says. */
  overHead(id: string): { x: number; y: number } | null {
    const found = this.#actors.get(id)
    if (!found || found.nameless) return null
    const at = new Vector3(found.object.position.x, found.object.position.y + found.height * 1.12, found.object.position.z).project(this.camera.camera)
    const box = this.canvas.getBoundingClientRect()
    return { x: box.left + ((at.x + 1) / 2) * box.width, y: box.top + ((1 - at.y) / 2) * box.height }
  }
  /** Where a creature is in the window, in pixels. */
  screen(id: string): { x: number; y: number } | null {
    const found = this.#actors.get(id)
    if (!found) return null
    const at = new Vector3(found.object.position.x, found.object.position.y + found.height * 0.5, found.object.position.z).project(this.camera.camera)
    const box = this.canvas.getBoundingClientRect()
    return { x: box.left + ((at.x + 1) / 2) * box.width, y: box.top + ((1 - at.y) / 2) * box.height }
  }
  /** Where a place on the ground is in the window, in pixels. */
  toScreen({ x, y, height = 0 }: Point2): { x: number; y: number } {
    const at = new Vector3(x, Math.max(0, height * FOOT, this.#height(x, y)), y).project(this.camera.camera)
    const box = this.canvas.getBoundingClientRect()
    return { x: box.left + ((at.x + 1) / 2) * box.width, y: box.top + ((1 - at.y) / 2) * box.height }
  }
  /** From which of these angles of the camera nothing hides whoever stands there. The first is taken if it does. Single things around them don't count: `clear` takes them away. */
  sideFor({ x, y, height = 0 }: Point2, { tall, reach, eye }: { tall: number; reach: number; eye: number }, angles: readonly number[]): number {
    const things = [...(this.#land ? [this.#land.scape.object] : []), ...this.#walls.map((w) => w.object)]
    return openSide(things, { at: new Vector3(x, Math.max(0, height * FOOT, this.#height(x, y)), y), tall, reach, eye }, angles)
  }
  /** Waits until a few more frames are on the screen. For screenshots and tests. */
  async settle(frames = 3): Promise<void> {
    const until = this.#frames + frames
    while (this.#frames < until && !this.#disposed) await new Promise((resolve) => setTimeout(resolve, 10))
  }
  /** The whole scene straight from above, without people, `scale` pixels for each square. North is up. For the player's map. */
  async fromAbove(scale = 24): Promise<HTMLCanvasElement> {
    if (!this.#view) throw new Error('There is no scene.')
    const [wide, deep] = this.#view.size
    const [width, height] = [Math.round(wide * scale), Math.round(deep * scale)]
    const camera = new OrthographicCamera(-wide / 2, wide / 2, deep / 2, -deep / 2, 1, 200)
    // Not so high that the fog gets in between.
    const eye = Math.min(55, this.#sunny.top + 20)
    camera.up.set(0, 0, -1)
    camera.position.set(wide / 2, eye, deep / 2)
    camera.lookAt(wide / 2, 0, deep / 2)
    camera.updateMatrixWorld()
    const target = new RenderTarget(width, height, { type: HalfFloatType, samples: 4 })
    const hidden = [...[...this.#actors.values()].map((actor) => actor.object), this.#effects, this.#sheets.object, this.#overlay.object, this.#pointer.object].filter((it) => it.visible)
    await this.#renderer.setAnimationLoop(null)
    this.#turn = null
    try {
      for (const it of hidden) it.visible = false
      this.#clearing.shut()
      this.#aimSun(this.#sunny.whole)
      // What makes way for the camera takes a moment.
      for (let i = 0; i < 20; i++) this.#land?.scape.update(this.#clock.getElapsed() + i / 10, camera as never, [], [])
      this.#lookAround()
      this.#renderer.setRenderTarget(target)
      this.#renderer.render(this.#scene, camera)
      this.#renderer.setRenderTarget(null)
      const light = (await this.#renderer.readRenderTargetPixelsAsync(target, 0, 0, width, height)) as unknown as Uint16Array
      return developed(light, width, height, this.backend === 'WebGL 2')
    } finally {
      for (const it of hidden) it.visible = true
      this.#sunny.now = null
      target.dispose()
      void this.#renderer.setAnimationLoop(() => this.#frame())
    }
  }
  /** Draws nothing for a while, because something else covers the picture and needs the graphics chip. */
  rest(on: boolean): void { if (!this.#disposed) void this.#renderer.setAnimationLoop(on ? null : () => this.#frame()) }
  /** What draws here, in the words of the driver. Browsers may say little. */
  get chip(): string | null {
    const { device, gl } = this.#renderer.backend as unknown as { device?: { adapterInfo?: { vendor?: string; architecture?: string; description?: string } }; gl?: WebGL2RenderingContext }
    const { vendor, architecture, description } = device?.adapterInfo ?? {}
    if (device) return [vendor, architecture, description].filter(Boolean).join(' ') || null
    return gl ? String(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)) : null
  }
  /** For trying out what happens then. */
  loseGraphics(): void {
    const { gl } = this.#renderer.backend as unknown as { gl?: WebGL2RenderingContext }
    const lose = gl?.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    else this.#renderer.onDeviceLost({ api: this.backend, message: 'Lost on purpose', reason: null, originalEvent: null } as never)
  }
  dispose(): void {
    this.#disposed = true
    this.#turn = null
    for (const guest of [...this.#guests]) guest.leave()
    this.skip()
    void this.#renderer.setAnimationLoop(null)
    this.#observer.disconnect()
    try {
      for (const actor of this.#actors.values()) actor.dispose()
      this.#land?.scape.dispose()
      this.#sheets.dispose()
      this.#letGo()
      for (const room of this.#rooms.values()) room.dispose()
      this.#renderer.dispose()
    } catch (error) {
      // What was on a lost chip is gone already.
      if (!this.#lost) throw error
    }
    this.canvas.remove()
    this.#labels.element.remove()
  }

  // ---- inside ----

  #own(object: Object3D, kind: ThingKind, index: number): void {
    object.userData['thing'] = { kind, index }
    object.traverse((child) => { child.castShadow = child.receiveShadow = true })
    this.#world.add(object)
  }
  /** A thing of the scene. One whose file is on its way is an empty place until then. */
  #thing(asset: PropAsset, tint: string | undefined, kind: 'prop' | 'object' | 'ghost'): Object3D {
    const color = tint === undefined || !asset.tints ? null : new Color(tint)
    const dress = (it: Object3D) => it.traverse((child) => {
      if (color) child.userData['tint'] = color
      if (kind !== 'ghost') { child.castShadow = !(asset.lamp && kind === 'prop'); child.receiveShadow = true }
    })
    const coming = asset.loading?.()
    if (!coming) { const object = asset.build(); dress(object); return object }
    const [place, awaited] = [new Group(), this.#awaited]
    if (kind !== 'ghost') { awaited.all++; awaited.coming++ }
    void coming.catch(() => {}).then(() => {
      if (kind !== 'ghost') awaited.coming--
      if (!place.parent) return
      const object = asset.build()
      dress(object)
      setOnAll(object, 'solid', (place.userData['solid'] as number | undefined) ?? 1)
      place.add(object)
      this.#shade.all = true
    })
    return place
  }
  /** What somebody holds and has not put down yet. It is only looked at: nobody can point at it. */
  setGhost(prop: PropView | null): void {
    const asset = prop ? this.#catalog.get(prop.asset, 'prop', 'light', 'tree') : undefined
    const key = asset ? `${prop!.asset} ${prop!.tint ?? ''}` : ''
    if (this.#ghost && this.#ghost.key !== key) { disposeAll(this.#ghost.object); this.#ghost = null }
    if (!prop || !asset) return
    if (!this.#ghost) {
      this.#ghost = { key, object: this.#thing(asset, prop.tint, 'ghost') }
      this.#scene.add(this.#ghost.object)
    }
    const { object } = this.#ghost
    object.position.set(prop.at[0], this.#standsAt(prop.at, prop.height), prop.at[1])
    object.rotation.y = -MathUtils.degToRad(prop.turn)
    object.scale.setScalar(prop.scale)
  }
  #addActor(view: ActorView): Actor {
    const actor = new Actor(view, this.#catalog)
    this.#actors.set(view.id, actor)
    if (this.#onStep) actor.onStep = (gait) => {
      if (actor.object.visible && this.speed > 0 && Number.isFinite(this.speed)) this.#onStep?.({ who: actor.view, gait, surface: this.#underfoot(actor), leads: actor === this.#actors.get(this.#leading ?? ''), ...this.#heard(actor.object.position) })
    }
    this.#scene.add(actor.object)
    return actor
  }
  #highlight(): void {
    const { active, marked, notes = {} } = this.#overlays
    const colors = Object.keys(notes).length > 0 ? this.#labels.colors() : { good: '', bad: '' }
    for (const [id, actor] of this.#actors) {
      const mark = notes[id] ?? null
      // Whoever has a ring that says what happens to them needs no second one.
      actor.highlight(id === active, !mark?.fate && (marked?.includes(id) ?? false), id === this.#hovered)
      actor.mark(mark, colors)
    }
  }
  #setSun(mood: Mood, width: number, height: number): void {
    const reach = Math.hypot(width, height) / 2 + 2
    this.#sun.color.set(mood.sun)
    this.#sun.intensity = mood.sunLevel
    // In the dim light of a cave the sun hardly throws a shadow, but it costs as much as in bright day.
    this.#sun.castShadow = this.#spend.sunShadow > 0 && (this.art !== 'low' || mood.sunLevel > 0.5)
    this.#sun.shadow.autoUpdate = false
    this.#sun.shadow.mapSize.setScalar(Math.max(1, this.#spend.sunShadow))
    this.#sun.shadow.map?.dispose()
    this.#sun.shadow.map = null
    this.#sun.shadow.bias = -0.0005
    this.#sun.shadow.normalBias = 0.04
    this.#sun.shadow.radius = 3
    this.#sunny = { ...this.#sunny, now: null, whole: { x: width / 2, y: height / 2, reach }, from: mood.sunFrom }
    this.#aimSun(this.#sunny.whole)
  }
  /** Points the sun at a round piece of ground. Only what is in it, or above it, throws a shadow. */
  #aimSun(round: Round): void {
    const { whole, from, top } = this.#sunny
    this.#sunny.now = round
    // In the middle between the ground and the roofs. Of the whole scene there is no more to see anyway.
    const [lift, reach] = round === whole ? [0, whole.reach] : [top / 2, round.reach + top / 2]
    this.#sun.target.position.set(round.x, lift, round.y)
    this.#sun.position.set(...from).normalize().multiplyScalar(reach + 25).add(this.#sun.target.position)
    this.#sun.target.updateMatrixWorld()
    Object.assign(this.#sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 2 + 50 })
    this.#sun.shadow.camera.updateProjectionMatrix()
    // The old picture of the shadows belongs to another piece of ground.
    this.#sun.shadow.needsUpdate = true
  }
  /** The sun goes along with the camera, so that a large scene costs no more than what is seen of it. */
  #followSun(): void {
    if (!this.#view || !this.#sun.castShadow) return
    const { camera } = this.camera
    camera.updateMatrixWorld()
    const { x, y: height, z } = camera.position
    // Somewhat past the edge of the scene, where a landscape goes on.
    const rays = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]): Ray => { const { x: dx, y: dy, z: dz } = corner.set(i!, j!, 0.5).unproject(camera).sub(camera.position); return { from: [x + EDGE, height, z + EDGE], along: [dx, dy, dz] } })
    const seen = groundSeen(rays, [this.#view.size[0] + 2 * EDGE, this.#view.size[1] + 2 * EDGE], this.#sunny.top).map(([a, b]): [number, number] => [a - EDGE, b - EDGE])
    const round = sunRound(seen, this.#sunny.now, this.#sunny.whole)
    if (round !== this.#sunny.now) this.#aimSun(round)
  }
  /** Lights go to the lamps that are near. A light goes out, changes places, and comes up again. */
  #moveLamps(dt: number): void {
    const all = this.#allLamps
    if (all.length <= this.#lamps.length) return
    const first = this.#lamps.every((it) => it.share === 0)
    const wanted = nearestLamps(all, this.#lamps.map((it) => it.at), { x: this.camera.target.x, y: this.camera.target.z }, this.#lamps.length)
    this.#lamps.forEach((it, i) => {
      const next = wanted[i]!
      if (next !== it.at) {
        it.share = Math.max(0, it.share - dt * 3)
        if (it.share > 0) return
        const { x, y, info } = all[next]!
        Object.assign(it, { at: next, info })
        it.light.color.set(info.color)
        it.light.distance = info.distance
        it.light.position.set(x, info.height, y)
        if (it.light.castShadow) it.light.shadow.needsUpdate = true
      }
      it.share = first ? 1 : Math.min(1, it.share + dt * 3)
    })
  }
  /** A small room of glowing panels, so that metal has something to reflect. */
  #setEnvironment(mood: Mood): void {
    const known = this.#rooms.get(mood) ?? this.#makeRoom(mood)
    this.#rooms.set(mood, known)
    this.#scene.environment = known.texture
    this.#scene.environmentIntensity = this.#mirrored = 0.45
    this.#around = undefined
  }
  /** What a landscape has around it takes the place of the panels, as soon as its picture is there. */
  #lookAround(): void {
    const around = this.#land?.scape.around
    if (around === this.#around || !this.#view) return
    if (!around) { this.#setEnvironment(this.#view.mood); this.#scene.background = this.#haze; return }
    this.#around = around
    around.picture.mapping = EquirectangularReflectionMapping
    this.#scene.environment = around.picture
    this.#scene.environmentIntensity = this.#mirrored = around.level ?? 1
    this.#scene.background = around.seen ? around.picture : this.#haze
  }
  #around: LandScape['around']
  #mirrored = 0.45
  readonly #haze = new Color()
  #makeRoom(mood: Mood): RenderTarget {
    const room = new Scene()
    const panel = (color: string, level: number, x: number, y: number, z: number, size: number) => {
      const material = new MeshBasicNodeMaterial({ side: 2 })
      const c = new Color(color)
      material.colorNode = vec3(c.r, c.g, c.b).mul(level)
      const mesh = new Mesh(new PlaneGeometry(size, size), material)
      mesh.position.set(x, y, z)
      mesh.lookAt(0, 0, 0)
      room.add(mesh)
    }
    room.background = new Color(mood.ground).multiplyScalar(0.5)
    panel(mood.sky, 2, 0, 9, 0, 14)
    panel('#ffb066', 5 * mood.lamps, 8, 2, 3, 4)
    panel(mood.sun, 5, -7, 5, 5, 4)
    panel(mood.sky, 2, 0, 3, -9, 6)
    const generator = new PMREMGenerator(this.#renderer)
    const target = generator.fromScene(room, 0.05)
    generator.dispose()
    room.traverse((child) => { if (child instanceof Mesh) (child.geometry.dispose(), (child.material as Material).dispose()) })
    return target
  }
  #roughGround(squares: string[]): Group {
    const group = new Group()
    const rubble = this.#catalog.get('prop.rubble', 'prop')
    if (!rubble) return group
    for (const key of squares) {
      const [x, y] = key.split(',').map(Number) as [number, number]
      const heap = rubble.build()
      heap.position.set(x + 0.5, 0, y + 0.5)
      heap.rotation.y = (x * 7 + y * 13) % 6
      heap.traverse((child) => { child.castShadow = child.receiveShadow = true })
      group.add(heap)
    }
    return group
  }
  /** One pass for the scene; everything else works on the finished picture. A second pass for the corners would make three.js
   *  build the shadows anew twice per picture, because the two would draw them in different contexts. */
  /** Colors with half the bytes, where the graphics chip can draw into them. */
  get #slim(): { internalFormat?: string } {
    if (this.backend === 'WebGL 2') return { internalFormat: 'R11F_G11F_B10F' }
    const { device } = this.#renderer.backend as unknown as { device?: { features?: { has(name: string): boolean } } }
    return device?.features?.has('rg11b10ufloat-renderable') ? { internalFormat: 'rg11b10ufloat' } : {}
  }
  #letGo(): void {
    this.#turn = null
    this.#pipeline?.dispose()
    this.#pipeline = null
    this.#small = null
    this.#steady = null
    for (const it of this.#held.splice(0)) it.dispose()
  }
  #buildPipeline(): void {
    this.#letGo()
    const { camera } = this.camera
    const level = this.#spend
    const plain = this.#look?.plain ?? false
    // Eleven, eleven and ten bits. Four samples of each pixel are a lot to carry around, and on weak chips that is what takes time.
    // Asked for by its own name: with a format that has no alpha, three.js would drop the alpha before anything is blended.
    const picture = pass(this.#scene, camera, { samples: this.#wantsSteady ? 0 : level.samples, ...(isSlim(level) ? this.#slim : {}) } as never)
    this.#held.push(picture)
    this.#drawScene = this.#byHand(picture)
    let corners: { resolutionScale: number } | null = null
    this.#setShare = (share) => {
      picture.setResolutionScale(share)
      if (corners) corners.resolutionScale = CORNERS * share
    }
    let drawn = picture.getTextureNode() as unknown as Node<'vec4'>
    // One pixel that a shader got wrong must not become a flash over half the picture.
    let bounded = clamp(drawn, 0, BRIGHTEST) as unknown as Node<'vec4'>
    let color = bounded.rgb as Node<'vec3'>
    if (!plain) {
      // Half the bytes have no room for the word of what sways. There it is without soft corners.
      if (level.cornerSamples > 0 && !(this.#swaying && isSlim(level))) {
        const occlusion = ao(picture.getTextureNode('depth') as never, null as never, camera)
        corners = occlusion
        this.#held.push(occlusion)
        occlusion.radius.value = 0.6
        occlusion.samples.value = level.cornerSamples
        const open = (occlusion.getTextureNode() as unknown as { sample(uv: unknown): { r: Node<'float'> } }).sample(screenUV).r
        // What shines does not get darker in a corner.
        const shine = smoothstep(0.25, 0.9, max(drawn.r, max(drawn.g, drawn.b)))
        let here = shine as unknown as Node<'float'>
        if (this.#swaying) {
          // Between the blades one sees the ground, and it would flicker with them.
          const beside = ([x, y]: readonly [number, number]) => (picture.getTextureNode() as unknown as { sample(uv: unknown): Node<'vec4'> }).sample(screenUV.add(this.#lens.pixel.mul(vec2(x, y)))).a
          const free = ([[2, 1], [-1, 2], [-2, -1], [1, -2], [5, -1], [1, 5], [-5, 1], [-1, -5]] as const).map(beside).reduce((least, it) => min(least, it) as unknown as Node<'float'>, drawn.a as unknown as Node<'float'>)
          here = max(here, smoothstep(0.95, 0.6, free)) as unknown as Node<'float'>
        }
        color = color.mul(mix(open, float(1), here)) as Node<'vec3'>
      }
    }
    if (this.#wantsSteady) {
      const steady = new Steady(picture as never, camera, () => color)
      this.#held.push(steady)
      this.#steady = steady
      drawn = bounded = steady.texture
      color = steady.picture.rgb as Node<'vec3'>
    }
    if (!plain) {
      if (level.bloom) {
        const shining = bloom(bounded as never, 0.35, 0.5, 1.1)
        this.#held.push(shining)
        color = color.add((shining as unknown as Node<'vec4'>).rgb) as Node<'vec3'>
      }
      // Darker corners of the picture pull the eye to the table.
      color = color.mul(float(1).sub(screenUV.sub(0.5).length().mul(1.15).pow(3).mul(0.55))) as Node<'vec3'>
    }
    // From here on the colors are those of the screen. FSR wants them so, and looks do too.
    const finish = (from: Node<'vec3'>) => (renderOutput(vec4(from, 1) as never) as unknown as Node<'vec4'>).rgb as Node<'vec3'>
    const finished = this.#paint(finish(color), picture, drawn, finish)
    const output = vec4(mix(finished, this.#flash.color, this.#flash.level), 1)
    const pipeline = new RenderPipeline(this.#renderer)
    pipeline.outputColorTransform = false
    if (this.#steady) {
      // It enlarges by itself. What several pictures were averaged into is a little soft, so it gets its edge back.
      const crisp = sharpen(output as never, 0.4 as never)
      this.#held.push(crisp as unknown as { dispose(): void })
      pipeline.outputNode = crisp as never
      if (this.#upscale) this.#small = { setSize() {}, dispose() {} }
    } else if (this.#upscale) {
      const larger = upscale(output as unknown as Node<'vec4'>, 0.6)
      pipeline.outputNode = larger.node as never
      this.#small = larger.small
      this.#held.push(larger)
    } else pipeline.outputNode = output
    this.#pipeline = pipeline
  }
  /** Takes a pass out of the hands of three.js, which would draw it together with everything else. */
  #byHand(picture: ReturnType<typeof pass>): (rows?: readonly [top: number, height: number], first?: boolean) => void {
    const it = picture as unknown as { updateBefore(frame: unknown): void; setSize(width: number, height: number): void; renderTarget: RenderTarget; autoClear: boolean }
    const draw = it.updateBefore.bind(it)
    const size = it.setSize.bind(it)
    let strip: readonly [top: number, height: number] | null = null
    it.updateBefore = () => {}
    it.setSize = (width, height) => {
      size(width, height)
      const { renderTarget: target } = it
      target.scissorTest = strip !== null
      if (strip) target.scissor.set(0, strip[0], target.width, strip[1])
    }
    return (rows, first = true) => {
      strip = rows ?? null
      // WebGL wipes only the strip, WebGPU always all of it.
      it.autoClear = first || this.backend === 'WebGL 2'
      draw({ renderer: this.#renderer })
    }
  }
  #paint(color: Node<'vec3'>, picture: ReturnType<typeof pass>, drawn: Node<'vec4'>, finish: (from: Node<'vec3'>) => Node<'vec3'>): Node<'vec3'> {
    if (!this.#look) return color
    type Texture = { sample(uv: Node<'vec2'>): Node<'vec4'> }
    const depth = picture.getTextureNode('depth') as unknown as Texture
    try {
      return this.#look.paint({
        color, uv: screenUV as unknown as Node<'vec2'>, pixel: this.#lens.pixel as unknown as Node<'vec2'>, time: time as unknown as Node<'float'>,
        at: (uv) => finish((drawn as unknown as Texture).sample(uv).rgb as Node<'vec3'>),
        depth: (uv) => perspectiveDepthToViewZ(depth.sample(uv).r as never, this.#lens.near as never, this.#lens.far as never).negate() as unknown as Node<'float'>,
      })
    } catch (error) {
      this.#onProblem?.(`The look "${this.#look.name}" failed: ${(error as Error).message}`)
      this.#look = null
      return color
    }
  }
  /** Empties the canvas, so a picture has to follow before the browser shows it. */
  #resize(): void {
    this.#due.resized = false
    this.#due.wiped()
    this.#turn = null
    this.#slices.forget()
    const width = Math.max(1, this.element.clientWidth)
    const height = Math.max(1, this.element.clientHeight)
    this.#size.set(width, height)
    const level = this.#spend
    const scale = Math.min(globalThis.devicePixelRatio || 1, this.#small ? Math.max(1, level.scale) : level.scale)
    this.#renderer.setPixelRatio(this.#small ? scale : scale * this.#fit)
    const share = this.#small ? level.upscale * this.#fit : 1
    this.#share = share
    this.#setShare(share)
    this.#land?.scape.resize?.(share)
    this.#small?.setSize(Math.max(1, Math.round(width * scale * share)), Math.max(1, Math.round(height * scale * share)))
    this.#renderer.setSize(width, height, false)
    this.camera.setPicture(width, height, this.#cover)
    // Never thinner than a pixel that is really drawn.
    const { width: across, height: down } = this.drawn
    this.#lens.pixel.value.set(1 / Math.max(1, Math.min(width, across)), 1 / Math.max(1, Math.min(height, down)))
  }
  /** Which walls and trees hide a creature or the place we look at. */
  #clearView(dt: number): void {
    const { camera, target } = this.camera
    camera.updateMatrixWorld()
    seen.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    // Whoever is not in the picture can't be hidden in it.
    const looks = [...this.#actors.values()].map((a) => a.object.position).filter((at) => seen.intersectsSphere(room.set(at, 2)))
    if (looks.length === 0) looks.push(target)
    const soft = 1 - Math.exp(-dt * 8)
    const [eye, a, b, c] = [new Vector2(camera.position.x, camera.position.z), new Vector2(), new Vector2(), new Vector2()]
    /** The part of the line of sight, from the chest up to the camera, that passes between two heights. */
    const hides = (position: Vector3, bottom: number, top: number, test: (from: Vector2, to: Vector2) => boolean): boolean => {
      a.set(position.x, position.z)
      const chest = position.y + 0.35
      const rise = camera.position.y - chest
      if (rise < 0.01 || top <= chest) return false
      b.copy(eye).sub(a)
      c.copy(b).multiplyScalar(Math.min(1, (top - chest) / rise)).add(a)
      a.addScaledVector(b, Math.max(0, Math.min(1, (bottom - chest) / rise)))
      return test(a, c)
    }
    // Floors above whoever the camera follows make way, with all that stands on them.
    const leading = this.#actors.get(this.#leading ?? this.#overlays.active ?? '')
    const eyes = camera.position
    for (const storey of this.#storeys) {
      const hidden = leading !== undefined && covers(storey, leading.object.position, eyes)
      storey.solid += ((hidden ? 0.16 : 1) - storey.solid) * soft
      if (Math.abs((storey.object.userData['solid'] ?? 1) - storey.solid) > 0.001) setOnAll(storey.object, 'solid', storey.solid)
    }
    const gone = this.#storeys.filter((s) => s.solid < 0.6)
    const onGone = (x: number, y: number, z: number) => leading !== undefined && gone.some((s) => Math.abs(y - heightOn(s, x, z)) < 0.7 && inside(s, x, z) && y > leading.object.position.y + 0.8)
    // What is not between them and the camera hides nobody. In a large scene that is nearly everything.
    const between = [...looks.map((it) => [it.x, it.z] as const), [eye.x, eye.y] as const]
    const [west, east, north, south] = [Math.min(...between.map((it) => it[0])), Math.max(...between.map((it) => it[0])), Math.min(...between.map((it) => it[1])), Math.max(...between.map((it) => it[1]))]
    const amid = (p: Vector2, q: Vector2, wide: number) => Math.max(p.x, q.x) + wide >= west && Math.min(p.x, q.x) - wide <= east && Math.max(p.y, q.y) + wide >= north && Math.min(p.y, q.y) - wide <= south
    for (const wall of this.#walls) {
      const low = amid(wall.from, wall.to, wall.half + 0.15) && looks.some((position) => !isBehind(b.set(position.x, position.z), eye, wall.from, wall.to, wall.half) && hides(position, wall.bottom, wall.bottom + wall.height, (from, to) => segmentsClose(from, to, wall.from, wall.to) < wall.half + 0.15))
      const away = wall.bottom > 0 && gone.length > 0 && onGone((wall.from.x + wall.to.x) / 2, wall.bottom, (wall.from.y + wall.to.y) / 2)
      const whole = wall.height + 0.05
      wall.cut = Math.min(wall.cut, whole)
      wall.cut += ((away ? 0 : low ? 0.45 : whole) - wall.cut) * soft
      if (wall.object.userData['cut'] !== wall.cut) setOnAll(wall.object, 'cut', wall.cut)
      for (const cap of wall.caps) cap.position.y = Math.min(wall.cut, wall.height) - 0.002
    }
    for (const prop of this.#props) {
      const away = this.#beforeBlow(prop.at) || (this.clear > 0 && Math.hypot(prop.at.x - this.camera.target.x, prop.at.y - this.camera.target.z) < this.clear) || (prop.bottom > 0.2 && gone.length > 0 && onGone(prop.at.x, prop.bottom, prop.at.y))
      prop.object.visible = !away
      if (prop.height < 1.6) continue
      const hidden = amid(prop.at, prop.at, prop.radius) && looks.some((position) => (prop.at.x - position.x) * (eye.x - position.x) + (prop.at.y - position.z) * (eye.y - position.z) > 0 && hides(position, prop.bottom, prop.bottom + prop.height, (from, to) => segmentsClose(from, to, prop.at, prop.at) < prop.radius))
      prop.solid += ((hidden ? 0.3 : 1) - prop.solid) * soft
      if (Math.abs((prop.object.userData['solid'] ?? 1) - prop.solid) > 0.001) setOnAll(prop.object, 'solid', prop.solid)
    }
    /** Pixels of a thing that is one high and one away. */
    const down = this.drawn.height / 2 / Math.tan((camera.fov * Math.PI) / 360)
    for (const actor of this.#actors.values()) {
      const { x, y, z } = actor.object.position
      actor.hidden = actor !== leading && gone.length > 0 && onGone(x, y, z)
      actor.object.visible = !actor.hidden
      actor.figure.seen?.((down * actor.height) / Math.max(0.1, camera.position.distanceTo(actor.object.position)))
    }
  }
  #frame(): void {
    const start = performance.now()
    // Not when the browser says so: that is after the last picture, and it would show an empty canvas.
    if (this.#due.resized && !this.#lost && !this.covered) this.#resize()
    if (this.#turn) return
    const half = this.calm ? this.#calm.limit : 0
    const limit = this.limit > 0 && half > 0 ? Math.min(this.limit, half) : this.limit || half
    if (!this.#due.now(start, limit)) return
    this.#clock.update()
    // Without a picture nothing goes on: nobody would see it.
    if (this.#lost || this.covered) return
    const raw = this.#clock.getDelta()
    if (this.#choice === 'auto' && this.#pace.seen(raw, limit)) this.#useQuality(this.#pace.now.level, this.#pace.now.fit)
    if (half === 0) this.#calm.seen(raw)
    const dt = Math.min(0.1, raw)
    if (this.#next) this.pose(this.#next)
    this.#run('move', () => this.#move(dt, this.#clock.getElapsed()))
    this.#renderer.updateFrame()
    if (this.#steady) {
      const { x, y } = this.#renderer.getDrawingBufferSize(this.#drawing)
      this.#steady.begin(Math.max(1, Math.floor(x * this.#share)), Math.max(1, Math.floor(y * this.#share)))
    }
    const before = this.#renderer.info.render.calls
    const finish = () => {
      this.#finishPicture(dt)
      this.#passes = this.#renderer.info.render.calls - before
      this.#frames++
    }
    const count = this.#slices.next(this.calm)
    if (count > 1) return void this.#inSlices(count, performance.now() - start, finish)
    this.#run('draw', () => {
      this.#drawScene()
      finish()
    })
    this.#effort += (performance.now() - start - this.#effort) * 0.1
    this.#time(start, raw * 1000)
  }
  /** How long the chip needs for a picture that was drawn in one go. One is timed after the other. */
  #time(start: number, since: number): void {
    if (this.#timed) return
    this.#timed = true
    void chipDone(this.#renderer).then(() => {
      this.#timed = false
      // The chip may still have been busy with the picture before. Then the time between two of them says more.
      if (!this.#turn) this.#slices.took(Math.min(since, performance.now() - start))
    })
  }
  /** The scene strip by strip. Between two of them the chip is free for the interface. */
  async #inSlices(count: number, moved: number, finish: () => void): Promise<void> {
    const turn = (this.#turn = {})
    const start = performance.now()
    let effort = moved
    const step = (work: () => void) => {
      const from = performance.now()
      this.#run('draw', work)
      effort += performance.now() - from
    }
    try {
      // Shadows and reflections are drawn with whatever is drawn first, so that is hardly a picture at all.
      const all: (readonly [number, number])[] = [[0, 1], ...strips(Math.max(1, Math.floor(this.#renderer.getDrawingBufferSize(this.#drawing).y * (this.#small ? this.#share : 1))), count)]
      let before = Promise.resolve()
      for (const [i, rows] of all.entries()) {
        step(() => this.#drawScene(rows, i === 0))
        const done = chipDone(this.#renderer)
        // One more lies ready, or the chip would stand idle in between. Not while a window is open.
        await (this.calm ? done : before)
        before = done
        if (this.#turn !== turn) return
      }
      step(finish)
      await chipDone(this.#renderer)
      this.#effort += (effort - this.#effort) * 0.1
      this.#slices.took(performance.now() - start)
    } finally {
      if (this.#turn === turn) this.#turn = null
    }
  }
  #move(passed: number, now: number): void {
    const dt = this.tempo.step(passed)
    if (this.#sounds.length > 0 && Number.isFinite(this.speed)) {
      for (const it of this.#sounds) it.left -= dt * this.speed
      const due = this.#sounds.filter((it) => it.left <= 0)
      this.#sounds = this.#sounds.filter((it) => it.left > 0)
      for (const { sound, at } of due) this.#onSound?.(sound, this.#heard(at()))
    }
    for (const tween of [...this.#tweens]) {
      const gone = !Number.isFinite(this.speed) ? dt * 1000 : tween.real === undefined ? dt * this.speed : passed * tween.real
      tween.t += gone / Math.max(0.001, tween.length)
      if (tween.t >= 1) this.#finish(tween)
      else tween.step(tween.t)
    }
    this.#runOn(dt)
    for (const actor of this.#actors.values()) {
      actor.update(dt, now)
      const { x, y } = actor.center
      actor.stand(this.#height(x, y), this.#lean(x, y))
      actor.light(this.#land?.asset)
    }
    this.#host(dt, now)
    const level = (this.#view?.mood.lamps ?? 1) * this.#house
    this.#moveLamps(dt)
    for (const { light, info, phase, share } of this.#lamps) {
      const flicker = Math.sin(now * 9 + phase) * 0.5 + Math.sin(now * 17.3 + phase * 2) * 0.3 + Math.sin(now * 4.1 + phase) * 0.4
      light.intensity = info.intensity * level * share * (1 + flicker * info.flicker)
    }
    this.#carry(dt)
    // On a hill the camera looks at the hill, not at what is inside it.
    const leading = this.#actors.get(this.#leading ?? '')
    if (leading && !this.camera.loose) this.#level = leading.lift * FOOT
    this.camera.target.y = this.#groundOf(this.camera.target.x, this.camera.target.z)
    for (const it of this.#swings) {
      const broken = this.#states[it.key] === 'broken'
      const seen = !broken && this.#states[it.key] !== 'unseen'
      if (seen !== it.object.visible) {
        it.object.visible = seen
        if (broken && !it.rubble) {
          it.rubble = this.#catalog.get('prop.rubble', 'thing', 'prop')?.build() ?? new Group()
          it.rubble.position.copy(it.object.position)
          this.#world.add(it.rubble)
        }
        if (it.rubble) it.rubble.visible = broken
      }
      const goal = ajar(this.#states[it.key] ?? '')
      if (Math.abs(goal - it.share) < 0.001) continue
      it.share += (goal - it.share) * (1 - Math.exp(-dt * 7))
      swing(it.parts, it.share)
    }
    this.#comeBack(dt)
    this.camera.update(passed, this.speed)
    this.#overlay.update(dt)
    this.#sheets.update(dt)
    this.#pointer.update(dt, this.#height)
    this.#clearView(dt)
    const ours = this.#actors.get(this.#leading ?? this.#overlays.active ?? '')
    this.#lookAround()
    this.#land?.scape.update(now, this.camera.camera, this.#lamps.map((lamp) => lamp.light),
      [...this.#actors.values()].map((actor) => ({ ...actor.center, up: actor.object.position.y, height: actor.height * (1 - actor.fallen * 0.7), leads: actor === ours, ours: actor.view.ours === true, ...this.#glowOf(actor) })))
    this.#clearing.update(this.camera.camera.position, this.#lookedAfter(ours), dt)
    if (this.#left) this.#forget()
    this.#followSun()
    this.#shadows()
  }
  /** Lights go along with those who carry them. */
  #carry(dt: number): void {
    const bearers = [...this.#actors].flatMap(([id, actor]) => (actor.view.light && actor.object.visible ? [{ id, ...actor.center, light: actor.view.light }] : []))
    this.#bearers.step(bearers, { x: this.camera.target.x, y: this.camera.target.z }, CARRIED_LIGHTS[this.art], dt)
    this.#bearers.places.forEach((it, i) => {
      const { light, shine } = (this.#carried[i] ??= this.#newCarried())
      const actor = it && this.#actors.get(it.who)
      if (!it || !actor) { light.intensity = 0; shine.show(light.color, 0); return }
      const { x, y, z } = actor.object.position
      const high = actor.height * (1 - actor.fallen * 0.7)
      light.color.set(it.color)
      light.distance = it.feet * FOOT * 2
      light.intensity = SHINE * it.level
      // A little towards the eye, so that one sees the face of whoever carries it.
      light.position.set(x + Math.sin(this.camera.yaw) * 0.45, y + high + 0.9, z + Math.cos(this.camera.yaw) * 0.45)
      shine.object.position.set(x, y + high * 0.6, z)
      shine.object.scale.setScalar(2.6)
      shine.show(light.color, 0.3 * it.level)
    })
  }
  #newCarried(): { light: PointLight; shine: ReturnType<typeof aura> } {
    const made = { light: new PointLight('#ffffff', 0, 8, 1), shine: aura() }
    this.#scene.add(made.light, made.shine.object)
    return made
  }
  #glowOf(actor: Actor): { light?: Glow } {
    const it = this.#bearers.levelOf(actor.view.id)
    if (!it) return {}
    const { r, g, b } = tint.set(it.color)
    return { light: { feet: it.feet, color: [r, g, b], level: it.level } }
  }
  /** Whom nothing may hide: whoever has the player's eye, then the party, then the others, those in the middle of the picture first. */
  #lookedAfter(leads: Actor | undefined): Looked[] {
    const { target } = this.camera
    const worth = (it: Actor) => (it === leads ? -200 : it.view.ours === true ? -100 : 0) + Math.hypot(it.center.x - target.x, it.center.y - target.z)
    return [...this.#actors].filter(([id, it]) => it.object.visible && (it === leads || it.view.ours === true || this.others.has(id)) && seen.intersectsSphere(room.set(it.object.position, 2))).sort(([, a], [, b]) => worth(a) - worth(b)).slice(0, SEEN)
      .map(([id, it]) => ({ id, x: it.object.position.x, y: it.object.position.y, z: it.object.position.z, height: it.height * (1 - it.fallen * 0.7) }))
  }
  /** three.js keeps buffers for everything it has ever drawn, until its shape or its material is thrown away. Many figures share both, and
   *  those stay for the next scene. So what is no longer in the scene is let go here. It would only be made again if it came back. */
  #forget(): void {
    this.#left = false
    const { _objects: objects, _attributes: attributes } = this.#renderer as unknown as Drawn
    const gone = (object: Object3D): boolean => {
      while (object.parent) object = object.parent
      return object !== this.#scene
    }
    for (const it of [...(objects?._renderObjects ?? [])]) if (!it.object.isQuadMesh && gone(it.object)) it.dispose()
    const kept = new Set<object>()
    for (const [object, lists] of this.#lists) if (!gone(object)) for (const list of lists) kept.add(list)
    for (const lists of this.#lists.values()) for (const list of lists) if (!kept.has(list)) attributes?.delete(list)
    this.#lists.clear()
  }
  /** Before things are thrown away: which lists of numbers belong to them that are not part of their shape, such as the places of many
   *  small lights. Whoever throws a shape away takes only its own along. */
  #remember(): void {
    this.#left = true
    for (const { object, geometry, vertexBuffers } of (this.#renderer as unknown as Drawn)._objects?._renderObjects ?? []) {
      const own = new Set<object>(Object.values(geometry?.attributes ?? {}).map((it) => ('data' in it ? it.data : it)))
      for (const list of vertexBuffers ?? []) if (!own.has(list)) this.#lists.set(object, (this.#lists.get(object) ?? new Set()).add(list))
    }
  }
  /** Which shadows are drawn anew. Those of the sun whenever somebody moves; figures that only breathe need no new one every time.
   *  A lamp throws hers in six directions, so the lamps take turns, and no single picture has to pay for all of them.
   *  Those whose light is out of the picture get none. */
  #shadows(): void {
    const shade = this.#shade
    const lights = this.#lamps.filter(({ light }) => light.castShadow).map(({ light }) => light)
    // Whoever walks out of sight throws no shadow into the picture.
    const moving = this.#tweens.size > 0 || [...this.#actors.values()].some((actor) => actor.moving && seen.intersectsSphere(room.set(actor.object.position, 4)))
    const every = this.#spend.every[moving ? 0 : 1]
    const inside = lights.map((light) => light.distance === 0 || seen.intersectsSphere(room.set(light.position, light.distance)))
    if (shade.all) {
      for (const light of [this.#sun, ...lights]) light.shadow.needsUpdate = true
      this.#shade = { age: 0, lamps: { inside, last: -1 }, all: false }
      return
    }
    shade.age++
    if (shade.age % every === 0) this.#sun.shadow.needsUpdate = true
    const turns = lampTurns(inside, shade.lamps, shade.age % every === 1 % every)
    shade.lamps = turns
    for (const i of turns.draw) lights[i]!.shadow.needsUpdate = true
  }
  /** What is done to the picture of the scene, and what brings it onto the screen. */
  #finishPicture(dt: number): void {
    this.#lens.near.value = this.camera.camera.near
    this.#lens.far.value = this.camera.camera.far
    this.#pipeline?.render()
    this.#steady?.end()
    const { active, marked, notes, strikes = [] } = this.#overlays
    this.#labels.update(dt, this.#actors.values(), this.camera.camera, this.#size.x, this.#size.y, new Set([this.#hovered, active, ...(marked ?? [])].filter((id) => id != null)), notes)
    // The middle of an arrow, on the ground.
    this.#labels.strikes(strikes.map(({ from, to, text }) => ({ text, at: this.#overlay.middle(from, to) })), this.camera.camera, this.#size.x, this.#size.y)
  }
}

/** What has to wait until a blow in slow motion is over: it moves the camera, or those who were in it. */
const WAITS: ReadonlySet<Cue['type']> = new Set(['move', 'strike', 'shove', 'projectile', 'focus', 'gleam', 'moment', 'vanish'])
interface Blow { over: Promise<unknown>; end(): void; /** What the camera flies around, as soon as it is near. */ around: { x: number; y: number } | null }
interface Tween { t: number; length: number; real?: number; step(t: number): void; done(): void }
/** How bright a carried light is, right beside it. */
const SHINE = 9
const tint = new Color()
const levelOf = (of: Level | OwnQuality): Level => (typeof of === 'string' ? of : of.from)
const capsOf = (object: Object3D): Object3D[] => { const caps: Object3D[] = []; object.traverse((child) => { if (child.userData['cap']) caps.push(child) }); return caps }
/** 0: shut, 1: open. A lever that is down counts as open. */
const ajar = (state: string): number => (state === 'open' || state === 'down' ? 1 : 0)
function swing(parts: Object3D[], share: number): void {
  for (const part of parts) {
    const { axis, shut, open } = part.userData['swing'] as { axis: 'x' | 'y' | 'z'; shut: number; open: number }
    part.rotation[axis] = shut + (open - shut) * share
  }
}
const inside = ({ at, along, half }: Storey, x: number, z: number): boolean => {
  const [dx, dz] = [x - at.x, z - at.y]
  return Math.abs(dx * along.x + dz * along.y) <= half[0] + 0.01 && Math.abs(dz * along.x - dx * along.y) <= half[1] + 0.01
}
const heightOn = ({ at, along, half, low, high }: Storey, x: number, z: number): number =>
  low + (high - low) * MathUtils.clamp(((x - at.x) * along.x + (z - at.y) * along.y) / (2 * half[0]) + 0.5, 0, 1)
/** Whether a floor lies between somebody below it and the camera. */
export function covers(storey: Storey, { x, y, z }: Vector3, eye: Vector3): boolean {
  const steps = 32
  const most = Math.min(1, (storey.high + 0.1 - y) / Math.max(0.01, eye.y - y))
  if (most <= 0) return false
  for (const chest of [0.3, 1]) {
    let before = 1
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * most
      const [px, py, pz] = [x + (eye.x - x) * t, y + chest + (eye.y - y - chest) * t, z + (eye.z - z) * t]
      const above = py - heightOn(storey, px, pz)
      // Whoever stands on it has it below the knees.
      if (above >= 0 && before < 0 && inside(storey, px, pz)) return true
      before = above
    }
  }
  return false
}
/** Light as half floats, exposed so that a map is neither dark nor pale, whatever time of day it is. */
function developed(light: Uint16Array, width: number, height: number, upsideDown: boolean): HTMLCanvasElement {
  const pixels = width * height
  const color = Float32Array.from(light, (it) => Math.max(0, DataUtils.fromHalfFloat(it)))
  const bright = Float32Array.from({ length: pixels }, (_, i) => 0.21 * color[i * 4]! + 0.72 * color[i * 4 + 1]! + 0.07 * color[i * 4 + 2]!).sort()
  const gain = 0.24 / Math.max(1e-4, bright[pixels >> 1]!)
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const picture = new ImageData(width, height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = ((upsideDown ? height - 1 - y : y) * width + x) * 4
    const to = (y * width + x) * 4
    // Bright spots, such as a fire, are kept from burning out.
    for (let c = 0; c < 3; c++) { const it = color[from + c]! * gain; picture.data[to + c] = 255 * Math.min(1, (it * (1 + it / 9)) / (1 + it)) ** (1 / 2.2) }
    picture.data[to + 3] = 255
  }
  canvas.getContext('2d')!.putImageData(picture, 0, 0)
  return canvas
}
/** Smallest distance between two segments on the ground. */
/** Whether somebody stands in front of a wall, on the same side of it as the camera. Then it can't hide them, even if they touch it. */
export function isBehind(who: Vector2, eye: Vector2, from: Vector2, to: Vector2, half: number): boolean {
  const long = Math.hypot(to.x - from.x, to.y - from.y) || 1
  const side = (at: Vector2) => ((to.x - from.x) * (at.y - from.y) - (to.y - from.y) * (at.x - from.x)) / long
  const [mine, camera] = [side(who), side(eye)]
  return Math.min(Math.abs(mine), Math.abs(camera)) > half * 0.8 && mine * camera > 0
}
export function segmentsClose(a: Vector2, b: Vector2, c: Vector2, d: Vector2): number {
  const cross = (o: Vector2, p: Vector2, q: Vector2) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
  if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return 0
  const toSegment = (p: Vector2, s: Vector2, e: Vector2) => {
    const length = s.distanceToSquared(e)
    const t = length === 0 ? 0 : MathUtils.clamp(((p.x - s.x) * (e.x - s.x) + (p.y - s.y) * (e.y - s.y)) / length, 0, 1)
    return Math.hypot(p.x - s.x - t * (e.x - s.x), p.y - s.y - t * (e.y - s.y))
  }
  return Math.min(toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b))
}
