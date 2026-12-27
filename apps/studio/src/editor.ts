// The scene being built: every change is one step that can be undone. Knows nothing about React or the stage.
import { battleMap, inMusicArea, prepare, SceneFightSchema, type MusicArea, type Prepared, type Scene, type SceneCreature } from '@fukuro/crpg'
import { inSlot, look, SLOTS, type BattleMap, type Content, type GameState, type ItemSpec, type Slot } from '@fukuro/rules'
import type { Catalog, Hit, Overlays } from '@fukuro/render'
import { blockAt, BLOCKS, draw, forget, freeKey, isBlock, isDrawn, moveBlock, put, sendOut, type BlockKind, type BlockTool, type Handle } from './blocks.ts'

export type Selection = { kind: 'creature'; key: string } | { kind: 'wall' | 'prop' | 'secret' | 'spot' | 'music' | BlockKind; index: number } | null
export type Tool =
  | { type: 'select' }
  | { type: 'creature'; entry: Omit<SceneCreature, 'key' | 'at'> }
  | { type: 'prop'; asset: string }
  | { type: 'wall'; asset: string }
  | { type: 'rough' }
  | { type: 'secret' }
  /** Draws a new area, or another piece of the area with this key. */
  | { type: 'music'; area?: string }
  | BlockTool
  | { type: 'spot'; /** A dialogue or a place of the story. */ opens: string }
type At = [number, number]
type Kind = NonNullable<Selection>['kind']
/** A thing of a scene on its way: whatever it is, it lies somewhere. */
type Carried = { key?: string; at?: number[]; from?: number[]; to?: number[]; shapes?: { at: number[] }[]; height?: number; belongsTo?: string }
interface Copied { kind: Kind; thing: Carried }
const NOT_COPIED: Kind[] = ['group', 'fight', 'patrol']
const near = (value: number, step: number) => Math.round(value / step) * step

export class Editor {
  readonly content: Content
  readonly catalog: Catalog
  scene: Scene
  /** Name of the file it came from. */
  file: string | null
  saved: Scene
  selection: Selection = null
  tool: Tool = { type: 'select' }
  hit: Hit | null = null
  /** How high the floor is that somebody works on, in feet. What they add goes there. */
  height = 0
  #past: Scene[] = []
  #future: Scene[] = []
  #listeners = new Set<() => void>()
  #version = 0
  #prepared: ({ scene: Scene } & Prepared) | null = null
  #map: { scene: Scene; map: BattleMap } | null = null
  /** A running drag: the scene before it, and where it began. */
  #drag: { before: Scene; from: { x: number; y: number }; what: 'move' | 'wall' | 'rough' | 'music' | 'corner' | 'draw' | 'block'; clear?: boolean; origin?: At; /** Which piece of an area. */ piece?: number; block?: Handle } | null = null

  constructor(content: Content, catalog: Catalog, scene: Scene, file: string | null = null) {
    this.content = content
    this.catalog = catalog
    this.scene = scene
    this.saved = scene
    this.file = file
  }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }
  version = (): number => this.#version
  #changed(): void {
    this.#version++
    for (const listener of this.#listeners) listener()
  }
  get dirty(): boolean { return this.scene !== this.saved }
  get canUndo(): boolean { return this.#past.length > 0 }
  get canRedo(): boolean { return this.#future.length > 0 }

  /** `saved`: how the scene is in the file, if it has changes already. */
  open(scene: Scene, file: string | null, saved = scene): void {
    this.scene = scene
    this.saved = saved
    this.file = file
    this.#past = []
    this.#future = []
    this.selection = null
    this.tool = { type: 'select' }
    this.height = 0
    this.#changed()
  }
  markSaved(file: string | null = this.file): void {
    this.saved = this.scene
    this.file = file
    this.#changed()
  }
  /** One undoable step. */
  edit(change: (scene: Scene) => void): void {
    const next = structuredClone(this.scene)
    change(next)
    this.#past = [...this.#past.slice(-99), this.scene]
    this.#future = []
    this.scene = next
    this.#changed()
  }
  undo(): void { this.#travel(this.#past, this.#future) }
  redo(): void { this.#travel(this.#future, this.#past) }
  #travel(from: Scene[], to: Scene[]): void {
    const scene = from.pop()
    if (!scene) return
    to.push(this.scene)
    this.scene = scene
    if (!this.#exists(this.selection)) this.selection = null
    this.#changed()
  }
  #exists(selection: Selection): boolean {
    if (!selection) return true
    return selection.kind === 'creature' ? this.scene.creatures.some((c) => c.key === selection.key) : selection.index < this.#listOf(this.scene, selection.kind).length
  }
  #listOf(scene: Scene, kind: Exclude<NonNullable<Selection>['kind'], 'creature'>): unknown[] {
    if (isBlock(kind)) return scene[BLOCKS[kind]]
    return { wall: scene.walls, prop: scene.props, secret: scene.secrets, spot: scene.spots, music: scene['music-areas'] }[kind]
  }
  select(selection: Selection): void {
    this.selection = selection
    this.tool = { type: 'select' }
    this.#changed()
  }
  use(tool: Tool): void {
    this.tool = JSON.stringify(tool) === JSON.stringify(this.tool) ? { type: 'select' } : tool
    // The round that grows stays chosen.
    if (this.tool.type !== 'select' && this.tool.type !== 'patrol') this.selection = null
    this.#changed()
  }

  // ---- creatures ----

  get creature(): SceneCreature | null {
    const { selection } = this
    return selection?.kind === 'creature' ? (this.scene.creatures.find((c) => c.key === selection.key) ?? null) : null
  }
  /** The creatures as the rules see them, for looks and numbers. */
  get prepared(): Prepared {
    if (this.#prepared?.scene !== this.scene) this.#prepared = { scene: this.scene, ...prepare(this.scene, this.content) }
    return this.#prepared!
  }
  get map(): BattleMap {
    if (this.#map?.scene !== this.scene) this.#map = { scene: this.scene, map: battleMap(this.scene, this.catalog.footprint, this.catalog.land) }
    return this.#map!.map
  }
  editCreature(key: string, change: (entry: SceneCreature) => void): void {
    this.edit((scene) => change(scene.creatures.find((c) => c.key === key)!))
  }
  #freeKey(base: string, among: { key: string }[] = this.scene.creatures): string { return freeKey(base, among) }
  /** What a creature has, written out: from its entry, or as its stat block says. */
  equipmentOf(entry: SceneCreature): ItemSpec[] {
    return entry.hero ? (entry.hero.equipment ?? []) : (entry.equipment ?? this.content.creature(entry.monster!).equipment)
  }
  /** Which entry of the equipment sits in which slot. */
  wornBy(entry: SceneCreature): Partial<Record<Slot, number>> {
    const id = this.prepared.ids[entry.key]!
    return look(this.prepared.state, this.content, (w) => {
      // Items get their ids in the order in which they are handed out.
      const own = this.prepared.gear[entry.key] ?? []
      return Object.fromEntries(SLOTS.flatMap((slot) => {
        const item = inSlot(w, id, slot)
        return item ? [[slot, own.indexOf(item.id)]] : []
      }))
    })
  }
  /** Puts something into a slot, or takes it out with null. What was there before is gone; the backpack stays. */
  wear(key: string, slot: Slot, item: ItemSpec | null): void {
    const entry = this.scene.creatures.find((c) => c.key === key)!
    const worn = this.wornBy(entry)
    const twoHanded = item && this.content.item(item.item).weapon?.hands === 'two'
    const drop = new Set([worn[slot], twoHanded && slot === 'main-hand' ? worn['off-hand'] : undefined, slot === 'off-hand' && item && this.#holdsTwoHanded(entry, worn) ? worn['main-hand'] : undefined])
    const slotOf = new Map(Object.entries(worn).map(([s, index]) => [index, s as Slot]))
    // From now on everything says where it is, so that nothing jumps into an empty hand.
    const kept = this.equipmentOf(entry).flatMap((spec, i) => (drop.has(i) ? [] : [{ ...spec, ...(slotOf.has(i) ? { slot: slotOf.get(i)! } : {}) }]))
    this.setEquipment(key, item ? [{ ...item, slot }, ...kept] : kept)
  }
  #holdsTwoHanded(entry: SceneCreature, worn: Partial<Record<Slot, number>>): boolean {
    const main = worn['main-hand']
    return main !== undefined && this.content.item(this.equipmentOf(entry)[main]!.item).weapon?.hands === 'two'
  }
  setEquipment(key: string, equipment: ItemSpec[]): void {
    this.editCreature(key, (entry) => {
      if (entry.hero) entry.hero.equipment = equipment
      else entry.equipment = equipment
    })
  }

  /** Works on another floor from now on. */
  lookAt(height: number): void {
    this.height = height
    this.selection = null
    this.#changed()
  }

  // ---- the selected thing ----

  remove(): void {
    const { selection } = this
    if (!selection) return
    this.selection = null
    this.edit((scene) => {
      if (selection.kind === 'creature') {
        scene.creatures = scene.creatures.filter((c) => c.key !== selection.key)
        for (const entry of scene.creatures) if (entry.belongsTo === selection.key) delete entry.belongsTo
        forget(scene, selection.key)
      } else if (selection.kind === 'object') {
        const [gone] = scene.objects.splice(selection.index, 1)
        forget(scene, gone!.key)
      } else this.#listOf(scene, selection.kind).splice(selection.index, 1)
    })
  }
  /** What was copied last. It outlives the scene, so that things can be carried from one to another. */
  copied: Copied | null = null
  /** Says whether there was something to copy. Groups, rounds and plans belong to people of their scene and stay there. */
  copy(): boolean {
    const { selection, scene } = this
    if (!selection || NOT_COPIED.includes(selection.kind)) return false
    const thing = selection.kind === 'creature' ? this.creature : this.#listOf(scene, selection.kind)[selection.index]
    if (!thing) return false
    this.copied = { kind: selection.kind, thing: structuredClone(thing) as Carried }
    return true
  }
  cut(): boolean {
    if (!this.copy()) return false
    this.remove()
    return true
  }
  /** Puts it down on a square, or beside where it was. */
  paste(on: { x: number; y: number } | null = this.hit?.square ?? null): void {
    if (!this.copied) return
    const { kind, thing } = structuredClone(this.copied)
    const first = thing.at ?? thing.from ?? thing.shapes?.[0]?.at
    if (!first) return
    const [dx, dy] = on ? [on.x - Math.floor(first[0]!), on.y - Math.floor(first[1]!)] : [1, 1]
    const [width, height] = this.scene.size
    const last = kind === 'creature' || kind === 'secret' || kind === 'spot' ? 1 : 0
    const move = (at: number[]) => { at[0] = Math.max(0, Math.min(width - last, at[0]! + dx)); at[1] = Math.max(0, Math.min(height - last, at[1]! + dy)) }
    for (const at of [thing.at, thing.from, thing.to, ...(thing.shapes ?? []).map((shape) => shape.at)]) if (at) move(at)
    // On the floor somebody works on. Floors, stairs and ways up know their own heights.
    if (on && !['floor', 'stairs', 'link', 'music'].includes(kind)) { if (this.height === 0) delete thing.height; else thing.height = this.height }
    if (thing.belongsTo !== undefined && !this.scene.creatures.some((c) => c.key === thing.belongsTo)) delete thing.belongsTo
    if (thing.key !== undefined) thing.key = this.#freeKey(thing.key.replace(/-\d+$/, ''), kind === 'creature' ? this.scene.creatures : (this.#listOf(this.scene, kind) as { key: string }[]))
    const index = kind === 'creature' ? 0 : this.#listOf(this.scene, kind).length
    this.edit((scene) => { (kind === 'creature' ? scene.creatures : this.#listOf(scene, kind)).push(thing as never) })
    this.select(kind === 'creature' ? { kind, key: thing.key! } : { kind, index })
  }
  duplicate(): void {
    const before = this.copied
    if (this.copy()) this.paste(null)
    this.copied = before
  }
  turn(degrees: number): void {
    const { selection } = this
    if (selection?.kind === 'object' || selection?.kind === 'place' || selection?.kind === 'floor') return this.edit((scene) => { const it = scene[BLOCKS[selection.kind as 'place']][selection.index]!; if ('turn' in it) it.turn = (it.turn + degrees + 360) % 360 })
    if (selection?.kind === 'prop') this.edit((scene) => { const prop = scene.props[selection.index]!; prop.turn = (prop.turn + degrees + 360) % 360 })
  }
  #inside(at: At): At {
    const [width, height] = this.scene.size
    return [Math.max(0, Math.min(width - 1, at[0])), Math.max(0, Math.min(height - 1, at[1]))]
  }

  // ---- the pointer ----

  point(hit: Hit | null): void {
    this.hit = hit
    if (this.#drag && hit?.point) this.#dragTo(hit)
    this.#changed()
  }
  /** Somebody gets a round to walk, and the next clicks add points to it. */
  sendOut(key: string): void {
    let index = 0
    this.edit((scene) => { index = sendOut(scene, key) })
    this.select({ kind: 'patrol', index })
    this.use({ type: 'patrol', key: this.scene.patrols[index]!.key })
  }
  /** A group of one, for others to join. */
  makeGroup(key: string): void {
    const { hero, side } = this.scene.creatures.find((c) => c.key === key)!
    this.edit((scene) => { scene.groups.push({ key: freeKey('group', scene.groups), as: (side ?? (hero ? 'heroes' : 'monsters')) === 'monsters' ? 'foe' : 'neutral', members: [key] }) })
    this.select({ kind: 'group', index: this.scene.groups.length - 1 })
  }
  /** A plan for the fights here, with one event to begin with. */
  planFight(): void {
    this.edit((scene) => { scene.fights.push(SceneFightSchema.parse({ key: freeKey('fight', scene.fights), events: [{ when: { round: 3 }, do: [{ say: 'Something stirs.' }] }] })) })
    this.select({ kind: 'fight', index: this.scene.fights.length - 1 })
  }
  /** The pointer goes down. True if this begins to drag something, so the camera stays still. `map`: seen from above, with everything that is only drawn there, and `on` says what belongs to the floor. */
  press(hit: Hit, creatureId: string | null, map?: { on: (height: number) => boolean }): boolean {
    if (!hit.point) return false
    const from = { ...hit.point }
    const { tool } = this
    if (tool.type === 'wall') {
      const origin: At = [near(from.x, 0.5), near(from.y, 0.5)]
      this.#drag = { before: this.scene, from, what: 'wall', origin }
      return true
    }
    if (tool.type === 'music') {
      this.#drag = { before: this.scene, from, what: 'music', origin: [near(from.x, 0.5), near(from.y, 0.5)] }
      return true
    }
    if (isDrawn(tool)) {
      this.#drag = { before: this.scene, from, what: 'draw' }
      return true
    }
    if (tool.type === 'rough' && hit.square) {
      this.#drag = { before: this.scene, from, what: 'rough', clear: this.scene.difficult.includes(`${hit.square.x},${hit.square.y}`) }
      this.#dragTo(hit)
      this.#changed()
      return true
    }
    if (tool.type !== 'select') return false
    const key = creatureId ? Object.entries(this.prepared.ids).find(([, id]) => id === creatureId)?.[0] : undefined
    // Areas are large. They can only be taken hold of while one of them is selected; otherwise the camera would stick to them.
    const drawing = this.selection?.kind === 'music' ? this.selection : null
    // A secret lies in or under something else, so it comes first.
    const here = (list: { at: At }[]) => (hit.square ? list.findIndex(({ at }) => Math.floor(at[0]) === hit.square!.x && Math.floor(at[1]) === hit.square!.y) : -1)
    const [secret, spot] = [here(this.scene.secrets), here(this.scene.spots)]
    const block = !key && secret < 0 && spot < 0 ? blockAt(this.scene, from.x, from.y, map?.on ?? (() => true), map !== undefined) : null
    // Furniture stands on what is only drawn, so it comes before that.
    if (block && (block.kind === 'object' || block.kind === 'passage' || !hit.thing)) {
      this.selection = { kind: block.kind, index: block.index }
      this.#drag = { before: this.scene, from, what: 'block', block }
      this.#changed()
      return true
    }
    this.selection = key ? { kind: 'creature', key } : secret >= 0 ? { kind: 'secret', index: secret } : spot >= 0 ? { kind: 'spot', index: spot } : hit.thing && (hit.thing.kind === 'wall' || hit.thing.kind === 'prop') ? { kind: hit.thing.kind, index: hit.thing.index } : null
    if (!this.selection && drawing) {
      this.selection = drawing
      return this.#grab(from)
    }
    if (this.selection) this.#drag = { before: this.scene, from, what: 'move' }
    this.#changed()
    return this.selection !== null
  }
  /** Takes a corner or the whole of a piece of a music area. */
  #grab(from: { x: number; y: number }): boolean {
    const areas = this.scene['music-areas']
    const { area } = this
    const corner = area ? area.shapes.flatMap(({ at: [cx, cy], size: [w, h], turn, round }, piece) => (turn || round ? [] : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => ({ piece, far: Math.hypot(cx + (i! * w) / 2 - from.x, cy + (j! * h) / 2 - from.y), origin: [cx - (i! * w) / 2, cy - (j! * h) / 2] as At })))).sort((a, b) => a.far - b.far)[0] : undefined
    const index = area && inMusicArea(area, from.x, from.y) ? areas.indexOf(area) : areas.findIndex((it) => inMusicArea(it, from.x, from.y))
    if (corner && corner.far < 0.8) {
      this.selection = { kind: 'music', index: areas.indexOf(area!) }
      this.#drag = { before: this.scene, from, what: 'corner', piece: corner.piece, origin: corner.origin }
    } else if (index >= 0) {
      this.selection = { kind: 'music', index }
      this.#drag = { before: this.scene, from, what: 'move', piece: areas[index]!.shapes.findIndex((shape) => inMusicArea({ ...areas[index]!, shapes: [shape] }, from.x, from.y)) }
    } else this.selection = null
    this.#changed()
    return this.selection !== null
  }
  /** The selected music area. */
  get area(): MusicArea | null { return this.selection?.kind === 'music' ? (this.scene['music-areas'][this.selection.index] ?? null) : null }
  #within(at: At): At { return [Math.max(0, Math.min(this.scene.size[0], at[0])), Math.max(0, Math.min(this.scene.size[1], at[1]))] }
  #dragTo(hit: Hit): void {
    const drag = this.#drag!
    const { x, y } = hit.point!
    const next = structuredClone(drag.before)
    if (drag.what === 'rough') {
      if (!hit.square) return
      const key = `${hit.square.x},${hit.square.y}`
      const now = new Set(this.scene.difficult)
      if (drag.clear) now.delete(key)
      else now.add(key)
      if (now.size === this.scene.difficult.length) return
      this.scene = { ...this.scene, difficult: [...now] }
      return
    }
    if (drag.what === 'wall') {
      const to: At = [near(x, 0.5), near(y, 0.5)]
      if (this.tool.type !== 'wall' || (to[0] === drag.origin![0] && to[1] === drag.origin![1])) return
      next.walls.push({ asset: this.tool.asset, from: drag.origin!, to, thickness: 1, ...(this.height === 0 ? {} : { height: this.height }) })
      this.scene = next
      return
    }
    if (drag.what === 'music' || drag.what === 'corner') {
      const [a, b] = [this.#within(drag.origin!), this.#within([near(x, 0.5), near(y, 0.5)])]
      const size: At = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]
      // Less than a square is a slip of the hand.
      if (size[0] < 1 || size[1] < 1) return
      const shape = { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as At, size }
      const areas = next['music-areas']
      const wanted = this.tool.type === 'music' ? this.tool.area : undefined
      const old = drag.what === 'corner' ? this.area : areas.find((area) => area.key === wanted)
      if (drag.what === 'corner') areas.find((area) => area.key === old!.key)!.shapes[drag.piece!] = shape
      else if (old) old.shapes.push(shape)
      else areas.push({ key: this.#freeKey('music', areas), shapes: [shape], music: {} })
      this.scene = next
      return
    }
    const [dx, dy] = [x - drag.from.x, y - drag.from.y]
    const { selection } = this
    if (drag.what === 'draw' || drag.what === 'block') {
      if (drag.block) moveBlock(next, drag.block, dx, dy)
      else if (isDrawn(this.tool)) draw(next, this.tool, this.#within([drag.from.x, drag.from.y]), this.#within([x, y]), this.height)
      if (JSON.stringify(next) !== JSON.stringify(this.scene)) this.scene = next
      return
    }
    if (selection?.kind === 'creature') {
      const entry = next.creatures.find((c) => c.key === selection.key)!
      entry.at = this.#inside([Math.round(entry.at[0] + dx), Math.round(entry.at[1] + dy)])
    } else if (selection?.kind === 'prop') {
      const prop = next.props[selection.index]!
      prop.at = this.#inside([near(prop.at[0] + dx, 0.25), near(prop.at[1] + dy, 0.25)])
    } else if (selection?.kind === 'secret' || selection?.kind === 'spot') {
      const secret = (selection.kind === 'spot' ? next.spots : next.secrets)[selection.index]!
      secret.at = this.#inside([Math.round(secret.at[0] + dx), Math.round(secret.at[1] + dy)])
    } else if (selection?.kind === 'music') {
      const shape = next['music-areas'][selection.index]!.shapes[drag.piece!]!
      shape.at = this.#within([shape.at[0] + near(dx, 0.5), shape.at[1] + near(dy, 0.5)])
    } else if (selection?.kind === 'wall') {
      const wall = next.walls[selection.index]!
      const by: At = [near(dx, 0.5), near(dy, 0.5)]
      wall.from = [wall.from[0] + by[0], wall.from[1] + by[1]]
      wall.to = [wall.to[0] + by[0], wall.to[1] + by[1]]
    }
    if (JSON.stringify(next) !== JSON.stringify(this.scene)) this.scene = next
  }
  release(): void {
    const drag = this.#drag
    this.#drag = null
    // Pressed and let go on the same spot: a place as large as a square.
    if (drag?.what === 'draw' && drag.before === this.scene && this.tool.type === 'place') return this.#put(this.tool, [drag.from.x, drag.from.y])
    if (!drag || drag.before === this.scene || JSON.stringify(drag.before) === JSON.stringify(this.scene)) {
      if (drag) this.scene = drag.before
      return this.#changed()
    }
    this.#past = [...this.#past.slice(-99), drag.before]
    this.#future = []
    if (drag.what === 'draw' && isDrawn(this.tool)) {
      const kind: BlockKind = this.tool.type === 'door' ? 'object' : this.tool.type
      return this.select({ kind, index: this.scene[BLOCKS[kind]].length - 1 })
    }
    if (drag.what === 'music') {
      const areas = this.scene['music-areas']
      const { tool } = this
      const index = tool.type === 'music' && tool.area !== undefined ? areas.findIndex((area) => area.key === tool.area) : areas.length - 1
      return this.select({ kind: 'music', index })
    }
    this.#changed()
  }
  #put(tool: BlockTool, at: At): void {
    let made: Selection = null
    this.edit((scene) => { made = put(scene, tool, at, this.height) })
    // A round goes on until somebody picks up something else.
    if (tool.type === 'patrol') { this.selection = made; this.#changed() } else this.select(made)
  }
  /** A click that dragged nothing: puts down what the tool holds. */
  click(hit: Hit): void {
    const { tool } = this
    if (!hit.point || !hit.square) return
    if (tool.type === 'object' || tool.type === 'camp' || tool.type === 'passage' || tool.type === 'patrol') return this.#put(tool, [hit.point.x, hit.point.y])
    const up = this.height === 0 ? {} : { height: this.height }
    if (tool.type === 'creature') {
      const { x, y } = hit.square
      const key = this.#freeKey((tool.entry.hero?.name ?? tool.entry.monster!.slice('creature.'.length)).toLowerCase().replace(/[^a-z0-9]+/g, '-'))
      this.edit((scene) => { scene.creatures.push({ ...structuredClone(tool.entry), key, at: [x, y], ...up }) })
      // Heroes are placed one by one, monsters in packs.
      if (tool.entry.hero) this.select({ kind: 'creature', key })
    } else if (tool.type === 'prop') {
      const { x, y } = hit.square
      this.edit((scene) => { scene.props.push({ asset: tool.asset, at: [x + 0.5, y + 0.5], ...up, turn: 0, scale: 1 }) })
    } else if (tool.type === 'secret') {
      const { x, y } = hit.square
      const key = this.#freeKey('secret', this.scene.secrets)
      this.edit((scene) => { scene.secrets.push({ key, name: 'Secret door', text: '', at: [x, y], ...up, dc: 20, range: 30, skill: 'perception' }) })
      this.select({ kind: 'secret', index: this.scene.secrets.length - 1 })
    } else if (tool.type === 'spot') {
      const { x, y } = hit.square
      const key = this.#freeKey('spot', this.scene.spots)
      this.edit((scene) => { scene.spots.push({ key, name: 'Something', at: [x, y], ...up, opens: tool.opens }) })
      this.select({ kind: 'spot', index: this.scene.spots.length - 1 })
    } else if (tool.type === 'wall') {
      this.edit((scene) => { scene.walls.push({ asset: tool.asset, from: [hit.square!.x + 0.5, hit.square!.y + 0.5], to: [hit.square!.x + 0.5, hit.square!.y + 0.5], thickness: 1 }) })
    }
  }

  overlays(showBlocked: boolean): Overlays {
    const { hit, tool, area } = this
    const zone = tool.type === 'music' || area ? this.#squaresOf(this.scene['music-areas']) : []
    const hover = tool.type !== 'select' && hit?.square ? [`${hit.square.x},${hit.square.y}`] : []
    const creature = this.creature
    return {
      active: creature ? this.prepared.ids[creature.key]! : null,
      squares: { hover, zone, found: [...this.scene.secrets, ...this.scene.spots, ...this.scene.passages].map(({ at }) => `${Math.floor(at[0])},${Math.floor(at[1])}`), ...(showBlocked ? { blocked: this.map.walls, danger: this.map.obstacles } : {}), ...(tool.type === 'rough' ? { far: this.scene.difficult } : {}), target: this.#outline() },
    }
  }
  /** Squares whose middle lies in one of these areas. */
  #squaresOf(areas: readonly MusicArea[]): string[] {
    const [width, height] = this.scene.size
    return Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)] as const).filter(([x, y]) => areas.some((area) => inMusicArea(area, x + 0.5, y + 0.5))).map(([x, y]) => `${x},${y}`)
  }
  /** Squares of the selected wall or prop. */
  #outline(): string[] {
    const { selection, scene } = this
    if (!selection || selection.kind === 'creature') return []
    if (selection.kind === 'secret') return [scene.secrets[selection.index]!.at.map(Math.floor).join(',')]
    if (selection.kind === 'spot') return [scene.spots[selection.index]!.at.map(Math.floor).join(',')]
    if (selection.kind === 'music') return this.#squaresOf([scene['music-areas'][selection.index]!])
    if (isBlock(selection.kind)) {
      if (selection.kind === 'group' || selection.kind === 'fight') return []
      const it = scene[BLOCKS[selection.kind]][selection.index]!
      const spots = 'points' in it ? it.points.map((p) => p.at) : 'from' in it ? [it.from, it.to] : [it.at]
      return spots.map(([x, y]) => `${Math.floor(x!)},${Math.floor(y!)}`)
    }
    const { land: _land, ...open } = scene
    const alone: Scene = { ...open, walls: selection.kind === 'wall' ? [scene.walls[selection.index]!] : [], props: selection.kind === 'prop' ? [scene.props[selection.index]!] : [] }
    const map = battleMap(alone, (asset) => ({ ...this.catalog.footprint(asset), blocks: 'movement' }))
    if (map.obstacles.length > 0) return map.obstacles
    const at = selection.kind === 'prop' ? scene.props[selection.index]!.at : scene.walls[selection.index]!.from
    return [`${Math.floor(at[0])},${Math.floor(at[1])}`]
  }
}
