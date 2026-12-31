// What a night is like where the party lies down: how likely somebody comes, what there is to eat, and what the place gives them for the day.
import { change, type Content, type World } from '@fukuro/rules'
import { coverOf, findWay, WALKER, type Location } from '@fukuro/world'
import { campOf } from './camp.ts'
import { comeTonight, somebodyCould, type Tonight } from './comers.ts'
import { keyHere } from './experience.ts'
import { whoIs } from './fixtures.ts'
import { standIn } from './ground.ts'
import { plain } from './music.ts'
import { activeParty } from './party.ts'
import { facingTo, freePlace, marching, type RunDeps } from './run.ts'
import type { NightRules } from './night-rules.ts'
import type { SceneCamp } from './scene.ts'
import { isOurs } from './sides.ts'
import { NIGHT, type StoryWorld } from './story.ts'
import { placeKind, territoriesAt } from './territories.ts'

const HOUR = 600
/** So far away they are when somebody of the party wakes up, in feet along the way. */
const FIRST_SIGHT = 35
/** So many directions somebody can come from. */
const WAYS = 8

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
type Rules = Omit<NightRules, 'camps'>
export type NightLevelName = 'engine' | 'game' | 'scene' | 'part' | 'territory' | 'camp'
export interface NightLevel { from: NightLevelName; says: Rules }
/** Unless somebody says otherwise nobody ever comes, and least of all to a camp. */
const ENGINE: NightRules = { risk: 0, camps: { risk: 0 } }

/** Everybody who has a say about a night at this place, from the weakest to the strongest. At a camp it is first what is said for everywhere, then what is said for camps, then the camp itself. */
export function nightLevels({ scene, settings }: Pick<RunDeps, 'scene' | 'settings'>, at: readonly [number, number] | null, camp: SceneCamp | null): NightLevel[] {
  const covers = ({ shapes }: { shapes: Parameters<typeof plain>[0][] }) => at !== null && shapes.some((shape) => coverOf(plain(shape)).at(at[0], at[1]) !== null)
  const all: { from: NightLevelName; says: NightRules }[] = [
    { from: 'engine', says: ENGINE }, { from: 'game', says: settings?.nights ?? {} },
    ...scene.nights.filter((n) => n.shapes.length === 0).map((says) => ({ from: 'scene' as const, says })),
    ...scene.nights.filter(covers).map((says) => ({ from: 'part' as const, says })),
    // Of territories on top of each other the smallest one has the last word.
    ...(at === null ? [] : territoriesAt(scene, { x: at[0], y: at[1] }).flatMap(({ nights }) => (nights ? [{ from: 'territory' as const, says: nights }] : [])).reverse()),
  ]
  return camp ? [...all, ...all.map(({ from, says }) => ({ from, says: says.camps ?? {} })), { from: 'camp', says: camp }] : all
}
const FIELDS = ['risk', 'raiders', 'supplies', 'boon', 'experience'] as const
/** The last one who says something about it counts, for each field by itself. `from` tells who that was; what nobody but the engine says is not in it. */
export function nightRules(levels: readonly NightLevel[]): { rules: Rules; from: Partial<Record<(typeof FIELDS)[number], NightLevelName>> } {
  const rules: Record<string, unknown> = {}
  const from: Partial<Record<string, NightLevelName>> = {}
  for (const level of levels) for (const field of FIELDS) if (level.says[field] !== undefined) {
    rules[field] = level.says[field]
    if (level.from !== 'engine') from[field] = level.from
  }
  return { rules, from }
}
function rulesHere(world: StoryWorld, deps: RunDeps): { camp: SceneCamp | null; rules: Rules } {
  const camp = campOf(world, deps)
  const at = world.places[marching(world, deps.content)[0] ?? '']
  return { camp, rules: nightRules(nightLevels(deps, at ? [at.x, at.y] : null, camp)).rules }
}
/** Where so many nights with supplies are counted: at a camp, or for the open country of a scene. */
const nameOfPlace = (world: Pick<StoryWorld, 'scene'>, camp: string | null): string => `${world.scene ?? ''}/${camp ?? ''}`

/** The creatures and groups the scene names for tonight, as many of them as are left. */
function gangs(world: StoryWorld, { scene }: RunDeps, raiders: readonly string[]): string[][] {
  const waiting = new Set(scene.creatures.filter((c) => c.away).map((c) => world.ids[c.key]))
  return raiders
    .map((name) => whoIs(scene, world.ids, name).filter((id) => world.game.creatures[id] && !world.game.creatures[id]!.dead && !isOurs(world, id) && (world.places[id] || waiting.has(id))))
    .filter((gang) => gang.length > 0)
}
/** Everything that decides who comes tonight. Null: the party is nowhere. */
function tonightOf(world: StoryWorld, deps: RunDeps): Tonight | null {
  const { camp, rules: { raiders = [] } } = rulesHere(world, deps)
  const at = world.places[marching(world, deps.content)[0] ?? '']
  return at ? { place: placeKind(deps.scene, at), camp: camp?.key ?? null, gangs: gangs(world, deps, raiders) } : null
}
export function nightHere(world: StoryWorld, deps: RunDeps): NightHere {
  const { camp, rules: { risk = 0, supplies = false, boon = 'none' } } = rulesHere(world, deps)
  const left = typeof supplies === 'number' ? supplies - (world.supplied[nameOfPlace(world, camp?.key ?? null)] ?? 0) : 0
  const tonight = risk > 0 ? tonightOf(world, deps) : null
  return { camp: camp?.key ?? null, risk: tonight && somebodyCould(deps, tonight) ? risk : 0, supplies: supplies === true ? 'always' : left > 0 ? left : null, boon: boon === 'none' ? null : boon }
}
/** Whether this game has nights in which somebody can come, so that the player wants to know about it. */
export const hasRaids = ({ scene, settings }: RunDeps): boolean => [settings?.nights ?? {}, ...scene.nights, ...scene.territories.map((it) => it.nights ?? {})].some((it) => (it.risk ?? 0) > 0 || (it.camps?.risk ?? 0) > 0) || scene.camps.some((c) => (c.risk ?? 0) > 0)

export interface Raid { /** So long the party has slept. */ hours: number; by: string[] }
/** Throws the dice for tonight. If somebody comes, they stand where the party can see them, and nobody has slept yet. `problems`: what whoever builds the game wants to know. */
export function raidTonight(world: StoryWorld, deps: RunDeps): { world: StoryWorld; raid: Raid | null; problems: string[] } {
  const problems: string[] = []
  const tonight = tonightOf(world, deps)
  const { risk } = nightHere(world, deps)
  if (risk <= 0 || !tonight) return { world, raid: null, problems }
  const { place } = tonight
  if (place.from === 'beside') problems.push(`Nobody has said how dangerous it is ${place.territory === null ? 'here' : `in the territory "${place.territory}"`}. The lowest danger beside it counts: ${place.danger}.`)
  // Whoever has been in this story once, here or elsewhere, keeps the name.
  const taken = new Set([...Object.values(world.left).flatMap((l) => Object.keys(l.packed.creatures)), ...world.awarded.filter((a) => a.startsWith('foe:')).map((a) => a.slice(4))])
  let raid: Raid | null = null
  let from = 0
  const { state } = change(world.game, deps.content, (w) => {
    if (w.die(100) > Math.round(risk * 100)) return
    const by = comeTonight(w, deps, tonight, (id) => taken.has(id), (text) => problems.push(text))
    if (by.length === 0) return
    if (by.some((id) => !world.game.creatures[id])) from = w.die(WAYS)
    raid = { hours: w.die(NIGHT - 1), by }
  })
  const next = { ...world, game: state }
  if (raid === null) return { world: next, raid, problems }
  const { by } = raid as Raid
  const { experience = 'once-a-level' } = rulesHere(world, deps).rules
  const marked = experience === 'always' ? next : { ...next, raiders: { ...next.raiders, ...Object.fromEntries(by.map((id) => [id, { place: keyHere(world, place.territory ?? ''), experience }])) } }
  return { world: comeClose(marked, deps, by, from), raid, problems }
}
/** They come the way they would walk, and are seen on the last piece of it. */
function comeClose(before: StoryWorld, deps: RunDeps, ids: readonly string[], way: number): StoryWorld {
  const { scene, ground, content } = deps
  const world: StoryWorld = { ...before, places: { ...before.places }, walks: { ...before.walks }, errands: { ...before.errands }, here: [...before.here] }
  const leader = world.places[marching(world, content)[0]!]!
  const outside = outOf(world, deps, leader, way)
  for (const id of ids) {
    const entry = scene.creatures.find((c) => world.ids[c.key] === id)
    const from = world.places[id] ?? (entry ? standIn(ground, entry) : outside)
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
/** Where those begin who were nowhere before: together, somewhere out there from where one can walk to the party. */
function outOf({ objects }: StoryWorld, { ground }: RunDeps, leader: Location, way: number): Location {
  for (const far of [14, 10, 7]) for (let i = 0; i < WAYS; i++) {
    const turn = ((way + i) * 2 * Math.PI) / WAYS
    const at = { x: leader.x + Math.sin(turn) * far, y: leader.y + Math.cos(turn) * far, layer: leader.layer }
    if (ground.surfaceAt(at) >= 0 && findWay(ground, at, leader, { objects }, { ...WALKER, opens: true })) return at
  }
  return leader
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
  const name = nameOfPlace(world, camp)
  const next = typeof supplies === 'number' ? { ...world, supplied: { ...world.supplied, [name]: (world.supplied[name] ?? 0) + 1 } } : world
  if (!boon) return next
  const give = (w: World) => {
    for (const id of activeParty(w.state)) if (!w.creature(id).dead) w.applyFeature(id, boon.feature, { source: id, ends: [{ on: 'clock', at: w.state.clock + Math.round(boon.hours * HOUR) }] })
  }
  return { ...next, game: change(next.game, content, give).state }
}
