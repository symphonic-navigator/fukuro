// Ground that burns, freezes and hides, while nobody fights: who steps into it, what it does to them, and what nobody walks into without being told.
import { allOut, bareEncounter, beginOnGround, change, groundsUnder, harmOf, movedOnGround, perilsFor, space, unasked, type Content, type GameEvent, type GameState, type Harm, type Peril, type Point, type World, type Zone } from '@fukuro/rules'
import { coverOf, type Area, type CellEffect, type Location } from '@fukuro/world'
import { squaresWith, squareUnder } from './fixtures.ts'
import { locationIn } from './ground.ts'
import { helpUp, isHold, withPets } from './party.ts'
import { settingsOf } from './meet.ts'
import { placeOfSquare, sideOf, type Draft, type Places, type RunDeps } from './run.ts'
import { isElsewhere } from './elsewhere.ts'
import { isOurs } from './sides.ts'
import { guardedDoors, haltIfSprung, layTraps } from './traps.ts'
import type { StoryWorld } from './story.ts'

export type { Harm, Peril }
type Zones = GameState['zones']
/** Is there anything on the ground at all? */
export const groundLies = ({ game }: Pick<StoryWorld, 'game'>): boolean => Object.keys(game.zones).length > 0

const indexes = new WeakMap<Zones, Map<string, string[]>>()
/** Square → the zones on it. */
function zonesOn(zones: Zones): Map<string, string[]> {
  let index = indexes.get(zones)
  if (!index) {
    indexes.set(zones, (index = new Map()))
    for (const { id, squares } of Object.values(zones)) for (const k of squares) index.set(k, [...(index.get(k) ?? []), id])
  }
  return index
}
/** The square of somebody, or null if they stand on none. */
const squareOf = (world: StoryWorld, { ground, content }: Pick<RunDeps, 'ground' | 'content'>, id: string, at: Location) => squareUnder(squaresWith(ground, world.objects).squareOf, at, sideOf(world.game, content, id))

// ---- what it does ----

/**
 * Whoever has stepped into something is not burnt again right away, only because a round ends just then: for ground "once a round" is
 * counted by whose turn it was. Here the turns are two for those who walk, one for each second round, and one for the end of a round.
 */
const inTurn = (w: World, turn: 'walk' | 'tick'): void => {
  const walks = [w.state.clock % 2, (w.state.clock + 1) % 2].map((it) => `walk ${it}`)
  w.state.encounter!.order = (turn === 'walk' ? walks : ['tick', ...walks]).map((creature) => ({ creature, initiative: 0 }))
}

/** Lets something happen that needs squares: everybody stands where they stand, and nobody fights. */
export function onSquares(draft: Draft, edit: (w: World) => void): void {
  const { world, deps } = draft
  const { ground, content } = deps
  const positions = Object.fromEntries(Object.entries(world.places).flatMap(([id, at]) => {
    if (world.game.creatures[id]?.dead !== false) return []
    const square = squareOf(world, deps, id, at)
    return square ? [[id, square] as const] : []
  }))
  const party = withPets(world.game, world.game.party.filter((m) => m.as !== 'reserve' && !isElsewhere(world, m.creature)).map((m) => m.creature))
  /** Who is not where they were: out of a pit again, or beside one that has opened. */
  const elsewhere = new Map<string, Point>()
  const { state, events } = unasked(world.game, content, (w) => {
    elsewhere.clear()
    w.state.encounter = { ...bareEncounter(squaresWith(ground, world.objects).map, { ...positions }), partyCanDie: settingsOf(deps).falling === 'dies' }
    const before = new Set(Object.keys(w.state.instances))
    edit(w)
    allOut(w)
    // Nobody is in a hurry here: whatever has got hold of them they have worked off within six seconds.
    for (const it of Object.values(w.state.instances)) {
      if (before.has(it.id) || it.bearer.kind !== 'creature' || !(it.feature === 'feature.prone' || (w.content.has(it.feature) && isHold(w, it.feature)))) continue
      it.ends = [{ on: 'rounds', left: 1, creature: it.bearer.id }]
      it.state['$held'] = true
    }
    for (const [id, to] of Object.entries(w.state.encounter!.positions)) if (positions[id] && space.keyOf(positions[id]) !== space.keyOf(to)) elsewhere.set(id, to)
    w.state.encounter = null
    w.touch()
    helpUp(w, party.filter((id) => w.state.creatures[id]), settingsOf(deps).falling)
  })
  world.game = state
  const { map } = squaresWith(ground, world.objects)
  for (const [id, at] of elsewhere) {
    delete world.walks[id]
    world.places[id] = placeOfSquare(ground, map, at, sideOf(state, content, id), world.places[id]?.facing)
  }
  for (const event of events) if (event.type !== 'combat-ended') draft.events.push({ type: 'rules', event: event as GameEvent })
}
/** Whoever lies in the grease or hangs in a web does not get any further for a moment. */
export const heldByGround = (world: StoryWorld, id: string): boolean => groundLies(world) && Object.values(world.game.instances).some((it) => it.state['$held'] === true && it.bearer.kind === 'creature' && it.bearer.id === id)

/** Everybody who has come to another square since `before` feels what lies there. */
export function stepOnGround(draft: Draft, before: Readonly<Places>): void {
  const { world, deps } = draft
  if (!groundLies(world)) return
  const index = zonesOn(world.game.zones)
  const lies = (squares: readonly { x: number; y: number; layer: number }[]) => squares.some((p) => index.has(space.keyOf(p)))
  const { map } = squaresWith(deps.ground, world.objects)
  const moved = Object.entries(world.places).flatMap(([id, place]) => {
    const old = before[id]
    if (!old || old === place || world.game.creatures[id]?.dead !== false) return []
    const side = sideOf(world.game, deps.content, id)
    const [from, to] = [squareOf(world, deps, id, old), squareOf(world, deps, id, place)]
    if (!from || !to || space.keyOf(from) === space.keyOf(to) || !(lies(space.squaresAt(map, from, side)) || lies(space.squaresAt(map, to, side)))) return []
    return [{ id, from, to }]
  })
  if (moved.length === 0) return
  const from = draft.events.length
  onSquares(draft, (w) => {
    inTurn(w, 'walk')
    for (const { id, from, to } of moved) {
      const { positions } = w.state.encounter!
      positions[id] = from
      w.touch()
      const under = groundsUnder(w, id)
      positions[id] = to
      w.touch()
      w.emit('movement.entered-square', { mover: id, from: space.keyOf(from), to: space.keyOf(to), stops: false })
      // Those who live here know where not to step.
      movedOnGround(w, id, under, isOurs(world, id))
    }
  })
  haltIfSprung(draft, from)
}
/** Six seconds have gone by: ground grows older and spreads, and whoever stands on it feels it again. */
export function groundRound(draft: Draft, tick: (w: World) => void): void {
  onSquares(draft, (w) => {
    tick(w)
    inTurn(w, 'tick')
    for (const id of w.present()) if (w.state.creatures[id]?.dead === false) beginOnGround(w, id)
  })
}

// ---- what a scene brings ----

/** The squares of a shape whose middle lies in it, on the floor closest to this height. */
export function squaresIn({ ground }: Pick<RunDeps, 'ground'>, objects: StoryWorld['objects'], area: Area, height = 0): string[] {
  const { squareOf: at } = squaresWith(ground, objects)
  const { x0, y0, x1, y1, at: inside } = coverOf(area)
  const found: string[] = []
  for (let y = Math.max(0, Math.floor(y0)); y < y1; y++) for (let x = Math.max(0, Math.floor(x0)); x < x1; x++) {
    if (inside(x + 0.5, y + 0.5) === null) continue
    const square = at(locationIn(ground, { at: [x + 0.5, y + 0.5], height }))
    if (square && square.x === x && square.y === y) found.push(space.keyOf(square))
  }
  return found
}
/** Lays down what lies in a scene when somebody comes there for the first time. */
export function layGrounds(world: StoryWorld, deps: RunDeps): StoryWorld {
  const game = layTraps(deps.scene.ground.length === 0 ? world.game : groundLaid(world.game, world.objects, deps), world.objects, deps)
  return game === world.game ? world : { ...world, game }
}
export function groundLaid(game: GameState, objects: StoryWorld['objects'], deps: Pick<RunDeps, 'scene' | 'ground' | 'content'>): GameState {
  const { scene, ground, content } = deps
  const { map } = squaresWith(ground, objects)
  return change(game, content, (w) => {
    const { encounter } = w.state
    w.state.encounter = bareEncounter(map)
    for (const { ground: what, squares, at, size, round, turn, height, stays } of scene.ground) {
      if (!content.has(what)) continue
      const area = at && size ? squaresIn(deps, objects, { at, size, turn, round }, height) : []
      w.ground.lay(what, [...squares, ...area], stays ? { ends: [] } : {})
    }
    w.state.encounter = encounter
    w.touch()
  }).state
}

// ---- keeping off it ----

/** Everything here that is bad for one of these, in this moment. */
export function perilsOf(world: StoryWorld, deps: Pick<RunDeps, 'content' | 'settings'>, who: readonly string[]): Peril[] {
  if (!groundLies(world) || deps.settings?.careful === false) return []
  const { game } = world
  // Traps are meant for the party. Whoever lives here walks past them without a thought.
  const minded = who.some((id) => isOurs(world, id)) ? game : { ...game, zones: Object.fromEntries(Object.entries(game.zones).filter(([, zone]) => !zone.trap)) }
  return perilsFor(minded, deps.content, who.filter((id) => world.places[id] !== undefined))
}
/** Squares in rows, so that there are fewer shapes to look at. `wider`: those who take up more than one square keep further away. */
function rows(squares: readonly string[], of: string, wider: number): CellEffect[] {
  const points = squares.map(space.fromKey).sort((a, b) => a.layer - b.layer || a.y - b.y || a.x - b.x)
  const found: CellEffect[] = []
  let first = 0
  points.forEach((p, i) => {
    const next = points[i + 1]
    if (next && next.layer === p.layer && next.y === p.y && next.x === p.x + 1) return
    const from = points[first]!
    first = i + 1
    found.push({ area: { at: [(from.x + p.x + 1) / 2, p.y + 0.5], size: [p.x + 1 - from.x + wider, 1 + wider] }, layer: p.layer, shut: true, of })
  })
  return found
}
/** For finding ways: what is bad for one of those who go together is shut for all of them. Otherwise whoever cannot burn leads the others into the fire. */
export function shutFor(world: StoryWorld, deps: Pick<RunDeps, 'content' | 'settings' | 'scene' | 'ground'>, who: readonly string[]): CellEffect[] {
  const perils = perilsOf(world, deps, who)
  if (perils.length === 0) return []
  const wider = Math.max(0, ...who.map((id) => (world.game.creatures[id] ? sideOf(world.game, deps.content, id) : 1))) - 1
  return [...perils.flatMap(({ squares, zone }) => rows(squares, zone, Math.max(0, wider))), ...guardedDoors(world, deps, perils)]
}
/** Is the place somebody stands on bad for them? */
export function standsInHarm(world: StoryWorld, deps: Pick<RunDeps, 'content' | 'settings' | 'ground'>, id: string): boolean {
  const place = world.places[id]
  if (!place || !groundLies(world) || deps.settings?.careful === false) return false
  const square = squareOf(world, deps, id, place)
  if (!square) return false
  const index = zonesOn(world.game.zones)
  const side = sideOf(world.game, deps.content, id)
  return space.squaresAt(squaresWith(deps.ground, world.objects).map, square, side).flatMap((p) => index.get(space.keyOf(p)) ?? []).some((zone) => harmOf(world.game, deps.content, zone, id) !== null)
}
export type { Zone }
