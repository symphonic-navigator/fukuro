// The scene being built: every change is one step that can be undone. Knows nothing about React or the stage.
import { battleMap, dangerGaps, inMusicArea, prepare, SceneFightSchema, type MusicArea, seatFor, seatsIn, type PlacedSeat, type Prepared, type Scene, type SceneCreature, inTerritory, inTrigger, TerritorySchema, TriggerSchema, type Territory, type Trigger } from '@fukuro/crpg'
import { inSlot, look, bareId, type BattleMap, type Content, type GameState, type ItemSpec, type Slot } from '@fukuro/rules'
import type { Catalog, Hit, Overlays, PropView } from '@fukuro/render'
import { blockAt, BLOCKS, draw, freeKey, hillAt, isBlock, isDrawn, moveBlock, put, sendOut, squaresOfTrap, type BlockKind, type BlockTool, type Handle } from './blocks.ts'
import { EMPTY_HAND, placeFor, propOf, readyFrom, strewn, type Chance, type Hand, type Ready } from './hand.ts'
import { listOf, moveAll, putDown, removeAll, samePick, STAYS, thingOf, within, type Carried, type Copied, type Picked } from './several.ts'

export type Selection = Picked | null
export type Tool =
  | { type: 'select' }
  /** Every drag draws a frame, every click adds or takes out. */
  | { type: 'several' }
  | { type: 'creature'; entry: Omit<SceneCreature, 'key' | 'at'> }
  /** `also`: every click takes one of them by chance. */
  | { type: 'prop'; asset: string; also?: readonly string[] }
  | { type: 'wall'; asset: string }
  | { type: 'rough' }
  | { type: 'secret' }
  /** Draws a new area, or another piece of the area with this key. */
  | { type: 'music'; area?: string }
  /** Draws a new trigger, or more of the one with this key: a rectangle, squares under the brush, or corner after corner. */
  | { type: 'trigger'; with: TriggerPen; area?: string }
  /** The same for a territory. */
  | { type: 'territory'; with: TriggerPen; area?: string }
  | BlockTool
  | { type: 'spot'; /** A dialogue or a place of the story. */ opens: string }
type At = [number, number]
export type TriggerPen = 'box' | 'squares' | 'outline'
const near = (value: number, step: number) => Math.round(value / step) * step

/** An outline that is not closed yet shows its corners. */
const corners = ({ outline }: Pick<Trigger, 'outline'>, x: number, y: number): boolean => outline.length < 3 && outline.some(([a, b]) => Math.floor(a) === Math.floor(x) && Math.floor(b) === Math.floor(y))
const inTriggerAt = (it: Trigger, x: number, y: number): boolean => inTrigger(it, { x, y, height: it.heights?.[0] ?? 0 }) || corners(it, x, y)
const inTerritoryAt = (it: Territory, x: number, y: number): boolean => inTerritory(it, x, y) || corners(it, x, y)
/** What is drawn with one of three pens, and the list of the scene it goes into. */
type Drawn = Extract<Tool, { with: TriggerPen }>
const isArea = (tool: Tool): tool is Drawn => tool.type === 'trigger' || tool.type === 'territory'
const areasOf = (scene: Scene, { type }: Pick<Drawn, 'type'>): (Trigger | Territory)[] => (type === 'trigger' ? scene.triggers : scene.territories)

export class Editor {
  readonly content: Content
  readonly catalog: Catalog
  scene: Scene
  /** Name of the file it came from. */
  file: string | null
  saved: Scene
  #selection: Selection = null
  /** Two or more things, chosen together. Then `selection` is empty. */
  several: readonly Picked[] = []
  tool: Tool = { type: 'select' }
  hit: Hit | null = null
  /** How high the floor is that somebody works on, in feet. What they add goes there. */
  height = 0
  /** How the thing in the hand is turned, colored and strewn. */
  hand: Hand = EMPTY_HAND
  /** Chance is only asked while building. What it decided is written into the scene. */
  chance: Chance = Math.random
  /** The very one that is put down next, so that nobody is surprised. */
  #ready: Ready | null = null
  /** It is dragged out of the list: letting go puts it down. */
  carrying = false
  #past: Scene[] = []
  #future: Scene[] = []
  #listeners = new Set<() => void>()
  #version = 0
  #prepared: ({ scene: Scene } & Prepared) | null = null
  #map: { scene: Scene; map: BattleMap } | null = null
  /** A running drag: the scene before it, and where it began. */
  #drag: { before: Scene; from: { x: number; y: number }; what: 'move' | 'wall' | 'rough' | 'music' | 'box' | 'squares' | 'corner' | 'draw' | 'block' | 'several' | 'strew'; clear?: boolean; origin?: At; /** Which piece of an area. */ piece?: number; block?: Handle; /** The one of several that is held. */ one?: Picked } | null = null

  constructor(content: Content, catalog: Catalog, scene: Scene, file: string | null = null) {
    this.content = content
    this.catalog = catalog
    this.scene = scene
    this.saved = scene
    this.file = file
  }
  get selection(): Selection { return this.#selection }
  set selection(selection: Selection) {
    this.#selection = selection
    this.several = []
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
    this.#seated(next)
    this.#past = [...this.#past.slice(-99), this.scene]
    this.#future = []
    this.scene = next
    this.#changed()
  }
  #seatsIn(scene: Scene): PlacedSeat[] { return seatsIn(scene, this.catalog.footprint, this.catalog.land) }
  /** Whoever sits goes where their seat goes. Without it, or if somebody else has it, they stand up. */
  #seated(scene: Scene): void {
    if (!scene.creatures.some((c) => c.sits)) return
    const all = this.#seatsIn(scene)
    const taken = new Set<PlacedSeat>()
    for (const c of scene.creatures) {
      if (!c.sits) continue
      const seat = seatFor(all, c)
      if (!seat || taken.has(seat)) { delete c.sits; continue }
      taken.add(seat)
      c.at = [Math.floor(seat.at[0]), Math.floor(seat.at[1])]
    }
  }
  /** Sits down on a free seat at this place, if there is one. A thing gets a name with the first one who sits on it. */
  #sitDown(scene: Scene, key: string, [x, y]: At): boolean {
    const entry = scene.creatures.find((c) => c.key === key)!
    delete entry.sits
    const all = this.#seatsIn(scene)
    const taken = new Set(scene.creatures.map((c) => seatFor(all, c)))
    const far = (it: PlacedSeat) => Math.hypot(it.at[0] - x, it.at[1] - y)
    const seat = all.filter((it) => !taken.has(it) && far(it) < 0.5).sort((a, b) => far(a) - far(b))[0]
    if (!seat) return false
    const thing = seat.prop === undefined ? null : scene.props[seat.prop]!
    if (thing) thing.key ??= freeKey(thing.asset.slice(thing.asset.indexOf('.') + 1), scene.props)
    entry.sits = { on: thing?.key ?? seat.on!, seat: seat.number }
    entry.at = [Math.floor(seat.at[0]), Math.floor(seat.at[1])]
    return true
  }
  /** How many can sit on a prop. */
  seatsOn(index: number): number { return this.catalog.footprint(this.scene.props[index]!.asset).seats?.length ?? 0 }
  undo(): void { this.#travel(this.#past, this.#future) }
  redo(): void { this.#travel(this.#future, this.#past) }
  #travel(from: Scene[], to: Scene[]): void {
    const scene = from.pop()
    if (!scene) return
    to.push(this.scene)
    this.scene = scene
    if (this.several.length > 0) this.#choose(this.several.filter((it) => thingOf(scene, it) !== undefined))
    else if (this.selection && thingOf(scene, this.selection) === undefined) this.selection = null
    this.#changed()
  }
  select(selection: Selection): void {
    this.selection = selection
    this.tool = { type: 'select' }
    this.#changed()
  }
  /** Everything that is chosen, one or many. */
  get chosen(): readonly Picked[] { return this.selection ? [this.selection] : this.several }
  #choose(things: readonly Picked[]): void {
    this.selection = things.length === 1 ? things[0]! : null
    if (things.length > 1) this.several = things
  }
  /** Chooses all of these. The tool stays, for whoever draws one frame after the other. */
  choose(things: readonly Picked[]): void {
    this.#choose(things.filter((it, i) => things.findIndex((other) => samePick(it, other)) === i))
    this.#changed()
  }
  /** What lies in a frame, and `also` what was chosen before. `drawn`: seen on the map, with everything that is only drawn there. */
  frame(inside: (x: number, y: number, height: number) => boolean, { drawn = false, also = [] }: { drawn?: boolean; also?: readonly Picked[] } = {}): void {
    this.choose([...also, ...within(this.scene, inside, drawn)])
  }
  /** Adds what is under the pointer, or takes it out. False: there is nothing. */
  toggle(hit: Hit, creatureId: string | null, map?: { on: (height: number) => boolean }): boolean {
    const it = this.#under(hit, creatureId, map)?.it
    if (!it) return false
    const { chosen } = this
    this.choose(chosen.some((other) => samePick(it, other)) ? chosen.filter((other) => !samePick(it, other)) : [...chosen, it])
    return true
  }
  /** Whether one of several chosen things is under the pointer. */
  holds(hit: Hit, creatureId: string | null, map?: { on: (height: number) => boolean }): boolean {
    const it = this.#under(hit, creatureId, map)?.it
    return it !== undefined && this.several.some((other) => samePick(it, other))
  }
  /** What the pointer means, and which end of it. */
  #under(hit: Hit, creatureId: string | null, map?: { on: (height: number) => boolean }): { it: Picked; block?: Handle } | null {
    const key = creatureId ? Object.entries(this.prepared.ids).find(([, id]) => id === creatureId)?.[0] : undefined
    // A secret lies in or under something else, so it comes first.
    const here = (list: { at: At }[]) => (hit.square ? list.findIndex(({ at }) => Math.floor(at[0]) === hit.square!.x && Math.floor(at[1]) === hit.square!.y) : -1)
    const [secret, spot] = [here(this.scene.secrets), here(this.scene.spots)]
    const block = !key && secret < 0 && spot < 0 && hit.point ? blockAt(this.scene, hit.point.x, hit.point.y, map?.on ?? (() => true), map !== undefined) : null
    // Furniture stands on what is only drawn, so it comes before that.
    if (block && (block.kind === 'object' || block.kind === 'passage' || !hit.thing)) return { it: { kind: block.kind, index: block.index }, block }
    const it: Selection = key ? { kind: 'creature', key } : secret >= 0 ? { kind: 'secret', index: secret } : spot >= 0 ? { kind: 'spot', index: spot } : hit.thing && (hit.thing.kind === 'wall' || hit.thing.kind === 'prop') ? { kind: hit.thing.kind, index: hit.thing.index } : null
    // It lies in one of the regions, and is changed in the file of that.
    return it && thingOf(this.scene, it) !== undefined ? { it } : null
  }
  use(tool: Tool): void {
    const before = this.tool
    this.tool = JSON.stringify(tool) === JSON.stringify(before) ? { type: 'select' } : tool
    // Another thing begins as it is, and nobody wants to strew houses because of the grass before them.
    if (tool.type === 'prop' && !(before.type === 'prop' && before.asset === tool.asset)) this.hand = this.hand.strew ? EMPTY_HAND : { ...EMPTY_HAND, free: this.hand.free, mixed: this.hand.mixed }
    this.#ready = null
    // The round that grows stays chosen.
    if (!['select', 'patrol', 'several'].includes(this.tool.type) && !(isArea(this.tool) && this.tool.area !== undefined)) this.selection = null
    this.#changed()
  }

  // ---- what is in the hand ----

  /** The kinds in the hand, from which chance takes one. */
  get kinds(): readonly string[] { return this.tool.type === 'prop' ? [this.tool.asset, ...(this.tool.also ?? [])] : [] }
  /** `tint: null`: its own color again. */
  setHand({ tint, ...change }: Partial<Omit<Hand, 'tint'>> & { tint?: string | null }): void {
    const next: Hand = { ...this.hand, ...change, ...(tint ? { tint } : {}) }
    if (tint === null) delete next.tint
    this.hand = next
    this.#ready = null
    this.#changed()
  }
  /** Takes another kind into the hand as well, or puts it back. */
  alsoUse(asset: string): void {
    const { kinds } = this
    const next = kinds.includes(asset) ? kinds.filter((it) => it !== asset) : [...kinds, asset]
    this.#ready = null
    const [first, ...also] = next
    this.tool = first === undefined ? { type: 'select' } : { type: 'prop', asset: first, ...(also.length > 0 ? { also } : {}) }
    this.selection = null
    this.#changed()
  }
  get #next(): Ready { return this.#ready ??= readyFrom(this.kinds, this.hand, this.chance) }
  /** What is in the hand, where it would stand now. */
  get held(): PropView | null {
    const { hit } = this
    if (this.tool.type !== 'prop' || !hit?.point || !hit.square || this.#drag) return null
    return propOf(this.#next, placeFor([hit.point.x, hit.point.y], this.hand), this.height)
  }
  /** Somebody drags it out of the list. */
  carry(tool: Tool): void {
    if (JSON.stringify(tool) !== JSON.stringify(this.tool)) this.use(tool)
    this.carrying = true
    this.#changed()
  }
  /** Lets go of it here. Nowhere: it goes back. */
  drop(hit: Hit | null): void {
    this.carrying = false
    const { tool } = this
    this.hit = hit
    if (!hit?.point || !hit.square) return this.select(null)
    if (tool.type === 'place' || tool.type === 'trap') return this.#put(tool, [hit.point.x, hit.point.y])
    const before = this.scene
    this.click(hit)
    if (this.scene === before || this.selection) return
    if (tool.type === 'prop') this.select({ kind: 'prop', index: this.scene.props.length - 1 })
    else if (tool.type === 'creature') this.select({ kind: 'creature', key: this.scene.creatures.at(-1)!.key })
  }

  // ---- creatures ----

  get creature(): SceneCreature | null {
    const { selection } = this
    return selection?.kind === 'creature' ? (this.scene.creatures.find((c) => c.key === selection.key) ?? null) : null
  }
  /** Puts the regions into a scene that has some. Without the other files it stays as it is. */
  whole: (scene: Scene) => Scene = (scene) => scene
  /** What is on the table: the scene with its regions. Only what the scene itself says can be changed here. */
  get shown(): Scene {
    // As long as the regions do not fit together, the problems say why, and the scene is there without them.
    try { return this.whole(this.scene) } catch { return this.scene }
  }
  /** The creatures as the rules see them, for looks and numbers. */
  get prepared(): Prepared {
    const { shown } = this
    if (this.#prepared?.scene !== shown) this.#prepared = { scene: shown, ...prepare(shown, this.content) }
    return this.#prepared!
  }
  get map(): BattleMap {
    const { shown } = this
    if (this.#map?.scene !== shown) this.#map = { scene: shown, map: battleMap(shown, this.catalog.footprint, this.catalog.land) }
    return this.#map!.map
  }
  editCreature(key: string, change: (entry: SceneCreature) => void): void {
    this.edit((scene) => change(scene.creatures.find((c) => c.key === key)!))
  }
  /** The player makes this hero before the game begins. There can only be one. */
  leaveToPlayer(key: string | null): void {
    this.edit((scene) => {
      for (const entry of scene.creatures) {
        if (entry.key === key) entry.chosen ||= true
        else delete entry.chosen
      }
    })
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
      return Object.fromEntries(this.content.slots.map((it) => bareId(it.id)).flatMap((slot) => {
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

  /** Everything that is chosen, in one step. */
  remove(): void {
    const { chosen } = this
    if (chosen.length === 0) return
    this.selection = null
    this.edit((scene) => removeAll(scene, chosen))
  }
  /** What was copied last. It outlives the scene, so that things can be carried from one to another. */
  copied: Copied[] | null = null
  /** Says whether there was something to copy. Groups, rounds and plans belong to people of their scene and stay there. */
  copy(): boolean {
    const things = this.#copies.map((it) => ({ kind: it.kind, thing: structuredClone(thingOf(this.scene, it)) as Carried }))
    if (things.length === 0) return false
    this.copied = things
    return true
  }
  get #copies(): Picked[] { return this.chosen.filter((it) => !STAYS.includes(it.kind) && thingOf(this.scene, it) !== undefined) }
  cut(): boolean {
    const gone = this.#copies
    if (!this.copy()) return false
    this.selection = null
    this.edit((scene) => removeAll(scene, gone))
    return true
  }
  /** Puts it down on a square, or beside where it was. */
  paste(on: { x: number; y: number } | null = this.hit?.square ?? null): void {
    const { copied } = this
    if (!copied) return
    let made: Picked[] = []
    this.edit((scene) => { made = putDown(scene, copied, on, this.height) })
    this.tool = { type: 'select' }
    this.choose(made)
  }
  duplicate(): void {
    const before = this.copied
    if (this.copy()) this.paste(null)
    this.copied = before
  }
  /** Of all that is chosen, or of the thing in the hand. */
  turn(degrees: number): void {
    if (this.tool.type === 'prop') return this.setHand({ turn: (this.hand.turn + degrees + 360) % 360, mixed: false })
    const turned = this.chosen.filter((it) => ['object', 'place', 'hill', 'floor', 'prop', 'trap'].includes(it.kind) && 'turn' in thingOf(this.scene, it)!)
    if (turned.length > 0) this.edit((scene) => { for (const it of turned) { const thing = thingOf(scene, it)!; thing.turn = (thing.turn! + degrees + 360) % 360 } })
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
    if (isArea(tool) && tool.with !== 'outline') {
      const own = areasOf(this.scene, tool).find((it) => it.key === tool.area)
      const square = hit.square && `${hit.square.x},${hit.square.y}`
      this.#drag = { before: this.scene, from, what: tool.with, origin: [near(from.x, 0.5), near(from.y, 0.5)], clear: tool.with === 'squares' && square !== null && (own?.squares.includes(square) ?? false) }
      if (tool.with === 'squares') { this.#dragTo(hit); this.#changed() }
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
    if (tool.type === 'prop' && this.hand.strew) {
      this.#drag = { before: this.scene, from, what: 'strew' }
      this.#dragTo(hit)
      this.#changed()
      return true
    }
    if (tool.type !== 'select' && tool.type !== 'several') return false
    const under = this.#under(hit, creatureId, map)
    // One of several takes the others along. Let go without a move, it is meant alone.
    if (under && this.several.some((other) => samePick(under.it, other))) {
      this.#drag = { before: this.scene, from, what: 'several', one: under.it }
      return true
    }
    if (tool.type === 'several') return false
    // Areas are large. They can only be taken hold of while one of them is selected; otherwise the camera would stick to them.
    const drawing = this.selection?.kind === 'music' ? this.selection : null
    const { trigger, territory } = this
    const [px, py] = [Math.floor(from.x) + 0.5, Math.floor(from.y) + 0.5]
    const held = (trigger && inTriggerAt(trigger, px, py)) || (territory && inTerritoryAt(territory, px, py)) ? this.selection : null
    this.selection = under?.it ?? null
    if (under?.block) {
      this.#drag = { before: this.scene, from, what: 'block', block: under.block }
      this.#changed()
      return true
    }
    if (!this.selection && drawing) {
      this.selection = drawing
      return this.#grab(from)
    }
    if (!this.selection && held) this.selection = held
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
  /** The selected trigger. */
  get trigger(): Trigger | null { return this.selection?.kind === 'trigger' ? (this.scene.triggers[this.selection.index] ?? null) : null }
  /** The selected territory. */
  get territory(): Territory | null { return this.selection?.kind === 'territory' ? (this.scene.territories[this.selection.index] ?? null) : null }
  /** The trigger or territory that is being drawn, or a new one. */
  #drawn(scene: Scene, tool: Drawn): Trigger | Territory {
    const old = areasOf(scene, tool).find((it) => it.key === tool.area)
    if (old) return old
    if (tool.type === 'trigger') scene.triggers.push(TriggerSchema.parse({ key: this.#freeKey('trigger', scene.triggers) }))
    else scene.territories.push(TerritorySchema.parse({ key: this.#freeKey('territory', scene.territories) }))
    return areasOf(scene, tool).at(-1)!
  }
  #within(at: At): At { return [Math.max(0, Math.min(this.scene.size[0], at[0])), Math.max(0, Math.min(this.scene.size[1], at[1]))] }
  #dragTo(hit: Hit): void {
    const drag = this.#drag!
    const { x, y } = hit.point!
    if (drag.what === 'strew') {
      if (!hit.square) return
      const taken = this.scene.props.filter((it) => (it.height ?? 0) === this.height).map((it) => it.at)
      const made = strewn([drag.from.x, drag.from.y], [x, y], { hand: this.hand, assets: this.kinds, size: this.scene.size, height: this.height, taken, chance: this.chance })
      drag.from = { x, y }
      if (made.length > 0) this.scene = { ...this.scene, props: [...this.scene.props, ...made] }
      return
    }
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
    if (drag.what === 'squares') {
      if (!hit.square) return
      const key = `${hit.square.x},${hit.square.y}`
      const now = structuredClone(this.scene)
      // From the second square on it is there already.
      const { tool } = this
      if (!isArea(tool)) return
      const it = tool.area === undefined && this.scene !== drag.before ? areasOf(now, tool).at(-1)! : this.#drawn(now, tool)
      if (it.squares.includes(key) !== (drag.clear ?? false)) return
      it.squares = drag.clear ? it.squares.filter((one) => one !== key) : [...it.squares, key]
      this.scene = now
      return
    }
    if (drag.what === 'box') {
      const [a, b] = [this.#within(drag.origin!), this.#within([near(x, 0.5), near(y, 0.5)])]
      const size: At = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]
      if (size[0] < 1 || size[1] < 1 || !isArea(this.tool)) return
      this.#drawn(next, this.tool).shapes.push({ at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], size })
      this.scene = next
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
    if (drag.what === 'several') {
      moveAll(next, this.several, dx, dy)
      this.#seated(next)
      if (JSON.stringify(next) !== JSON.stringify(this.scene)) this.scene = next
      return
    }
    if (drag.what === 'draw' || drag.what === 'block') {
      if (drag.block) moveBlock(next, drag.block, dx, dy)
      else if (isDrawn(this.tool)) draw(next, this.tool, this.#within([drag.from.x, drag.from.y]), this.#within([x, y]), this.height)
      if (JSON.stringify(next) !== JSON.stringify(this.scene)) this.scene = next
      return
    }
    if (selection?.kind === 'creature') {
      const entry = next.creatures.find((c) => c.key === selection.key)!
      if (!this.#sitDown(next, entry.key, [x, y])) entry.at = this.#inside([Math.round(entry.at[0] + dx), Math.round(entry.at[1] + dy)])
    } else if (selection?.kind === 'prop') {
      const prop = next.props[selection.index]!
      prop.at = this.#inside([near(prop.at[0] + dx, 0.25), near(prop.at[1] + dy, 0.25)])
      this.#seated(next)
    } else if (selection?.kind === 'secret' || selection?.kind === 'spot') {
      const secret = (selection.kind === 'spot' ? next.spots : next.secrets)[selection.index]!
      secret.at = this.#inside([Math.round(secret.at[0] + dx), Math.round(secret.at[1] + dy)])
    } else if (selection?.kind === 'music') {
      const shape = next['music-areas'][selection.index]!.shapes[drag.piece!]!
      shape.at = this.#within([shape.at[0] + near(dx, 0.5), shape.at[1] + near(dy, 0.5)])
    } else if (selection?.kind === 'trigger' || selection?.kind === 'territory') {
      moveAll(next, [selection], dx, dy)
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
    if (drag?.what === 'draw' && drag.before === this.scene && (this.tool.type === 'place' || this.tool.type === 'trap')) return this.#put(this.tool, [drag.from.x, drag.from.y])
    if (!drag || drag.before === this.scene || JSON.stringify(drag.before) === JSON.stringify(this.scene)) {
      if (drag) this.scene = drag.before
      if (drag?.one) this.#choose(this.tool.type === 'several' ? this.several.filter((it) => !samePick(it, drag.one!)) : [drag.one])
      return this.#changed()
    }
    this.#past = [...this.#past.slice(-99), drag.before]
    this.#future = []
    if (drag.what === 'draw' && isDrawn(this.tool)) {
      const kind: BlockKind = this.tool.type === 'door' ? 'object' : this.tool.type
      return this.select({ kind, index: this.scene[BLOCKS[kind]].length - 1 })
    }
    if (drag.what === 'box' || drag.what === 'squares') {
      const { tool } = this
      if (!isArea(tool)) return this.#changed()
      const all = areasOf(this.scene, tool)
      const old = all.findIndex((it) => it.key === tool.area)
      const index = old < 0 ? all.length - 1 : old
      if (drag.what === 'box') return this.select({ kind: tool.type, index })
      return this.#goOn(tool, index)
    }
    if (drag.what === 'music') {
      const areas = this.scene['music-areas']
      const { tool } = this
      const index = tool.type === 'music' && tool.area !== undefined ? areas.findIndex((area) => area.key === tool.area) : areas.length - 1
      return this.select({ kind: 'music', index })
    }
    this.#changed()
  }
  /** The brush stays in the hand, and what it paints stays chosen. */
  #goOn(tool: Drawn, index: number): void {
    this.selection = { kind: tool.type, index }
    this.tool = { ...tool, area: areasOf(this.scene, tool)[index]!.key }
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
    if (isArea(tool)) {
      if (tool.with !== 'outline') return
      const corner = this.#within([near(hit.point.x, 0.5), near(hit.point.y, 0.5)])
      let key = ''
      this.edit((scene) => { const it = this.#drawn(scene, tool); key = it.key; it.outline.push(corner) })
      return this.#goOn(tool, areasOf(this.scene, tool).findIndex((it) => it.key === key))
    }
    // Hills are large. A click chooses one, but only on the map can it be taken hold of: otherwise the camera would stick to it.
    const hill = tool.type === 'select' && this.selection === null && !hit.actor && !hit.thing ? hillAt(this.scene, hit.point.x, hit.point.y) : -1
    if (hill >= 0) return this.select({ kind: 'hill', index: hill })
    const up = this.height === 0 ? {} : { height: this.height }
    if (tool.type === 'creature') {
      const { x, y } = hit.square
      const key = this.#freeKey((tool.entry.hero?.name ?? tool.entry.monster!.slice('creature.'.length)).toLowerCase().replace(/[^a-z0-9]+/g, '-'))
      this.edit((scene) => { scene.creatures.push({ ...structuredClone(tool.entry), key, at: [x, y], ...up }); this.#sitDown(scene, key, [hit.point!.x, hit.point!.y]) })
      // Heroes are placed one by one, monsters in packs.
      if (tool.entry.hero) this.select({ kind: 'creature', key })
    } else if (tool.type === 'prop') {
      const prop = propOf(this.#next, placeFor([hit.point.x, hit.point.y], this.hand), this.height)
      this.#ready = null
      this.edit((scene) => { scene.props.push(prop) })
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
    const countries = tool.type === 'territory' || this.territory !== null
    const zone = tool.type === 'music' || area ? this.#squaresOf(this.scene['music-areas']) : tool.type === 'trigger' || this.trigger ? this.#squaresOf(this.scene.triggers, inTriggerAt) : countries ? this.#squaresOf(this.scene.territories, inTerritoryAt) : []
    const wide = tool.type === 'prop' ? this.hand.strew?.around ?? 0 : 0
    const hover = tool.type === 'select' || tool.type === 'several' || !hit?.square || !hit.point ? [] : wide > 0 ? this.#squaresOf([hit.point], (at, x, y) => Math.hypot(x - at.x, y - at.y) <= wide) : [`${hit.square.x},${hit.square.y}`]
    const creature = this.creature
    const traps = this.scene.traps.flatMap((it) => squaresOfTrap(this.scene, it).squares)
    const hits = this.chosen.flatMap((it) => (it.kind === 'trap' ? squaresOfTrap(this.scene, this.scene.traps[it.index]!).area : []))
    return {
      ...(traps.length > 0 ? { ground: [{ look: 'trap', squares: traps }] } : {}),
      active: creature ? this.prepared.ids[creature.key]! : null,
      squares: { hover, zone, found: [...this.scene.secrets, ...this.scene.spots, ...this.scene.passages].map(({ at }) => `${Math.floor(at[0])},${Math.floor(at[1])}`), ...(showBlocked ? { blocked: this.map.walls, danger: this.map.obstacles } : {}), ...(tool.type === 'rough' ? { far: this.scene.difficult } : countries ? { far: this.gaps } : {}), target: this.#outline(), ...(hits.length > 0 ? { area: hits } : {}) },
    }
  }
  /** Squares for which nobody has said how dangerous they are, neither here nor in the scene around this one. */
  get gaps(): string[] { return dangerGaps(this.scene).flatMap((gap) => gap.squares) }
  /** Squares whose middle lies in one of these areas. */
  #squaresOf(areas: readonly MusicArea[]): string[]
  #squaresOf<T>(areas: readonly T[], inside: (area: T, x: number, y: number) => boolean): string[]
  #squaresOf(areas: readonly any[], inside: (area: any, x: number, y: number) => boolean = inMusicArea): string[] {
    const [width, height] = this.scene.size
    return Array.from({ length: width * height }, (_, i) => [i % width, Math.floor(i / width)] as const).filter(([x, y]) => areas.some((area) => inside(area, x + 0.5, y + 0.5))).map(([x, y]) => `${x},${y}`)
  }
  /** Squares of what is chosen. */
  #outline(): string[] {
    const { scene, chosen, several } = this
    const squares = chosen.flatMap((it): string[] => {
      if (it.kind === 'creature') return several.length > 0 ? [scene.creatures.find((c) => c.key === it.key)!.at.map(Math.floor).join(',')] : []
      if (it.kind === 'secret' || it.kind === 'spot') return [thingOf(scene, it)!.at!.map(Math.floor).join(',')]
      if (it.kind === 'music') return this.#squaresOf([scene['music-areas'][it.index]!])
      if (it.kind === 'trigger') return this.#squaresOf([scene.triggers[it.index]!], inTriggerAt)
      if (it.kind === 'territory') return this.#squaresOf([scene.territories[it.index]!], inTerritoryAt)
      if (!isBlock(it.kind) || it.kind === 'group' || it.kind === 'fight') return []
      if (it.kind === 'trap') return squaresOfTrap(scene, scene.traps[it.index]!).squares
      const block = scene[BLOCKS[it.kind]][it.index]!
      const spots = 'points' in block ? block.points.map((p) => p.at) : 'from' in block ? [block.from, block.to] : [block.at]
      return spots.map(([x, y]) => `${Math.floor(x!)},${Math.floor(y!)}`)
    })
    const [walls, props] = (['wall', 'prop'] as const).map((kind) => chosen.filter((it) => it.kind === kind).map((it) => thingOf(scene, it)!))
    if (walls!.length + props!.length === 0) return squares
    const { land: _land, ...open } = scene
    const map = battleMap({ ...open, walls: walls as Scene['walls'], props: props as Scene['props'] }, (asset) => ({ ...this.catalog.footprint(asset), blocks: 'movement' }))
    const own = [...walls!, ...props!].map((it) => (it.at ?? it.from)!).map(([x, y]) => `${Math.floor(x!)},${Math.floor(y!)}`)
    return [...new Set([...squares, ...map.obstacles, ...(map.obstacles.length === 0 || several.length > 0 ? own : [])])]
  }
}
