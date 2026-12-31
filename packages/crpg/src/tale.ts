// A story told in a scene: who is who, who fights when it comes to that, and where everybody stands afterwards.
import type { GameState } from '@fukuro/rules'
import { standIn, statesOf } from './ground.ts'
import { settleHome } from './camp.ts'
import { beginsAt } from './music.ts'
import { posesAs, setOut } from './meet.ts'
import { layBodies } from './loot.ts'
import { layGrounds } from './underfoot.ts'
import { facingTo, fillChests, freePlace, middleOf, newRun, placeAt, type RunDeps } from './run.ts'
import { inLand, type ObjectState } from './scene.ts'
import type { StoryWorld } from './story.ts'
import { isElsewhere } from './elsewhere.ts'

/** The world of a story as a scene describes it, with everybody in it. `prepared` comes from prepare(). */
export function sceneWorld({ scene, ground, content }: RunDeps, prepared: { state: GameState; ids: Record<string, string> }): StoryWorld {
  const { ids, state } = prepared
  const cast = scene.creatures.filter((c) => c.character !== undefined && ids[c.key])
  const members = new Set(state.party.map((m) => m.creature))
  const world: StoryWorld = {
    ...newRun(), begins: beginsAt(scene, content), ids, game: state, creatures: Object.fromEntries(cast.map((c) => [c.character!, ids[c.key]!])),
    here: cast.filter((c) => !c.away && !members.has(ids[c.key]!)).map((c) => c.character!), objects: statesOf(scene) as Record<string, ObjectState>,
  }
  const full = arrivals(fillChests({ ...world, places: {} }, { scene, content }), { scene, ground, content }, ids, scene.creatures.filter((c) => !c.away).map((c) => c.key))
  setOut(full, { scene, ground, content })
  return layGrounds(full, { scene, ground, content })
}
/** What a story can send somebody to by its key. */
export function placeCalled(scene: RunDeps['scene'], key: string): { at: readonly [number, number]; height?: number | undefined } | null {
  const object = scene.objects.find((o) => o.key === key)
  return scene.spots.find((s) => s.key === key) ?? scene.passages.find((p) => p.key === key) ?? (object ? middleOf(object) : null)
}
/** Whoever has come without having a place yet gets the one of the scene, or one beside the party. Those who left lose theirs. */
export function arrivals(world: StoryWorld, { scene, ground, content }: RunDeps, ids: Readonly<Record<string, string>>, keys?: readonly string[]): StoryWorld {
  const { creatures } = world.game
  // Companions go with the feature that brought them.
  const next = { ...world, game: inLand(world.game, scene), places: Object.fromEntries(Object.entries(world.places).filter(([id]) => creatures[id])) }
  const entries = keys ? scene.creatures.filter((c) => keys.includes(c.key) && ids[c.key]) : []
  for (const id of keys ? entries.map((c) => ids[c.key]!) : visible(world)) {
    // A companion that died on the way was left there.
    if (next.places[id] || (creatures[id]!.dead && creatures[id]!.link)) continue
    const entry = scene.creatures.find((c) => ids[c.key] === id)
    // Whoever poses as a thing is that thing for now.
    const chest = posesAs({ ...next, ids: { ...next.ids, ...ids } }, { scene }, id)
    if (chest) { next.places[id] = placeAt(ground, standIn(ground, chest), chest.turn); continue }
    const beside = next.places[creatures[id]!.link?.to ?? ''] ?? next.places[world.march.leader ?? ''] ?? next.places[world.game.party[0]?.creature ?? '']
    // The story has sent them: beside the party, or to something in the scene. They look at the party.
    const sent = keys ? undefined : world.sent?.[id]
    const goal = sent === undefined || sent === 'party' ? null : placeCalled(scene, sent)
    if (sent !== undefined && (goal || beside)) {
      const at = freePlace(next, { scene, ground, content }, id, goal ? standIn(ground, goal) : beside!)
      next.places[id] = { ...at, facing: beside ? facingTo(at, beside, at.facing) : at.facing }
      continue
    }
    const [dx, dy] = entry ? [(entry.looks?.[0] ?? scene.size[0] / 2) - entry.at[0], (entry.looks?.[1] ?? scene.size[1] / 2) - entry.at[1]] : [0, 1]
    next.places[id] = freePlace(next, { scene, ground, content }, id, entry ? standIn(ground, entry) : (beside ?? { x: 0.5, y: 0.5, layer: 0 }), Math.round((Math.atan2(dx, dy) * 180) / Math.PI))
  }
  settleHome(next, { scene, ground, content })
  // No scene knows of those who came with a feature.
  for (const { id, link, dead } of Object.values(creatures)) {
    const master = next.places[link?.to ?? '']
    if (link?.by !== undefined && !dead && master && !next.places[id]) next.places[id] = freePlace(next, { scene, ground, content }, id, master, master.facing)
  }
  if (keys) return next
  delete next.sent
  Object.assign(next, layBodies(next, content))
  const staying = new Set(Object.values(world.creatures).filter((id) => !visible(world).includes(id)))
  for (const id of staying) if (!world.game.creatures[id]?.dead) { delete next.places[id] }
  return next
}
/** The creatures that can be seen: the party, whoever is on the spot, those who have fallen here, and whoever belongs to one of them. Creatures without a part in the story are there as long as they have a place. */
export function visible(world: StoryWorld, fates: Readonly<Record<string, { is: string }>> = {}): string[] {
  const { creatures, party } = world.game
  // Those at home are there if the camp is.
  const ours = party.filter((m) => !isElsewhere(world, m.creature)).filter((m) => m.as !== 'reserve' || (world.places[m.creature] && !creatures[m.creature]?.dead)).map((m) => m.creature)
  const [cast, members] = [new Set(Object.values(world.creatures)), new Set(party.map((m) => m.creature))]
  const others = Object.entries(world.creatures).filter(([character, id]) => world.here.includes(character) || (fates[character]?.is === 'dead' && !ours.includes(id))).map(([, id]) => id)
  const extras = Object.keys(world.places).filter((id) => creatures[id] && !creatures[id].link && !cast.has(id) && !members.has(id))
  return withTheirs(world.game, [...ours, ...others, ...extras])
}
/** With pets, and with those who do what somebody else does. */
export function withTheirs(game: GameState, ids: string[]): string[] {
  const all = [...new Set(ids)].filter((id) => game.creatures[id])
  return [...all, ...Object.values(game.creatures).filter((c) => c.link && all.includes(c.link.to) && !all.includes(c.id)).map((c) => c.id)]
}

/** Characters who are against the party, awake and on the spot. */
export function attackers(world: StoryWorld, hostile: readonly string[], fates: Readonly<Record<string, unknown>>): string[] {
  return hostile.filter((c) => world.here.includes(c) && !fates[c] && world.creatures[c] !== undefined && !world.game.creatures[world.creatures[c]!]!.dead)
}
