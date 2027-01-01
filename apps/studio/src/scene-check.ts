// Does a scene fit its game, and can one play it? The Studio asks this while somebody builds, and "pnpm check" asks it for every scene.
import { Atlas, comersFaults, factionsOf, groundOf, inspectScene, joined, lifted, journeyFaults, goalKeys, landFaults, mannerFaults, musicFaults, ownParty, passageFaults, regionFaults, runaways, sceneFaults, showFaults, soundFaults, squareAt, standIn, statesOf, type Faction, type FightScript, type Finding, type MusicScript, type NightScript, type OtherScenes, type Rooms, type Scene } from '@fukuro/crpg'
import { skinNames } from '@fukuro/ui/skins'
import type { Catalog } from '@fukuro/render'
import { GLYPHS, isGlyph } from '@fukuro/ui/glyphs'
import type { Content } from '@fukuro/rules'
import { cutSquares, findWay, squareKey, WALKER } from '@fukuro/world'
import type { QuestDef } from '@fukuro/story'
import { effectFaults, sequenceFaults, type Library } from './story/library.ts'
import { charactersOf, thingsOf } from './story/names.ts'

export const among = (known: readonly string[]) => (known.length > 0 ? ` There are: ${known.join(', ')}.` : ' There are none yet.')

/** Everything of the open game that a scene can name. */
export interface Game {
  content: Content
  library: Library
  catalog: Catalog
  /** Scripts that choose the music. */
  scripts: readonly MusicScript[]
  /** Kinds of rooms, for the echo. Without them nobody looks. */
  rooms?: () => Rooms
  /** The other scenes, for ways that lead there. Without them nobody looks. */
  scenes?: GameScenes
  /** The movements figures know. Without them nobody looks for typos in "gesture". */
  movements?: () => string[]
  /** Scripts that say who comes at night. */
  nights?: readonly NightScript[]
  code: { fights: readonly FightScript[] } & Parameters<typeof showFaults>[1]
}
/** `where`: the part of the scene, such as "creatures.odo" or "at 3,5", or empty. `line` is how people read it. */
export interface SceneProblem extends Finding { line: string }

export interface GameScenes extends OtherScenes {
  /** A scene just as its file says it, without what lies in its regions. */
  raw(file: string): Scene | null
  within(file: string): string | null
}
/** The scenes of a game out of their files. Each is read once, until its text changes. `looks`: those of the interface that the game brings, where nobody has added them yet. */
export function scenesIn(texts: () => Record<string, string>, read: (text: string) => Scene | null, looks: readonly string[] = []): GameScenes {
  const known = new Map<string, { text: string; scene: Scene | null }>()
  const joins = new Map<string, { text: string; some: boolean }>()
  const raw = (file: string): Scene | null => {
    const text = texts()[file]
    if (text === undefined) return null
    if (known.get(file)?.text !== text) known.set(file, { text, scene: read(text) })
    return known.get(file)!.scene
  }
  return {
    skins: [...new Set([...skinNames(), ...looks])],
    get names() { return Object.keys(texts()) },
    raw,
    find(file) {
      const scene = raw(file)
      try { return scene && joined(scene, raw) } catch { return null }
    },
    within: (file) => Object.entries(texts()).find(([name, text]) => {
      // Most files have no regions, and one sees that without reading them. Pictures can make a file large, so it is looked through once.
      if (joins.get(name)?.text !== text) joins.set(name, { text, some: /^["']?regions["']?:(?! *\[\] *$)/m.test(text) })
      return joins.get(name)!.some && raw(name)?.regions.some((region) => region.scene === file)
    })?.[0] ?? null,
  }
}

/** The factions of the story a scene tells. A story that cannot be read has none. */
export function factionsIn(scene: Scene, library: Library): Record<string, Faction> {
  try { return scene.story !== undefined && library.folders[scene.story] ? factionsOf(library.find(scene.story)!) : {} } catch { return {} }
}

export function checkScene(scene: Scene, game: Game, file: string | null = null): SceneProblem[] {
  const { scenes, catalog } = game
  if (scene.regions.length === 0 || !scenes) return checkOne(lifted(scene), game, file)
  const faults = regionFaults(scene, scenes.raw)
  for (const { scene: name, at } of scene.regions) {
    const land = scenes.raw(name)?.land
    if (land !== undefined && (at[0] !== 0 || at[1] !== 0) && catalog.land(land)?.anywhere !== true) faults.push(`Region "${name}" lies at [${at.join(', ')}], but its landscape "${land}" can only be drawn at [0, 0]. See "anywhere" in docs/cookbook/join-scenes-without-a-seam.md.`)
  }
  if (faults.length > 0) return faults.map((text) => ({ severity: 'fault', code: 'other', where: '', text, line: text }))
  // What may be meant that way is said where the file of the region is checked.
  const own = new Set([...scene.territories, ...scene.creatures, ...scene.objects, ...scene.places, ...scene.groups, ...scene.fights].map((it) => it.key))
  const whole = joined(scene, scenes.raw)
  return [...checkOne(whole, game, file).filter((it) => it.severity === 'fault' || own.has(it.where.slice(it.where.indexOf('.') + 1)) || (it.code === 'no-danger' && it.where.startsWith('at '))), ...cutOff(scene, whole, game)]
}
/** Regions the party cannot walk into. That may be meant: an island, a yard behind a gate. */
function cutOff({ regions }: Scene, whole: Scene, { scenes, catalog }: Game): SceneProblem[] {
  const party = ownParty(whole)
  const first = whole.creatures.find((c) => party.has(c.key))
  if (!first || (whole.land !== undefined && !catalog.land(whole.land))) return []
  const ground = groundOf(whole, catalog.footprint, catalog.land)
  const objects = statesOf(whole)
  const { spots } = cutSquares(ground, { objects })
  const walker = { ...WALKER, keys: whole.objects.map((o) => o.key) }
  const start = standIn(ground, first)
  return regions.flatMap(({ scene: name, at: [left, top] }): SceneProblem[] => {
    const [width, height] = scenes!.raw(name)!.size
    // A few squares away from the edges are enough to know.
    const inside = [2, 1, 3].flatMap((i) => [2, 1, 3].flatMap((j) => spots.get(squareKey(left + Math.floor((width * i) / 4), top + Math.floor((height * j) / 4), 0)) ?? []))
    if (inside.length === 0 || inside.some((to) => findWay(ground, start, to, { objects }, walker))) return []
    const text = `Region "${name}": the party cannot walk there from where it begins. Is that meant?`
    return [{ severity: 'hint', code: 'no-way-across', where: '', text, line: text }]
  })
}
/** Places a quest names that are in no scene. Only the first scene of a story complains, or one would read it many times. */
function goalFaults(story: string, quests: readonly QuestDef[], scenes: GameScenes, file: string): string[] {
  const told = scenes.names.filter((name) => scenes.within(name) === null && scenes.raw(name)?.story === story).sort()
  if (told[0] !== file) return []
  const keys = new Map(told.map((name) => [name, goalKeys(scenes.find(name) ?? scenes.raw(name)!)]))
  return quests.flatMap((quest) => quest.stages.flatMap((stage) => stage.objectives.flatMap((objective) => (objective.where ?? []).flatMap(({ at: where }) => {
    const cut = where.lastIndexOf('/')
    const [name, key] = [where.slice(0, Math.max(0, cut)), where.slice(cut + 1)]
    // Names with a kind in front belong to the story, which looks after them itself.
    if (key.includes('.')) return []
    const there = cut < 0 ? [...keys.values()].flat() : keys.get(name)
    if (!there) return [`the objective ${objective.id} of ${quest.id} is at "${where}", but there is no such scene in this story.${among(told)}`]
    return there.includes(key) ? [] : [`the objective ${objective.id} of ${quest.id} is at "${where}", and no scene of this story has that key.${among([...new Set(there)])}`]
  }))))
}
function checkOne(scene: Scene, { content, library, catalog, scripts, nights = [], code, scenes, rooms, movements }: Game, file: string | null): SceneProblem[] {
  const problems: SceneProblem[] = []
  const say = (text: string, where = '') => problems.push({ severity: 'fault', code: 'other', where, text, line: text })

  for (const text of [...musicFaults(scene, scripts), ...comersFaults(scene, nights), ...showFaults(scene, code), ...(rooms ? soundFaults(scene, rooms()) : [])]) say(text)
  if (scene.story === undefined) for (const { show, when } of scene.shows) if (when) say(`the show "${show}" asks for "${when.state}", but the scene has no story.`)
  if (scene.story === undefined) for (const { key, says } of scene.triggers) if (says !== undefined) say(`the trigger ${key} says "${says}", but the scene has no story.`, `triggers.${key}`)
  if (scene.hills.length > 0 && scene.land !== undefined && !scene.land.startsWith('joined ')) say(`it has hills, but the landscape "${scene.land}" brings its own ground. Take one of them out.`)
  const nameless = [scene.floor, ...scene.walls.map((w) => w.asset), ...scene.props.map((p) => p.asset), ...scene.floors.map((f) => f.asset), ...scene.stairs.map((f) => f.asset), ...scene.objects.map((o) => o.asset)].filter((id) => !catalog.assets.has(id)).concat(scene.land !== undefined && !catalog.land(scene.land) ? [scene.land] : [])
  for (const id of new Set(nameless)) say(`there is no "${id}" to put down.${among([...catalog.assets.keys()].filter((known) => known.split('.')[0] === id.split('.')[0]))}`)
  if (nameless.length === 0) {
    const ground = groundOf(scene, catalog.footprint, catalog.land)
    const { spots, squareOf } = cutSquares(ground, { objects: statesOf(scene) })
    const taken = new Map<string, string>()
    const [width, height] = scene.size
    for (const { key, at, height: up, sits, 'poses-as': chest } of scene.creatures) {
      const [x, y] = [Math.floor(at[0]), Math.floor(at[1])]
      const place = squareAt(ground, squareOf, { at, height: up })
      const square = squareKey(place.x, place.y, place.layer)
      const where = `creatures.${key}`
      if (x < 0 || y < 0 || x >= width || y >= height) say(`${key} stands outside of the scene.`, where)
      // Seats may be in the middle of furniture, and two people share a bench. Who poses as a chest is that chest.
      else if (sits || chest !== undefined) continue
      else if (!spots.has(square)) say(`${key} stands in a wall or in furniture, at [${at.join(', ')}].`, where)
      if (taken.has(square)) say(`${key} stands where ${taken.get(square)} stands, at [${at.join(', ')}].`, where)
      taken.set(square, key)
    }
    const factions = factionsIn(scene, library)
    for (const text of sceneFaults(scene, ground, factions)) say(text)
    for (const it of inspectScene(new Atlas(scene, ground, content, catalog.footprint, { landOf: catalog.land, factions, scripts: code.fights }), { scripts: code.fights })) problems.push({ ...it, line: `${it.where}: ${it.text}` })
  }
  for (const text of [...mannerFaults(scene, content), ...landFaults(scene, content)]) say(text)
  const look = scene['interface-at-home']
  if (look !== undefined && scenes?.skins && !scenes.skins.includes(look)) say(`the interface has no look "${look}".${among(scenes.skins)}`)
  if (scenes) for (const text of passageFaults(scene, scenes, file)) say(text, `passages.${/"(.+?)"/.exec(text)?.[1] ?? ''}`)
  const parts = scene.land === undefined ? {} : catalog.land(scene.land)?.parts ?? {}
  for (const [part, rules] of Object.entries(scene.parts ?? {})) {
    if (!parts[part]) say(`the place has no part "${part}".${among(Object.keys(parts))}`)
    else for (const { shows } of rules) if (!parts[part].includes(shows)) say(`the part ${part} cannot look "${shows}".${among(parts[part])}`)
  }
  for (const { key, sign } of scene.landmarks) if (sign !== undefined && !isGlyph(sign)) say(`the landmark ${key} has the sign "${sign}", which nobody has drawn.${among(Object.keys(GLYPHS))}`, `landmarks.${key}`)
  const objects = scene.objects.map((o) => o.key)
  for (const o of scene.objects) if (o.kind === 'lever') for (const { set } of o.does) if (!objects.includes(set) && !scene.traps.some((t) => t.key === set)) say(`${o.key} sets off "${set}", which is not among the objects.${among([...objects, ...scene.traps.map((t) => t.key)])}`, `objects.${o.key}`)
  for (const [i, { through }] of scene.links.entries()) if (through !== undefined && !objects.includes(through)) say(`a link leads through "${through}", which is not among the objects.${among(objects)}`, `links.${i + 1}`)
  const deeds = scene.fights.flatMap((f) => f.events.flatMap((e, i) => e.do.flatMap((d) => ('effects' in d ? [{ effects: d.effects, where: `fights.${f.key}`, of: `the event ${e.key ?? i + 1} of the fight "${f.key}"` }] : []))))
  if (scenes) for (const { effects, of, where } of deeds) for (const text of journeyFaults(effects, { ...scenes, names: scenes.names, ...(movements ? { movements: movements() } : {}) }, of)) say(text, where)
  if (scene.story === undefined) {
    for (const { of, where } of deeds) say(`${of} has effects, but the scene has no story.`, where)
    return problems
  }
  if (!library.folders[scene.story]) return say(`there is no story "${scene.story}".${among(library.names)}`), problems
  let story
  try {
    story = library.find(scene.story)!
  } catch (error) {
    return say(`the story "${scene.story}" cannot be read: ${(error as Error).message}`), problems
  }
  for (const fault of sequenceFaults(story, library.folders[scene.story]!.sequences)) say(`the story "${scene.story}": ${fault}`)
  for (const { effects, of, where } of deeds) for (const text of effectFaults(story, effects, of)) say(text, where)
  for (const text of runaways(scene, content, story.content.all('quest'))) say(text)
  const [characters, things] = [charactersOf(story).map((c) => c.value), thingsOf(story).map((t) => t.value)]
  for (const { key, character } of scene.creatures) if (character && !character.startsWith('hero:') && !characters.includes(character)) say(`${key} is "${character}", whom the story does not know.${among(characters)}`, `creatures.${key}`)
  const states = story.content.all('state').map((state) => state.id)
  for (const { show, when } of scene.shows) if (when && !states.includes(when.state)) say(`the show "${show}" asks for "${when.state}", which the story does not know.${among(states)}`)
  for (const [part, rules] of Object.entries(scene.parts ?? {})) for (const { state } of rules) if (!states.includes(state)) say(`the part ${part} asks for "${state}", which the story does not know.${among(states)}`)
  for (const { key, opens } of scene.spots) if (!things.includes(opens)) say(`the spot ${key} opens "${opens}", which is no place of the story and no dialogue with "thing: true".${among(things)}`, `spots.${key}`)
  const barks = story.content.all('bark').map((bark) => bark.id)
  for (const { key, says } of scene.triggers) if (says !== undefined && !barks.includes(says)) say(`the trigger ${key} says "${says}", which is no bark of the story.${among(barks)}`, `triggers.${key}`)
  if (scenes && file !== null) for (const text of goalFaults(scene.story, story.content.all('quest'), scenes, file)) say(text)
  if (!scene.creatures.some((c) => c.hero && (c.side ?? 'heroes') === 'heroes' && !c.character)) say('nobody is there to play. It needs a creature with "hero" and without "character".')
  return problems
}
