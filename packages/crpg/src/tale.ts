// A story told in a scene: who is who, who fights when it comes to that, and where everybody stands afterwards.
import { change, execute, type BattleMap, type Content, type GameEvent, type GameState, type Point } from '@fukuro/rules'
import type { Scene } from './scene.ts'
import type { StoryWorld } from './story.ts'
import { freeNear, squareKey, type Square } from './walk.ts'

/** Creature → the corner square it stands on. */
export type Places = Record<string, Square>

/** The world of a story as a scene describes it, with everybody in it. `prepared` comes from prepare(). */
export function sceneWorld(scene: Scene, prepared: { state: GameState; ids: Record<string, string> }): StoryWorld {
  const cast = scene.creatures.filter((c) => c.character !== undefined && prepared.ids[c.key])
  const members = new Set(prepared.state.party.map((m) => m.creature))
  return {
    game: prepared.state, stash: {}, creatures: Object.fromEntries(cast.map((c) => [c.character!, prepared.ids[c.key]!])),
    here: cast.filter((c) => !c.away && !members.has(prepared.ids[c.key]!)).map((c) => c.character!),
  }
}
/** Where the scene puts everybody, each on a square of their own. */
export function scenePlaces(scene: Scene, ids: Record<string, string>, map: BattleMap): Places {
  const places: Places = {}
  for (const { key, at } of scene.creatures) if (ids[key]) places[ids[key]!] = freeNear(map, { x: Math.floor(at[0]), y: Math.floor(at[1]) }, Object.values(places))
  return places
}
/** The creatures that can be seen: the party, whoever is on the spot, those who have fallen here, and whoever belongs to one of them. */
export function visible(world: StoryWorld, fates: Readonly<Record<string, { is: string }>> = {}): string[] {
  const { creatures, party } = world.game
  const ours = party.filter((m) => m.as !== 'reserve').map((m) => m.creature)
  const others = Object.entries(world.creatures).filter(([character, id]) => world.here.includes(character) || (fates[character]?.is === 'dead' && !ours.includes(id))).map(([, id]) => id)
  return withTheirs(world.game, [...ours, ...others])
}
/** With pets, and with those who do what somebody else does. */
function withTheirs(game: GameState, ids: string[]): string[] {
  const all = [...new Set(ids)].filter((id) => game.creatures[id])
  return [...all, ...Object.values(game.creatures).filter((c) => c.link && all.includes(c.link.to) && !all.includes(c.id)).map((c) => c.id)]
}

/** Begins a fight where everybody stands. Whoever takes no side watches, and stands in the way. */
export function beginFight(world: StoryWorld, against: readonly string[], places: Places, map: BattleMap, content: Content): { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: string } {
  const foes = withTheirs(world.game, against.flatMap((character) => world.creatures[character] ?? []))
  const { state } = change(world.game, content, (w) => {
    w.state.encounter = null
    for (const id of foes) Object.assign(w.creature(id), { side: 'monsters', controller: 'ai' })
    w.touch()
  })
  const alive = visible(world).filter((id) => !state.creatures[id]!.dead && places[id])
  const fighting = alive.filter((id) => ['heroes', 'monsters'].includes(state.creatures[id]!.side))
  const positions: Record<string, Point> = Object.fromEntries(fighting.map((id) => [id, { x: places[id]!.x, y: places[id]!.y, elevation: 0 }]))
  const standing = alive.filter((id) => !positions[id]).map((id) => squareKey(places[id]!))
  const result = execute(state, { type: 'start-combat', map: { ...map, obstacles: [...new Set([...map.obstacles, ...standing])] }, positions }, content)
  if (result.status !== 'done') return { ok: false, reason: result.status === 'rejected' ? result.reason : 'the rules ask something first' }
  return { ok: true, state: result.state, events: result.events }
}
/** After a fight: where it left everybody. The heroes who are left pick up what lies around, and help up those who only fell. */
export function endFight(fought: GameState, places: Places, content: Content): { state: GameState; places: Places } {
  const now = { ...places }
  for (const [id, { x, y }] of Object.entries(fought.encounter?.positions ?? {})) now[id] = { x, y }
  const { state } = change(fought, content, (w) => {
    const finder = w.state.party.map((m) => m.creature).find((id) => w.isUp(id))
    if (finder) for (const item of Object.values(w.state.items)) if (item.where.at === 'ground') item.where = { at: 'carried', creature: finder }
    if (w.state.encounter?.winner === 'heroes') for (const { creature } of w.state.party) if (!w.creature(creature).dead && w.hp(creature) < 1) w.heal(creature, 1 - w.hp(creature), creature)
    w.state.pending = null
    w.state.zones = {}
    for (const instance of Object.values(w.state.instances)) if (instance.bearer.kind === 'zone') delete w.state.instances[instance.id]
    w.touch()
  })
  return { state, places: now }
}
/** Characters who are against the party, awake and on the spot. */
export function attackers(world: StoryWorld, hostile: readonly string[], fates: Readonly<Record<string, unknown>>): string[] {
  return hostile.filter((c) => world.here.includes(c) && !fates[c] && world.creatures[c] !== undefined && !world.game.creatures[world.creatures[c]!]!.dead)
}
