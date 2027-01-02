// What is wrong with a scene that can be read: names nobody has, ways that lead nowhere, groups without a home.
import { findWay, WALKER, type Ground } from '@fukuro/world'
import { closest, terrainsOf, type Content } from '@fukuro/rules'
import { nameOf } from '@fukuro/story'
import { standIn } from './ground.ts'
import { placeCalled } from './tale.ts'
import { roundOf } from './meet.ts'
import type { Scene } from './scene.ts'
import { seatFor, seatsOf, type PlacedSeat } from './seats.ts'
import { arrivalIn, roomAt } from './travel.ts'
import { territoryFaults } from './territories.ts'
import { triggerFaults } from './triggers.ts'

/** Kinds of land that nothing in the rules knows, such as a typing error. */
export function landFaults({ terrain }: Pick<Scene, 'terrain'>, content: Pick<Content, 'all'>): string[] {
  const known = terrainsOf(content.all())
  return terrain.filter((land) => !known.has(land)).map((land) => { const guess = closest(land, known); return `Terrain: nothing in the rules knows "${land}".${guess ? ` Did you mean "${guess}"?` : ` There are: ${[...known].join(', ')}.`}` })
}
/** Sentences about everything the author should know. `factions`: those of the story the scene tells. */
export function sceneFaults(scene: Scene, ground: Ground, factions: Readonly<Record<string, unknown>> = {}): string[] {
  const faults: string[] = []
  const keys = new Set(scene.creatures.map((c) => c.key))
  const known = new Set([...Object.keys(scene.factions), ...Object.keys(factions)].map(nameOf))
  const nobody = (where: string, key: string) => { if (!keys.has(key)) faults.push(`${where}: there is no creature "${key}" in this scene.`) }
  const homes = new Map<string, string>()
  faults.push(...triggerFaults(scene.triggers), ...territoryFaults(scene.territories))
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
  for (const c of scene.creatures) {
    const chest = scene.objects.find((o) => o.key === c['poses-as'])
    if (c.tell !== undefined && !scene.secrets.some((it) => it.key === c.tell)) faults.push(`Creature "${c.key}" is given away by "${c.tell}", which is not among the secrets.`)
    if (c.tell !== undefined && !c.hides && c['poses-as'] === undefined) faults.push(`Creature "${c.key}" neither hides nor poses as a thing, so "${c.tell}" gives nobody away.`)
    if (c['poses-as'] === undefined) continue
    if (chest?.kind !== 'chest') faults.push(`Creature "${c.key}" poses as "${c['poses-as']}", which is no chest of this scene.`)
    else if (chest.items.length > 0 || chest.money > 0) faults.push(`Chest "${chest.key}" is really "${c.key}", so nobody ever looks into it. Put what is in it into the "loot" and "money" of "${c.key}".`)
    if (scene.creatures.some((it) => it !== c && it['poses-as'] === c['poses-as'])) faults.push(`Two creatures pose as "${c['poses-as']}".`)
  }
  for (const c of scene.creatures) if (c.reinforcement && (c.character || (c.side ?? (c.hero ? 'heroes' : 'monsters')) === 'heroes')) faults.push(`Creature "${c.key}" is a reinforcement, so it is not there on most levels of difficulty. That is for enemies only, and for nobody the story knows.`)
  const seats = seatsOf(ground)
  const taken = new Map<PlacedSeat, string>()
  for (const c of scene.creatures) {
    if (!c.sits) continue
    const seat = seatFor(seats, c)
    const count = seats.filter((it) => it.on === c.sits!.on).length
    const names = [...new Set(seats.flatMap((it) => it.on ?? []))]
    if (count === 0) faults.push(`Creature "${c.key}" sits on "${c.sits.on}", but nothing here with that name has a seat.${names.length > 0 ? ` There are: ${names.join(', ')}.` : ' Give a prop such as "prop.chair" a "key".'}`)
    else if (!seat) faults.push(`Creature "${c.key}" sits on seat ${c.sits.seat} of "${c.sits.on}", which has ${count}.`)
    else {
      if (taken.has(seat)) faults.push(`Creature "${c.key}" sits on seat ${c.sits.seat} of "${c.sits.on}", but so does "${taken.get(seat)}".`)
      taken.set(seat, c.key)
      if (Math.hypot(c.at[0] + 0.5 - seat.at[0], c.at[1] + 0.5 - seat.at[1]) > 1.5) faults.push(`Creature "${c.key}" stands too far from its seat to sit on it. Set "at" to [${seat.at.map(Math.floor).join(', ')}].`)
    }
  }
  const ends = new Set<string>()
  for (const { key } of [...scene.passages, ...scene.spots, ...scene.camps, ...scene.landmarks]) {
    if (ends.has(key)) faults.push(`Passages: "${key}" is the name of two passages, spots, camps or landmarks. Nobody would know which one is meant.`)
    ends.add(key)
  }
  for (const p of scene.passages) {
    const where = `Passage "${p.key}"`
    const door = scene.objects.find((o) => o.key === p.through)
    if (p.through !== undefined && !door) faults.push(`${where} leads through "${p.through}", which is not among the objects.`)
    else if (door && door.kind !== 'door' && door.kind !== 'trapdoor') faults.push(`${where} leads through "${p.through}", which is no door and no trapdoor.`)
    if (p.secret !== undefined && !scene.secrets.some((s) => s.key === p.secret)) faults.push(`${where} is hidden behind "${p.secret}", which is not among the secrets.`)
    if (!roomAt({ ground }, p)) faults.push(`${where}: nobody can stand at [${p.at.join(', ')}] or close to it.`)
  }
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

/** The other scenes of a game, for whoever wants to know where a way leads. */
export interface OtherScenes { names: readonly string[]; /** Null: it cannot be read. */ find(file: string): Scene | null; /** The joined scene this file is a part of. */ within?(file: string): string | null; /** The looks the interface can have. */ skins?: readonly string[]; /** The movements figures can do. */ movements?: readonly string[] }
/** Where one goes, and whether one arrives. `from`: the file of the scene the way begins in, if there is one. */
function wayFault(others: OtherScenes, to: string, arrive: string | null, from: string | null): string | null {
  if (!others.names.includes(to)) return `leads to the scene "${to}", which is not there. There are: ${others.names.join(', ')}.`
  const part = others.within?.(to)
  if (part) return `leads to "${to}", which is a part of the scene "${part}". Write "${part}".`
  const there = others.find(to)
  // Whoever looks at that scene hears why it cannot be read.
  if (!there || arrivalIn(there, arrive, from)) return null
  if (arrive !== null) return `arrives at "${arrive}", which is no passage, spot or camp of "${to}".`
  return from === null ? null : `leads to "${to}", but no passage leads back from there. Add one, or say with "arrive" where they come out.`
}
/** Ways that lead nowhere. `file`: the name of this scene's own file, if it has one yet. */
export function passageFaults(scene: Scene, others: OtherScenes, file: string | null): string[] {
  // Others lead back to the whole, not to this part of it.
  const whole = (file === null ? null : others.within?.(file)) ?? file
  return scene.passages.flatMap((p) => {
    // A neighbour. One walks there as soon as both are joined.
    if (whole !== file && others.within?.(p.to) === whole) return []
    const fault = wayFault(others, p.to, p.arrive ?? null, whole)
    if (fault) return [`Passage "${p.key}" ${fault}`]
    const there = others.find(p.to)
    return there?.story !== undefined && there.story !== scene.story ? [`Passage "${p.key}" leads into the story "${there.story}", but this scene ${scene.story === undefined ? 'has none' : `tells "${scene.story}"`}. One story runs through all scenes that are joined.`] : []
  })
}
/** Looks through effects, however deep they lie, for journeys and for things in other scenes. */
export function journeyFaults(value: unknown, others: OtherScenes, of: string): string[] {
  if (Array.isArray(value)) return value.flatMap((it) => journeyFaults(it, others, of))
  if (typeof value !== 'object' || value === null) return []
  const { do: does, with: given = {} } = value as { do?: unknown; with?: Record<string, unknown> }
  const own: string[] = []
  if (does === 'travel' && typeof given['to'] === 'string') {
    const fault = wayFault(others, given['to'], typeof given['arrive'] === 'string' ? given['arrive'] : null, null)
    if (fault) own.push(`${of}: the journey ${fault}`)
  }
  const goal = does === 'go-to' || does === 'gather' ? given['to'] : undefined
  const who = does === 'gather' ? 'The party' : String(given['character'])
  // The effect does not say in which scene, so any of them will do.
  if (typeof goal === 'string' && !['party', 'home'].includes(goal) && !goal.startsWith('character.') && others.names.every((name) => { const there = others.find(name); return !there || !placeCalled(there, goal) })) own.push(`${of}: ${who} is sent to "${goal}", and no scene has a spot, an object or a passage of that name. Or write party, home, a character or a place such as [4, 7].`)
  if (goal !== undefined && typeof goal !== 'string' && !(Array.isArray(goal) && goal.length === 2 && goal.every((n) => typeof n === 'number'))) own.push(`${of}: ${who} is sent to ${JSON.stringify(goal)}. A place is two numbers, such as [4, 7].`)
  if (does === 'go-to' && given['walks'] === true && goal !== 'home') own.push(`${of}: ${String(given['character'])} can only walk home by themselves. Leave out "walks", or show the way in a sequence.`)
  if (does === 'stay-in' && others.movements && !others.movements.includes(String(given['movement']))) own.push(`${of}: ${String(given['character'])} stays in the movement "${String(given['movement'])}", which is not there.`)
  const to = does === 'arrive' ? given['in'] : undefined
  if (typeof to === 'string') {
    const who = String(given['character'])
    if (!others.names.includes(to)) own.push(`${of}: ${who} is sent to the scene "${to}", which is not there.`)
    else if (others.within?.(to)) own.push(`${of}: "${to}" is a part of the scene "${others.within(to)}". Write "${others.within(to)}".`)
    else if (others.find(to)?.creatures.every((c) => c.character !== who)) own.push(`${of}: ${who} is sent to the scene "${to}", which has no place for them. Add a creature with this character there, with "away: true" if they are not there from the beginning.`)
  }
  const [thing, kind, list] = does === 'show-secret' ? [given['secret'], 'hidden thing', 'secrets'] as const : [does === 'set-object' ? given['object'] : undefined, 'object', 'objects'] as const
  if (typeof thing === 'string' && thing.includes('/')) {
    const [file, key] = thing.split('/', 2) as [string, string]
    if (!others.names.includes(file)) own.push(`${of}: "${thing}" lies in the scene "${file}", which is not there.`)
    else if (others.within?.(file)) own.push(`${of}: "${file}" is a part of the scene "${others.within(file)}". Write "${others.within(file)}/${key}".`)
    else if ([...(others.find(file)?.[list] ?? []), ...(others.find(file)?.traps ?? [])].every((o) => o.key !== key) && others.find(file)) own.push(`${of}: the scene "${file}" has no ${kind} "${key}".`)
  }
  if (does === 'set-interface' && others.skins && !others.skins.includes(String(given['to']))) own.push(`${of}: the interface has no look "${String(given['to'])}". There are: ${others.skins.join(', ')}.`)
  return [...own, ...Object.values(value).flatMap((it) => journeyFaults(it, others, of))]
}
