// What a night is like where the party lies down: how likely somebody comes, what there is to eat, and what the place gives them for the day.
import { change, type Content, type World } from '@fukuro/rules'
import { coverOf, findWay, WALKER, type Location } from '@fukuro/world'
import { campOf } from './camp.ts'
import { whoIs } from './fixtures.ts'
import { standIn } from './ground.ts'
import { settingsOf } from './meet.ts'
import { plain } from './music.ts'
import { activeParty } from './party.ts'
import { facingTo, freePlace, marching, type RunDeps } from './run.ts'
import type { SceneCamp } from './scene.ts'
import { isOurs } from './sides.ts'
import { NIGHT, type StoryWorld } from './story.ts'

const HOUR = 600
/** So far away they are when somebody of the party wakes up, in feet along the way. */
const FIRST_SIGHT = 35

export interface NightHere {
  /** The key of the camp the party is at. */
  camp: string | null
  /** How likely somebody comes, 0 to 1. 0 as well if there is nobody who could. */
  risk: number
  /** There is something to eat here: for good, or for so many more nights. Null: the party eats its own. */
  supplies: 'always' | number | null
  /** What a whole night here gives everybody. */
  boon: { feature: string; hours: number } | null
}
const nameOfCamp = (world: Pick<StoryWorld, 'scene'>, key: string): string => `${world.scene ?? ''}/${key}`

/** What a camp still has to eat. */
export function suppliesOf(world: Pick<StoryWorld, 'scene' | 'supplied'>, camp: Pick<SceneCamp, 'key' | 'supplies'> | null): NightHere['supplies'] {
  if (!camp || camp.supplies === false) return null
  if (camp.supplies === true) return 'always'
  const left = camp.supplies - (world.supplied[nameOfCamp(world, camp.key)] ?? 0)
  return left > 0 ? left : null
}
/** The entry of the scene that counts where the leader stands. */
function entryHere(world: StoryWorld, deps: RunDeps) {
  const at = world.places[marching(world, deps.content)[0] ?? '']
  return at && deps.scene.nights.find(({ shapes }) => shapes.length === 0 || shapes.some((shape) => coverOf(plain(shape)).at(at.x, at.y) !== null))
}
/** Everybody who could come tonight, in groups. */
function gangs(world: StoryWorld, deps: RunDeps): string[][] {
  const { scene } = deps
  const waiting = new Set(scene.creatures.filter((c) => c.away).map((c) => world.ids[c.key]))
  return (entryHere(world, deps)?.raiders ?? [])
    .map((name) => whoIs(scene, world.ids, name).filter((id) => world.game.creatures[id] && !world.game.creatures[id]!.dead && !isOurs(world, id) && (world.places[id] || waiting.has(id))))
    .filter((gang) => gang.length > 0)
}
export function nightHere(world: StoryWorld, deps: RunDeps): NightHere {
  const camp = campOf(world, deps)
  const risk = camp ? camp.risk : entryHere(world, deps)?.risk ?? settingsOf(deps).risk
  return { camp: camp?.key ?? null, risk: risk > 0 && gangs(world, deps).length > 0 ? risk : 0, supplies: suppliesOf(world, camp), boon: camp?.boon ?? null }
}
/** Whether this game has nights in which somebody can come, so that the player wants to know about it. */
export const hasRaids = (deps: RunDeps): boolean => settingsOf(deps).risk > 0 || deps.scene.nights.some((n) => (n.risk ?? 0) > 0) || deps.scene.camps.some((c) => c.risk > 0)

export interface Raid { /** So long the party has slept. */ hours: number; by: string[] }
/** Throws the dice for tonight. If somebody comes, they stand where the party can see them, and nobody has slept yet. */
export function raidTonight(world: StoryWorld, deps: RunDeps): { world: StoryWorld; raid: Raid | null } {
  const { risk } = nightHere(world, deps)
  if (risk <= 0) return { world, raid: null }
  const all = gangs(world, deps)
  let raid: Raid | null = null
  const { state } = change(world.game, deps.content, (w) => {
    if (w.die(100) > Math.round(risk * 100)) return
    const by = all[w.die(all.length) - 1]!
    raid = { hours: w.die(NIGHT - 1), by }
  })
  const next = { ...world, game: state }
  return { world: raid === null ? next : comeClose(next, deps, (raid as Raid).by), raid }
}
/** They come the way they would walk, and are seen on the last piece of it. */
function comeClose(before: StoryWorld, deps: RunDeps, ids: readonly string[]): StoryWorld {
  const { scene, ground, content } = deps
  const world: StoryWorld = { ...before, places: { ...before.places }, walks: { ...before.walks }, errands: { ...before.errands }, here: [...before.here] }
  const leader = world.places[marching(world, content)[0]!]!
  for (const id of ids) {
    const entry = scene.creatures.find((c) => world.ids[c.key] === id)
    const from = world.places[id] ?? (entry ? standIn(ground, entry) : leader)
    delete world.places[id]
    delete world.walks[id]
    delete world.errands[id]
    const at = lastPiece(findWay(ground, from, leader, { objects: world.objects }, { ...WALKER, opens: true })?.points ?? [], leader) ?? beside(deps, leader)
    world.places[id] = freePlace(world, deps, id, at, facingTo(at, leader))
    const character = Object.keys(world.creatures).find((c) => world.creatures[c] === id)
    if (character !== undefined && !world.here.includes(character)) world.here.push(character)
  }
  return world
}
/** The point of the way from which it is still so far. Whoever is closer from the beginning stays there. */
function lastPiece(points: readonly Location[], end: Location): Location | null {
  if (points.length === 0) return null
  let [left, next]: [number, Location] = [FIRST_SIGHT / 5, end]
  for (const point of [...points].reverse()) {
    const far = Math.hypot(point.x - next.x, point.y - next.y)
    if (far > left && point.layer === next.layer) return { x: next.x + ((point.x - next.x) * left) / far, y: next.y + ((point.y - next.y) * left) / far, layer: next.layer }
    left -= far
    next = point
  }
  return points[0]!
}
/** Nobody can say how they have come: then they stand on open ground around the party, as far away as there is any. */
function beside({ ground }: RunDeps, { x, y, layer }: Location): Location {
  for (const far of [6, 4, 2]) for (let i = 0; i < 8; i++) {
    const at = { x: x + Math.sin((i * Math.PI) / 4) * far, y: y + Math.cos((i * Math.PI) / 4) * far, layer }
    if (ground.surfaceAt(at) >= 0) return at
  }
  return { x, y, layer }
}

/** What the place gives them after a whole night, and what they have eaten of its supplies. */
export function afterNightHere(world: StoryWorld, content: Content, { camp, supplies, boon }: NightHere): StoryWorld {
  const name = camp === null ? null : nameOfCamp(world, camp)
  const next = name !== null && typeof supplies === 'number' ? { ...world, supplied: { ...world.supplied, [name]: (world.supplied[name] ?? 0) + 1 } } : world
  if (!boon) return next
  const give = (w: World) => {
    for (const id of activeParty(w.state)) if (!w.creature(id).dead) w.applyFeature(id, boon.feature, { source: id, ends: [{ on: 'clock', at: w.state.clock + Math.round(boon.hours * HOUR) }] })
  }
  return { ...next, game: change(next.game, content, give).state }
}
