// From one scene to another. The party, the story, the bag and the time go along. The scene that is left is packed up as it is,
// takes no part in anything, and makes up for the time when somebody comes back.
import { BAG, change, look, rest, setTrap, type Content, type GameState } from '@fukuro/rules'
import { placeNear, type Location } from '@fukuro/world'
import { homeCamp } from './camp.ts'
import { leavePin } from './pins.ts'
import { isElsewhere, NOBODY, NOTHING, type LeftPlace } from './elsewhere.ts'
import { STASH } from './goods.ts'
import { locationIn, standIn, statesOf } from './ground.ts'
import { keepWatch, setOut } from './meet.ts'
import { purseOf } from './party.ts'
import { layGrounds } from './underfoot.ts'
import { layTraps } from './traps.ts'
import { Draft, facingTo, freePlace, marching, settlePlaces, type Journey, type RunDeps } from './run.ts'
import { groupOf, isApart } from './march.ts'
import { ownParty, place, stayAway, type ObjectState, type Scene } from './scene.ts'
import type { StoryWorld } from './story.ts'
import { arrivals } from './tale.ts'

/** So long is a night. After it, whoever is still on their feet has slept. */
const NIGHT = 8 * 600

type Known<T> = Record<string, T>
/** Splits a record in two: what goes along, and what stays. */
function split<T>(all: Known<T>, stays: (value: T, key: string) => boolean): [Known<T>, Known<T>] {
  const [along, left]: [Known<T>, Known<T>] = [{}, {}]
  for (const [key, value] of Object.entries(all)) (stays(value, key) ? left : along)[key] = value
  return [along, left]
}

/** Tells a world in which scene it is. What was counted before that keeps counting. */
export function namedWorld(world: StoryWorld, scene: string | null): StoryWorld {
  if (scene === null || world.scene === scene) return world
  const named = (entry: string) => entry.replace(/^(secret|lock):(?!.*\/)/, `$1:${scene}/`)
  return { ...world, scene, awarded: world.scene === null ? world.awarded.map(named) : world.awarded }
}

// ---- passages ----

type Spot = { at: [number, number]; height?: number | undefined }
/** The key they arrive at, or null if there is none. `from`: the scene they come from. */
export function arrivalIn(scene: Scene, arrive: string | null, from: string | null): Spot | null {
  if (arrive !== null) return [...scene.passages, ...scene.spots.map((s) => ({ ...s, at: middle(s.at) })), ...scene.camps].find((it) => it.key === arrive) ?? null
  return (from === null ? undefined : scene.passages.find((p) => p.to === from)) ?? null
}
const middle = (at: readonly [number, number]): [number, number] => [Math.floor(at[0]) + 0.5, Math.floor(at[1]) + 0.5]

// ---- leaving ----

/** Who goes along: whoever leads, and everybody who walks with them. */
export function travellers(world: StoryWorld, content: Content): string[] {
  const { party, creatures } = world.game
  const [leader] = marching(world, content)
  if (leader === undefined) return []
  if (isApart(world, leader)) return groupOf(world, content, leader)
  // Those who lie on the ground are carried.
  const lying = party.filter((m) => !isApart(world, m.creature) && m.as !== 'reserve' && world.places[m.creature] && !creatures[m.creature]?.dead).map((m) => m.creature)
  return [...new Set([...groupOf(world, content, leader), ...lying])]
}
/** The world between two scenes: the old one is packed up, and nobody stands anywhere. */
export function depart(left: StoryWorld, { content }: Pick<RunDeps, 'content'>): StoryWorld {
  // A waypoint leads nowhere from another scene.
  const world = leavePin(left)
  const { game } = world
  const going = travellers(world, content)
  // Everybody of the party and of the story keeps their sheet at hand, wherever they are: the story may ask for it, or send for them.
  const known = new Set([...game.party.map((m) => m.creature), ...Object.values(world.creatures)])
  const stays = (id: string): boolean => { const link = game.creatures[id]?.link?.to; return !known.has(id) && !(link !== undefined && link !== id && game.creatures[link] && !stays(link)) }
  const [creatures, folk] = split(game.creatures, (_, id) => stays(id))
  const purses = new Set(Object.keys(creatures).map(purseOf))
  const [containers, chests] = split(game.containers, (_, id) => id !== BAG && id !== STASH && !purses.has(id))
  const [items, things] = split(game.items, ({ where }) => (where.at === 'ground' ? true : where.at === 'in' ? chests[where.container] !== undefined : folk[where.creature] !== undefined))
  const [instances, marks] = split(game.instances, ({ bearer }) => (bearer.kind === 'zone' ? true : bearer.kind === 'item' ? things[bearer.id] !== undefined : folk[bearer.id] !== undefined))
  // Those who go have no place any more, and those at home get theirs from the next camp.
  const home = new Set(game.party.filter((m) => m.as === 'reserve').flatMap((m) => [m.creature, ...Object.values(game.creatures).filter((c) => c.link?.to === m.creature).map((c) => c.id)]))
  const places = Object.fromEntries(Object.entries(world.places).filter(([id]) => !going.includes(id) && !home.has(id)))
  const { objects, worn, piles, ids, patrols, watched, errands, spotted, explored, inside, passed, pins, here } = world
  const one: LeftPlace = { since: game.clock, run: { places, objects, worn, piles, ids, patrols, watched, errands, spotted, explored, inside, passed, pins, here }, packed: { creatures: folk, items: things, containers: chests, instances: marks, zones: game.zones, secrets: game.secrets } }
  return {
    ...world, ...NOBODY, left: world.scene === null ? world.left : { ...world.left, [world.scene]: one }, scene: null, journey: null,
    walks: {}, notices: {}, rolls: {}, eyes: {}, rounds: null, visit: null, resting: null, brawl: null, march: { ...world.march, leader: going[0] ?? null, trail: [] }, sneaking: world.sneaking.filter((id) => going.includes(id)),
    game: { ...game, creatures, items, containers, instances, zones: {}, secrets: {}, encounter: null, pending: null },
  }
}

// ---- arriving ----

/** Everything that was packed up is in the running game again, and has grown as old as the time that has passed. */
function unpacked(world: StoryWorld, one: LeftPlace, content: Content): GameState {
  const { game } = world
  const { packed, since } = one
  const all: GameState = {
    ...game, creatures: { ...game.creatures, ...packed.creatures }, items: { ...game.items, ...packed.items }, containers: { ...game.containers, ...packed.containers },
    instances: { ...game.instances, ...packed.instances }, zones: { ...packed.zones }, secrets: { ...packed.secrets },
  }
  const passed = since === null ? 0 : game.clock - since
  if (passed <= 0) return all
  const members = new Set(game.party.map((m) => m.creature))
  // Whoever lies there stays there: nobody has looked after them.
  const slept = passed < NIGHT ? [] : look(all, content, (w) => Object.keys(one.run.places).filter((id) => all.creatures[id] && !members.has(id) && !all.creatures[id]!.dead && w.isUp(id) && w.hp(id) > 0))
  const older = change({ ...all, clock: since! }, content, (w) => {
    if (slept.length > 0) rest(w, slept)
    const left = passed - (slept.length > 0 ? NIGHT : 0)
    w.state.clock = game.clock
    w.countDown(left, () => true)
    w.removeWhere((ends) => ends.on === 'clock' && ends.at <= w.state.clock, 'over')
  }).state
  // The party has lived through that time already. Only what was left behind counts.
  const [old] = split(all.instances, ({ id, bearer }) => packed.instances[id] !== undefined || (bearer.kind === 'creature' && slept.includes(bearer.id)))
  const [, aged] = split(older.instances, ({ id, bearer }) => old[id] === undefined && (bearer.kind !== 'creature' || packed.creatures[bearer.id] !== undefined || slept.includes(bearer.id)))
  const changed = Object.entries(older.creatures).filter(([id]) => packed.creatures[id] || slept.includes(id))
  const kept = Object.fromEntries(Object.entries(all.creatures).filter(([id]) => older.creatures[id] || !packed.creatures[id]))
  return { ...all, counter: older.counter, creatures: { ...kept, ...Object.fromEntries(changed) }, instances: { ...old, ...aged }, zones: older.zones }
}

/**
 * The party comes to a scene, for the first time or again. `world` comes from depart(). `fates` are those of the story.
 * Whoever the scene has got since the last visit is there now.
 */
export function arriveAt(world: StoryWorld, deps: RunDeps, journey: Journey, from: string | null, fates: Readonly<Record<string, { is: string }>> = {}): StoryWorld {
  const { scene, ground, content } = deps
  const { [journey.to]: old, ...left } = world.left
  const one: LeftPlace = old ?? { since: null, run: NOBODY, packed: NOTHING }
  const members = new Set(world.game.party.map((m) => m.creature))
  const taken = new Set([...Object.values(left).flatMap((l) => Object.keys(l.packed.creatures)), ...world.awarded.filter((a) => a.startsWith('foe:')).map((a) => a.slice(4))])
  // Whoever the story knows already is the same person here.
  const familiar = Object.fromEntries(scene.creatures.flatMap((c) => (c.character !== undefined && world.creatures[c.character] !== undefined ? [[c.key, world.creatures[c.character]!]] : [])))
  const { state, result } = change(unpacked(world, one, content), content, (w) => {
    const secrets = structuredClone(w.state.secrets)
    const { ids } = place(w, scene, content, { ...familiar, ...one.run.ids }, { without: new Set([...ownParty(scene), ...stayAway(scene, deps.settings)]), taken: (id) => taken.has(id) })
    // What they have looked for once they know about.
    for (const [key, secret] of Object.entries(secrets)) if (w.state.secrets[key]) w.state.secrets[key] = { ...w.state.secrets[key], found: secret.found, tried: secret.tried, ...(secret.rolled ? { rolled: secret.rolled } : {}) }
    return ids
  })
  const fresh = scene.creatures.filter((c) => result[c.key] !== undefined && one.run.ids[c.key] === undefined)
  const cast = Object.fromEntries(scene.creatures.flatMap((c) => (c.character !== undefined && result[c.key] !== undefined ? [[c.character, result[c.key]!]] : [])))
  /** People are where they were seen last. */
  const absent = (character: string, id: string) => members.has(id) || state.creatures[id]?.dead === true || fates[character]?.is === 'departed' || Object.values(left).some((l) => l.run.here.includes(character))
  const come = fresh.filter((c) => !c.away && !(c.character !== undefined && absent(c.character, result[c.key]!)))
  // Whoever the story has sent here has a place, also if they only come later.
  const sent = scene.creatures.filter((c) => c.character !== undefined && one.run.here.includes(c.character) && result[c.key] !== undefined)
  let next: StoryWorld = {
    ...world, ...NOBODY, ...one.run, scene: journey.to, left, journey: null, game: state, ids: result, creatures: { ...world.creatures, ...cast },
    here: [...one.run.here, ...come.flatMap((c) => (c.character === undefined || one.run.here.includes(c.character) ? [] : [c.character]))], objects: { ...(statesOf(scene) as Record<string, ObjectState>), ...one.run.objects },
  }
  next = arrivals(settlePlaces(next, deps), deps, result, [...come, ...sent].map((c) => c.key))
  const withWishes = (it: StoryWorld): StoryWorld => {
    const told = Object.entries(one.run.objects).filter(([key, state]) => it.game.zones[key]?.trap && it.game.zones[key]!.trap!.is !== state)
    return told.length === 0 ? it : { ...it, game: change(it.game, content, (w) => { for (const [key, state] of told) setTrap(w, key, state as 'armed') }).state }
  }
  if (one.since === null) { setOut(next, deps); next = withWishes(layGrounds(next, deps)) }
  else {
    // What the scene has got since, and what the story has done meanwhile.
    next = withWishes({ ...next, game: layTraps(next.game, next.objects, deps) })
    // Guards are where their round takes them by now, and calm again.
    const draft = new Draft(next, deps)
    keepWatch(draft)
    next = { ...draft.world, walks: {} }
  }
  return comeIn(next, deps, arrivalIn(scene, journey.arrive, from))
}
/** What nobody has found yet is as hard to find, and from as far away, as the scene says today. */
function asWritten(game: GameState, scene: Scene): GameState {
  const news = scene.secrets.flatMap(({ key, name, text, dc, range, skill }) => {
    const old = game.secrets[key]
    const now = { name, text, dc, range, skill }
    return !old || old.found !== null || Object.entries(now).every(([k, v]) => old[k as keyof typeof now] === v) ? [] : [[key, { ...old, ...now }] as const]
  })
  return news.length === 0 ? game : { ...game, secrets: { ...game.secrets, ...Object.fromEntries(news) } }
}
/** After loading: whoever and whatever the scene has got since the game was saved is there too. */
export function caughtUp(world: StoryWorld, deps: RunDeps, fates: Readonly<Record<string, { is: string }>> = {}): StoryWorld {
  const { scene, content } = deps
  const members = new Set(world.game.party.map((m) => m.creature))
  const taken = new Set([...Object.values(world.left).flatMap((l) => Object.keys(l.packed.creatures)), ...world.awarded.filter((a) => a.startsWith('foe:')).map((a) => a.slice(4))])
  // Nobody pops up beside the party because the difficulty has changed: reinforcements come with the next visit.
  const out = new Set([...ownParty(scene), ...stayAway(scene)].filter((key) => !world.ids[key]))
  const missing = scene.creatures.filter((c) => !world.ids[c.key] && !out.has(c.key))
  const secrets = scene.secrets.filter((s) => !world.game.secrets[s.key])
  const objects = Object.keys(statesOf(scene)).filter((key) => world.objects[key] === undefined)
  if (missing.length + secrets.length + objects.length === 0) { const game = layTraps(asWritten(world.game, scene), world.objects, deps); return game === world.game ? world : { ...world, game } }
  const familiar = Object.fromEntries(missing.flatMap((c) => (c.character !== undefined && world.creatures[c.character] !== undefined ? [[c.key, world.creatures[c.character]!]] : [])))
  const { state, result: ids } = change(world.game, content, (w) => {
    const known = structuredClone(w.state.secrets)
    const { ids } = place(w, scene, content, { ...familiar, ...world.ids }, { without: out, taken: (id) => taken.has(id) })
    w.state.secrets = asWritten({ ...w.state, secrets: { ...w.state.secrets, ...known } }, scene).secrets
    return ids
  })
  const cast = missing.filter((c) => c.character !== undefined && ids[c.key] !== undefined)
  const come = missing.filter((c) => !c.away && ids[c.key] !== undefined && !(c.character !== undefined && (familiar[c.key] !== undefined || members.has(ids[c.key]!) || fates[c.character])))
  const next: StoryWorld = {
    ...world, game: state, ids, creatures: { ...world.creatures, ...Object.fromEntries(cast.map((c) => [c.character!, ids[c.key]!])) },
    here: [...world.here, ...come.flatMap((c) => c.character ?? [])], objects: { ...(statesOf(scene) as Record<string, ObjectState>), ...world.objects },
  }
  const all = arrivals(settlePlaces(next, deps), deps, ids, come.map((c) => c.key))
  return { ...all, game: layTraps(all.game, all.objects, deps) }
}
/** Puts the party down: at the place they arrive at, or where the scene begins. */
function comeIn(world: StoryWorld, deps: RunDeps, at: Spot | null): StoryWorld {
  const { scene, ground, content } = deps
  const begin = scene.creatures.find((c) => ownParty(scene).has(c.key)) ?? homeCamp(scene)
  const spot: Location = at ? locationIn(ground, at) : begin ? ('key' in begin && 'radius' in begin ? locationIn(ground, begin) : standIn(ground, begin)) : { x: scene.size[0] / 2, y: scene.size[1] / 2, layer: 0 }
  const facing = facingTo(spot, { x: scene.size[0] / 2, y: scene.size[1] / 2 })
  const next = { ...world, places: { ...world.places } }
  const { party, creatures } = next.game
  const ours = party.filter((m) => m.as !== 'reserve' && !next.places[m.creature] && !isElsewhere(next, m.creature) && creatures[m.creature] && !creatures[m.creature]!.dead).map((m) => m.creature)
  const first = next.march.leader !== null && ours.includes(next.march.leader) ? [next.march.leader, ...ours.filter((id) => id !== next.march.leader)] : ours
  const pets = Object.values(creatures).filter((c) => c.link && !c.dead && ours.includes(c.link.to) && !ours.includes(c.id) && !next.places[c.id]).map((c) => c.id)
  for (const id of [...first, ...pets]) next.places[id] = freePlace(next, deps, id, spot, facing)
  return next
}
/** Is there room to stand where they arrive? */
export const roomAt = ({ ground }: Pick<RunDeps, 'ground'>, at: Spot): boolean => placeNear(ground, locationIn(ground, at), { objects: {} }, undefined, { within: 2 }) !== null

/** From where the party is to somewhere else, all at once. */
export function travel(world: StoryWorld, from: RunDeps, to: RunDeps, journey: Journey, fates: Readonly<Record<string, { is: string }>> = {}): StoryWorld {
  return arriveAt(depart(world, from), to, journey, world.scene, fates)
}
