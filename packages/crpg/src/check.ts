// What is wrong with a scene that can be read: names nobody has, ways that lead nowhere, groups without a home.
import { findWay, WALKER, type Ground } from '@fukuro/world'
import { nameOf } from '@fukuro/story'
import { standIn } from './ground.ts'
import { roundOf } from './meet.ts'
import type { Scene } from './scene.ts'

/** Sentences about everything the author should know. `factions`: those of the story the scene tells. */
export function sceneFaults(scene: Scene, ground: Ground, factions: Readonly<Record<string, unknown>> = {}): string[] {
  const faults: string[] = []
  const keys = new Set(scene.creatures.map((c) => c.key))
  const known = new Set([...Object.keys(scene.factions), ...Object.keys(factions)].map(nameOf))
  const nobody = (where: string, key: string) => { if (!keys.has(key)) faults.push(`${where}: there is no creature "${key}" in this scene.`) }
  const homes = new Map<string, string>()
  const chosen = scene.creatures.filter((c) => c.chosen)
  for (const { key, hero } of chosen) if (!hero) faults.push(`"${key}" has "chosen", but the player can only make a hero.`)
  const made = chosen.filter((c) => c.hero).map((c) => `"${c.key}"`)
  if (made.length > 1) faults.push(`The player can only make one hero, but ${made.slice(0, -1).join(', ')} and ${made.at(-1)} have "chosen". Only ${made[0]} is asked for.`)
  for (const group of scene.groups) {
    const where = `Group "${group.key}"`
    for (const key of group.members) {
      nobody(where, key)
      if (homes.has(key)) faults.push(`${where}: "${key}" belongs to the group "${homes.get(key)}" already.`)
      homes.set(key, group.key)
    }
    if (group.leader !== undefined && !group.members.includes(group.leader)) faults.push(`${where}: its leader "${group.leader}" is not one of its members.`)
    if (group.faction === undefined && group.as === undefined) faults.push(`${where} belongs to no faction. Add "faction", or say with "as" what it thinks of the party.`)
    if (group.faction !== undefined && !known.has(nameOf(group.faction))) faults.push(`${where}: nobody has described the faction "${group.faction}".`)
  }
  for (const [name, { toward }] of Object.entries(scene.factions)) for (const other of Object.keys(toward)) if (!known.has(nameOf(other))) faults.push(`Faction "${name}": nobody has described the faction "${other}".`)
  if (scene.camps.filter((c) => c.home).length > 1) faults.push('Camps: more than one camp is home. Those at home stand at the first one.')
  if (scene.rest === 'camps' && scene.camps.length === 0) faults.push('Camps: the party can rest only at camps, but there is none. Add one to "camps".')
  if (scene.camps.length === 0 && scene.swap !== 'anywhere') for (const c of scene.creatures) if (c.reserve) faults.push(`Creature "${c.key}" stays at home, but there is no camp to fetch them from. Add one to "camps", or "swap: anywhere".`)
  for (const c of scene.creatures) if (c.reserve && (!c.hero || (c.side ?? (c.character ? 'bystanders' : 'heroes')) !== 'heroes')) faults.push(`Creature "${c.key}" is no hero of the party, so it cannot stay at home. Give it a "hero" and "side: heroes".`)
  const walking = new Set<string>()
  const objects = Object.fromEntries(scene.objects.map((o) => [o.key, o.state]))
  for (const patrol of scene.patrols) {
    const where = `Patrol "${patrol.key}"`
    for (const key of patrol.who) {
      nobody(where, key)
      if (walking.has(key)) faults.push(`${where}: "${key}" walks another round already.`)
      walking.add(key)
    }
    const round = roundOf({ scene, ground }, patrol)
    if (!round) {
      const at = patrol.points.map((p) => standIn(ground, p))
      const cut = at.findIndex((from, i) => i + 1 < at.length && !findWay(ground, from, at[i + 1]!, { objects }, { ...WALKER, keys: scene.objects.map((o) => o.key) }))
      faults.push(`${where}: there is no way from point ${cut + 1} to point ${cut + 2}.`)
      continue
    }
    for (const { object } of round.doors) if (objects[object] === 'locked') { faults.push(`${where} stops at "${object}": it is locked.`); break }
  }
  return faults
}
