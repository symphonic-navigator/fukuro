// A fight inside the running world: who takes part, who comes later, what everybody else does meanwhile, and what is left afterwards.
import { change, execute, look, space, type AnyCommand, type BattleMap, type Content, type GameEvent, type GameState, type Point, type World } from '@fukuro/rules'
import { cutSquares, findWay, hearing, LIGHTS, lightAt, sees, WALKER, type Location } from '@fukuro/world'
import { layerSecrets, locationIn } from './ground.ts'
import { goAndSee, isHidden, keepWatch, lightOf, settingsOf, unawareOf } from './meet.ts'
import { countFight } from './experience.ts'
import { layLoot, letGo } from './loot.ts'
import { leaveParty, staysHome } from './party.ts'
import { BEATS_PER_ROUND, PACE } from './beats.ts'
import { Draft, freePlace, marching, placeOfSquare, sideOf, walkerOf, type Brawl, type RunDeps, type RunEvent } from './run.ts'
import { enmities, fellows, fightSide, HEROES, isFoe, isOurs, joins } from './sides.ts'
import type { StoryWorld } from './story.ts'
import { visible, withTheirs } from './tale.ts'

/** Whoever is this close is in it right away, in feet. */
const CLOSE = 30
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

/** The squares as they are at this moment: doors, light, and those who take no part and stand in the way. */
function squaresNow(world: StoryWorld, deps: RunDeps, fighting: readonly string[]): { map: BattleMap; squareFor(id: string): Point | null; squareOf: ReturnType<typeof cutSquares>['squareOf'] } {
  const { ground, content } = deps
  const { map, squareOf, spots } = cutSquares(ground, now(world))
  const squareFor = (id: string): Point | null => {
    const at = world.places[id]
    if (!at) return null
    const side = sideOf(world.game, content, id)
    const square = squareOf(at)
    if (!square || side <= 1) return square
    // Large creatures are named after their first square.
    const corner = { x: Math.max(0, Math.round(at.x - side / 2)), y: Math.max(0, Math.round(at.y - side / 2)) }
    return { ...corner, layer: squareOf({ x: corner.x + 0.5, y: corner.y + 0.5, layer: at.layer })?.layer ?? square.layer }
  }
  const standing = visible(world).filter((id) => !fighting.includes(id) && !world.game.creatures[id]!.dead && !isHidden(world, deps, id)).flatMap((id) => { const at = squareFor(id); return at ? [keyOf(at)] : [] })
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
 * Their enemies are in it with everybody who belongs to them; whoever else hears or sees it comes, if it is their fight.
 */
export function beginFight(before: StoryWorld, against: readonly string[], deps: RunDeps, opening: Opening = {}): Begun {
  const { ground, content, scene } = deps
  const called = withTheirs(before.game, against.flatMap((who) => before.creatures[who] ?? (before.game.creatures[who] ? who : [])))
  const world: StoryWorld = { ...before, places: { ...before.places }, spotted: [...new Set([...before.spotted, ...called])], errands: {}, walks: {}, rounds: null }
  // Whoever is attacked is an enemy from now on, whatever they were before.
  world.grudges = [...new Set([...world.grudges, ...called.filter((id) => !isFoe(world, deps, id))])]
  const alive = visible(world).filter((id) => !world.game.creatures[id]!.dead && world.places[id])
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
  const result = execute(state, { type: 'start-combat', map, positions, unaware: [...unaware], enmity, ...(opening.first === undefined ? {} : { first: opening.first }) }, content)
  if (result.status !== 'done') return { ok: false, reason: result.status === 'rejected' ? result.reason : 'the rules ask something first' }
  const brawl: Brawl = { attacked, at: { x: centre.x, y: centre.y, layer: centre.layer }, coming, quiet: 0, round: result.state.encounter!.round, sides: Object.fromEntries(fighting.map((id) => [id, before.game.creatures[id]!.side])) }
  return { ok: true, state: result.state, events: result.events, world: { ...world, brawl } }
}
/** Who else takes part: those who are close right away, the others have to walk. */
function comers(world: StoryWorld, deps: RunDeps, known: readonly string[], fighters: readonly string[], centre: Location, attacked: string | null): { here: string[]; coming: string[] } {
  const { ground, content } = deps
  const heard = hearing(ground, centre, settingsOf(deps).fight, now(world))
  const others = visible(world).filter((id) => !known.includes(id) && !world.game.creatures[id]!.dead && world.places[id])
  const up = look(world.game, content, (w) => new Set(others.filter((id) => w.isUp(id) && w.rule(id, 'can-act'))))
  const [here, coming]: [string[], string[]] = [[], []]
  for (const id of others) {
    if (!up.has(id) || isOurs(world, id)) continue
    const at = world.places[id]!
    if (heard(at) === Infinity && sees(ground, at, centre, now(world)) === 'blocked') continue
    if (!joins(world, deps, id, fighters, attacked)) continue
    // Whoever lies in wait keeps lying there until somebody is close.
    if (isHidden(world, deps, id) && !fellows(world, deps, id).some((f) => fighters.includes(f))) continue
    ;(closeTo(world, deps, id, fighters) ? here : coming).push(id)
  }
  return { here, coming }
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
  const { ground, content } = deps
  const inside = new Set(Object.keys(encounter.positions))
  const draft = new Draft({ ...withPositions(before, fought, deps), game: fought }, deps)
  const { world } = draft
  const brawl: Brawl = { ...before.brawl, round: encounter.round, sides: { ...before.brawl.sides } }
  const fighters = [...inside].filter((id) => !fought.creatures[id]!.dead)
  // Somebody may only now have come within earshot.
  const late = comers(world, deps, [...inside, ...brawl.coming, ...encounter.gone], fighters, brawl.at, brawl.attacked)
  brawl.coming = [...brawl.coming, ...late.here, ...late.coming].filter((id) => world.places[id] && look(world.game, content, (w) => w.isUp(id)))
  const busy = new Set([...inside, ...brawl.coming])
  const arrived: string[] = []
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
        const way = findWay(ground, world.places[id]!, freePlace(world, deps, id, goals[0]!), now(world), walkerOf(fought, content, id))
        if (way) world.walks[id] = { way, spent: 0 }
      }
      if (world.walks[id]) draft.walkOn(id, PACE, [])
    }
  }
  for (const id of brawl.coming) delete world.walks[id]
  Object.assign(world, { beat: 0, watched: clock * BEATS_PER_ROUND, game: fought })
  brawl.coming = brawl.coming.filter((id) => !arrived.includes(id))
  const commands: AnyCommand[] = []
  const { map, squareFor } = squaresNow(world, deps, [...inside, ...arrived])
  if (JSON.stringify(sorted(map)) !== JSON.stringify(sorted(encounter.map))) commands.push({ type: 'change-map', map })
  if (arrived.length > 0) {
    const enmity = arrived.flatMap((id) => joins(world, deps, id, fighters, brawl.attacked)?.enmity ?? [])
    for (const id of arrived) brawl.sides[id] = before.game.creatures[id]!.side
    const creatures = Object.fromEntries(arrived.flatMap((id) => { const at = squareFor(id); return at ? [[id, at] as const] : [] }))
    commands.push({ type: 'join-combat', creatures, enmity, sides: Object.fromEntries(arrived.map((id) => [id, fightSide(world, deps, id)])) })
  }
  brawl.quiet = inContact(fought, content) || arrived.length > 0 ? 0 : brawl.quiet + 1
  if (brawl.quiet >= QUIET && brawl.coming.length === 0) commands.push({ type: 'end-combat', winner: 'nobody', outcome: 'parted' })
  return { world: { ...world, game: before.game, brawl }, commands, events: draft.events }
}
const sorted = (map: BattleMap) => ({ ...map, dim: [...(map.dim ?? [])], dark: [...(map.dark ?? [])], obstacles: [...map.obstacles].sort() })
/** Does anybody see an enemy? */
function inContact(state: GameState, content: Content): boolean {
  return look(state, content, (w) => {
    const up = w.present().filter((id) => w.isUp(id))
    return up.some((a, i) => up.slice(i + 1).some((b) => !w.isAlly(a, b) && inView(w, a, b)))
  })
}
const inView = (w: World, a: string, b: string): boolean => space.hasLine(w.state.encounter!.map, space.squaresOf(w, a), space.squaresOf(w, b))
/** A hero who is far from the fight and sees no enemy runs there by itself. Null: the player decides. */
export function onTheWay(state: GameState, actor: string, content: Content): boolean {
  return look(state, content, (w) => {
    const foes = w.present().filter((id) => w.isUp(id) && !w.isAlly(actor, id))
    return w.isUp(actor) && foes.length > 0 && foes.every((id) => space.distanceBetween(w, actor, id) > CLOSE && !inView(w, actor, id))
  })
}

/** What happens to heroes who lie on the ground when the others flee. */
export const LEFT_BEHIND = ['carried', 'captured', 'dead'] as const
/** After a fight: the world with everybody where it left them. Those who only fell get up, and what the fallen had lies there for whoever wants it. */
export function endFight(before: StoryWorld, fought: GameState, deps: RunDeps): StoryWorld {
  const { ground, content, scene } = deps
  const { brawl } = before
  const { places } = withPositions(before, fought, deps)
  const outcome = fought.encounter?.outcome ?? null
  const gone = fought.encounter?.gone ?? []
  const party = before.game.party.filter((m) => m.as !== 'reserve').map((m) => m.creature)
  const { leftBehind } = settingsOf(deps)
  const { state } = change(fought, content, (w) => {
    const down = party.filter((id) => w.state.creatures[id] && !w.creature(id).dead && w.hp(id) < 1)
    if (w.state.encounter?.winner === HEROES || outcome === 'parted') for (const id of down) w.heal(id, 1 - w.hp(id), id)
    if (outcome === 'fled') for (const id of down) {
      if (leftBehind === 'dead') { w.creature(id).dead = true; continue }
      w.heal(id, 1 - w.hp(id), id)
      w.applyFeature(id, 'feature.injured', { source: id, ends: [{ on: 'rest' }] })
      if (leftBehind === 'captured') leaveParty(w, id)
    }
    for (const [id, side] of Object.entries(brawl?.sides ?? {})) if (w.state.creatures[id] && !party.includes(id)) w.creature(id).side = side
    w.state.pending = null
    w.state.zones = {}
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'zone') delete w.state.instances[instance.id]
    w.touch()
  })
  const counted: StoryWorld = countFight(fought, layLoot(before, fought, { ...before, game: state, places, walks: {}, march: { ...before.march, trail: [] }, notices: {}, errands: {}, rolls: {}, sneaking: [], brawl: null, watched: state.clock * BEATS_PER_ROUND, beat: 0 }, deps), deps)
  const world = letGo(counted, gone.filter((id) => state.creatures[id] && !party.includes(id) && fought.creatures[id]!.side !== HEROES), deps)
  const draft = new Draft(world, deps)
  const left = [...Object.keys(brawl?.sides ?? {}), ...(brawl?.coming ?? [])].filter((id) => state.creatures[id] && !state.creatures[id].dead && !party.includes(id) && world.places[id] && isFoe(world, deps, id) && look(state, content, (w) => w.isUp(id)))
  if (outcome === 'fled') {
    // They have run as far as they could: to where they came from.
    const starts = scene.creatures.filter((c) => party.includes(world.ids[c.key] ?? '')).map((c) => locationIn(ground, c))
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
  return entry ? freePlace({ ...world, places: {} }, deps, id, locationIn(deps.ground, entry)) : world.places[id]!
}
