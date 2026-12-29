// Ground that burns, freezes and hides: what lies and hangs where, who feels it, and what becomes of it when something touches it.
// A piece of ground is a zone in the state, with one instance that says what kind it is and keeps its memory. docs/cookbook/add-a-ground.md
import type { Instance, Zone } from './state.ts'
import type { Content } from './content.ts'
import { MOMENTS, type Moment } from './moments.ts'
import type { Ends, Ground, Json } from './schema.ts'
import type { Point } from './state.ts'
import { fromKey, hasLine, isFloor, keyOf, squaresOf, stepFrom } from './space.ts'
import { beginAtPit, depthOnLaying, fallIn, liftOut, openUnder } from './pits.ts'
import { stepOnTraps } from './traps.ts'
import type { Active, World } from './world.ts'

/** Stands for whoever has made a ground that was there from the beginning. */
export const NOBODY = 'nobody'
type Layer = Ground['in']
export interface Patch { zone: Zone; instance: Instance; ground: Ground }
export type GroundIndex = Map<string, Partial<Record<Layer, Patch>>>
export interface Laying {
  /** Who does it. In a script that is whoever the script works for. */
  source?: string
  /** Until when, if not as the ground itself says. */
  ends?: Ends[]
  state?: Record<string, Json>
}
export interface Touch {
  /** A kind of damage, or a word such as "water". */
  type: string
  squares: readonly string[]
  by?: string | null
  /** How much damage it does, for ground that passes on a part of it. */
  amount?: number
  /** Who has had their share already. */
  spared?: readonly string[]
}
export interface Grounds {
  /** What lies and hangs on a square, the floor first. */
  at(square: string): Patch[]
  /** What somebody feels. Whoever flies feels only the air. */
  under(who: string): Patch[]
  /** Everything of the same kind that hangs together with these squares. */
  joined(squares: readonly string[]): string[]
  /** Puts it there, whatever was there before. */
  lay(ground: string, squares: readonly string[], options?: Laying): string | null
  /** As poured out: what lies there already has a say. */
  pour(ground: string, squares: readonly string[], options?: Laying): void
  touch(touch: Touch): void
  /** Makes of everything there the version with this word, such as "frosted", or the plain one with null. Whatever has no such version stays as it is. Gives back the squares that have changed. */
  vary(squares: readonly string[], variant: string | null): string[]
  /** Bare floor. */
  clear(squares: readonly string[], layer?: Layer): void
}
export function groundsOf(w: World): Grounds {
  const by = (w as { self?: string }).self
  const mine = (options: Laying = {}): Laying => ({ ...(by === undefined ? {} : { source: by }), ...options })
  return {
    at: (square) => patchesAt(w, square),
    under: (who) => groundsUnder(w, who),
    joined: (squares) => joined(w, squares),
    lay: (ground, squares, options) => layGround(w, ground, squares, mine(options)),
    pour: (ground, squares, options) => pour(w, ground, squares, mine(options)),
    touch: (touch) => touchGround(w, { by: by ?? null, ...touch }),
    vary: (squares, variant) => vary(w, squares, variant, by),
    clear: (squares, layer = 'floor') => { layGround(w, null, squares, { from: layer }) },
  }
}

// ---- versions ----

/** What a ground is without the word of its version. */
export const plainOf = ({ id, like, variant }: Ground): string => (variant === undefined ? id : like!)
/** This version of a ground, or of the one it is like. Null: there is none. */
export function versionOf(content: Content, id: string, variant: string): Ground | null {
  for (let plain: string | undefined = id; plain !== undefined; plain = content.ground(plain).like) {
    const found = content.ofKind('ground').find((it) => it.variant === variant && it.like === plain)
    if (found) return found
  }
  return null
}
/** What a ground turns into: the same version of it, if there is one. */
export const turnsInto = (content: Content, from: Ground, to: string): string => (from.variant === undefined || content.ground(to).variant !== undefined ? to : versionOf(content, to, from.variant)?.id ?? to)
const next = (w: World, from: Ground, to: string): string => turnsInto(w.content, from, to)
function vary(w: World, squares: readonly string[], variant: string | null, by: string | undefined): string[] {
  const groups = new Map<Patch, string[]>()
  for (const k of new Set(squares)) for (const patch of patchesAt(w, k)) groups.set(patch, [...(groups.get(patch) ?? []), k])
  const changed = new Set<string>()
  for (const [{ zone, instance, ground }, some] of groups) {
    const to = variant === null ? w.content.ground(plainOf(ground)) : versionOf(w.content, plainOf(ground), variant)
    if (!to || to.id === ground.id) continue
    const left = some.filter((k) => w.state.zones[zone.id]?.squares.includes(k))
    const ends = to.lasts === ground.lasts ? structuredClone(instance.ends) : undefined
    layGround(w, to.id, left, { source: by ?? instance.source, from: ground.in, state: inherited(instance), ...(ends ? { ends } : {}) })
    left.forEach((k) => changed.add(k))
  }
  return [...changed]
}

// ---- looking ----

export const isGround = (instance: Instance): boolean => instance.feature.startsWith('ground.')
export function groundIndex(w: World): GroundIndex {
  const cache = w.cache()
  if (cache.grounds) return cache.grounds
  const index: GroundIndex = new Map()
  for (const zone of Object.values(w.state.zones)) {
    const patch = patchOf(w, zone)
    if (patch) for (const square of zone.squares) index.set(square, { ...index.get(square), [patch.ground.in]: patch })
  }
  return (cache.grounds = index)
}
function patchOf(w: World, zone: Zone): Patch | null {
  const instance = w.state.instances[`${zone.id}/effect`]
  return instance && isGround(instance) ? { zone, instance, ground: w.content.ground(instance.feature) } : null
}
const patchesAt = (w: World, square: string): Patch[] => {
  const here = groundIndex(w).get(square)
  return [here?.floor, here?.air].filter((it) => it !== undefined)
}
export function groundsUnder(w: World, who: string): Patch[] {
  if (Object.keys(w.state.zones).length === 0 || !w.state.encounter?.positions[who]) return []
  // Whoever is down in a pit feels nothing but the pit, and whoever is not does not feel it.
  const { down } = w.state.encounter.positions[who]
  const found = new Set(squaresOf(w, who).flatMap((p) => patchesAt(w, keyOf(p))).filter((it) => (down ? it.zone.id === down.in : !it.ground.deep)))
  if (found.size === 0) return []
  if (down) return [...found]
  const flies = w.rule(who, 'flies')
  return [...found].filter((it) => !flies || it.ground.in === 'air')
}
/** Whoever has made it, if they still are somebody. */
export const makerOf = (w: World, { source }: Pick<Instance, 'source'>): string | null => (w.state.creatures[source] ? source : null)
export function memoryOf(w: World, instance: Instance, who: string): Record<string, Json> {
  const all = (instance.state['$each'] ??= {}) as Record<string, Record<string, Json>>
  return (all[who] ??= isGround(instance) ? structuredClone(w.content.ground(instance.feature).each) : {})
}
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
function beside(w: World, square: string): string[] {
  const { map } = w.state.encounter!
  return SIDES.flatMap(([dx, dy]) => { const to = stepFrom(map, fromKey(square), dx, dy, isFloor); return to ? [keyOf(to)] : [] })
}
const samePlain = (a: Patch | undefined, b: Patch): boolean => a !== undefined && plainOf(a.ground) === plainOf(b.ground)
function joined(w: World, squares: readonly string[], layer?: Layer): string[] {
  const index = groundIndex(w)
  const found = new Set<string>()
  for (const where of layer ? [layer] : (['floor', 'air'] as const)) {
    const seen = new Set(squares.filter((k) => index.get(k)?.[where]))
    for (const k of seen) for (const next of beside(w, k)) if (samePlain(index.get(next)?.[where], index.get(k)![where]!)) seen.add(next)
    seen.forEach((k) => found.add(k))
  }
  return [...found]
}

// ---- listening ----

/** The effect of a ground works for whoever stands on it, that of a trap for whoever it hits. Null: this is none of its business. */
export function heardOn(w: World, told: Active, moment: Moment, role: string, event: Record<string, unknown>): Active | null {
  const maker = makerOf(w, told.instance)
  const as = (who: unknown): Active => {
    const bearer = typeof who === 'string' && w.state.creatures[who] ? who : maker ?? NOBODY
    return { ...told, bearer, owner: maker ?? bearer }
  }
  const own = moment.startsWith('ground.') || moment.startsWith('trap.')
  if (own && event['zone'] !== told.zone) return null
  if (role === 'anyone') return as(MOMENTS[moment].roles.map((r) => event[r]).find((id) => typeof id === 'string' && w.state.creatures[id]))
  const who = event[role]
  if (own) return as(who)
  return typeof who === 'string' && w.state.creatures[who] && groundsUnder(w, who).some((it) => it.zone.id === told.zone) ? as(who) : null
}

// ---- the book ----

/** Notes down every kind of ground that one of the party can see from where they stand. */
export function meetGrounds(w: World, zones: readonly Zone[] = Object.values(w.state.zones)): void {
  const { encounter, party, groundsMet } = w.state
  if (!encounter) return
  const fresh = zones.flatMap((zone) => { const it = patchOf(w, zone); return it && !groundsMet.includes(it.ground.id) ? [it] : [] })
  if (fresh.length === 0) return
  const eyes = party.filter((m) => encounter.positions[m.creature] && w.isUp(m.creature)).map((m) => squaresOf(w, m.creature))
  for (const { zone, ground } of fresh) {
    if (!groundsMet.includes(ground.id) && zone.squares.some((k) => eyes.some((from) => hasLine(encounter.map, from, [fromKey(k)])))) groundsMet.push(ground.id)
  }
}

// ---- in words ----

/** What lies on a square, for whoever points at it. `left`: rounds until it is over. */
export interface GroundWords { id: string; name: string; text: string; left: number | null; /** What its scripts say about `who`. */ tells: string[] }
export function groundWords(w: World, square: string, who: string): GroundWords[] {
  return patchesAt(w, square).map(({ ground, instance }) => {
    const { $each, $felt: _, ...state } = instance.state
    const each = ($each as Record<string, Record<string, Json>> | undefined)?.[who] ?? ground.each
    const left = instance.ends.flatMap((e) => (e.on === 'rounds' ? [e.left] : []))
    const tells = Object.values(ground.on).flat().flatMap(({ handler, params }) => {
      const code = w.content.handlers.get(handler)
      const told = code?.type === 'moment' ? code.tells?.({ params: code.params.parse(params), who, each: structuredClone(each), state: structuredClone(state) }) : null
      return told ? [told] : []
    })
    return { id: ground.id, name: ground.name, text: ground.text ?? '', left: left.length > 0 ? Math.min(...left) : null, tells }
  })
}

// ---- once in a round ----

/** A point in time, to be kept in a memory. */
export type Stamp = { clock: number; turn: string | null }
export const stampOf = (w: World): Stamp => ({ clock: w.state.clock, turn: w.state.encounter?.order[w.state.encounter.current]?.creature ?? null })
/** Has a whole round gone by since then? In a fight it ends with the turn of whoever it began with. */
export function roundSince(w: World, stamp: Json | undefined): boolean {
  if (!stamp) return true
  const { clock, turn } = stamp as Stamp
  if (w.state.clock !== clock + 1) return w.state.clock > clock + 1
  const { encounter } = w.state
  return !encounter || encounter.order.findIndex((it) => it.creature === turn) <= encounter.current
}
type Felt = Record<string, Stamp>
const feltOf = (patch: Patch): Felt => (patch.instance.state['$felt'] ??= {}) as Felt
function feel(w: World, who: string, how: 'walked' | 'laid' | 'began'): void {
  const kinds = new Set(groundsUnder(w, who).map((it) => it.ground.id))
  for (const kind of kinds) {
    // What one ground has done may have changed the others.
    const here = groundsUnder(w, who).filter((it) => it.ground.id === kind)
    const [first] = here
    if (!first || w.state.creatures[who]?.dead !== false || !here.every((it) => roundSince(w, feltOf(it)[who]))) continue
    for (const it of here) feltOf(it)[who] = stampOf(w)
    w.emit('ground.felt', { who, source: makerOf(w, first.instance), zone: first.zone.id, ground: kind, how })
  }
}
export function beginOnGround(w: World, who: string): void {
  beginAtPit(w, who)
  if (w.state.creatures[who]?.dead === false && !fallIn(w, who)) return feel(w, who, 'began')
  feel(w, who, 'walked')
}
/** What a ground remembers of somebody goes with them to the next patch of the same kind. */
function carry(who: string, before: readonly Patch[], now: readonly Patch[]): void {
  for (const to of now) {
    const from = before.find((it) => it.ground.id === to.ground.id)
    if (!from || from.zone.id === to.zone.id) continue
    for (const memory of ['$each', '$felt']) {
      const [old, fresh] = [from, to].map((it) => (it.instance.state[memory] ??= {}) as Record<string, Json>) as [Record<string, Json>, Record<string, Json>]
      if (old[who] !== undefined) fresh[who] ??= structuredClone(old[who]!)
    }
  }
}
/** Somebody is somewhere else now. `before`: what they stood on. `careless`: they set off traps. Says whether one has gone off. */
export function movedOnGround(w: World, who: string, before: readonly Patch[], careless = true): boolean {
  if (Object.keys(w.state.zones).length === 0) return false
  const fell = fallIn(w, who)
  const now = groundsUnder(w, who)
  carry(who, before, now)
  for (const { zone, ground, instance } of before) {
    if (w.state.zones[zone.id] && !now.some((it) => it.ground.id === ground.id)) w.emit('ground.left', { who, source: makerOf(w, instance), zone: zone.id, ground: ground.id })
  }
  if (!w.state.creatures[who]?.dead) feel(w, who, 'walked')
  return !fell && careless && stepOnTraps(w, who)
}

// ---- changing ----

/** Puts a ground there, or bare floor. `from`: where the old one was, if the new one hangs elsewhere. */
export function layGround(w: World, what: string | null, squares: readonly string[], { source = NOBODY, ends, state, from }: Laying & { from?: Layer } = {}): string | null {
  w.mustWrite('lay ground')
  const { encounter } = w.state
  const ground = what === null ? null : w.content.ground(what)
  const layer = ground?.in ?? from ?? 'floor'
  const layers = new Set([layer, from ?? layer])
  // Without anybody standing anywhere, as during a long journey, only what lies there already can change.
  const some = [...new Set(squares)].filter((k) => !encounter || isFloor(encounter.map, fromKey(k)))
  if (some.length === 0) return null
  const taken = new Set(some)

  // First the old one says goodbye.
  const there = !encounter ? [] : w.present().filter((id) => !w.creature(id).dead && squaresOf(w, id).some((p: Point) => taken.has(keyOf(p))))
  const before = there.map((id) => [id, groundsUnder(w, id)] as const)
  for (const [who, under] of before) for (const { zone, instance, ground: old } of under) {
    if (!layers.has(old.in) || old.id === what || !w.state.zones[zone.id]) continue
    if (squaresOf(w, who).some((p) => zone.squares.includes(keyOf(p)) && !taken.has(keyOf(p)))) continue
    w.emit('ground.gone', { who, source: makerOf(w, instance), zone: zone.id, ground: old.id, becomes: what })
  }
  for (const zone of Object.values(w.state.zones)) {
    const old = patchOf(w, zone)
    if (!old || !layers.has(old.ground.in) || !zone.squares.some((k) => taken.has(k))) continue
    if (!ground) w.log({ type: 'zone', zone: zone.id, name: zone.name, squares: zone.squares.filter((k) => taken.has(k)), gone: true })
    zone.squares = zone.squares.filter((k) => !taken.has(k))
    if (zone.squares.length === 0) drop(w, zone.id)
  }
  w.touch()
  liftOut(w)
  if (!ground) return null

  const memory = { ...structuredClone(ground.state), ...state }
  if (ground.deep) memory['depth'] = depthOnLaying(w, ground, memory)
  const id = w.newId('ground')
  w.state.zones[id] = { id, name: ground.name, source, squares: some, difficult: ground.difficult }
  w.addInstance({
    id: `${id}/effect`, feature: ground.id, bearer: { kind: 'zone', id }, source,
    ends: ends ?? lasting(ground, source), state: memory,
  })
  w.log({ type: 'zone', zone: id, name: ground.name, squares: some })
  for (const [who, under] of before) carry(who, under, groundsUnder(w, who))
  meetGrounds(w, [w.state.zones[id]!])
  if (ground.deep) {
    for (const who of w.present()) if (w.creature(who).dead) fallIn(w, who)
    for (const [who] of before) openUnder(w, who)
  }
  for (const [who] of before) feel(w, who, 'laid')
  return w.state.zones[id] ? id : null
}
const lasting = (ground: Ground, source: string): Ends[] => (ground.lasts === undefined ? [] : [{ on: 'rounds', left: ground.lasts, creature: source }])
function drop(w: World, zone: string): void {
  delete w.state.zones[zone]
  for (const [id, it] of Object.entries(w.state.instances)) if (it.bearer.kind === 'zone' && it.bearer.id === zone) delete w.state.instances[id]
  w.touch()
}
/** What the next ground takes over from the one before: how strong the magic was. */
function inherited({ state }: Instance): Record<string, Json> {
  return Object.fromEntries(['casterLevel', 'dc', 'spellLevel'].flatMap((key) => (state[key] === undefined ? [] : [[key, state[key]!]])))
}
/** Its time is over, or somebody has ended it. */
export function endGround(w: World, instance: Instance, reason: string): void {
  const zone = w.state.zones[instance.bearer.id]
  const ground = w.content.ground(instance.feature)
  w.run.ending.add(instance.id)
  if (zone) layGround(w, reason === 'over' && ground.then ? next(w, ground, ground.then) : null, zone.squares, { source: instance.source, from: ground.in, state: inherited(instance) })
  w.run.ending.delete(instance.id)
  drop(w, instance.bearer.id)
  liftOut(w)
}

/** Something touches the ground. Whatever lies there says for itself what it makes of that. */
export function touchGround(w: World, { type, squares, by = null, amount = 0, spared = [] }: Touch): void {
  if (!w.state.encounter || Object.keys(w.state.zones).length === 0) return
  const index = groundIndex(w)
  const reactionOf = (patch: Patch | undefined) => patch?.ground.touched[type]
  const met: Record<Layer, Set<string>> = {
    floor: new Set(squares.filter((k) => reactionOf(index.get(k)?.floor))),
    // What lies on the floor shields what hangs above it.
    air: new Set(squares.filter((k) => !index.get(k)?.floor && reactionOf(index.get(k)?.air))),
  }
  for (const layer of ['floor', 'air'] as const) {
    joined(w, [...met[layer]].filter((k) => reactionOf(index.get(k)?.[layer])!.runs), layer).filter((k) => reactionOf(index.get(k)?.[layer])).forEach((k) => met[layer].add(k))
  }
  const groups = new Map<Patch, string[]>()
  for (const layer of ['floor', 'air'] as const) for (const k of met[layer]) {
    const patch = index.get(k)![layer]!
    groups.set(patch, [...(groups.get(patch) ?? []), k])
  }
  const [hurt, changed] = [new Map<string, { patch: Patch; dice: string }>(), [] as [Patch, string | null, string[]][]]
  for (const [patch, some] of groups) {
    if (!w.state.zones[patch.zone.id]) continue
    if (w.emit('ground.touched', { by, source: makerOf(w, patch.instance), zone: patch.zone.id, ground: patch.ground.id, touch: type, squares: some, prevented: false }).prevented) continue
    const { becomes, hurts } = reactionOf(patch)!
    if (hurts !== undefined) for (const who of w.present()) {
      if (hurt.has(who) || (hurts === 'half' && spared.includes(who))) continue
      if (groundsUnder(w, who).some((it) => it.zone.id === patch.zone.id) && squaresOf(w, who).some((p) => some.includes(keyOf(p)))) hurt.set(who, { patch, dice: hurts })
    }
    if (becomes !== undefined) changed.push([patch, becomes === 'nothing' ? null : next(w, patch.ground, becomes), some])
  }
  for (const [who, { patch, dice }] of hurt) {
    if (w.state.creatures[who]?.dead !== false) continue
    const source = by !== null && w.state.creatures[by] ? by : makerOf(w, patch.instance) ?? who
    const much = dice === 'half' ? Math.floor(amount / 2) : w.roll(dice, source, patch.ground.name, 1, { use: 'damage' })
    if (much > 0) w.damage({ target: who, source, parts: [{ amount: much, type, label: patch.ground.name }], tags: ['ground'] })
  }
  for (const [patch, becomes, some] of changed) {
    // A patch may have changed under what the others did.
    const left = some.filter((k) => w.state.zones[patch.zone.id]?.squares.includes(k))
    layGround(w, becomes, left, { source: by ?? patch.instance.source, from: patch.ground.in, state: inherited(patch.instance) })
  }
}
/** Would this ground go on burning, if `type` touched it? Fire does not reach for the water beside it. */
const wouldCatch = (w: World, patch: Patch | undefined, type: string): boolean => {
  const becomes = patch?.ground.touched[type]?.becomes
  return becomes !== undefined && becomes !== 'nothing' && w.content.ground(next(w, patch!.ground, becomes)).touches === type
}
/** What spreading ground reaches for now that a round of it is over. */
export function creepingGround(w: World, belongs: (creature: string) => boolean): Touch[] {
  if (!w.state.encounter || Object.keys(w.state.zones).length === 0) return []
  const index = groundIndex(w)
  return Object.values(w.state.zones).flatMap((zone) => {
    const patch = patchOf(w, zone)
    if (!patch?.ground.spreads || !patch.ground.touches || !belongs(patch.instance.source)) return []
    const type = patch.ground.touches
    const squares = [...new Set(zone.squares.flatMap((k) => beside(w, k)))].filter((k) => wouldCatch(w, index.get(k)?.[patch.ground.in], type))
    return squares.length === 0 ? [] : [{ type, squares, by: patch.instance.source }]
  })
}

/** Something new comes onto the ground. First what lies there answers to it, then it answers to what lies there. */
export function pour(w: World, what: string, squares: readonly string[], options: Laying = {}): void {
  w.mustWrite('pour')
  const fresh = w.content.ground(what)
  const index = groundIndex(w)
  const [touching, plain, meets] = [[] as string[], [] as string[], new Map<Patch, string[]>()]
  for (const k of new Set(squares)) {
    // A pit swallows whatever comes over it.
    if (index.get(k)?.floor?.ground.deep) continue
    const old = index.get(k)?.[fresh.in]
    if (old && fresh.touches !== undefined && old.ground.touched[fresh.touches]) touching.push(k)
    else if (old?.ground.touches !== undefined && old.ground.id !== what && fresh.touched[old.ground.touches]) meets.set(old, [...(meets.get(old) ?? []), k])
    else plain.push(k)
  }
  if (touching.length > 0) touchGround(w, { type: fresh.touches!, squares: touching, by: options.source ?? null })
  layGround(w, what, plain, options)
  for (const [old, some] of meets) {
    const { becomes } = fresh.touched[old.ground.touches!]!
    // Oil on burning oil: it burns on.
    if (becomes !== undefined) layGround(w, becomes === 'nothing' ? null : next(w, old.ground, becomes), some, { ...options, ends: undefined, from: fresh.in })
  }
  // What is poured out beside a fire catches at once.
  const now = groundIndex(w)
  const caught = new Map<string, string[]>()
  for (const k of plain) for (const next of beside(w, k)) {
    const near = now.get(next)?.[fresh.in]?.ground
    if (near?.spreads && near.touches && wouldCatch(w, now.get(k)?.[fresh.in], near.touches)) caught.set(near.touches, [...(caught.get(near.touches) ?? []), k])
  }
  for (const [type, some] of caught) touchGround(w, { type, squares: some, by: options.source ?? null })
}
