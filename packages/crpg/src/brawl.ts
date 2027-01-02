// A fight inside the running world: who takes part, who comes later, what everybody else does meanwhile, and what is left afterwards.
import { keepUp, keptThrough } from './upkeep.ts'
import { change, execute, look, moveSpeed, space, type AnyCommand, type BattleMap, type Content, type GameEvent, type GameState, type Json, type Point, type World } from '@fukuro/rules'
import { type Squares, findWay, hearing, LIGHTS, lightAt, sees, WALKER, type Location } from '@fukuro/world'
import { withHouses } from './houses.ts'
import { ambientOf, layerSecrets, standIn } from './ground.ts'
import { goAndSee, isHidden, keepWatch, liesStill, lightOf, settingsOf, unawareOf } from './meet.ts'
import { countFight } from './experience.ts'
import { direct, expected, type Said } from './direct.ts'
import { fixturesOf, squaresWith, squareUnder, thingsAfter } from './fixtures.ts'
import { layLoot, letGo } from './loot.ts'
import { freeAll, helpUp, isLost, keepOut, leaveParty, standUp, staysHome, withPets } from './party.ts'
import { BEATS_PER_ROUND, PACE } from './beats.ts'
import { shutFor } from './underfoot.ts'
import type { TrapState } from './traps.ts'
import { Draft, freePlace, marching, placeOfSquare, sideOf, walkerOf, type Brawl, type RunDeps, type RunEvent } from './run.ts'
import { alarmedWith, enmities, fellows, fightSide, HEROES, isFoe, isOurs, joins } from './sides.ts'
import { withLost, type StoryWorld } from './story.ts'
import { isElsewhere } from './elsewhere.ts'
import { visible, withTheirs } from './tale.ts'

/** Whoever is this close is in it right away, in feet. */
const CLOSE = 30
/** Whoever is this close to a friend stands with them, in feet. */
const BESIDE = 10
/** A fight without anybody in sight of an enemy ends after so many rounds. */
const QUIET = 3

export interface Opening {
  /** Who strikes the first blow. */
  first?: string
  /** Who does not see it coming. Without a word it is everybody among the enemies who has noticed nothing, if the party strikes first. */
  unaware?: readonly string[]
}
export type Begun = { ok: true; state: GameState; events: GameEvent[]; /** The same world, with the fight in it. */ world: StoryWorld } | { ok: false; reason: string }

const keyOf = (p: Point): string => (p.layer === 0 ? `${p.x},${p.y}` : `${p.x},${p.y},${p.layer}`)
const now = (world: StoryWorld) => ({ objects: world.objects })

/** The squares as they are at this moment: doors, light, and those who take no part and stand in the way. Whoever only lies there does not. */
export function squaresNow(world: StoryWorld, deps: RunDeps, fighting: readonly string[]): { map: BattleMap; squareFor(id: string): Point | null; squareOf: Squares['squareOf'] } {
  const { ground, content } = deps
  const { map: plain, squareOf, spots } = squaresWith(ground, world.objects)
  const map = settingsOf(deps).throughDoors ? plain : withHouses(ground, plain)
  const squareFor = (id: string): Point | null => { const at = world.places[id]; return at ? squareUnder(squareOf, at, sideOf(world.game, content, id)) : null }
  const standing = look(world.game, content, (w) => visible(world).filter((id) => !fighting.includes(id) && !w.rule(id, 'keeps-out') && !space.isUnderfoot(w, id) && !isHidden(world, deps, id))).flatMap((id) => { const at = squareFor(id); return at ? [keyOf(at)] : [] })
  const lighting = lightOf(world, deps)
  const [dim, dark]: [string[], string[]] = [[], []]
  if ([lighting.open, lighting.roofed].some((l) => LIGHTS.indexOf(l) < LIGHTS.indexOf('normal'))) for (const [key, at] of spots) {
    const light = lightAt(ground, at, lighting, now(world))
    if (light === 'dim') dim.push(key)
    if (light === 'dark') dark.push(key)
  }
  return { map: { ...map, obstacles: [...new Set([...map.obstacles, ...standing])], ...(dim.length > 0 ? { dim } : {}), ...(dark.length > 0 ? { dark } : {}) }, squareFor, squareOf }
}
/** Can somebody get there, or see it at least? Whoever is shut in is out of reach. */
export function inTouch(world: StoryWorld, { ground, content }: RunDeps, id: string): boolean {
  const at = world.places[id]
  return at !== undefined && marching(world, content).some((hero) => sees(ground, world.places[hero]!, at, now(world)) !== 'blocked' || findWay(ground, world.places[hero]!, at, now(world), { ...WALKER, opens: false }) !== null)
}

/**
 * Begins a fight where everybody stands. `against`: characters of the story or creatures. The party is in it as a whole.
 * Their enemies are in it with everybody who belongs to their group; whoever else hears or sees it comes, if it is their fight.
 */
export function beginFight(met: StoryWorld, against: readonly string[], deps: RunDeps, opening: Opening = {}): Begun {
  // Everybody goes into it with their little blessings, and those are fresh.
  const before = keepUp(met, deps, { fresh: true })
  const { ground, content, scene } = deps
  const called = withTheirs(before.game, against.flatMap((who) => before.creatures[who] ?? (before.game.creatures[who] ? who : [])))
  const world: StoryWorld = { ...before, places: { ...before.places }, spotted: [...new Set([...before.spotted, ...called])], errands: {}, walks: {}, eyes: {}, rounds: null }
  // Whoever is attacked is an enemy from now on, whatever they were before.
  world.grudges = [...new Set([...world.grudges, ...called.filter((id) => !isFoe(world, deps, id))])]
  const present = visible(world).filter((id) => !world.game.creatures[id]!.dead && world.places[id])
  const out = keepOut(world.game, content, present)
  const alive = present.filter((id) => !out.has(id))
  const ours = alive.filter((id) => isOurs(world, id) && !staysHome(world.game, id))
  const foes = called.filter((id) => alive.includes(id))
  const centre = world.places[foes[0] ?? ''] ?? world.places[ours[0] ?? '']
  if (!centre) return { ok: false, reason: 'nobody is here' }
  const core = [...ours, ...foes]
  const attacked = opening.first !== undefined && isOurs(world, opening.first) && foes[0] ? fightSide(world, deps, foes[0]) : HEROES
  const { here, coming } = comers(world, deps, core, core, centre, attacked)
  const fighting = [...core, ...here]
  const sides = Object.fromEntries(fighting.map((id) => [id, fightSide(world, deps, id)]))
  const { map, squareFor, squareOf } = squaresNow(world, deps, fighting)
  const { state } = change(world.game, content, (w) => {
    w.state.encounter = null
    for (const id of fighting) if (!isOurs(world, id)) Object.assign(w.creature(id), { side: sides[id], controller: 'ai' })
    layerSecrets(w, scene, ground, squareOf)
    w.touch()
  })
  const positions = Object.fromEntries(fighting.flatMap((id) => { const at = squareFor(id); return at ? [[id, at] as const] : [] }))
  const strikes = opening.first !== undefined && isOurs(world, opening.first)
  const unaware = (opening.unaware ?? (strikes ? unawareOf(world, fighting.filter((id) => sides[id] !== HEROES)) : [])).filter((id) => positions[id])
  const enmity = enmities(world, deps, fighting)
  const fixtures = fixturesOf(world, deps, strangers(world, deps, fighting))
  const awaited = expected(scene, world, fighting, content)
  const result = execute(state, { type: 'start-combat', map, positions, unaware: [...unaware], enmity, fixtures, coming: awaited, ...(settingsOf(deps).together ? { together: alike(world, fighting) } : {}), ...(opening.first === undefined ? {} : { first: opening.first }), partyCanDie: settingsOf(deps).falling === 'dies', goOn: settingsOf(deps).goOn, place: scene.name }, content)
  if (result.status !== 'done') return { ok: false, reason: result.status === 'rejected' ? result.reason : 'the rules ask something first' }
  const brawl: Brawl = { attacked, at: { x: centre.x, y: centre.y, layer: centre.layer }, coming, quiet: 0, round: result.state.encounter!.round, sides: Object.fromEntries(fighting.map((id) => [id, before.game.creatures[id]!.side])) }
  return { ok: true, ...keptThrough(before, result.state, result.events, deps), world: { ...world, brawl } }
}
/** Creatures from the same stat block, on the same side. */
function alike(world: StoryWorld, ids: readonly string[]): string[][] {
  const kinds = new Map<string, string[]>()
  for (const id of ids) { const { definition, side } = world.game.creatures[id]!; if (definition !== null && side !== HEROES) kinds.set(`${side} ${definition}`, [...(kinds.get(`${side} ${definition}`) ?? []), id]) }
  return [...kinds.values()].filter((group) => group.length > 1)
}
/** The sides that are not the party's, whoever of them may still come. */
const strangers = (world: StoryWorld, deps: RunDeps, ids: readonly string[]): string[] => [...new Set([...ids, ...Object.values(world.ids).filter((id) => world.game.creatures[id])].map((id) => fightSide(world, deps, id)))].filter((s) => s !== HEROES).sort()
/** Who else takes part: those who are close and the groups of those who fight right away, the others have to walk. */
function comers(world: StoryWorld, deps: RunDeps, known: readonly string[], fighters: readonly string[], centre: Location, attacked: string | null): { here: string[]; coming: string[] } {
  const { ground, content } = deps
  const heard = hearing(ground, centre, settingsOf(deps).fight, now(world))
  const others = visible(world).filter((id) => !known.includes(id) && !world.game.creatures[id]!.dead && world.places[id])
  const up = look(world.game, content, (w) => new Set(others.filter((id) => w.isUp(id) && w.rule(id, 'can-act') && !w.rule(id, 'keeps-out'))))
  const [here, coming]: [string[], string[]] = [[], []]
  for (const id of others) {
    if (!up.has(id) || isOurs(world, id)) continue
    const at = world.places[id]!
    if (heard(at) === Infinity && sees(ground, at, centre, now(world)) === 'blocked') continue
    if (!joins(world, deps, id, fighters, attacked)) continue
    // Whoever lies in wait keeps lying there until somebody is close.
    if (liesStill(world, deps, id) || isHidden(world, deps, id) && !fellows(world, deps, id).some((f) => fighters.includes(f))) continue
    ;(closeTo(world, deps, id, fighters) ? here : coming).push(id)
  }
  // One alarm reaches the whole group. What it brings along may call others.
  for (let more = true; more;) {
    more = false
    for (const id of others) {
      const inside = [...fighters, ...here]
      if (here.includes(id) || !up.has(id) || isOurs(world, id) || !called(world, deps, id, inside) || !joins(world, deps, id, inside, attacked) || !getsThere(world, deps, id, centre)) continue
      here.push(id)
      more = true
    }
  }
  return { here, coming: coming.filter((id) => !here.includes(id)) }
}
/** Who would be in a fight with one of these from its first moment, without them: the rest of their groups. Whoever lies in wait is not told of. */
export function broughtAlong(world: StoryWorld, deps: RunDeps, foes: readonly string[]): string[] {
  const all = [...new Set(foes.flatMap((id) => alarmedWith(world, deps, id)))].filter((id) => !foes.includes(id) && world.places[id] && !isOurs(world, id) && isFoe(world, deps, id) && !isHidden(world, deps, id))
  const up = look(world.game, deps.content, (w) => all.filter((id) => w.isUp(id) && w.rule(id, 'can-act')))
  return up.filter((id) => getsThere(world, deps, id, world.places[foes[0]!]!))
}
const called = (world: StoryWorld, deps: RunDeps, id: string, fighters: readonly string[]): boolean => alarmedWith(world, deps, id).some((f) => fighters.includes(f))
/** Whoever is locked in stays out of it: a fight with them could not be won. */
const getsThere = (world: StoryWorld, { ground, content }: RunDeps, id: string, to: Location): boolean => {
  if (sees(ground, world.places[id]!, to, now(world)) !== 'blocked') return true
  const way = findWay(ground, world.places[id]!, to, now(world), walkerOf(world.game, content, id))
  return way !== null && !way.through
}
const closeTo = (world: StoryWorld, { ground }: RunDeps, id: string, fighters: readonly string[]): boolean => fighters.some((f) => {
  const [a, b] = [world.places[id]!, world.places[f]]
  return b !== undefined && Math.hypot(a.x - b.x, a.y - b.y) * 5 <= CLOSE && sees(ground, a, b, now(world)) !== 'blocked'
})

/** The world with everybody where the squares of the fight say. */
export function withPositions(world: StoryWorld, fought: GameState, { ground, content }: RunDeps): StoryWorld {
  const { encounter } = fought
  if (!encounter) return world
  const places = { ...world.places }
  for (const [id, at] of Object.entries(encounter.positions)) places[id] = placeOfSquare(ground, encounter.map, at, sideOf(fought, content, id), places[id]?.facing)
  return { ...world, places }
}
/**
 * One round of a fight is over: the world around it gets its six seconds. Those who are on their way come closer, patrols
 * walk on, doors are opened. What the fight has to know of it comes back as commands.
 */
export function fightRound(before: StoryWorld, fought: GameState, deps: RunDeps): { world: StoryWorld; commands: AnyCommand[]; events: RunEvent[] } {
  const { encounter } = fought
  if (!before.brawl || !encounter || encounter.winner !== null || encounter.round <= before.brawl.round) return { world: before, commands: [], events: [] }
  const { world, arrived, events, parted } = worldsRound(before, fought, deps)
  return { world: { ...world, game: before.game }, commands: [...refreshed(world, fought, deps, arrived), ...joining(world, fought, deps, arrived), ...(parted ? [{ type: 'end-combat', winner: 'nobody', outcome: 'parted' } as const] : [])], events }
}
export interface Around {
  world: StoryWorld
  /** What the fight has to know, in this order. */
  commands: AnyCommand[]
  events: RunEvent[]
  /** Somebody says something, or something is told. */
  said: Said[]
  /** For the story, as in quests and dialogues. */
  effects: Record<string, Json>[]
}
/**
 * Everything around a fight, before each turn: what has become of doors and barrels, what the world does once in a round,
 * and what the scene has planned for this moment.
 */
export function aroundFight(before: StoryWorld, fought: GameState, deps: RunDeps): Around {
  const nothing: Around = { world: before, commands: [], events: [], said: [], effects: [] }
  const { encounter } = fought
  if (!before.brawl || !encounter || encounter.winner !== null) return nothing
  const { world: used, changed, traps } = thingsAfter(before, fought, deps)
  const events: RunEvent[] = changed.map(({ object, state }) => ({ type: 'object', object, state, by: null }))
  // What has become of traps is news, as with doors.
  const known = before.brawl.traps ?? trapStates(before.game)
  const now = trapStates(fought)
  for (const [object, state] of Object.entries(now)) if (known[object] !== undefined && known[object] !== state) events.push({ type: 'object', object, state, by: null })
  let world = JSON.stringify(now) === JSON.stringify(known) ? used : { ...used, brawl: { ...used.brawl!, traps: now } }
  // Whoever carries a light takes it along: the squares are lit anew where they stop.
  const lit = carriedIn(world, fought, deps)
  const brought = lit !== (world.brawl!.lit ?? '')
  if (brought) world = { ...world, brawl: { ...world.brawl!, lit } }
  const entering: string[] = []
  let parted = false
  if (encounter.round > before.brawl.round) {
    const round = worldsRound(world, fought, deps)
    world = round.world
    events.push(...round.events)
    entering.push(...round.arrived)
    parted = round.parted
  }
  const plan = direct({ ...world, game: fought }, fought, deps)
  world = plan.world
  entering.push(...plan.entering)
  events.push(...plan.events)
  const awaited = expected(deps.scene, world, Object.keys(encounter.positions), deps.content)
  // Whoever had come for somebody who has fallen stays away, and so does whoever has found no way in.
  const off = encounter.coming.filter((id) => !awaited.includes(id) && !entering.includes(id))
  if (world === before && events.length === 0 && off.length === 0 && plan.commands.length === 0 && plan.said.length === 0 && traps.length === 0) return nothing
  const moved = encounter.round > before.brawl.round || events.some((e) => e.type === 'object') || entering.length > 0 || brought
  const commands = [...(moved ? refreshed(withPositions({ ...world, game: fought }, fought, deps), fought, deps, entering) : []), ...joining({ ...world, game: fought }, fought, deps, entering), ...traps.map(({ trap, to }): AnyCommand => ({ type: 'set-trap', trap, to: to as TrapState })), ...plan.commands]
  for (const id of entering) if (world.brawl) world.brawl.sides[id] = before.game.creatures[id]!.side
  if (off.length > 0) commands.push({ type: 'call-off', creatures: off })
  if (parted && entering.length === 0 && awaited.length === 0 && !plan.commands.some((c) => c.type === 'end-combat')) commands.push({ type: 'end-combat', winner: 'nobody', outcome: 'parted' })
  return { world: { ...world, game: before.game }, commands, events, said: plan.said, effects: plan.effects }
}
/** Who carries a light in this fight, how far it shines, and where they stand. Empty where it makes no difference. */
function carriedIn(world: StoryWorld, fought: GameState, { scene, content }: RunDeps): string {
  const { open, roofed } = ambientOf(scene, content)
  if (![open, roofed].some((l) => LIGHTS.indexOf(l) < LIGHTS.indexOf('normal'))) return ''
  return look(fought, content, (w) => Object.entries(fought.encounter!.positions).flatMap(([id, at]) => { const feet = Number(w.rule(id, 'sheds-light')); return feet > 0 ? [`${id} ${feet} ${keyOf(at)}`] : [] }).join(', '))
}
/** The squares and the things, if they are not what the fight takes them for. */
function refreshed(world: StoryWorld, fought: GameState, deps: RunDeps, entering: readonly string[]): AnyCommand[] {
  const { map, positions, fixtures: old } = fought.encounter!
  const inside = Object.keys(positions)
  const { map: now } = squaresNow(world, deps, [...inside, ...entering])
  const fixtures = fixturesOf(world, deps, strangers(world, deps, [...inside, ...entering]))
  return JSON.stringify(sorted(now)) === JSON.stringify(sorted(map)) && JSON.stringify(inOrder(fixtures)) === JSON.stringify(inOrder(old)) ? [] : [{ type: 'change-map', map: now, fixtures }]
}
const inOrder = (value: unknown): unknown => (Array.isArray(value) ? value.map(inOrder) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, inOrder(v)])) : value)
function joining(world: StoryWorld, fought: GameState, deps: RunDeps, entering: readonly string[]): AnyCommand[] {
  if (entering.length === 0) return []
  const fighters = Object.keys(fought.encounter!.positions).filter((id) => !fought.creatures[id]!.dead)
  const { squareFor } = squaresNow(world, deps, [...fighters, ...entering])
  const sides = Object.fromEntries(entering.map((id) => [id, fightSide(world, deps, id)]))
  const there = new Set(fighters.map((id) => fought.creatures[id]!.side))
  const enmity = entering.flatMap((id) => joins(world, deps, id, fighters, world.brawl!.attacked)?.enmity ?? enmities(world, deps, [...fighters, id]).filter((e) => e.sides.includes(sides[id]!) && !there.has(sides[id]!)))
  const creatures = Object.fromEntries(entering.flatMap((id) => { const at = squareFor(id); return at ? [[id, at] as const] : [] }))
  return [{ type: 'join-combat', creatures, enmity, sides }]
}
/** The six seconds of the world around a fight. */
function worldsRound(before: StoryWorld, fought: GameState, deps: RunDeps): { world: StoryWorld; arrived: string[]; events: RunEvent[]; parted: boolean } {
  const encounter = fought.encounter!
  const { ground, content } = deps
  const inside = new Set(Object.keys(encounter.positions))
  const draft = new Draft({ ...withPositions(before, fought, deps), game: fought }, deps)
  const { world } = draft
  const brawl: Brawl = { ...before.brawl!, round: encounter.round, sides: { ...before.brawl!.sides } }
  const fighters = [...inside].filter((id) => !fought.creatures[id]!.dead)
  // Somebody may only now have come within earshot.
  const late = comers(world, deps, [...inside, ...brawl.coming, ...encounter.gone], fighters, brawl.at, brawl.attacked)
  brawl.coming = [...brawl.coming, ...late.here, ...late.coming].filter((id) => world.places[id] && look(world.game, content, (w) => w.isUp(id)))
  const busy = new Set([...inside, ...brawl.coming])
  // Whoever has got out of a locked room, or up again, is where the others of their group are.
  const arrived = late.here.filter((id) => brawl.coming.includes(id) && called(world, deps, id, fighters))
  const clock = world.game.clock
  for (let beat = 0; beat < BEATS_PER_ROUND; beat++) {
    // The clock of the rules has moved on already; the world walks up to it.
    world.beat = beat
    world.game = { ...fought, clock: clock - 1 }
    world.places = { ...world.places }
    keepWatch(draft, busy)
    for (const id of brawl.coming) {
      if (arrived.includes(id)) continue
      if (closeTo(world, deps, id, fighters)) { arrived.push(id); delete world.walks[id]; continue }
      if (!world.walks[id] && beat % 20 === 0) {
        const goals = fighters.map((f) => world.places[f]!).sort((a, b) => Math.hypot(a.x - world.places[id]!.x, a.y - world.places[id]!.y) - Math.hypot(b.x - world.places[id]!.x, b.y - world.places[id]!.y))
        const way = findWay(ground, world.places[id]!, freePlace(world, deps, id, goals[0]!), { ...now(world), effects: shutFor(world, deps, [id]) }, walkerOf(fought, content, id))
        if (way && !way.through) world.walks[id] = { way, spent: 0 }
      }
      if (world.walks[id]) draft.walkOn(id, PACE, [])
    }
  }
  for (const id of brawl.coming) delete world.walks[id]
  Object.assign(world, { beat: 0, watched: clock * BEATS_PER_ROUND, game: fought })
  brawl.coming = brawl.coming.filter((id) => !arrived.includes(id))
  for (const id of arrived) brawl.sides[id] = before.game.creatures[id]!.side
  brawl.quiet = inContact(fought, content) || arrived.length > 0 ? 0 : brawl.quiet + 1
  return { world: { ...world, brawl }, arrived, events: draft.events, parted: brawl.quiet >= QUIET && brawl.coming.length === 0 }
}
/**
 * What the scene has planned for the moment of the last blow. There is no next turn in which it could happen,
 * so whoever ends the fight asks for it, before `endFight`. The effects are for the world after the fight.
 */
export function afterLastBlow(before: StoryWorld, fought: GameState, deps: RunDeps): Pick<Around, 'world' | 'said' | 'effects'> {
  if (!before.brawl || !fought.encounter || fought.encounter.winner === null) return { world: before, said: [], effects: [] }
  const { world, said, effects } = direct({ ...thingsAfter(before, fought, deps).world, game: fought }, fought, deps)
  return { world: { ...world, game: before.game }, said, effects }
}
const sorted = (map: BattleMap) => ({ ...map, dim: [...(map.dim ?? [])], dark: [...(map.dark ?? [])], obstacles: [...map.obstacles].sort() })
/** Does anybody see an enemy? */
function inContact(state: GameState, content: Content): boolean {
  return look(state, content, (w) => {
    const up = w.present().filter((id) => w.isUp(id))
    return up.some((a, i) => up.slice(i + 1).some((b) => !w.isAlly(a, b) && inView(w, a, b)))
  })
}
const trapStates = ({ zones }: GameState): Record<string, TrapState> => Object.fromEntries(Object.values(zones).flatMap((z) => (z.trap ? [[z.id, z.trap.is]] : [])))
const inView = (w: World, a: string, b: string): boolean => space.hasLine(w.state.encounter!.map, space.squaresOf(w, a), space.squaresOf(w, b))
/**
 * A hero who is cut off from the fight runs there by itself: no enemy near or in sight, no friend who fights in sight either,
 * and the nearest of them further away than one comes in a turn. In all other cases the player decides.
 * `fought`: who has just shot, struck or cast. They count as fighting, also when the enemy they aimed at has fallen.
 */
export function onTheWay(state: GameState, actor: string, content: Content, fought: readonly string[] = []): boolean {
  return look(state, content, (w) => {
    if (!w.isUp(actor)) return false
    const up = w.present().filter((id) => w.isUp(id))
    const foes = up.filter((id) => !w.isAlly(actor, id))
    const fights = (who: string) => foes.some((id) => space.distanceBetween(w, who, id) <= CLOSE || inView(w, who, id))
    if (foes.length === 0 || fights(actor)) return false
    const friends = up.filter((id) => id !== actor && w.isAlly(actor, id) && (fought.includes(id) || fights(id)))
    if (friends.length === 0 || friends.some((id) => inView(w, actor, id))) return false
    const fighting = friends.map((id) => space.squaresOf(w, id))
    const m = space.map(w)
    const side = space.sideOf(w, actor)
    const ways = [...space.reachable(w, actor, 2 * moveSpeed(w, actor)).values()].filter((r) => r.canStop)
    return !ways.some(({ at }) => fighting.some((friend) => space.distanceOf(m, space.squaresAt(m, at, side), friend) <= BESIDE))
  })
}

/** What happens to heroes who lie on the ground when the others flee. */
export const LEFT_BEHIND = ['carried', 'captured', 'dead'] as const
/** After a fight: the world with everybody where it left them. Heroes who only fell get up with an injury, nothing holds them any longer, and what the fallen had lies there for whoever wants it. */
export function endFight(before: StoryWorld, fought: GameState, deps: RunDeps): StoryWorld {
  const { ground, content, scene } = deps
  before = thingsAfter(before, fought, deps).world
  const { brawl } = before
  const { places } = withPositions(before, fought, deps)
  const outcome = fought.encounter?.outcome ?? null
  const gone = fought.encounter?.gone ?? []
  // Whoever was lost in this fight does not belong to them any more, and stays an enemy.
  const party = withPets(before.game, fought.party.filter((m) => m.as !== 'reserve' && !isElsewhere(before, m.creature)).map((m) => m.creature))
  const { leftBehind, held, falling } = settingsOf(deps)
  const { state } = change(fought, content, (w) => {
    const left = outcome === 'fled' ? party.filter((id) => w.state.creatures[id] && !gone.includes(id) && !w.creature(id).dead && !w.gaveUp(id) && (w.hp(id) < 1 || w.has(id, 'feature.collapsed'))) : []
    if (leftBehind === 'dead') for (const id of left) w.creature(id).dead = true
    helpUp(w, party, falling)
    freeAll(w, party, held)
    standUp(w)
    if (leftBehind === 'captured') for (const id of left) leaveParty(w, id)
    for (const [id, side] of Object.entries(brawl?.sides ?? {})) if (w.state.creatures[id] && !party.includes(id) && !isLost(w.state, id)) w.creature(id).side = side
    w.state.pending = null
    // What lies on the ground stays. The rest was there for the fight.
    for (const { id } of Object.values(w.state.zones)) if (!/^(ground|trap)\./.test(w.state.instances[`${id}/effect`]?.feature ?? '')) delete w.state.zones[id]
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'zone' && !w.state.zones[instance.bearer.id]) delete w.state.instances[instance.id]
    w.touch()
  })
  const counted: StoryWorld = countFight(fought, layLoot(before, fought, { ...before, game: state, places, walks: {}, march: { ...before.march, trail: [] }, notices: {}, errands: {}, rolls: {}, eyes: {}, sneaking: [], brawl: null, watched: state.clock * BEATS_PER_ROUND, beat: 0 }, deps), deps)
  const world = letGo(counted, gone.filter((id) => state.creatures[id] && !party.includes(id) && fought.creatures[id]!.side !== HEROES), deps)
  // Somebody may have stopped on top of a hero who gets up now.
  const lay = look(fought, content, (w) => party.filter((id) => w.state.creatures[id] && !w.isUp(id)))
  const rise = look(state, content, (w) => lay.filter((id) => world.places[id] && w.state.creatures[id] && w.isUp(id)))
  for (const id of rise) world.places = { ...world.places, [id]: freePlace(world, deps, id, world.places[id]!, world.places[id]!.facing) }
  const draft = new Draft(withLost(world), deps)
  const left = [...Object.keys(brawl?.sides ?? {}), ...(brawl?.coming ?? [])].filter((id) => state.creatures[id] && !state.creatures[id].dead && !party.includes(id) && world.places[id] && isFoe(world, deps, id) && look(state, content, (w) => w.isUp(id)))
  if (outcome === 'fled') {
    // They have run as far as they could: to where they came from.
    const starts = scene.creatures.filter((c) => party.includes(world.ids[c.key] ?? '')).map((c) => standIn(ground, c))
    const far = (at: Location) => Math.min(...left.map((id) => Math.hypot(world.places[id]!.x - at.x, world.places[id]!.y - at.y)), Infinity)
    const refuge = [...starts, ...before.march.trail].sort((a, b) => far(b) - far(a))[0]
    if (refuge) for (const id of party) if (!state.creatures[id]!.dead && draft.world.places[id]) {
      if (leftBehind === 'captured' && !gone.includes(id)) { delete draft.world.places[id]; continue }
      draft.world.places[id] = freePlace(draft.world, deps, id, refuge)
    }
  }
  // Those who are left know that somebody is around. They look for them, and then go back to what they did before.
  for (const id of left) {
    const home = before.errands[id]?.home ?? homeOf(before, deps, id)
    const last = brawl?.at ?? world.places[id]!
    draft.world.notices[id] = Object.fromEntries(marching(draft.world, content).slice(0, 1).map((hero) => [hero, { level: 'suspicious' as const, at: last, since: draft.time }]))
    draft.world.errands[id] = { do: 'return', to: last, home, left: draft.time, until: draft.time }
    goAndSee(draft, id, last)
    draft.world.errands[id] = { ...draft.world.errands[id]!, home }
  }
  return draft.world
}
/** Where somebody belongs: on their round, or where the scene has put them. */
function homeOf(world: StoryWorld, deps: RunDeps, id: string) {
  const entry = deps.scene.creatures.find((c) => world.ids[c.key] === id)
  return entry ? freePlace({ ...world, places: {} }, deps, id, standIn(deps.ground, entry)) : world.places[id]!
}
