// What a piece of ground is likely to do to somebody who walks in: found out by letting the rules run on a copy, with dice that are fixed.
// Nothing here is kept twice. A ground says what it does, and this only looks. docs/cookbook/keep-heroes-out-of-harm.md
import type { Content } from './content.ts'
import { hopedDice } from './dice.ts'
import { beginOnGround, movedOnGround, turnsInto } from './ground.ts'
import { QuestionSignal, Refusal, World } from './world.ts'
import { leanOf } from './leanings.ts'
import { copyState, type BattleMap, type CreatureState, type Point, type Encounter, type GameState, type Zone } from './state.ts'
import type { GameEvent } from './events.ts'
import type { Feature, Ground } from './schema.ts'
import { knowsTrap, treads } from './traps.ts'
import { fallChance, pitById, pitOf, saveDc, slopesAt } from './pits.ts'
import { keyOf, map as mapOf, sideOf, squaresAt, squaresOf } from './space.ts'
import { areaFor, perform, type Performance } from './actions.ts'

/** What it does to one creature. `damage`: hit points on average. `chance`: how likely anything bad happens at all, 0 to 1. */
export interface Harm { damage: number; types: string[]; chance: number; /** Names of what they get, such as "Prone". */ also: string[]; /** It keeps them there: a pit. */ stuck?: true }
/** Ground with whoever it is bad for. */
export interface Peril { zone: string; name: string; squares: readonly string[]; harms: Record<string, Harm> }

/** All it does to one creature, the good as well. `heals`: hit points on average. `leans`: how far it moves them on each axis, on average. */
export interface Fate { harm: Harm | null; heals: number; leans: Record<string, number> }

/** Runs something that may ask, outside of a fight where nobody is there to answer: whatever has a no is left alone, and otherwise the first will do. */
export function unasked<T>(state: GameState, content: Content, edit: (w: World) => T): { state: GameState; events: GameEvent[]; result: T } {
  const answers: { question: string; choice: string }[] = []
  for (;;) {
    const w = new World(copyState(state), content, { answers })
    try {
      const result = edit(w)
      return { state: w.state, events: w.run.events, result }
    } catch (error) {
      if (!(error instanceof QuestionSignal)) throw error
      answers.push({ question: error.question.id, choice: quietly(error.question.options) })
    }
  }
}
export const quietly = (options: readonly { id: string }[]): string => (options.find((o) => o.id === 'no') ?? options[0]!).id
/** Squares without a fight on them: enough for everything that needs to know who is where. Nobody on them is taken by surprise. */
export const bareEncounter = (map: BattleMap, positions: Encounter['positions'] = {}): Encounter => ({
  map, positions, order: [], current: 0, round: 1, surprise: false, unaware: [], acted: Object.keys(positions), turns: {}, opportunities: {}, ready: {}, delaying: [], waiting: [], casting: {}, finished: [],
  fixtures: {}, coming: [], goOn: false, ended: [], winner: null, outcome: null, enmity: [], truces: [], gone: [], recognised: [], place: null, first: null, partyCanDie: false,
})

const TAKES: Readonly<Record<string, boolean>> = { 'can-act': false, 'can-attack': false, 'can-move': false, 'can-cast': false, 'move-only': true, 'single-action': true, prone: true, helpless: true, blind: true }
/** Does this only make things worse for whoever has it? */
export function isBurden({ kind, rules, modifiers, on }: Feature): boolean {
  if (kind !== 'condition') return false
  if (rules.some((r) => (r.when === undefined && r.set !== undefined && TAKES[r.rule] === r.set) || (r.rule === 'control' && r.set !== 'own'))) return true
  const signs = modifiers.map((m) => (typeof m.value === 'number' ? Math.sign(m.value) : m.value.trim().startsWith('-') ? -1 : 1))
  if (signs.includes(1)) return false
  return signs.includes(-1) || on['turn.started'] !== undefined
}

/** One creature alone on this ground: they walk in, and if nothing happens they stay for a round. */
interface Tried { damage: number; types: string[]; also: string[]; stuck: boolean; heals: number; leans: Record<string, number> }
function tried(state: GameState, content: Content, zone: Zone, who: string, die: number): Tried {
  const side = state.creatures[who]!.side
  const { result } = unasked({ ...state, dice: hopedDice(side, die, die) }, content, (w) => {
    const before = new Set(Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === who).map((i) => `${i.feature} ${i.source}`))
    const { damage } = w.creature(who)
    const lean = (it: CreatureState | undefined) => Object.fromEntries(content.leanings.flatMap((l) => (it ? [[l.id, leanOf(it, l).value]] : [])))
    const stood = lean(w.creature(who))
    const outcome = () => {
      const c = w.state.creatures[who]
      const types = w.run.events.flatMap((e) => (e.type === 'damage' && e.target === who ? e.parts.map((p) => p.type) : []))
      const fresh = Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === who && !before.has(`${i.feature} ${i.source}`)).map((i) => i.feature)
      const burdens = [...new Set(fresh)].filter((f) => content.has(f) && isBurden(content.feature(f)))
      const pit = c === undefined ? null : pitOf(w, who)
      if (pit?.ground.gives !== undefined && !burdens.includes(pit.ground.gives)) burdens.push(pit.ground.gives)
      const moved = Object.entries(lean(c)).filter(([id, value]) => value !== stood[id]).map(([id, value]) => [id, value - stood[id]!])
      return { stuck: pit !== null, heals: healing(w, who), leans: Object.fromEntries(moved), damage: Math.max(0, (c?.damage ?? damage) - damage), types: [...new Set(types)], also: [...(c === undefined || c.dead ? ['death'] : []), ...burdens.map((f) => content.feature(f).name)] }
    }
    const at = w.state.encounter!.positions[who]!
    w.emit('movement.entered-square', { mover: who, from: keyOf({ ...at, x: at.x - 1 }), to: keyOf(at), stops: false })
    movedOnGround(w, who, [])
    const walked = outcome()
    if (walked.damage > 0 || walked.also.length > 0 || walked.heals > 0 || Object.keys(walked.leans).length > 0 || w.state.creatures[who]?.dead !== false) return walked
    w.state.clock++
    beginOnGround(w, who)
    return outcome()
  })
  return result
}
const healing = (w: World, who: string): number => w.run.events.reduce((sum, e) => sum + (e.type === 'heal' && e.target === who ? e.amount : 0), 0)
/** A small piece of the game with one creature on this ground, so that a copy of it costs nothing. */
function stage(state: GameState, content: Content, zone: Zone, who: string): { state: GameState; zone: Zone } {
  const side = sideOf(new World(state, content, { readOnly: true }), who)
  const size = side + 4
  const squares = Array.from({ length: size * size }, (_, i) => `${i % size},${Math.floor(i / size)}`)
  const effect = state.instances[`${zone.id}/effect`]!
  const { $felt: _, $each, ...memory } = effect.state
  const mine = ($each as Record<string, unknown> | undefined)?.[who]
  const items = Object.fromEntries(Object.entries(state.items).filter(([, { where }]) => (where.at === 'worn' || where.at === 'carried') && where.creature === who))
  const instances = Object.fromEntries(Object.entries(state.instances).filter(([, { bearer }]) => (bearer.kind === 'creature' && bearer.id === who) || (bearer.kind === 'item' && items[bearer.id] !== undefined)))
  const lies = { ...zone, squares, ...(zone.trap ? { trap: { ...zone.trap, area: [] } } : {}) }
  return { zone: lies, state: {
    ...state, items, zones: { [zone.id]: lies }, encounter: bareEncounter({ width: size, height: size, walls: [], obstacles: [], difficult: [] }, { [who]: { x: 2, y: 2, layer: 0 } }), pending: null,
    instances: { ...instances, [effect.id]: { ...effect, state: { ...memory, ...(mine === undefined ? {} : { $each: { [who]: mine } }) } as typeof effect.state } },
  } }
}

const known = new WeakMap<GameState, Map<string, Fate>>()
/** The same creature on the same ground is asked about again and again, by states that differ only in the time. */
const told = new WeakMap<Content, Map<string, Fate>>()
const NOTHING: Fate = { harm: null, heals: 0, leans: {} }
/** What a ground does to somebody, or null if nothing bad. What is only slow is no harm. */
export const harmOf = (state: GameState, content: Content, zone: string, who: string): Harm | null => fateOf(state, content, zone, who).harm
/** The same with the good in it. */
export function fateOf(state: GameState, content: Content, zone: string, who: string): Fate {
  let here = known.get(state)
  if (!here) known.set(state, (here = new Map()))
  const key = `${zone} ${who}`
  if (!here.has(key)) here.set(key, worked(state, content, zone, who))
  return here.get(key)!
}
function worked(state: GameState, content: Content, id: string, who: string): Fate {
  const [zone, effect, creature] = [state.zones[id], state.instances[`${id}/effect`], state.creatures[who]]
  if (!zone || !effect || !creature || creature.dead) return NOTHING
  if (zone.trap ? zone.trap.is !== 'armed' || !knowsTrap(state, zone, creature.side) || !treads(new World(state, content, { readOnly: true }), who, zone) : !effect.feature.startsWith('ground.')) return NOTHING
  // A trap that is known is kept off, whatever it does: it may ring a bell.
  const ground: Pick<Ground, 'id' | 'avoid' | 'gives'> = zone.trap ? content.trap(effect.feature) : content.ground(effect.feature)
  const set = stage(state, content, zone, who)
  let all = told.get(content)
  if (!all) told.set(content, (all = new Map()))
  const { [effect.id]: lies, ...own } = set.state.instances
  const key = JSON.stringify([ground.id, state.creatures[effect.source] ? effect.source : null, lies!.state, creature, Object.values(own).map(({ feature, state }) => [feature, state]), Object.values(set.state.items)])
  if (!all.has(key)) {
    if (all.size > 400) all.clear()
    all.set(key, tests(set, content, who, ground.avoid, ground.gives === undefined ? null : content.feature(ground.gives)))
  }
  const fate = all.get(key)!
  // It is about to become something else, and whoever stays gets that. So a blow that is announced can be stepped out of.
  const next = zone.trap || !effect.ends.some((e) => e.on === 'rounds' && e.left <= 1) ? undefined : content.ground(effect.feature).then
  if (next === undefined || (fate.harm && fate.harm.damage > 0)) return fate
  const later = worked({ ...state, instances: { ...state.instances, [effect.id]: { ...effect, feature: turnsInto(content, content.ground(effect.feature), next), ends: [] } } }, content, id, who)
  return later.harm ? { ...fate, harm: later.harm } : fate
}
function tests({ state, zone }: { state: GameState; zone: Zone }, content: Content, who: string, avoid: boolean | undefined, gives: Feature | null): Fate {
  const world = new World(state, content, { readOnly: true })
  const lent = gives !== null && isBurden(gives) && world.has(who, gives.id) ? [gives.name] : []
  const seen = new Map<number, ReturnType<typeof tried>>()
  const at = (die: number) => { if (!seen.has(die)) seen.set(die, tried(state, content, zone, who, die)); return seen.get(die)! }
  const bad = (it: ReturnType<typeof tried>) => it.damage > 0 || it.also.length > 0
  const same = (a: number, b: number) => JSON.stringify(at(a)) === JSON.stringify(at(b))
  const worst = at(1)
  const nothing = avoid === true ? { damage: 0, types: [], chance: 1, also: [] } : null
  if (!bad(worst) && lent.length === 0 && same(1, 20)) return { harm: nothing, heals: worst.heals, leans: worst.leans }
  // The higher the roll the better: between two rolls with the same end lies nothing else.
  const between = (low: number, high: number): number[] => (high - low <= 1 || same(low, high) ? [] : [Math.floor((low + high) / 2)].flatMap((m) => { at(m); return [...between(low, m), m, ...between(m, high)] }))
  between(1, 20)
  const rolls = [...seen.keys()].sort((a, b) => a - b)
  const all = Array.from({ length: 20 }, (_, i) => at(rolls.findLast((r) => r <= i + 1)!))
  const mean = (of: (it: Tried) => number) => all.reduce((sum, it) => sum + of(it), 0) / 20
  const rest = { heals: mean((it) => it.heals), leans: Object.fromEntries([...new Set(all.flatMap((it) => Object.keys(it.leans)))].map((id) => [id, mean((it) => it.leans[id] ?? 0)])) }
  if (avoid === false || (lent.length === 0 && !all.some(bad))) return { harm: avoid === false ? null : nothing, ...rest }
  return { ...rest, harm: { damage: all.reduce((sum, it) => sum + it.damage, 0) / 20, types: worst.types, chance: lent.length > 0 && !bad(worst) ? 1 : all.filter(bad).length / 20, also: [...new Set([...all.flatMap((it) => it.also), ...lent])], ...(all.some((it) => it.stuck) ? { stuck: true as const } : {}) } }
}
/** Everything that lies here and is bad for one of these. */
export function perilsFor(state: GameState, content: Content, who: readonly string[]): Peril[] {
  return Object.values(state.zones).flatMap((zone) => {
    const harms = Object.fromEntries(who.flatMap((id) => { const harm = harmOf(state, content, zone.id, id); return harm ? [[id, harm] as const] : [] }))
    return Object.keys(harms).length > 0 ? [{ zone: zone.id, name: zone.name, squares: zone.squares, harms }] : []
  })
}

// ---- walking in a fight ----

/** Every square that is bad for this one, with the zones that make it so. */
export function harmfulSquares(w: World, who: string): Map<string, string[]> {
  const found = new Map<string, string[]>()
  for (const zone of Object.values(w.state.zones)) if (harmOf(w.state, w.content, zone.id, who)) for (const square of zone.squares) found.set(square, [...(found.get(square) ?? []), zone.id])
  return found
}
/** Squares that this one keeps off on their way. What they stand in they have felt already: only staying in it costs again. */
export function avoided(w: World, who: string, bad = harmfulSquares(w, who)): Set<string> {
  if (bad.size === 0) return new Set()
  const under = new Set(squaresOf(w, who).flatMap((s) => bad.get(keyOf(s)) ?? []))
  return new Set([...bad].filter(([, zones]) => zones.some((id) => !under.has(id))).map(([square]) => square))
}
/** The same harm, if it only comes about with this chance. */
const perhaps = (harm: Harm, chance: number): Harm => ({ ...harm, damage: harm.damage * chance, chance: harm.chance * chance })
/** What it means to end a turn there beside pits whose edges slope: the fall, and how likely it is. */
export function edgesAt(w: World, who: string, at?: Point): { zone: string; harm: Harm }[] {
  return slopesAt(w, who, at).flatMap(({ pit, dc }) => { const harm = harmOf(w.state, w.content, pit.zone.id, who); return harm ? [{ zone: pit.zone.id, harm: perhaps(harm, fallChance(w, who, pit, dc)) }] : [] })
}
/** What a way leads this one through, and what it ends in. Whoever stands in something already has had their share of it, unless they stay. */
export function perilsOn(w: World, who: string, path: readonly Point[]): Peril[] {
  const bad = harmfulSquares(w, who)
  if (bad.size === 0 || path.length === 0) return []
  const edges = new Map(edgesAt(w, who, path.at(-1)!).map(({ zone, harm }) => [zone, harm]))
  const m = mapOf(w)
  const side = sideOf(w, who)
  const on = (p: Point) => squaresAt(m, p, side).flatMap((s) => bad.get(keyOf(s)) ?? [])
  const under = new Set(squaresOf(w, who).flatMap((s) => bad.get(keyOf(s)) ?? []))
  const zones = new Set([...path.flatMap(on).filter((id) => !under.has(id)), ...on(path.at(-1)!)])
  const through = new Set(zones)
  for (const id of edges.keys()) zones.add(id)
  return [...zones].map((id) => { const { name, squares } = w.state.zones[id]!; return { zone: id, name, squares, harms: { [who]: through.has(id) ? harmOf(w.state, w.content, id, who)! : edges.get(id)! } } })
}

// ---- before it is done ----

/** What an action makes of the ground, and what that does to whoever stands there. */
export interface GroundPreview {
  /** Which squares become what. `null` is bare floor. */
  changes: { from: string | null; to: string | null; squares: string[] }[]
  /** Everybody it does something to: at once, such as lightning in water, and from then on. */
  who: Record<string, Fate & { now: { damage: number; types: string[] } | null }>
  /** A script says no to it there, and this is why. Then nothing changes. */
  refused?: string
}
/** Nothing lies there that answers to what this action does. Much cheaper to see than to try. */
function leavesItAlone(state: GameState, content: Content, deed: Performance): boolean {
  const { action, aim } = deed
  if (action.pours || action.handler !== undefined) return false
  const answering = Object.values(state.zones).filter(({ id }) => { const feature = state.instances[`${id}/effect`]?.feature; return feature?.startsWith('ground.') && action.damage.some(({ type }) => content.ground(feature).touched[type]) })
  if (answering.length === 0) return true
  const w = new World(state, content, { readOnly: true })
  const squares = new Set([...areaFor(w, deed, aim), ...(aim.targets ?? []).flatMap((id) => squaresOf(w, id))].map(keyOf))
  return !answering.some((zone) => zone.squares.some((square) => squares.has(square)))
}
/** Does it on a copy, with dice that are fixed: whoever does it strikes, and the others fail. Null: the ground stays as it is. It never throws a refusal: that is an answer too. */
export function groundPreview(state: GameState, content: Content, deed: Performance): GroundPreview | null {
  if (!state.encounter || leavesItAlone(state, content, deed)) return null
  const side = state.creatures[deed.actor]!.side
  let after: { state: GameState; events: GameEvent[] }
  try {
    after = unasked({ ...state, dice: hopedDice(side, 15, 2) }, content, (w) => perform(w, deed))
  } catch (error) {
    if (error instanceof Refusal) return { changes: [], who: {}, refused: error.message }
    throw error
  }
  const [old, now] = [lying(state, content), lying(after.state, content)]
  const groups = new Map<string, GroundPreview['changes'][number]>()
  const put = (from: string | null, to: string | null, square: string) => {
    if (from === to) return
    const group = `${from} ${to}`
    if (!groups.has(group)) groups.set(group, { from, to, squares: [] })
    groups.get(group)!.squares.push(square)
  }
  for (const square of new Set([...old.keys(), ...now.keys()].map((key) => key.slice(key.indexOf(' ') + 1)))) {
    const [floor, air] = (['floor', 'air'] as const).map((layer) => [old.get(`${layer} ${square}`) ?? null, now.get(`${layer} ${square}`) ?? null] as const) as [readonly [string | null, string | null], readonly [string | null, string | null]]
    // Water that boils hangs in the air afterwards: still one thing that has become another.
    if (floor[0] && !floor[1] && air[1] && air[0] !== air[1]) put(floor[0], air[1], square)
    else { put(...floor, square); put(...air, square) }
  }
  // The ground signs what it does with its name.
  const names = new Set([...old.values(), ...now.values()].map((id) => content.ground(id).name))
  const hurt = after.events.flatMap((e) => (e.type === 'damage' && e.parts.some((p) => names.has(p.label)) ? [e] : []))
  if (groups.size === 0 && hurt.length === 0) return null
  const changed = new Set([...groups.values()].flatMap((g) => g.squares))
  const who: GroundPreview['who'] = {}
  const jumped = new Set(after.events.flatMap((e) => (e.type === 'moved' && (e.kind === 'jumps' || e.kind === 'falls') ? [e.who] : [])))
  // The new ground, and everybody as they are now: what the action itself does to them is told elsewhere.
  const lies = Object.fromEntries(Object.entries(after.state.instances).filter(([, { bearer }]) => bearer.kind === 'zone'))
  const then: GameState = { ...after.state, creatures: state.creatures, items: state.items, instances: { ...Object.fromEntries(Object.entries(state.instances).filter(([, { bearer }]) => bearer.kind !== 'zone')), ...lies } }
  for (const [id, landed] of Object.entries(after.state.encounter?.positions ?? {})) {
    if (state.creatures[id]?.dead !== false) continue
    // Whoever jumps away from a pit has stood there.
    const at = jumped.has(id) ? state.encounter.positions[id] ?? landed : landed
    const own = squaresAt(state.encounter.map, at, sideOf(new World(then, content, { readOnly: true }), id)).map(keyOf)
    const zones = Object.values(after.state.zones).filter((zone) => own.some((k) => changed.has(k) && zone.squares.includes(k)))
    const seer = new World(then, content, { readOnly: true })
    const fates = zones.map((zone) => {
      const [fate, pit] = [fateOf(then, content, zone.id, id), pitById(seer, zone.id)]
      // A pit opens under them, and they may jump aside.
      const dc = pit ? saveDc(seer, pit) : 0
      return pit && fate.harm && dc > 0 ? { ...fate, harm: perhaps(fate.harm, fallChance(seer, id, pit, dc)) } : fate
    })
    // What has happened on the way down is in there already.
    const struck = after.state.encounter?.positions[id]?.down ? [] : hurt.filter((e) => e.target === id)
    const now = struck.length > 0 ? { damage: struck.reduce((sum, e) => sum + e.amount, 0), types: [...new Set(struck.flatMap((e) => e.parts.map((p) => p.type)))] } : null
    const leans: Record<string, number> = {}
    for (const fate of fates) for (const [axis, by] of Object.entries(fate.leans)) leans[axis] = (leans[axis] ?? 0) + by
    const harm = fates.reduce<Harm | null>((all, { harm: one }) => (!one ? all : !all ? one : { damage: all.damage + one.damage, types: [...new Set([...all.types, ...one.types])], chance: 1 - (1 - all.chance) * (1 - one.chance), also: [...new Set([...all.also, ...one.also])], ...(all.stuck || one.stuck ? { stuck: true as const } : {}) }), null)
    const heals = fates.reduce((sum, f) => sum + f.heals, 0)
    if (now || harm || heals > 0 || Object.keys(leans).length > 0) who[id] = { harm, heals, leans, now }
  }
  return { changes: [...groups.values()], who }
}
/** What lies on each square, by layer. */
function lying({ zones, instances }: GameState, content: Content): Map<string, string> {
  const found = new Map<string, string>()
  for (const zone of Object.values(zones)) {
    const feature = instances[`${zone.id}/effect`]?.feature
    if (feature?.startsWith('ground.')) for (const square of zone.squares) found.set(`${content.ground(feature).in} ${square}`, feature)
  }
  return found
}
