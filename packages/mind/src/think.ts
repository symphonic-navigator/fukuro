// How somebody decides. It gathers what can be done from where, judges it roughly, looks closely at the best,
// throws out nonsense, and draws: first what to do, then from where. An intention holds until something happens.
import { avoided, BAG, bestOffer, atPeace, canReach, chargePath, copyState, isNextTo, isWonOver, keeperOf, look, mainWeapon, nextState, operateProblem, optionsFor, smashProblem, whyNot, profile, setsOf, space, weaponsOf, type AnyCommand, type Content, type Feature, type GameEvent, type GameState, type Options, type Point, type Question, type World } from '@fukuro/rules'
import type { Dials } from './dials.ts'
import { aims, attackWorth, dangerMap, getsLoose, isCast, looseWorth, merit, outputOf, placeWorth, tollOf, useProblem, useWorth, type Danger, type Deed, type Judge } from './judge.ts'
import { compelled, intentOf, ofOwnWill, type Grip } from './compelled.ts'
import { atPost, thingDeeds, thingFits, thingWorth, toPost, wayOut } from './places.ts'
import { EARSHOT, imagine, learn, perceive, usual, type Guess } from './perceive.ts'
import { draw, hash, newMind, type GroupMind, type Intention, type Minds, type MindState, type Orders, type PlaceSeen, type Post, type Reason, type Said, type Thought } from './state.ts'

/** What is needed to think for the creatures of a game. */
export interface Table {
  content: Content
  /** The finished settings of a creature. */
  dials(w: World, id: string): Dials
  /** Who belongs together, and who leads them. Without it everybody on one side does. */
  groupOf?(id: string): Membership | null
  /** The places it may use, and the one it is bound to. */
  places?(w: World, id: string): PlaceSeen[]
  postOf?(w: World, id: string): Post | null
  /** What a script has to say, on the thread of the game. It only gets to read. */
  orders?(w: World, id: string): Orders | null
}
/** `together`: what one of them sees all of them know, however far away they are. */
interface Membership { key: string; leader?: string | null; together?: boolean }
interface Candidate { deed: Deed; how: 'stay' | 'step' | 'move'; at: Point; path: Point[]; points: number; because: Reason[]; /** There is no way to them at all. */ blocked?: boolean }

const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x))
const copy = (minds: Minds): Minds => structuredClone(minds)
export const mindOf = (minds: Minds, id: string): MindState => (minds.by[id] ??= newMind(hash(id, minds.seed)))
const allies = (w: World, me: string) => w.present().filter((id) => id !== me && w.isAlly(id, me) && !w.creature(id).dead)
function membership(w: World, id: string, table: Table): Membership {
  const side = w.sideOf(id)
  // Whoever fights for somebody else has left their own people for as long as that lasts.
  return (side === w.creature(id).side ? table.groupOf?.(id) : null) ?? { key: side }
}

// ---- everything it could do ----

function deedsOf(j: Judge, o: Options, fresh: boolean): Deed[] {
  const { w, me, foes, fallen, dials } = j
  const deeds: Deed[] = []
  const standard = o.turn.standard >= 1
  const targets = [...foes, ...(dials.cruelty > 0 ? fallen : [])]
  const deed = (d: Omit<Deed, 'base' | 'because'>) => deeds.push({ ...d, base: 0, because: [] })
  if (standard && w.rule(me, 'can-attack')) for (const attack of o.attacks) {
    const p = profile(w, me, attack.weapon, attack.thrown ? { thrown: true } : {})
    // Throwing the only weapon away is for those who have nothing else to do.
    if (attack.thrown && dials.shoot < 1.2) continue
    const range = p.ranged ? { min: 0, max: p.range * (attack.thrown ? 3 : 6) } : { min: p.reach?.min ?? 0, max: p.reach?.max ?? w.stat(me, 'reach').total }
    for (const target of targets) {
      deed({ kind: 'attack', key: `strike ${target}`, label: `${attack.name}`, target, weapon: attack.weapon, thrown: attack.thrown, takes: 'standard', range })
      if (attack.thrown || o.turn.move < 1 || attack.weapon !== mainWeapon(w, me)) continue
      for (const style of [[], ...o.styles.map((s) => [s.id])]) deed({ kind: 'full-attack', key: `strike ${target}`, label: `${attack.name}, several blows`, target, weapon: attack.weapon, style, takes: 'full', range })
    }
  }
  if (standard && !fresh) for (const { target, problem } of o.charge) if (problem === null && foes.includes(target)) deed({ kind: 'charge', key: `strike ${target}`, label: 'Charge', target, weapon: mainWeapon(w, me), takes: 'full', range: null })
  // Tearing loose is worth something to whoever wants to get somewhere.
  const free = o.actions.find((a) => a.problem === null && getsLoose(w.content.action(a.id)))
  if (free) deed({ kind: 'use', key: free.id, label: free.name, option: free, aim: {}, takes: free.cost === 'move' ? 'less' : 'standard', range: null })
  for (const option of [...o.spells, ...o.actions.filter((a) => a !== free).filter((a) => a.toggled === null && a.cost !== 'free')]) {
    if (option.problem !== null || option.cost === 'immediate') continue
    if (!dials.tricks && w.content.action(isCast(option) ? option.spell : option.id).tags.includes('nasty')) continue
    const takes = option.cost === 'full-round' || option.cost === '1-round' ? 'full' : option.cost === 'standard' ? 'standard' : 'less'
    for (const aim of aims(j, option)) {
      const target = aim.targets?.[0]
      const id = isCast(option) ? option.spell : option.id
      deed({ kind: isCast(option) ? 'cast' : 'use', key: `${id}${target === undefined || (aim.targets?.length ?? 0) > 1 ? '' : ` ${target}`}`, label: option.name, option, aim, takes, range: null, ...(target === undefined ? {} : { target }) })
    }
  }
  if (standard && w.hp(me) < w.stat(me, 'hp').total * 0.5) for (const potion of o.potions) {
    const action = w.content.action(potion.action)
    if (potion.problem === null && action.heal && !w.rule(me, 'heals-from-negative')) deed({ kind: 'item', key: potion.item, label: potion.name, target: me, takes: 'standard', range: null, weapon: potion.item })
  }
  for (const thing of o.things) deeds.push(...thingDeeds(j, thing, o))
  if (standard) deed({ kind: 'defend', key: 'defend', label: 'Defends', takes: 'standard', range: null })
  return deeds
}
const rangeFits = (j: Judge, deed: Deed, at: Point, side: number): boolean => {
  if (deed.thing !== undefined) return thingFits(j, deed, at, side)
  if (!deed.range || deed.target === undefined) return true
  const m = space.map(j.w)
  const [from, to] = [space.squaresAt(m, at, side), space.squaresOf(j.w, deed.target)]
  if (deed.range.max <= 15) return space.withinReach(m, from, to, deed.range.max) && !(deed.range.min > 0 && space.isAdjacent(m, from, to))
  return space.distanceOf(m, from, to) <= deed.range.max
}
/** The worth of a deed from where the creature stands in its imagination right now. */
function worthOf(j: Judge, deed: Deed, roughly = false): { points: number; because: Reason[] } {
  const { w, me } = j
  if (deed.kind === 'attack' || deed.kind === 'full-attack' || deed.kind === 'charge') return attackWorth(j, deed)
  if (deed.kind === 'operate' || deed.kind === 'smash') return thingWorth(j, deed, roughly)
  if (deed.kind === 'use' && getsLoose(w.content.action(deed.option!.id))) { const points = looseWorth(j); return { points, because: [{ why: 'stuck', points }] } }
  if (deed.kind === 'cast' || deed.kind === 'use') return useWorth(j, { option: deed.option!, aim: deed.aim! }, roughly)
  if (deed.kind === 'item') {
    const missing = w.stat(me, 'hp').total - w.hp(me)
    const points = (Math.min(missing, j.unit * 1.5) / j.unit) * (w.hp(me) < w.stat(me, 'hp').total * 0.3 ? 1 : 0.4) * Math.min(1, j.dials.caution * 2)
    return { points, because: [{ why: 'heals', about: me, points }] }
  }
  const points = 0.06 + 0.1 * j.dials.caution * j.dials.tactics
  return { points, because: [{ why: 'defends', points }] }
}
/** Why it cannot do this from where it stands, as far as it knows. */
function impossible(j: Judge, deed: Deed): boolean {
  const { w, me } = j
  if (deed.kind === 'attack') return canReach(w, me, deed.target!, deed.weapon!, deed.thrown) !== null
  if (deed.kind === 'full-attack') return !weaponsOf(w, me).some((ref) => canReach(w, me, deed.target!, ref) === null)
  if (deed.kind === 'operate') return operateProblem(w, { actor: me, thing: deed.thing!, ...deed.aim }) !== null
  if (deed.kind === 'smash') return smashProblem(w, me, deed.thing!, deed.weapon!, false) !== null
  if (deed.kind === 'cast' || deed.kind === 'use') return useProblem(j, { option: deed.option!, aim: deed.aim! }) !== null
  return false
}
interface Spot { how: 'stay' | 'step' | 'move'; at: Point; path: Point[]; cost: number; provokes: boolean; place: number }

/** All it could do from everywhere it could go in this turn, the best first. */
function consider(j: Judge, o: Options, fresh = false): Candidate[] {
  const { w, me, dials, friends } = j
  const positions = w.state.encounter!.positions
  const start = positions[me]!
  const side = space.sideOf(w, me)
  const danger = dangerMap(j)
  // Whoever thinks of cover thinks of it before choosing where to go, not only when already there.
  const place = (at: Point) => placeWorth(j, danger, at, dials.tactics >= 0.5).points
  const webs = (path: readonly Point[]) => tollOf(j, path)
  const leaving = (path: readonly Point[]) => (path.length === 0 ? 0 : danger.blows([start, ...path])) * (0.1 + 1.1 * dials.tactics) * clamp(0.5 + dials.caution, 0.6, 1.2)
  const spots = ([
    { how: 'stay', at: start, path: [], cost: 0, provokes: false, place: place(start) },
    ...o.steps.map((at): Spot => ({ how: 'step', at, path: [at], cost: 5, provokes: false, place: place(at) - 0.01 })),
    ...(o.turn.move >= 1 ? o.moves.filter((m) => m.actions === 1).map((m): Spot => ({ how: 'move', at: m.at, path: m.path, cost: m.cost, provokes: m.provokes, place: place(m.at) - 0.01 - m.cost * 0.0005 - (m.provokes ? leaving(m.path) : 0) - webs(m.path) })) : []),
  ] as Spot[]).filter((s) => s.how === 'stay' || atPost(j, s.at, side)).sort((a, b) => b.place - a.place)
  const deeds = deedsOf(j, o, fresh)
  for (const deed of deeds) Object.assign(deed, { base: worthOf(j, deed, true).points + nudge(j, deed) })

  // Roughly: the worth of the deed as if it could be done from here, and the worth of the place.
  const rough: { deed: Deed; spot: Spot; points: number }[] = []
  const threatened = (at: Point) => danger.threat(at) > 0
  for (const deed of deeds) {
    if (deed.base <= 0 && deed.kind !== 'full-attack') continue
    const shy = deed.kind === 'cast' || (deed.range !== null && deed.range.max > 15)
    let taken = 0
    // Beside somebody the best place is opposite a friend.
    const strikes = deed.range !== null && deed.range.max <= 15 && deed.target !== undefined && dials.tactics > 0
    const goal = strikes ? positions[deed.target!]! : null
    const beside = goal ? friends.filter((id) => w.isUp(id) && w.distance(id, deed.target!) <= 5).map((id) => positions[id]!) : []
    const flank = (at: Point) => (goal !== null && beside.some((f) => f.x + at.x === 2 * goal.x && f.y + at.y === 2 * goal.y) ? (0.2 + 0.3 * deed.base) * dials.tactics : 0)
    const order = beside.length > 0 ? spots.map((spot) => ({ ...spot, place: spot.place + flank(spot.at) })).sort((a, b) => b.place - a.place) : spots
    for (const spot of order) {
      if (deed.takes === 'full' && spot.how === 'move') continue
      if (deed.kind === 'charge' && spot.how !== 'stay') continue
      if (!rangeFits(j, deed, spot.at, side)) continue
      rough.push({ deed, spot, points: deed.base + spot.place - (shy && threatened(spot.at) ? 0.15 + 0.2 * dials.tactics : 0) })
      // The best few places are enough for each deed; the spots are sorted.
      if (++taken >= (dials.breadth > 20 ? 6 : 3)) break
    }
  }
  rough.sort((a, b) => b.points - a.points)
  // Each deed gets one close look before any gets a second.
  const seen = new Map<string, number>()
  const limit = Math.max(1, Math.round(dials.breadth))
  const count = (key: string) => { const n = seen.get(key) ?? 0; seen.set(key, n + 1); return n }
  const chosen = rough.map((r) => {
    const { deed } = r
    const same = `${deed.kind} ${deed.key}`
    const again = count(`${same} ${deed.option ? space.keyOf(deed.aim!.at ?? start) : deed.weapon}`)
    // Twenty ways to aim one spell are still one idea.
    const ways = again === 0 ? count(same) : seen.get(same)!
    return { ...r, order: r.points * 0.88 ** ways - 0.15 * again }
  }).sort((a, b) => b.order - a.order).slice(0, limit)

  const found: Candidate[] = []
  for (const { deed, spot } of chosen) {
    positions[me] = spot.at
    w.touch()
    if (!impossible(j, deed)) {
      const { points: plain, because } = worthOf(j, deed)
      const more = nudge(j, deed)
      const points = plain + more
      if (more !== 0) because.push({ why: 'script', points: more })
      // A charge ends somewhere else than it begins.
      const run = deed.kind === 'charge' ? chargePath(w, me, deed.target!) : null
      const there = placeWorth(j, danger, Array.isArray(run) ? run.at(-1)! : spot.at, true)
      const reasons = [...because, ...there.because]
      let sum = points + there.points - spot.cost * 0.0005
      const caught = webs(Array.isArray(run) ? run : spot.path)
      if (caught > 0) { sum -= caught; reasons.push({ why: 'walks-into-it', points: -caught }) }
      const open = leaving(Array.isArray(run) ? run : spot.provokes ? spot.path : [])
      if (open > 0) { sum -= open; reasons.push({ why: 'open-to-blows', points: -open }) }
      if (threatened(spot.at)) {
        if (deed.kind === 'cast') { const less = 0.25 * points; sum -= less; reasons.push({ why: 'casts-under-blades', points: -less }) }
        else if (deed.range !== null && deed.range.max > 15) { const less = Math.min(1, danger.threat(spot.at)) * (0.2 + 0.7 * dials.tactics); sum -= less; reasons.push({ why: 'shoots-under-blades', points: -less }) }
      }
      // Danger makes a fighter choose better, it does not make them stand around.
      if (['attack', 'full-attack', 'charge'].includes(deed.kind) && dials.distance === 0) sum = Math.max(sum, 0.4 * points - Math.max(0, open) - caught)
      // Whoever has nothing better to do tears loose, however dangerous it is.
      if (because[0]?.why === 'stuck') sum = Math.max(sum, 0.05)
      // Danger is no reason to do nothing.
      if (spot.how === 'stay' && points > 0.02 && deed.kind !== 'defend') sum = Math.max(sum, 0.02 + 0.01 * points)
      // To defend against nobody is a waste of time.
      if (deed.kind === 'defend' && danger.threat(spot.at) === 0) sum = Math.min(sum, 0.01)
      if (points > 0) found.push({ deed, how: spot.how, at: spot.at, path: spot.path, points: sum, because: reasons })
    }
  }
  positions[me] = start
  w.touch()

  // Nothing to hit from here: come closer to whom it would hit, or where it saw somebody last.
  const reachable = found.some((c) => c.points > 0 && c.deed.kind !== 'defend' && (c.deed.kind !== 'cast' || dials.strike < 1))
  if ((o.turn.move >= 1 || o.turn.standard >= 1) && !o.turn.moved && o.moves.length > 0 && (!reachable || (dials.distance > 0 && found.every((c) => c.points < 0.25))) && w.rule(me, 'can-move')
    // Whoever fights from afar has done enough for this turn.
    && j.post === null
    && (o.turn.standard >= 1 || (dials.distance === 0 && !profile(w, me, mainWeapon(w, me)).ranged && !o.spells.some((s) => s.level > 0 && s.left > 0)))) found.push(...approaches(j, o, danger))
  // Those who like it far away use what is left of their turn to get there.
  if (o.turn.standard < 1 && !o.turn.stepped && o.turn.move >= 1 && dials.distance > 0) {
    const here = place(start)
    const best = spots.filter((s) => s.how === 'move')[0]
    if (best && best.place > here + 0.08) found.push({ deed: { kind: 'go', key: 'retreat', label: 'Steps back', takes: 'less', range: null, base: 0, because: [] }, how: 'move', at: best.at, path: best.path, points: best.place - here, because: [{ why: 'too-close', points: best.place - here }] })
  }
  return found.sort((a, b) => b.points - a.points)
}
/** Ways towards enemies out of reach. One search for the whole region. */
/** Whoever can only wait or walk takes the bow out of the bag, and whoever has somebody in front of them the sword. */
function otherWeapon(j: Judge, o: Options, chosen: Candidate | null): AnyCommand | null {
  const { w, me, dials, foes } = j
  if (o.turn.move < 1 || o.turn.standard < 1 || o.work !== null) return null
  const m = space.map(w)
  const mine = space.squaresOf(w, me)
  const inHand = profile(w, me, mainWeapon(w, me))
  const apart = dials.distance > 30
  // An archer who gets away from them does not need a sword.
  const stand = inHand.ranged && chosen ? space.squaresAt(m, chosen.at, space.sideOf(w, me)) : mine
  if (inHand.ranged ? !foes.some((id) => space.distanceOf(m, stand, space.squaresOf(w, id)) <= 5) : chosen !== null && !(chosen.deed.kind === 'go' && (apart || chosen.blocked))) return null
  // What the party shares is only theirs to take if it is in one of their sets.
  const others = Object.values(w.state.items).filter((it) => (it.where.at === 'carried' && it.where.creature === me) || (it.where.at === 'in' && it.where.container === BAG && keeperOf(w.state, it.id)?.creature === me)).flatMap((it) => { const { weapon } = w.content.item(it.base); return weapon ? [{ id: it.id, weapon }] : [] })
  const fitting = others.filter(({ weapon }) => (inHand.ranged ? weapon.melee : !weapon.melee && foes.some((id) => { const far = space.distanceOf(m, mine, space.squaresOf(w, id)); return far <= (weapon.range ?? 0) * 6 && space.hasLine(m, mine, space.squaresOf(w, id)) })))
  const mean = (dice: string) => { const [n, sides] = dice.split('d').map(Number); return (n! * ((sides ?? 1) + 1)) / 2 }
  const [best] = fitting.sort((a, b) => mean(b.weapon.damage) - mean(a.weapon.damage) || (a.id < b.id ? -1 : 1))
  if (!best) return null
  // Whoever has a set with it takes the whole set. The set they hold now stays as it is.
  const { list } = setsOf(w, me)
  const ready = list.findIndex((set) => set['main-hand'] === best.id)
  const command: AnyCommand = ready < 0 ? { type: 'equip', actor: me, item: best.id, slot: 'main-hand' } : { type: 'arrange', actor: me, sets: list, active: ready, draw: true }
  return whyNot(w.state, command, w.content) === null ? command : null
}
function approaches(j: Judge, o: Options, danger: Danger): Candidate[] {
  const { w, me, dials, foes, mind } = j
  const m = space.map(w)
  const side = space.sideOf(w, me)
  const p = profile(w, me, mainWeapon(w, me))
  const lost = Object.entries(mind.known).filter(([id, k]) => k.at !== null && !foes.includes(id) && k.health !== 'down').map(([id]) => id)
  if (foes.length + lost.length === 0) return []
  // Somebody is already within reach: there is nothing to come closer to.
  const here = space.squaresOf(w, me)
  if (foes.some((id) => canReach(w, me, id, mainWeapon(w, me)) === null && space.distanceOf(m, here, space.squaresOf(w, id)) <= (p.ranged ? 30 : 15))) return []
  const ways = [...space.reachable(w, me, 600, new Set(), avoided(w, me)).values()].filter((r) => r.canStop && r.cost > 0)
  // Stops that only lie behind a fire are none, as long as there is a way around for the whole of it.
  const stops = new Map((foes.length > 0 && ways.some((r) => r.harm === 0) ? o.moves.filter((m) => !m.harmful) : o.moves).map((move) => [space.keyOf(move.at), move]))
  const speed = Math.max(5, w.stat(me, 'speed').total)
  // It has nothing to do from here, although it is near enough: then it has to go nearer still.
  const start = w.state.encounter!.positions[me]!
  const near = Math.min(Infinity, ...foes.filter((id) => space.hasLine(m, space.squaresAt(m, start, side), space.squaresOf(w, id))).map((id) => w.distance(me, id)))
  const far = p.ranged && near > p.range * 2 ? p.range * 2 : dials.distance > 30 ? [60, 25].find((f) => near > f) ?? 0 : 0
  const found: Candidate[] = []
  for (const id of foes) {
    const goalSquares = space.squaresOf(w, id)
    let goal: (typeof ways)[number] | null = null
    for (const way of ways) {
      if (goal && way.cost >= goal.cost) continue
      const from = space.squaresAt(m, way.at, side)
      if (far > 0 ? space.distanceOf(m, from, goalSquares) <= far && space.hasLine(m, from, goalSquares) : space.withinReach(m, from, goalSquares, p.reach?.max ?? w.stat(me, 'reach').total) && !((p.reach?.min ?? 0) > 0 && space.isAdjacent(m, from, goalSquares))) goal = way
    }
    // Nobody can get there: as close as possible still beats standing around.
    const blocked = goal === null
    goal ??= [...ways].sort((a, b) => space.distanceOf(m, [a.at], goalSquares) - space.distanceOf(m, [b.at], goalSquares) || a.cost - b.cost)[0] ?? null
    const move = goal && [...goal.path].reverse().map((at) => stops.get(space.keyOf(at))).find((s) => s !== undefined)
    if (!goal || !move) continue
    const turns = Math.max(1, Math.ceil(goal.cost / speed))
    const worth = (0.6 * merit(j, id).factor + (j.group?.target === id ? 0.4 * dials.teamwork : 0) + (dials.hunts === 'nearest' ? 0.4 / turns : 0) + (mind.intention?.what.target === id ? 0.1 : 0)) * (0.5 + 0.5 * dials.foresight) * 0.8 ** (turns - 1) * (blocked ? 0.3 : 1)
    const points = Math.max(0.05, worth - danger.at(move.at) * dials.caution * 0.1 - (move.provokes ? danger.blows([w.state.encounter!.positions[me]!, ...move.path]) : 0))
    found.push({ deed: { kind: 'go', key: `strike ${id}`, label: 'Comes closer', target: id, takes: 'full', range: null, base: points, because: [] }, how: 'move', at: move.at, path: move.path, points, because: [{ why: 'comes-closer', about: id, points }] , blocked })
  }
  // Nobody can get to them: then through the next door.
  if (o.turn.standard >= 1 && found.every((c) => c.points <= 0.3)) for (const thing of o.things) {
    const door = w.state.encounter!.fixtures[thing.thing]!
    if (!door.use?.passage || nextState(door) !== door.use.passage || thing.operate === null) continue
    const goal = ways.filter((way) => isNextTo(w, me, door, way.at)).sort((a, b) => a.cost - b.cost)[0]
    const move = goal && [...goal.path].reverse().map((step) => stops.get(space.keyOf(step))).find((s) => s !== undefined)
    if (move) found.push({ deed: { kind: 'go', key: `operate ${thing.thing}`, label: 'Goes to', thing: thing.thing, takes: 'full', range: null, base: 0.35, because: [] }, how: 'move', at: move.at, path: move.path, points: 0.35 - goal.cost * 0.001, because: [{ why: 'way-is-shut', points: 0.35 }] })
  }
  if (found.length === 0) for (const id of lost) {
    const at = mind.known[id]!.at!
    const goal = [...ways].sort((a, b) => space.distanceOf(m, [a.at], [at]) - space.distanceOf(m, [b.at], [at]) || a.cost - b.cost)[0]
    const move = goal && [...goal.path].reverse().map((step) => stops.get(space.keyOf(step))).find((s) => s !== undefined)
    if (move) found.push({ deed: { kind: 'go', key: `seek ${id}`, label: 'Looks where it saw them last', target: id, takes: 'full', range: null, base: 0.1, because: [] }, how: 'move', at: move.at, path: move.path, points: 0.1, because: [{ why: 'seeks', about: id, points: 0.1 }] })
  }
  return found
}

// ---- choosing ----

/** First what, then from where. Whatever is far worse than the best is out before any dice fall. */
function pick(j: Judge, all: readonly Candidate[]): Candidate | null {
  const { dials, mind } = j
  const best = all[0]
  if (!best || best.points <= 0) return best ?? null
  const deeds = new Map<string, Candidate[]>()
  for (const c of all) deeds.set(c.deed.key, [...(deeds.get(c.deed.key) ?? []), c])
  // The more erratic, the wilder the ideas that stay in.
  const heads = [...deeds.values()].map((list) => list[0]!).filter((c) => c.points > 0 && c.points >= best.points * (0.55 - 0.4 * dials.temperature))
  const what = soft(heads, dials.temperature * 0.6 * Math.max(0.5, best.points), mind)
  const ways = deeds.get(what.deed.key)!
  return soft(ways.filter((c) => c.points >= what.points - 0.1 && c.points >= what.points * 0.7), dials.temperature * 0.2, mind)
}
function soft(list: readonly Candidate[], temperature: number, mind: MindState): Candidate {
  const top = list[0]!
  if (list.length === 1 || temperature < 0.005) return top
  const weights = list.map((c) => Math.exp((c.points - top.points) / temperature))
  let left = draw(mind) * weights.reduce((a, b) => a + b, 0)
  for (const [i, weight] of weights.entries()) if ((left -= weight) <= 0) return list[i]!
  return top
}
/** What a script puts on top of a deed. */
const nudge = (j: Judge, d: Deed): number => (Object.keys(j.points).length === 0 ? 0 : [...new Set([d.kind, d.key, d.target, d.thing, d.option && (isCast(d.option) ? d.option.spell : d.option.id)])].reduce((sum: number, key) => sum + (key === undefined ? 0 : (j.points[key] ?? 0)), 0))
const intend = (c: Candidate, round: number): Intention => ({
  what: { kind: c.deed.kind, key: c.deed.key, label: c.deed.label, ...(c.deed.target === undefined ? {} : { target: c.deed.target }), ...(c.deed.thing === undefined ? {} : { thing: c.deed.thing }) },
  from: { ...c.at }, points: c.points, because: summed(c.because), since: round,
})
/** The same reason counts once, with its sum, the weightiest first. */
function summed(because: readonly Reason[]): Reason[] {
  const all = new Map<string, Reason>()
  for (const r of because) { const k = `${r.why} ${r.about ?? ''}`; const old = all.get(k); all.set(k, old ? { ...old, points: old.points + r.points } : { ...r }) }
  return [...all.values()].filter((r) => Math.abs(r.points) >= 0.01).sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
}
/** The next command on the way to what it has chosen. */
function commandFor(j: Judge, c: Candidate): AnyCommand {
  const { me } = j
  if (c.how === 'step') return { type: 'step', actor: me, to: c.at }
  if (c.how === 'move') return { type: 'move', actor: me, path: c.path }
  const { deed } = c
  switch (deed.kind) {
    case 'attack': return { type: 'attack', actor: me, target: deed.target!, weapon: deed.weapon!, ...(deed.thrown ? { thrown: true } : {}) }
    case 'full-attack': return { type: 'full-attack', actor: me, target: deed.target!, style: deed.style ?? [] }
    case 'charge': return { type: 'charge', actor: me, target: deed.target! }
    case 'cast': { const o = deed.option!; if (!isCast(o)) break; return { type: 'cast', actor: me, book: o.book, spell: o.spell, level: o.level, defensive: dangerMap(j).threat(c.at) > 0, ...deed.aim } }
    case 'use': return { type: 'use', actor: me, action: deed.option!.id, ...deed.aim }
    case 'item': return { type: 'use-item', actor: me, item: deed.weapon! }
    case 'operate': return { type: 'operate', actor: me, thing: deed.thing!, ...deed.aim }
    case 'smash': return { type: 'smash', actor: me, thing: deed.thing!, weapon: deed.weapon! }
    case 'defend': return { type: 'total-defense', actor: me }
  }
  return { type: 'end-turn', actor: me }
}

/** Whom somebody in a rage goes for: whoever has caused it, or else whoever is closest, as far as it knows. */
const quarry = (j: Judge, by: string, all: readonly string[]): string[] => all.includes(by) ? [by] : [...all].sort((a, b) => j.w.distance(j.me, a) - j.w.distance(j.me, b) || (a < b ? -1 : 1)).slice(0, 1)

// ---- one thought ----

/**
 * All that somebody needs to think: their own picture of the fight, and nothing else. It is plain data, so it can be
 * sent to another thread. What they don't know isn't in here, so nothing that thinks could cheat if it wanted to.
 */
export interface Glance {
  me: string
  /** What the fight looks like to it. */
  state: GameState
  /** What it takes strangers for: features only this picture knows. */
  looks: Feature[]
  guess: Record<string, Guess>
  mind: MindState
  dials: Dials
  /** What its group has agreed on, if it has heard of it. */
  plan: GroupMind | null
  /** It says whom to strike. */
  leads: boolean
  /** How many of its side are lost. */
  lost: number
  /** Whom it would beg for too, if it had to: those who have had enough as well, or everybody it leads. */
  others: string[]
  unit: number
  foes: string[]
  fallen: string[]
  friends: string[]
  /** It thinks about its next turn, not about the one it is in. */
  ahead: boolean
  places: PlaceSeen[]
  post: Post | null
  /** Points from a script. */
  points: Readonly<Record<string, number>>
  /** What has taken it over, if it is not its own master. */
  grip: Grip | null
}
/** What comes of a glance. Plain data as well. */
export interface Musing {
  /** Null, if it only thought ahead. */
  command: AnyCommand | null
  mind: MindState
  /** What the group has agreed on now, if it leads. */
  plan: GroupMind | null
  /** Who has had their one chance to beg. */
  begged: string[]
  dropped: Intention | null
  considered: Thought['considered']
  said: Said[]
}
/** Looks around, and packs up what there is to think about. Null: it can't do anything. `minds` belongs to the caller and changes. */
function glance(state: GameState, me: string, minds: Minds, table: Table, ahead: boolean, orders: Orders | null = null): Glance | null {
  return look(state, table.content, (truth): Glance | null => {
    if (ahead && (!truth.isUp(me) || !truth.rule(me, 'can-act') || !truth.state.encounter?.positions[me])) return null
    const grip = truth.controlOf(me)
    const dials = grip ? ofOwnWill(table.dials(truth, me), grip.kind) : table.dials(truth, me)
    const mind = mindOf(minds, me)
    perceive(truth, me, mind, talkers(truth, table), sworn(truth, me, table))
    const { state: seen, content, looks, guess } = imagine(truth.state, truth.content, me, mind)
    const w = look(seen, content, (it) => it)
    const own = w.creature(me).side
    const around = w.present().filter((id) => id !== me)
    const hostile = around.filter((id) => w.creature(id).side !== own && !atPeace(truth.state.encounter!, own, w.creature(id).side))
    // An enemy who takes one of us for a friend does nothing to us, and a blow would only end that.
    const standing = hostile.filter((id) => w.isUp(id))
    const willing = standing.filter((id) => !isWonOver(w, id, own))
    // Whoever does no harm is left alone, as long as somebody else is there.
    const [first, all] = [(willing.length > 0 ? willing : standing).filter((id) => !truth.rule(id, 'harmless')), willing.length > 0 ? willing : standing]
    const { round } = truth.state.encounter!
    const { key } = membership(truth, me, table)
    const heard = minds.groups[key]
    // One has to hear the plan to follow it.
    const hears = heard && heard.target !== null && (heard.leader === null || heard.leader === me || (truth.state.encounter!.positions[heard.leader] && truth.isUp(heard.leader) && truth.distance(heard.leader, me) <= EARSHOT)) && (dials.talks || dials.pack)
    const before = hears ? { ...heard } : null
    const leads = clear(truth, me) && isLeader(truth, me, minds, table, dials, round)
    return {
      me, state: seen, looks, guess, mind, dials, leads, plan: leads ? { ...minds.groups[key]! } : before, lost: losses(truth, me),
      others: dials.begs ? allies(truth, me).filter((id) => truth.isOwn(id, me) && truth.isUp(id) && truth.state.encounter!.positions[id] && membership(truth, id, table).key === key && table.dials(truth, id).begs && !mindOf(minds, id).begged && (minds.groups[key]?.leader === me || mindOf(minds, id).mood !== 'fights')) : [],
      foes: first.length > 0 ? first : all, fallen: hostile.filter((id) => !w.isUp(id) && !w.gaveUp(id)), friends: around.filter((id) => !hostile.includes(id) && w.isAlly(id, me)),
      unit: usual(w.stat(me, 'level').total), ahead, places: table.places?.(truth, me) ?? [], post: grip ? null : (table.postOf?.(truth, me) ?? null), points: orders?.points ?? {},
      grip: grip && { kind: grip.kind, by: grip.by },
    }
  })
}
/** Puts what came of it back to where everybody's minds are. `minds` belongs to the caller and changes. */
function settle(state: GameState, me: string, minds: Minds, table: Table, { mind, plan, begged }: Musing): void {
  minds.by[me] = mind
  if (plan) minds.groups[look(state, table.content, (w) => membership(w, me, table).key)] = plan
  for (const id of begged) mindOf(minds, id).begged = true
}
const freshTurn = (w: World, me: string): void => {
  w.state.encounter!.turns[me] = { standard: 1, move: 1, swift: 1, moved: false, stepped: false, attacks: [], hits: [], started: true }
  w.state.encounter!.current = Math.max(0, w.state.encounter!.order.findIndex((e) => e.creature === me))
}
/** Those who know at once what `me` knows, and the other way round. */
const sworn = (w: World, me: string, table: Table): string[] => { const { key, together } = membership(w, me, table); return together ? w.present().filter((id) => id !== me && w.isUp(id) && membership(w, id, table).key === key) : [] }
const talkers = (w: World, table: Table) => { const known = new Map<string, boolean>(); return (id: string) => { let t = known.get(id); if (t === undefined) known.set(id, (t = table.dials(w, id).talks)); return t } }

/** How bad things look to somebody, from 0 to 1 and more. */
export function fear(j: Judge, lostFriends: number): number {
  const { w, me, foes, friends, mind } = j
  const own = 1 - clampShare(w.hp(me) / Math.max(1, w.stat(me, 'hp').total))
  const up = friends.filter((id) => w.isUp(id)).length
  const fallen = lostFriends / Math.max(1, lostFriends + up + 1)
  const theirs = foes.length === 0 ? 0 : foes.reduce((sum, id) => sum + ({ unhurt: 1, hurt: 0.7, bleeding: 0.35, staggering: 0.1, down: 0 }[mind.known[id]?.health ?? 'unhurt'] ?? 0), 0) / foes.length
  const many = clampShare((foes.length - up - 1) / Math.max(1, foes.length)) * 0.15
  return 0.4 * own + 0.6 * fallen + (own + fallen > 0.15 ? 0.25 * (theirs - (1 - own) * (1 - fallen)) + many : 0)
}
const clampShare = (x: number): number => Math.min(1, Math.max(0, x))
/** How many of its side have fallen or fled, as far as anybody can count. */
const losses = (truth: World, me: string): number => {
  const { gone, order, positions } = truth.state.encounter!
  const fallen = Object.values(truth.state.creatures).filter((c) => c.id !== me && c.side === truth.creature(me).side && (c.dead ? positions[c.id] !== undefined || order.some((e) => e.creature === c.id) : positions[c.id] !== undefined && !truth.isUp(c.id))).length
  return fallen + gone.filter((id) => truth.creature(id).side === truth.creature(me).side).length
}

/** The best target for a whole group, in the eyes of the one who leads it. */
function agree(j: Judge, plan: GroupMind): string | null {
  const { w, foes, friends, me, dials } = j
  if (foes.length < 2 || dials.teamwork < 0.2 || friends.length === 0) return null
  if (plan.target !== null && foes.includes(plan.target)) return plan.target
  // A target nobody can hit is no target.
  const hits = (id: string) => Math.min(0.95, Math.max(0.1, (21 - (w.stat(id, 'ac').total - w.stat(me, 'attack').total)) / 20))
  const near = (id: string) => [me, ...friends].reduce((sum, f) => sum + w.distance(f, id), 0) / (friends.length + 1)
  return [...foes].sort((a, b) => merit(j, b).factor * hits(b) / (1 + near(b) / 60) - merit(j, a).factor * hits(a) / (1 + near(a) / 60) || (a < b ? -1 : 1))[0]!
}
/** Whoever runs, rages or dreams gives no orders. */
const clear = (w: World, id: string): boolean => { const kind = w.controlOf(id)?.kind; return kind === undefined || kind === 'serves' }
/** Whether it is up to this one to say whom to strike. A group without a leader finds one, if anybody is able to. */
function isLeader(truth: World, me: string, minds: Minds, table: Table, dials: Dials, round: number): boolean {
  const { key, leader } = membership(truth, me, table)
  const plan = (minds.groups[key] ??= { leader: null, target: null, since: round, broken: null })
  if (plan.broken !== null && round <= plan.broken + 1) return false
  if (dials.pack) return true
  if (plan.leader === null || truth.state.encounter!.positions[plan.leader] === undefined || !truth.isUp(plan.leader)) {
    const own = [me, ...allies(truth, me)].filter((id) => truth.isOwn(id, me) && truth.isUp(id) && clear(truth, id) && membership(truth, id, table).key === key)
    if (plan.broken === null && leader && own.includes(leader)) plan.leader = leader
    else {
      const able = own.map((id) => ({ id, d: table.dials(truth, id) })).filter(({ d }) => d.talks && d.teamwork > 0.2 && (plan.broken === null ? leader === undefined || leader === null : d['takes-over']))
      plan.leader = able.sort((a, b) => truth.stat(b.id, 'level').total * b.d.teamwork - truth.stat(a.id, 'level').total * a.d.teamwork || (a.id < b.id ? -1 : 1))[0]?.id ?? null
    }
  }
  return plan.leader === me
}

/** Thinks about a glance. It needs nothing but the content of the game, so it can run anywhere: here, or in a worker. */
export function muse(seen: Glance, rules: Content): Musing {
  const { me, dials, leads, ahead } = seen
  const looks = new Map(seen.looks.map((f) => [f.id, f]))
  const content: Content = { ...rules, has: (id) => looks.has(id) || rules.has(id), feature: (id) => looks.get(id) ?? rules.feature(id) }
  // What it changes belongs to it alone.
  const mind = structuredClone(seen.mind)
  const w = look(copyState(seen.state), content, (it) => it)
  const j: Judge = {
    w, me, dials, mind, guess: seen.guess, group: seen.plan && { ...seen.plan }, round: seen.state.encounter!.round,
    foes: seen.foes, fallen: seen.fallen, friends: seen.friends, unit: seen.unit, added: new Map(), places: seen.places, post: seen.post, points: seen.points,
  }
  const said: Said[] = []
  const begged: string[] = []
  const end = (command: AnyCommand | null, considered: Candidate[] = [], dropped: Intention | null = null): Musing => ({
    command, mind, plan: leads ? j.group : null, begged, dropped, said,
    considered: considered.slice(0, 8).map((c) => ({ label: `${c.deed.label}${c.deed.target ? ` → ${w.name(c.deed.target)}` : ''}`, points: c.points, from: c.at, because: summed(c.because) })),
  })
  const o = ahead ? null : optionsFor(w, me)
  // Whoever leads the group says whom to strike.
  if (leads) {
    const target = agree(j, j.group!)
    if (target !== j.group!.target) {
      Object.assign(j.group!, { target, since: j.round })
      if (target !== null && dials.talks) said.push({ who: me, what: 'target', target })
    }
  }
  const { grip } = seen
  if (grip?.kind === 'berserk') j.foes = quarry(j, grip.by, [...j.foes, ...j.friends.filter((id) => w.isUp(id))])
  if (!o && grip) {
    const intention = intentOf(j, grip)
    if (intention) { mind.intention = intention; return end(null) }
  }
  if (!o) {
    if (!grip && mind.mood === 'flees') { mind.intention = { what: { kind: 'go', key: 'flee', label: 'Runs away' }, from: { ...w.state.encounter!.positions[me]! }, points: 0, because: [{ why: 'afraid', points: 1 }], since: j.round }; return end(null) }
    freshTurn(w, me)
    w.touch()
    const chosen = pick(j, consider(j, optionsFor(w, me), true))
    mind.intention = chosen && chosen.points > 0 ? intend(chosen, j.round) : null
    mind.occasions = []
    mind.health = w.hp(me) / Math.max(1, w.stat(me, 'hp').total)
    return end(null)
  }

  const scared = grip ? compelled(j, o, grip) : moodOf(j, o, seen, said, begged)
  if (scared) return end(scared)
  if (o.standUp === null) return end({ type: 'stand-up', actor: me })
  if (o.fullAttack.running && o.fullAttack.problem === null) {
    const next = goOn(j, o)
    if (next) return end(next)
  }

  const back = toPost(j, o)
  if (back) return end(back)
  const all = consider(j, o)
  const held = mind.intention
  let chosen: Candidate | null = null
  let dropped: Intention | null = null
  if (held) {
    // The same deed, as well as the new situation allows. A target that has moved is still the target.
    const ways = all.filter((c) => c.deed.key === held.what.key)
    const lost = held.what.target !== undefined && !j.foes.includes(held.what.target) && !j.friends.includes(held.what.target) && held.what.target !== me && !j.fallen.includes(held.what.target)
    const still = !lost && ways[0] && ways[0].points > 0 ? ways[0] : null
    const reasons = [...mind.occasions, ...(still && still.points < held.points * 0.5 ? ['worth-less'] : []), ...(still && all[0]!.points > still.points * (1.4 + dials.stubbornness) + 0.1 ? ['a-better-chance'] : [])]
    const better = all[0] && (!still || (reasons.length > 0 && all[0].points > still.points * (1 + dials.stubbornness * 1.5) + 0.03))
    if (still && !better) chosen = soft(ways.filter((c) => c.points >= still.points - 0.1 && c.points >= still.points * 0.7), dials.temperature * 0.1, mind)
    else {
      chosen = pick(j, all)
      if (chosen && chosen.deed.key !== held.what.key && o.turn.standard >= 1) { dropped = held; said.push({ who: me, what: 'changes-mind', about: held.what.key }) }
    }
  } else chosen = pick(j, all)
  const other = otherWeapon(j, o, chosen)
  if (other) return end(other, all, dropped)
  if (!chosen || chosen.points <= (o.turn.standard >= 1 ? 0 : 0.05)) return end({ type: 'end-turn', actor: me }, all, dropped)
  if (o.turn.standard >= 1 || !held) mind.intention = { ...intend(chosen, j.round), ...(held && chosen.deed.key === held.what.key ? { since: held.since } : {}) }
  mind.occasions = []
  return end((o.turn.standard >= 1 ? stance(j, o, chosen) : null) ?? commandFor(j, chosen), all, dropped)
}
/** Thinking as a game asks for it: it hands out glances, and goes on when it is given what came of them. So it is the same wherever `muse` runs. */
export type Thinking<T> = Generator<Glance, T, Musing>
/** Something that makes a musing of a glance, here or elsewhere. Wherever it does, it comes to the same. */
export interface Brain { muse(seen: Glance): Promise<Musing> }
/** On the same thread as whoever asks. */
export const brainHere = (content: Content): Brain => ({ muse: async (seen) => muse(seen, content) })
/** Runs a train of thought with a brain. */
export async function ponder<T>(thinking: Thinking<T>, brain: Brain): Promise<T> {
  let step = thinking.next()
  while (!step.done) step = thinking.next(await brain.muse(step.value))
  return step.value
}
/** Thinks here and now. */
export function finish<T>(thinking: Thinking<T>, content: Content): T {
  let step = thinking.next()
  while (!step.done) step = thinking.next(muse(step.value, content))
  return step.value
}

/** So many orders a script can give to somebody in one round. After that they think for themselves. */
const MOST_ORDERS = 6
/** Decides what a creature does next in its turn. The world it is given is the true one; only `perceive` looks at it. */
export function* thinking(state: GameState, me: string, before: Minds, table: Table): Thinking<Thought> {
  const minds = copy(before)
  // A script speaks to those who are their own masters.
  const orders = table.orders ? look(state, table.content, (w) => (w.controlOf(me) ? null : table.orders!(w, me))) : null
  const refused: Said[] = []
  if (orders?.command) {
    // A script may say what to do, but not what is possible.
    const mind = mindOf(minds, me)
    const round = state.encounter?.round ?? 0
    const times = mind.orders?.round === round ? mind.orders.times : 0
    const problem = (orders.command as { actor?: string }).actor !== me ? 'it is not their turn' : times >= MOST_ORDERS ? 'too many orders in one round' : whyNot(state, orders.command, table.content)
    if (problem === null) {
      mind.orders = { round, times: times + 1 }
      return { command: orders.command, intention: mind.intention, dropped: null, considered: [{ label: 'A script says so', points: 0, from: { ...state.encounter!.positions[me]! }, because: [{ why: 'script', points: 1 }] }], minds, said: [] }
    }
    if (times < MOST_ORDERS) refused.push({ who: me, what: 'order-refused', about: problem })
    mind.orders = { round, times: MOST_ORDERS }
  }
  const musing: Musing = yield glance(state, me, minds, table, false, orders)!
  settle(state, me, minds, table, musing)
  const { command, mind, dropped, considered } = musing
  const said = [...refused, ...musing.said]
  return { command: command!, intention: mind.intention, dropped, considered, minds, said }
}
export const think = (state: GameState, me: string, before: Minds, table: Table): Thought => finish(thinking(state, me, before, table), table.content)
/** The next blow of a running full attack: whoever it was, else whoever is closest to falling. */
function goOn(j: Judge, o: Options): AnyCommand | null {
  const { w, me, mind } = j
  for (const [index, slot] of o.fullAttack.slots.entries()) {
    const targets = o.fullAttack.targets.filter((t) => j.foes.includes(t) && canReach(w, me, t, slot.weapon) === null)
    if (targets.length === 0) continue
    const wanted = targets.find((t) => t === mind.intention?.what.target)
    return { type: 'full-attack', actor: me, index, target: wanted ?? targets.sort((a, b) => w.hp(a) - w.hp(b) || (a < b ? -1 : 1))[0]! }
  }
  return null
}
/** Running, begging, or fighting on in a corner. Null: it fights. */
function moodOf(j: Judge, o: Options, { lost, others }: Glance, said: Said[], begged: string[]): AnyCommand | null {
  const { w, me, dials, mind, foes } = j
  if ((!dials.flees && !dials.begs) || j.post) return null
  if (mind.mood === 'fights') {
    if (foes.length === 0 || fear(j, lost) <= dials.courage) return null
    mind.mood = 'flees'
    said.push({ who: me, what: 'flees' })
  }
  if (mind.mood === 'cornered' && fear(j, lost) <= dials.courage) { mind.mood = 'fights'; return null }
  if (dials.flees) {
    if (o.escape === null) return { type: 'escape', actor: me }
    if (o.standUp === null) return { type: 'stand-up', actor: me }
    const m = space.map(w)
    const side = space.sideOf(w, me)
    const far = (at: Point) => { const own = space.squaresAt(m, at, side); return foes.length === 0 ? 0 : Math.min(...foes.map((id) => space.distanceOf(m, own, space.squaresOf(w, id)))) }
    const here = far(w.state.encounter!.positions[me]!)
    const out = wayOut(j, o)
    if (out && out.path.length > 0) return { type: 'move', actor: me, path: out.path }
    const best = o.moves.map((move) => ({ move, far: far(move.at) })).sort((a, b) => b.far - a.far || Number(a.move.provokes) - Number(b.move.provokes) || a.move.cost - b.move.cost)[0]
    if (best && best.far >= here + 5) {
      mind.mood = 'flees'
      // Who still stands next to somebody backs out of it, if the whole turn is left.
      const full = o.turn.standard >= 1 && o.turn.move >= 1 && !o.turn.moved && !o.turn.stepped && best.move.provokes
      return { type: full ? 'withdraw' : 'move', actor: me, path: best.move.path }
    }
    if (o.turn.moved || o.turn.stepped) return { type: 'end-turn', actor: me }
  }
  if (mind.mood !== 'cornered') { mind.mood = 'cornered'; said.push({ who: me, what: 'cornered' }) }
  if (dials.begs && !mind.begged) {
    const to = [...foes].sort((a, b) => w.distance(me, a) - w.distance(me, b) || (a < b ? -1 : 1))[0]
    if (to) {
      // One may speak for all who have had enough as well. A leader speaks for everybody who wants to live.
      mind.begged = true
      begged.push(...others)
      return { type: 'beg', actor: me, to, for: others }
    }
  }
  return null
}

/** Makes up its mind for its next turn, so that it can be read before it acts. */
export function* planning(state: GameState, me: string, before: Minds, table: Table): Thinking<{ minds: Minds; said: Said[] }> {
  const minds = copy(before)
  const seen = glance(state, me, minds, table, true)
  if (!seen) return { minds, said: [] }
  const musing: Musing = yield seen
  settle(state, me, minds, table, musing)
  return { minds, said: musing.said }
}
export const plan = (state: GameState, me: string, before: Minds, table: Table): { minds: Minds; said: Said[] } => finish(planning(state, me, before, table), table.content)

/** Everybody who thinks sees what has happened: learns from it, tells the others, and remembers what is worth a second thought. */
export function witness(state: GameState, events: readonly GameEvent[], before: Minds, table: Table, thinks: (id: string) => boolean): { minds: Minds; said: Said[] } {
  const minds = copy(before)
  const said: Said[] = []
  if (!state.encounter) return { minds, said }
  look(state, table.content, (truth) => {
    const talks = talkers(truth, table)
    const round = state.encounter!.round
    const who = truth.present().filter((id) => thinks(id) && truth.isUp(id))
    const fell = events.flatMap((e) => (e.type === 'dropped' || e.type === 'died' ? [e.who] : e.type === 'left' ? [e.who] : []))
    for (const plan of Object.values(minds.groups)) {
      if (plan.leader !== null && fell.includes(plan.leader)) {
        said.push({ who: plan.leader, what: 'leader-fell' })
        Object.assign(plan, { leader: null, target: null, broken: round })
      }
      if (plan.target !== null && fell.includes(plan.target)) plan.target = null
    }
    for (const id of who) {
      const mind = mindOf(minds, id)
      const news = learn(truth, id, mind, events)
      const occasion = (what: string) => { if (!mind.occasions.includes(what)) mind.occasions.push(what) }
      if (news.length > 0 && table.dials(truth, id).learning > 0) {
        occasion('learned')
        if (talks(id)) for (const { target, about } of news) {
          // It calls it out, and everybody near hears it.
          let heard = false
          for (const other of who) {
            if (other === id || !truth.isOwn(other, id) || !talks(other) || truth.distance(id, other) > EARSHOT) continue
            const theirs = mindOf(minds, other)
            const list = (theirs.learned[target] ??= [])
            if (list.some((l) => l.about === about && l.failed > 0.5)) continue
            const mine = mind.learned[target]!.find((l) => l.about === about)!
            const old = list.find((l) => l.about === about)
            if (old) Object.assign(old, { failed: mine.failed, round }); else list.push({ ...mine, worked: 0 })
            if (!theirs.occasions.includes('learned')) theirs.occasions.push('learned')
            heard = true
          }
          if (heard && !said.some((s) => s.what === 'lesson' && s.target === target && s.about === about)) said.push({ who: id, what: 'lesson', target, about })
        }
      }
      if (fell.some((f) => f !== id && state.creatures[f] && truth.isOwn(f, id))) occasion('friend-fell')
      if (mind.intention?.what.target !== undefined && fell.includes(mind.intention.what.target)) occasion('target-fell')
      if (truth.hp(id) / Math.max(1, truth.stat(id, 'hp').total) < mind.health - 0.25) occasion('badly-hurt')
    }
  })
  return { minds, said }
}

/** Stances cost nothing. It takes one up, or drops it, if the blow it is about to strike gets better by it. */
function stance(j: Judge, o: Options, c: Candidate): AnyCommand | null {
  const { w, me, dials } = j
  if (!['attack', 'full-attack', 'charge'].includes(c.deed.kind) || dials.tactics < 0.15) return null
  const positions = w.state.encounter!.positions
  const start = positions[me]!
  let best: { command: AnyCommand; points: number } | null = null
  // With a stance that adds a blow, the whole turn may become worth it.
  const several = c.deed.kind === 'attack' && !c.deed.thrown && c.deed.weapon === mainWeapon(w, me) && o.fullAttack.problem === null && space.keyOf(c.at) === space.keyOf(start)
  const ways: Deed[] = several ? [c.deed, { ...c.deed, kind: 'full-attack', style: [] }] : [c.deed]
  const now = () => { w.touch(); positions[me] = c.at; w.touch(); const points = Math.max(...ways.map((deed) => attackWorth(j, deed).points)); positions[me] = start; w.touch(); return points }
  const before = now()
  for (const a of o.actions) {
    if (a.toggled === null || a.problem !== null || a.cost !== 'free') continue
    const feature = w.content.action(a.id).toggle!
    const kept = { ...w.state.instances }
    if (a.toggled) for (const [id, i] of Object.entries(w.state.instances)) { if (i.feature === feature && i.bearer.kind === 'creature' && i.bearer.id === me) delete w.state.instances[id] }
    else w.state.instances['stance'] = { id: 'stance', feature, bearer: { kind: 'creature', id: me }, source: me, ends: [], state: {} }
    const points = now()
    w.state.instances = kept
    w.touch()
    if (points > before * 1.04 && points > (best?.points ?? 0)) best = { command: { type: 'use', actor: me, action: a.id }, points }
  }
  return best?.command ?? null
}

/** Answers a question of the rules for somebody who thinks. */
export function decide(question: Question, state: GameState, minds: Minds, table: Table): string {
  const has = (id: string) => question.options.some((o) => o.id === id)
  return look(state, table.content, (truth): string => {
    const me = question.decider
    const dials = state.creatures[me] ? table.dials(truth, me) : null
    if (question.kind === 'mercy') return dials && dials.cruelty >= 0.5 ? 'refuse' : 'spare'
    if (question.offers) return bestOffer(question)
    if (has('yes')) return 'yes'
    const creatures = question.options.filter((o) => state.creatures[o.id]).map((o) => o.id)
    if (creatures.length > 0 && dials && state.encounter) {
      const mind = mindOf(copy(minds), me)
      const order = ['staggering', 'bleeding', 'hurt', 'unhurt', 'down']
      return creatures.sort((a, b) => order.indexOf(mind.known[a]?.health ?? 'unhurt') - order.indexOf(mind.known[b]?.health ?? 'unhurt') || (a < b ? -1 : 1))[0]!
    }
    return question.options[0]!.id
  })
}
export { outputOf }
