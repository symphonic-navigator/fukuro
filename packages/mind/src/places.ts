// Places that are good for something, posts nobody leaves, and things that can be used or broken.
import { avoided, averageDamage, BROKEN, fixtureArea, isNextTo, mainWeapon, nextState, profile, smashChance, space, squaresOfFixture, type Action, type AimedOption, type AnyCommand, type Options, type Point } from '@fukuro/rules'
import { aims, averageOf, outputOf, useWorth, type Deed, type Judge } from './judge.ts'
import type { Reason } from './state.ts'

/** What a thing does, as if it were an ability. */
const asOption = (action: Action): AimedOption => ({
  id: action.id, name: action.name, text: '', cost: 'standard', problem: null, count: 1, range: 999, targets: [], toggled: null, locked: false, uses: null,
  kind: action.target.kind === 'self' || (action.target.kind === 'burst' && action.target.range === 0) ? 'self' : action.target.kind.startsWith('creature') ? 'creatures' : 'place',
})
const fixture = (j: Judge, name: string) => j.w.state.encounter!.fixtures[name]!

/** Everything one could do with a thing, from wherever. */
export function thingDeeds(j: Judge, it: Options['things'][number], o: Options): Deed[] {
  const { w, me } = j
  const thing = fixture(j, it.thing)
  const deeds: Deed[] = []
  if (thing.use && nextState(thing) !== null && w.rule(me, 'uses-things')) {
    const { cost, action: id, at } = thing.use
    const can = cost === 'swift' ? o.turn.swift >= 1 : cost === 'move' ? o.turn.move + o.turn.standard >= 1 : cost === 'standard' ? o.turn.standard >= 1 : o.turn.standard >= 1 && o.turn.move >= 1
    const action = id ? w.content.action(id) : null
    const ways = action && !at ? aims(j, asOption(action)) : [{}]
    if (can) for (const aim of ways) deeds.push({ kind: 'operate', key: `operate ${it.thing}`, label: thing.name, thing: it.thing, aim, takes: cost === 'full-round' || cost === '1-round' ? 'full' : cost === 'standard' ? 'standard' : 'less', range: null, base: 0, because: [] })
  }
  if (thing.breaks?.action && o.turn.standard >= 1 && w.rule(me, 'can-attack')) deeds.push({ kind: 'smash', key: `smash ${it.thing}`, label: thing.name, thing: it.thing, weapon: mainWeapon(w, me), takes: 'standard', range: null, base: 0, because: [] })
  return deeds
}
/** Could it be done from there? */
export function thingFits(j: Judge, deed: Deed, at: Point, side: number): boolean {
  const { w, me } = j
  const thing = fixture(j, deed.thing!)
  if (deed.kind === 'operate') return isNextTo(w, me, thing, at)
  if (deed.kind !== 'smash') return true
  const m = space.map(w)
  const [from, to] = [space.squaresAt(m, at, side), squaresOfFixture(thing)]
  const p = profile(w, me, deed.weapon!)
  return p.ranged ? space.distanceOf(m, from, to) <= p.range * 6 : space.withinReach(m, from, to, p.reach?.max ?? w.stat(me, 'reach').total)
}
/** Used and broken things are judged by what they do, like everything else. `roughly`: it does not know yet where it will stand. */
export function thingWorth(j: Judge, deed: Deed, roughly: boolean): { points: number; because: Reason[] } {
  const { w, me, unit, foes, friends, dials } = j
  const thing = fixture(j, deed.thing!)
  const because: Reason[] = []
  let points = 0
  const add = (why: string, amount: number, about?: string) => { if (amount === 0) return; points += amount; because.push({ why, points: amount, ...(about === undefined ? {} : { about }) }) }
  const does = (id: string | undefined, at?: Point) => {
    if (!id) return
    const action = w.content.action(id)
    const squares = new Set(fixtureArea(w, me, thing, action, at).map(space.keyOf))
    const self = roughly ? w.state.encounter!.positions[me] : undefined
    // Roughly it may well stand somewhere else.
    if (self && space.squaresOf(w, me).some((s) => squares.has(space.keyOf(s)))) for (const s of space.squaresOf(w, me)) squares.delete(space.keyOf(s))
    const found = useWorth(j, { option: asOption(action), aim: deed.aim?.targets ? { targets: deed.aim.targets } : {}, ...(squares.size > 0 || !deed.aim?.targets ? { squares } : {}) })
    points += found.points
    because.push(...found.because)
  }
  if (deed.kind === 'smash') {
    does(thing.breaks?.action)
    if (points <= 0) return { points, because }
    const chance = smashChance(w, me, deed.thing!, deed.weapon) / 100
    const through = Math.max(0, averageDamage(w, me, deed.thing!, deed.weapon!) - thing.breaks!.hardness)
    const share = chance * Math.min(1, (through / Math.max(1, thing.breaks!.hp)) ** 1.5)
    return { points: points * share, because: because.map((r) => ({ ...r, points: r.points * share })) }
  }
  const { use } = thing
  const to = nextState(thing)
  if (!use || to === null || to === BROKEN) return { points: 0, because }
  does(use.action, use.at ?? deed.aim?.at)
  add('useful', (thing.worth[w.creature(me).side] ?? 0) / unit)
  // The floor goes away under whoever stands there.
  const drops = use.drops?.[to] ?? {}
  if (Object.keys(drops).length > 0) for (const id of [me, ...friends, ...foes]) {
    if (roughly && id === me) continue
    const feet = Math.max(0, ...space.squaresOf(w, id).map((s) => drops[space.keyOf(s)] ?? 0))
    if (feet === 0) continue
    // It hurts, and whoever is down there is not up here for a while.
    const hurt = Math.min(w.hp(id), averageOf('1d6') * Math.floor(feet / 10)) + outputOf(j, id)
    add(foes.includes(id) ? 'falls' : 'hits-friends', ((foes.includes(id) ? 1 : -1.5 * dials.comradeship) * hurt) / unit, id)
  }
  // A closed door between it and everybody it knows.
  if (use.passage === to && foes.length > 0 && foes.every((id) => !space.hasLine(space.map(w), space.squaresOf(w, me), space.squaresOf(w, id)))) add('way-is-shut', 0.4)
  if (use.cost === '1-round') points *= 0.7
  return { points, because }
}

// ---- posts ----

const near = (j: Judge, at: Point, side: number): number => space.distanceOf(space.map(j.w), space.squaresAt(space.map(j.w), at, side), j.post!.squares.map(space.fromKey))
export const atPost = (j: Judge, at: Point, side: number): boolean => j.post === null || near(j, at, side) <= j.post.reach
/** The way with the end closest to some squares that can be gone in this turn. */
function towards(j: Judge, o: Options, squares: readonly string[], actions = 1): { path: Point[]; there: boolean } | null {
  const { w, me } = j
  const m = space.map(w)
  const side = space.sideOf(w, me)
  const goals = squares.map(space.fromKey)
  const ways = [...space.reachable(w, me, 600, new Set(), avoided(w, me)).values()].filter((r) => r.canStop)
  const goal = ways.map((way) => ({ way, far: space.distanceOf(m, space.squaresAt(m, way.at, side), goals) })).sort((a, b) => a.far - b.far || a.way.harm - b.way.harm || a.way.cost - b.way.cost)[0]?.way
  if (!goal) return null
  const stops = new Map(o.moves.filter((move) => move.actions <= actions).map((move) => [space.keyOf(move.at), move]))
  const move = [...goal.path].reverse().map((at) => stops.get(space.keyOf(at))).find((s) => s !== undefined)
  return move ? { path: move.path, there: move.at === goal.at } : null
}
/** Whoever has a post and is not at it goes there first. */
export function toPost(j: Judge, o: Options): AnyCommand | null {
  const { w, me, post } = j
  if (!post || o.turn.move < 1 || !w.rule(me, 'can-move') || atPost(j, w.state.encounter!.positions[me]!, space.sideOf(w, me))) return null
  const way = towards(j, o, post.squares)
  return way ? { type: 'move', actor: me, path: way.path } : null
}
/** Whoever flees runs to a way out they know of, as long as nobody stands closer to it than they do. */
export function wayOut(j: Judge, o: Options): { path: Point[] } | null {
  const { w, me, foes, places } = j
  const m = space.map(w)
  const outs = places.filter((p) => p.means.some((id) => (w.content.meaning(id).worth.flee ?? 0) > 0))
  const from = (id: string, squares: readonly string[]) => space.distanceOf(m, space.squaresOf(w, id), squares.map(space.fromKey))
  const best = outs.map((p) => ({ p, far: from(me, p.squares) })).filter(({ p, far }) => far > 0 && foes.every((id) => from(id, p.squares) > far)).sort((a, b) => a.far - b.far)[0]
  return best ? towards(j, o, best.p.squares, 2) : null
}
