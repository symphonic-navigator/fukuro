// What the party gets experience for: enemies, checks, quests, and what it finds. Nothing counts twice.
import { award, change, look, progressOf, worthOfChallenge, worthOfCreature, type Award, type Content, type GameState } from '@fukuro/rules'
import type { RunDeps } from './run.ts'
import { isFoe } from './sides.ts'
import type { StoryWorld } from './story.ts'

/** Gives experience once for each key, such as "quest:quest.lost-key". Null: every time. */
export function earn(world: StoryWorld, content: Content, key: string | null, what: Award): StoryWorld {
  if (key !== null && world.awarded.includes(key)) return world
  return { ...world, awarded: key === null ? world.awarded : [...world.awarded, key], game: change(world.game, content, (w) => award(w, what)).state }
}

/** The party has got the better of these creatures, with weapons or without. `times`: as if each of them were so many. */
export function overcome(world: StoryWorld, content: Content, creatures: readonly string[], reason: Award['reason'], times = 1): StoryWorld {
  const fresh = creatures.filter((id) => world.game.creatures[id] && !world.awarded.includes(`foe:${id}`))
  if (fresh.length === 0) return world
  const places = [...new Set(fresh.flatMap((id) => world.raiders[id]?.place ?? []))]
  const awarded = [...world.awarded, ...fresh.map((id) => `foe:${id}`)]
  const { state } = change(world.game, content, (w) => {
    const pay = (ids: readonly string[], without: readonly string[] = []) => {
      const worth = ids.reduce((sum, id) => sum + worthOfCreature(w, id), 0)
      if (worth > 0) award(w, { reason, about: ids[0]!, shared: worth * times * content.experience.fights, without })
    }
    pay(fresh.filter((id) => !world.raiders[id]))
    // Whoever came at night teaches every hero only once at each level in each place. Otherwise the party could sleep until it knows everything.
    for (const place of places) {
      const came = fresh.filter((id) => world.raiders[id]?.place === place)
      const heroes = w.state.party.map(({ creature }) => ({ who: creature, key: `night:${place}:${progressOf(w, creature).level}:${creature}`, living: !w.creature(creature).dead }))
      const never = came.every((id) => world.raiders[id]!.experience === 'never')
      pay(came, heroes.filter((it) => never || world.awarded.includes(it.key)).map((it) => it.who))
      if (!never) for (const it of heroes) if (it.living && !awarded.includes(it.key)) awarded.push(it.key)
    }
  })
  return { ...world, awarded, raiders: Object.fromEntries(Object.entries(world.raiders).filter(([id]) => !fresh.includes(id))), game: state }
}

/** The name of a thing across all scenes: two of them may have a door called "gate". */
export const keyHere = ({ scene }: Pick<StoryWorld, 'scene'>, key: string): string => (scene === null ? key : `${scene}/${key}`)

/** Hidden things that a hero has found count wherever it was, also in a fight. */
export function countDiscoveries(world: StoryWorld, content: Content): StoryWorld {
  let next = world
  for (const [key, { found }] of Object.entries(world.game.secrets)) {
    if (found === null || world.game.zones[key]?.trap || next.awarded.includes(`secret:${keyHere(world, key)}`) || !world.game.party.some((m) => m.creature === found)) continue
    next = earn(next, content, `secret:${keyHere(world, key)}`, { reason: 'discovery', about: key, fights: content.experience.discoveries })
  }
  // A trap counts for whoever makes it harmless, as much as a creature that is as dangerous.
  for (const { id, trap } of Object.values(world.game.zones)) {
    const kind = trap?.is === 'disarmed' && trap.by !== null && world.game.party.some((m) => m.creature === trap.by) ? world.game.instances[`${id}/effect`]?.feature : undefined
    if (kind !== undefined && content.has(kind)) next = earn(next, content, `trap:${keyHere(world, id)}`, { reason: 'check', about: id, shared: worthOfChallenge(content.trap(kind).cr) * content.experience.fights })
  }
  return next
}

/** After a fight. `after`: the world that is left, with everybody on the side they were on before. */
export function countFight(fought: GameState, after: StoryWorld, deps: RunDeps): StoryWorld {
  const { content } = deps
  const { encounter } = fought
  if (!encounter) return after
  const won = encounter.winner === 'heroes' && encounter.outcome !== 'fled' && encounter.outcome !== 'parted'
  const there = new Set([...Object.keys(encounter.positions), ...(encounter.gone ?? [])])
  const beaten = look(fought, content, (w) => [...there].filter((id) => {
    const creature = fought.creatures[id]
    if (!creature || !after.game.creatures[id] || !isFoe(after, deps, id)) return false
    // Whoever runs from a lost fight is beaten too. Whoever the party runs from is only beaten if they are dead.
    return creature.dead || won || (encounter.outcome === 'parted' && !w.isUp(id))
  }))
  return countDiscoveries(overcome(after, content, beaten, 'fight'), content)
}
