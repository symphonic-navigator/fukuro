// A story told in a scene: who is who, who fights when it comes to that, and where everybody stands afterwards.
import { change, execute, type Content, type GameEvent, type GameState, type Point } from '@fukuro/rules'
import { cutSquares, findWay, WALKER } from '@fukuro/world'
import { layerSecrets, locationIn, statesOf } from './ground.ts'
import { freePlace, newRun, placeOfSquare, sideOf, type RunDeps } from './run.ts'
import type { ObjectState } from './scene.ts'
import type { StoryWorld } from './story.ts'

/** The world of a story as a scene describes it, with everybody in it. `prepared` comes from prepare(). */
export function sceneWorld({ scene, ground, content }: RunDeps, prepared: { state: GameState; ids: Record<string, string> }): StoryWorld {
  const { ids, state } = prepared
  const cast = scene.creatures.filter((c) => c.character !== undefined && ids[c.key])
  const members = new Set(state.party.map((m) => m.creature))
  const world: StoryWorld = {
    ...newRun(), game: state, stash: {}, creatures: Object.fromEntries(cast.map((c) => [c.character!, ids[c.key]!])),
    here: cast.filter((c) => !c.away && !members.has(ids[c.key]!)).map((c) => c.character!), objects: statesOf(scene) as Record<string, ObjectState>,
  }
  return arrivals({ ...world, places: {} }, { scene, ground, content }, ids, scene.creatures.filter((c) => !c.away).map((c) => c.key))
}
/** Whoever has come without having a place yet gets the one of the scene, or one beside the party. Those who left lose theirs. */
export function arrivals(world: StoryWorld, { scene, ground, content }: RunDeps, ids: Readonly<Record<string, string>>, keys?: readonly string[]): StoryWorld {
  const next = { ...world, places: { ...world.places } }
  const entries = keys ? scene.creatures.filter((c) => keys.includes(c.key) && ids[c.key]) : []
  for (const id of keys ? entries.map((c) => ids[c.key]!) : visible(world)) {
    if (next.places[id]) continue
    const entry = scene.creatures.find((c) => ids[c.key] === id)
    const beside = next.places[world.march.leader ?? ''] ?? next.places[world.game.party[0]?.creature ?? '']
    const [dx, dy] = entry ? [scene.size[0] / 2 - entry.at[0], scene.size[1] / 2 - entry.at[1]] : [0, 1]
    next.places[id] = freePlace(next, { ground, content }, id, entry ? locationIn(ground, entry) : (beside ?? { x: 0.5, y: 0.5, layer: 0 }), Math.round((Math.atan2(dx, dy) * 180) / Math.PI))
  }
  if (keys) return next
  const staying = new Set(Object.values(world.creatures).filter((id) => !visible(world).includes(id)))
  for (const id of staying) if (!world.game.creatures[id]?.dead) { delete next.places[id] }
  return next
}
/** The creatures that can be seen: the party, whoever is on the spot, those who have fallen here, and whoever belongs to one of them. Creatures without a part in the story are there as long as they have a place. */
export function visible(world: StoryWorld, fates: Readonly<Record<string, { is: string }>> = {}): string[] {
  const { creatures, party } = world.game
  const ours = party.filter((m) => m.as !== 'reserve').map((m) => m.creature)
  const [cast, members] = [new Set(Object.values(world.creatures)), new Set(party.map((m) => m.creature))]
  const others = Object.entries(world.creatures).filter(([character, id]) => world.here.includes(character) || (fates[character]?.is === 'dead' && !ours.includes(id))).map(([, id]) => id)
  const extras = Object.keys(world.places).filter((id) => creatures[id] && !creatures[id].link && !cast.has(id) && !members.has(id))
  return withTheirs(world.game, [...ours, ...others, ...extras])
}
/** With pets, and with those who do what somebody else does. */
function withTheirs(game: GameState, ids: string[]): string[] {
  const all = [...new Set(ids)].filter((id) => game.creatures[id])
  return [...all, ...Object.values(game.creatures).filter((c) => c.link && all.includes(c.link.to) && !all.includes(c.id)).map((c) => c.id)]
}

/** Begins a fight where everybody stands. `against`: characters of the story or creatures. Whoever takes no side watches, and stands in the way. */
export function beginFight(world: StoryWorld, against: readonly string[], { scene, ground, content }: RunDeps, unaware: readonly string[] = []): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  const { places } = world
  const foes = withTheirs(world.game, against.flatMap((who) => world.creatures[who] ?? (world.game.creatures[who] ? who : [])))
  const { map, squareOf } = cutSquares(ground, { objects: world.objects })
  const { state } = change(world.game, content, (w) => {
    w.state.encounter = null
    for (const id of foes) Object.assign(w.creature(id), { side: 'monsters', controller: 'ai' })
    layerSecrets(w, scene, ground, squareOf)
    w.touch()
  })
  const alive = visible(world).filter((id) => !state.creatures[id]!.dead && places[id])
  const squareFor = (id: string): Point | null => {
    const [at, side] = [places[id]!, sideOf(state, content, id)]
    const square = squareOf(at)
    if (!square || side <= 1) return square
    // Large creatures are named after their first square.
    const corner = { x: Math.max(0, Math.round(at.x - side / 2)), y: Math.max(0, Math.round(at.y - side / 2)) }
    return { ...corner, layer: squareOf({ x: corner.x + 0.5, y: corner.y + 0.5, layer: at.layer })?.layer ?? square.layer }
  }
  const fighting = alive.filter((id) => state.creatures[id]!.side === 'heroes' || foes.includes(id))
  const positions = Object.fromEntries(fighting.flatMap((id) => { const at = squareFor(id); return at ? [[id, at] as const] : [] }))
  const standing = alive.filter((id) => !positions[id]).flatMap((id) => { const at = squareFor(id); return at ? [at.layer === 0 ? `${at.x},${at.y}` : `${at.x},${at.y},${at.layer}`] : [] })
  const result = execute(state, { type: 'start-combat', map: { ...map, obstacles: [...new Set([...map.obstacles, ...standing])] }, positions, unaware: unaware.filter((id) => positions[id]) }, content)
  if (result.status !== 'done') return { ok: false, reason: result.status === 'rejected' ? result.reason : 'the rules ask something first' }
  return { ok: true, state: result.state, events: result.events }
}
/** After a fight: the world with everybody where it left them. The heroes who are left pick up what lies around, and help up those who only fell. */
export function endFight(before: StoryWorld, fought: GameState, { ground, content }: RunDeps): StoryWorld {
  const places = { ...before.places }
  const { map, positions } = fought.encounter ?? { map: null, positions: {} }
  if (map) for (const [id, at] of Object.entries(positions)) places[id] = placeOfSquare(ground, map, at, sideOf(fought, content, id), places[id]?.facing)
  const { state } = change(fought, content, (w) => {
    const finder = w.state.party.map((m) => m.creature).find((id) => w.isUp(id))
    if (finder) for (const item of Object.values(w.state.items)) if (item.where.at === 'ground') item.where = { at: 'carried', creature: finder }
    if (w.state.encounter?.winner === 'heroes') for (const { creature } of w.state.party) if (!w.creature(creature).dead && w.hp(creature) < 1) w.heal(creature, 1 - w.hp(creature), creature)
    w.state.pending = null
    w.state.zones = {}
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'zone') delete w.state.instances[instance.id]
    w.touch()
  })
  return { ...before, game: state, places, walks: {}, march: { ...before.march, trail: [] } }
}
/** Creatures without a part in the story who are against the party, and still up. */
export function foesHere(world: StoryWorld, { ground }: RunDeps): string[] {
  const leader = world.places[world.march.leader ?? ''] ?? world.places[world.game.party[0]?.creature ?? '']
  // Whoever is shut in somewhere hears nothing of it, and nobody could get to them.
  const near = (id: string) => leader !== undefined && world.places[id] !== undefined && findWay(ground, world.places[id], leader, { objects: world.objects }, { ...WALKER, opens: false }) !== null
  const cast = new Set(Object.values(world.creatures))
  return visible(world).filter((id) => !cast.has(id) && world.game.creatures[id]!.side === 'monsters' && !world.game.creatures[id]!.dead && near(id))
}
/** Characters who are against the party, awake and on the spot. */
export function attackers(world: StoryWorld, hostile: readonly string[], fates: Readonly<Record<string, unknown>>): string[] {
  return hostile.filter((c) => world.here.includes(c) && !fates[c] && world.creatures[c] !== undefined && !world.game.creatures[world.creatures[c]!]!.dead)
}
