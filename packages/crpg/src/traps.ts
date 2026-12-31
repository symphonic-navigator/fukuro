// The traps of a scene while nobody fights: who notices them, who sets them off, who disarms them, and what stops the party. docs/cookbook/add-a-trap.md
import { change, disarmOdds, disarmProblem, disarmTrap, knowsTrap, layTrap, look, mayNotice, perilsFor, setTrap, space, springTrap, TRAP_STATES, triedProblem, type GameEvent, type GameState, type Peril, type Zone } from '@fukuro/rules'
import { findWay, placeNear, type CellEffect, type Location } from '@fukuro/world'
import { squaresWith } from './fixtures.ts'
import { inReach, marching, middleOf, nowOf, strideOf, walkerOf, worldsTurn, type Draft, type RunDeps, type RunEvent } from './run.ts'
import type { ObjectState, Scene, SceneObject, SceneTrap } from './scene.ts'
import { BEATS_PER_ROUND } from './beats.ts'
import { HEROES, isOurs } from './sides.ts'
import type { StoryWorld } from './story.ts'
import { onSquares, squaresIn } from './underfoot.ts'

export type TrapState = (typeof TRAP_STATES)[number]
const isTrapState = (state: string | undefined): state is TrapState => (TRAP_STATES as readonly string[]).includes(state ?? '')
/** Whether the party sees this trap: somebody has found it, or it has gone off. */
export const trapShown = (game: GameState, zone: Zone): boolean => zone.trap !== undefined && knowsTrap(game, zone, HEROES)
export const isSceneTrap = ({ traps }: Pick<Scene, 'traps'>, key: string): boolean => traps.some((t) => t.key === key)

// ---- laying ----

/** The squares from which one reaches a thing. */
export function squaresBeside({ ground }: Pick<RunDeps, 'ground'>, objects: StoryWorld['objects'], object: SceneObject): string[] {
  const { at, height } = middleOf(object)
  return [...squaresWith(ground, objects).spots].filter(([, spot]) => Math.hypot(spot.x - at[0], spot.y - at[1]) <= 1.3 && Math.abs(ground.heightAt(spot) - height) <= 5).map(([key]) => key)
}
const squaresOf = (deps: Pick<RunDeps, 'ground'>, objects: StoryWorld['objects'], { at, size, turn, round, squares }: Pick<SceneTrap, 'at' | 'size' | 'turn' | 'round' | 'squares'>, height: number | undefined): string[] =>
  [...squares, ...(at && size ? squaresIn(deps, objects, { at, size, turn, round }, height) : [])]
/** Lays the traps this game does not know yet. */
export function layTraps<G extends GameState>(game: G, objects: StoryWorld['objects'], deps: Pick<RunDeps, 'scene' | 'ground' | 'content'>): G {
  const { scene, content } = deps
  const fresh = scene.traps.filter((t) => !game.zones[t.key] && content.has(t.trap))
  if (fresh.length === 0) return game
  return change(game, content, (w) => {
    for (const t of fresh) {
      const guarded = t.guards === undefined ? undefined : scene.objects.find((o) => o.key === t.guards)
      if (t.guards !== undefined && !guarded) continue
      const told = objects[t.key]
      layTrap(w, {
        id: t.key, trap: t.trap, squares: squaresOf(deps, objects, t, t.height), area: t.area ? squaresOf(deps, objects, t.area, t.height) : [], side: t.known ? null : HEROES,
        notice: t.notice, disarm: t.disarm, guards: t.guards, is: isTrapState(told) ? told : t.is, ...(guarded ? { beside: squaresBeside(deps, objects, guarded) } : {}),
      })
    }
  }).state as G
}

// ---- noticing ----

/** Everybody on their way stands still. */
function halt({ world, deps }: Draft): void {
  for (const id of marching(world, deps.content)) delete world.walks[id]
}
const squareOfPlace = ({ x, y, layer }: Location) => `${Math.floor(x)},${Math.floor(y)},${layer}`
/** Is there a hidden trap whose place somebody has just come close enough to? Then nobody waits for the next look around. */
export function trapsNear({ world, before, deps }: Draft, who: readonly string[]): boolean {
  const hidden = Object.values(world.game.secrets).filter((s) => s.found === null && s.side === HEROES && world.game.zones[s.id]?.trap)
  if (hidden.length === 0) return false
  const moved = who.filter((id) => { const [a, b] = [before[id], world.places[id]]; return a && b && squareOfPlace(a) !== squareOfPlace(b) })
  return moved.length > 0 && look(world.game, deps.content, (w) => moved.some((id) => hidden.some((s) => {
    const { x, y } = world.places[id]!
    const feet = Math.min(...[s.at, ...(s.around ?? [])].map((p) => Math.max(Math.abs(p.x - Math.floor(x)), Math.abs(p.y - Math.floor(y))))) * 5
    return mayNotice(w, id, s, feet)
  })))
}
/** Somebody has seen a trap that nobody knew of: all of them stop, and hear what it is. */
export function stopAtTraps(draft: Draft, unknown: readonly string[]): void {
  const { world, deps: { content } } = draft
  const ids = marching(world, content)
  for (const key of unknown) {
    const zone = world.game.zones[key]
    if (!zone || zone.trap?.is !== 'armed' || !trapShown(world.game, zone)) continue
    halt(draft)
    draft.events.push({ type: 'stopped', who: ids[0] ?? world.game.secrets[key]?.found ?? '', found: key, perils: perilOfTrap(world, content, key, ids) })
  }
}
export const unknownTraps = (game: GameState): string[] => Object.values(game.zones).filter((zone) => zone.trap?.is === 'armed' && !trapShown(game, zone)).map((zone) => zone.id)
export const perilOfTrap = ({ game }: Pick<StoryWorld, 'game'>, content: RunDeps['content'], key: string, who: readonly string[]): Peril[] => {
  const zone = game.zones[key]
  if (!zone) return []
  return perilsFor({ ...game, zones: { [key]: zone } }, content, who)
}

// ---- going off ----

/** The armed trap on a thing, if there is one. */
export const guardOf = (world: Pick<StoryWorld, 'game'>, key: string): Zone | null => Object.values(world.game.zones).find((zone) => zone.trap?.is === 'armed' && zone.trap.guards === key) ?? null
/** Somebody of the party touches a thing. "stop": the trap on it is known, and nobody has told them to go on. "off": it has gone off. */
export function touchGuarded(draft: Draft, key: string, who: string, through: boolean): 'free' | 'stop' | 'off' {
  const { world, deps: { content } } = draft
  const zone = isOurs(world, who) ? guardOf(world, key) : null
  if (!zone) return 'free'
  if (trapShown(world.game, zone) && !through && draft.deps.settings?.careful !== false) {
    draft.events.push({ type: 'stopped', who, perils: perilOfTrap(world, content, zone.id, [who]) })
    return 'stop'
  }
  spring(draft, who, zone.id)
  return 'off'
}
function spring(draft: Draft, who: string, key: string): void {
  onSquares(draft, (w) => { springTrap(w, who, key) })
}
/** After a step: whoever was on the way stands still if something has gone off. `from`: how many events there were before it. */
export function haltIfSprung(draft: Draft, from: number): void {
  if (draft.events.slice(from).some((e) => e.type === 'rules' && e.event.type === 'trap' && e.event.change === 'sprung')) halt(draft)
}
/** A lever or the story: "sprung" sets it off, for whoever is there. */
export function putTrap(draft: Draft, key: string, to: ObjectState, by: string | null): void {
  const { world, deps: { content } } = draft
  const zone = world.game.zones[key]
  if (!zone?.trap || !isTrapState(to) || zone.trap.is === to) return
  if (to === 'sprung' && zone.trap.is === 'armed') return spring(draft, by ?? marching(world, content)[0] ?? '', key)
  const done = change(world.game, content, (w) => setTrap(w, key, to))
  world.game = done.state
  for (const event of done.events) draft.events.push({ type: 'rules', event })
}
/** What the rules say of traps, for the story: a trap is a thing whose state has changed. */
export const trapNews = (events: readonly RunEvent[]): RunEvent[] => events.flatMap((e): RunEvent[] => (e.type === 'rules' && e.event.type === 'trap' ? [e, newsOf(e.event)] : [e]))
const newsOf = ({ zone, change: state, who }: Extract<GameEvent, { type: 'trap' }>): RunEvent => ({ type: 'object', object: zone, state, by: who })

// ---- doors ----

/** The doors a known trap guards are shut for whoever minds: `perils` are those they mind. */
export function guardedDoors({ game }: Pick<StoryWorld, 'game'>, { scene, ground }: Pick<RunDeps, 'scene' | 'ground'>, perils: readonly Peril[]): CellEffect[] {
  return perils.flatMap(({ zone }) => {
    const door = scene.objects.find((o) => o.key === game.zones[zone]?.trap?.guards)
    if (door?.kind !== 'door') return []
    const { at, height } = middleOf(door)
    const [dx, dy] = [door.to[0] - door.from[0], door.to[1] - door.from[1]]
    const area = { at, size: [Math.hypot(dx, dy), 0.5] as [number, number], turn: (Math.atan2(dy, dx) * 180) / Math.PI }
    return [{ area, layer: ground.locate(at[0], at[1], height)?.layer ?? 0, shut: true, of: zone }]
  })
}

// ---- disarming ----

const REACH_FEET = 5
export interface Disarmer { who: string; /** In percent. */ chance: number; /** That it goes off instead. */ risk: number; dc: number; bonus: number }
/** Whoever of these has the best chance, usually of the whole party, or null if nobody can. */
export function bestDisarmer(world: StoryWorld, { content }: Pick<RunDeps, 'content'>, key: string, among = marching(world, content)): Disarmer | null {
  return look(world.game, content, (w) => among.flatMap((who): Disarmer[] => { const odds = disarmOdds(w, who, key); return odds ? [{ who, ...odds }] : [] }))
    .reduce<Disarmer | null>((best, it) => (best === null || it.bonus > best.bonus ? it : best), null)
}
/** Who of these has failed at it and may not try it now. */
export const triedTrap = (world: StoryWorld, { content }: Pick<RunDeps, 'content'>, key: string, among = marching(world, content)): string[] =>
  look(world.game, content, (w) => among.filter((who) => triedProblem(w, who, world.game.zones[key]?.trap?.tried) !== null))
/** Why nobody of the party can, in one sentence. */
export function whyNoDisarmer(world: StoryWorld, { content }: Pick<RunDeps, 'content'>, key: string): string {
  const [first] = look(world.game, content, (w) => marching(world, content).flatMap((who) => disarmProblem(w, who, key, { near: true }) ?? []))
  return first ?? 'nobody is there'
}
const beside = (squares: readonly string[], at: Location, map: Parameters<typeof space.distanceOf>[0], squareOf: (at: Location) => ReturnType<typeof space.fromKey> | null): boolean => {
  const square = squareOf(at)
  return square !== null && !squares.includes(space.keyOf(square)) && space.distanceOf(map, [square], squares.map(space.fromKey)) <= REACH_FEET
}
/** Where somebody stands to work on it, beside it and not on it. Null: they do not get there. */
export function trapSpot(world: StoryWorld, deps: RunDeps, who: string, key: string): Location | null {
  const { ground, scene, content } = deps
  const zone = world.game.zones[key]
  const from = world.places[who]
  if (!zone?.trap || !from) return null
  const thing = scene.objects.find((o) => o.key === zone.trap!.guards)
  const now = nowOf(world, deps, [who])
  const walker = walkerOf(world.game, content, who)
  if (thing) {
    const { at, height } = middleOf(thing)
    const middle = ground.locate(at[0], at[1], height) ?? { x: at[0], y: at[1], layer: 0 }
    return inReach(world, who, thing) ? from : placeNear(ground, middle, now, walker, { from, toward: from, within: 1.6 })
  }
  const { map, squareOf, spots } = squaresWith(ground, world.objects)
  const fits = (at: Location) => beside(zone.squares, at, map, squareOf)
  if (fits(from)) return from
  const near = zone.squares.flatMap((k) => spots.get(k) ?? []).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y))
  // On this side of it, or wherever one gets to without walking through it. Only if there is no such place, anywhere beside it.
  const far = (a: Location) => Math.hypot(a.x - from.x, a.y - from.y)
  let through: Location | null = null
  for (const spot of near.slice(0, 12)) for (const suits of [(at: Location) => fits(at) && far(at) < far(spot), fits]) {
    const found = placeNear(ground, spot, now, walker, { from, toward: from, within: 2, suits })
    if (!found) continue
    if (!findWay(ground, from, found, now, walker)?.through) return found
    through ??= found
  }
  return through
}
/** Somebody beside it tries to disarm it. Says why not, or null. */
export function disarm(draft: Draft, who: string, key: string): string | null {
  const { world, deps: { scene, content } } = draft
  const thing = scene.objects.find((o) => o.key === world.game.zones[key]?.trap?.guards)
  if (thing && !inReach(world, who, thing)) return 'too far away'
  const stride = strideOf(world, content, who)
  if (world.rounds && (world.rounds.gone[who] ?? 0) > 1e-6) return 'no time left in this round'
  let because: string | null = null
  const from = draft.events.length
  onSquares(draft, (w) => {
    because = disarmProblem(w, who, key)
    if (because === null) disarmTrap(w, who, key)
  })
  if (because === null) {
    // It takes a whole round, like in a fight.
    if (world.rounds) draft.world.rounds!.gone[who] = stride
    else worldsTurn(draft, BEATS_PER_ROUND)
  }
  haltIfSprung(draft, from)
  return because
}
