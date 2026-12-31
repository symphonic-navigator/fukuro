// Several scene files that lie side by side and are played as one, without a seam. Out of them comes a plain scene:
// fights, ways, stories and saves never hear of regions.
import type { NightRules } from './night-rules.ts'
import { groundText, lifted, type JoinedGround } from './hills.ts'
import type { MusicArea } from './music.ts'
import { ownParty, type Scene } from './scene.ts'
import type { Territory } from './territories.ts'

/** Reads the file of another scene, just as it is written. Null: it is not there, or cannot be read. */
export type FindScene = (file: string) => Scene | null
type At = [number, number]

/** What is known by its key. Stories and saves use these names, so nobody gets another one. */
const KEYED = ['creatures', 'objects', 'secrets', 'traps', 'groups', 'patrols', 'places', 'fights', 'music-areas', 'triggers', 'territories'] as const
/** One name among all of these: the ends of ways. */
const ENDS = ['passages', 'spots', 'camps', 'landmarks'] as const

/** Why these files cannot be played as one, as sentences. */
export function regionFaults(scene: Scene, find: FindScene): string[] {
  if (scene.regions.length === 0) return []
  const faults: string[] = []
  if (scene.land !== undefined) faults.push('Regions: a scene of several regions has no "land" of its own. The regions bring theirs.')
  const seen = new Set<string>()
  const there: { name: string; scene: Scene; at: At }[] = []
  for (const { scene: name, at } of scene.regions) {
    const where = `Region "${name}"`
    if (seen.has(name)) faults.push(`${where} is there twice. Nobody would know which of its people is meant.`)
    if (seen.has(name)) continue
    seen.add(name)
    const region = find(name)
    if (!region) { faults.push(`${where}: there is no such scene, or it cannot be read.`); continue }
    if (region.regions.length > 0) { faults.push(`${where} has regions of its own. Name them here instead.`); continue }
    if (region.story !== undefined && region.story !== scene.story) faults.push(`${where} tells the story "${region.story}", but the scene ${scene.story === undefined ? 'has none' : `tells "${scene.story}"`}.`)
    const end = [at[0] + region.size[0], at[1] + region.size[1]]
    if (end[0]! > scene.size[0] || end[1]! > scene.size[1]) faults.push(`${where} reaches to [${end.join(', ')}], but the scene ends at [${scene.size.join(', ')}].`)
    for (const other of there) if (at[0] < other.at[0] + other.scene.size[0] && other.at[0] < end[0]! && at[1] < other.at[1] + other.scene.size[1] && other.at[1] < end[1]!) faults.push(`${where} and region "${other.name}" lie on top of each other.`)
    there.push({ name, scene: region, at })
  }
  const parties = partyOf(scene, there.map((it) => it.scene))
  const all = [{ name: '', scene }, ...there]
  const twice = (kinds: readonly (typeof KEYED | typeof ENDS)[number][], what: string) => {
    const known = new Map<string, string>()
    for (const [i, it] of all.entries()) for (const kind of kinds) for (const { key } of it.scene[kind] as { key: string }[]) {
      if (kind === 'creatures' && parties[i]!.has(key)) continue
      const other = known.get(key)
      // The same name twice in one file is said where that file is checked.
      if (other !== undefined && other !== it.name) faults.push(`Regions: "${key}" is the key of ${what} in ${other === '' ? 'this scene' : `"${other}"`} and in "${it.name}". Rename one of them.`)
      known.set(key, it.name)
    }
  }
  for (const kind of KEYED) twice([kind], `one of the ${kind}`)
  twice(ENDS, 'a passage, spot, camp or landmark')
  for (const it of there) for (const [name, faction] of Object.entries(it.scene.factions)) {
    const other = all.find((one) => one !== it && one.scene.factions[name] !== undefined && JSON.stringify(one.scene.factions[name]) !== JSON.stringify(faction))
    if (other) faults.push(`Regions: the faction "${name}" is described in two ways. Describe it once, or the same way everywhere.`)
  }
  return [...new Set(faults)]
}

/** For each file the heroes who stay out. The party is that of the scene itself, or of the first region that has one. */
function partyOf(scene: Scene, regions: readonly Scene[]): Set<string>[] {
  const parties = [scene, ...regions].map(ownParty)
  const first = parties.findIndex((party) => party.size > 0)
  return parties.map((party, i) => (i === first ? new Set() : party))
}

const made = new WeakMap<Scene, { from: (Scene | null)[]; whole: Scene }>()
/** The scene as it is played: with everything of its regions in it, and all things on top of its hills. Without either it is the same as before. Throws if regions do not fit together. */
export function joined(scene: Scene, find: FindScene): Scene {
  if (scene.regions.length === 0) return lifted(scene)
  const from = scene.regions.map((region) => find(region.scene))
  const old = made.get(scene)
  if (old && old.from.every((it, i) => it === from[i])) return old.whole
  const [fault] = regionFaults(scene, find)
  if (fault !== undefined) throw new Error(fault)
  const whole = lifted(join(scene, from as Scene[]))
  made.set(scene, { from, whole })
  return whole
}

function join(scene: Scene, regions: Scene[]): Scene {
  const names = new Set(scene.regions.map((region) => region.scene))
  const out = partyOf(scene, regions)
  const parts = [scene, ...regions].map((it, i) => moved(it, i === 0 ? [0, 0] : scene.regions[i - 1]!.at, out[i]!, names, i > 0))
  const every = <K extends keyof Scene>(key: K): Scene[K] => parts.flatMap((part) => part[key] as unknown[]) as Scene[K]
  const land = groundIn(scene, regions)
  const looks = parts.flatMap((part) => Object.entries(part.parts ?? {}))
  const factions = Object.assign({}, ...parts.map((part) => part.factions)) as Scene['factions']
  return {
    ...scene, regions: [], ...(land === undefined ? {} : { land }), ...(looks.length > 0 ? { parts: Object.fromEntries(looks) } : {}), factions,
    'music-areas': every('music-areas'), triggers: every('triggers'), territories: every('territories'), walls: every('walls'), props: every('props'), difficult: every('difficult'), ground: every('ground'), traps: every('traps'), creatures: every('creatures'), secrets: every('secrets'), spots: every('spots'), camps: every('camps'), landmarks: every('landmarks'),
    passages: every('passages'), hills: every('hills'), floors: every('floors'), stairs: every('stairs'), objects: every('objects'), links: every('links'), groups: every('groups'), patrols: every('patrols'), nights: every('nights'), places: every('places'), fights: every('fights'), items: every('items'),
  }
}

/** Undefined where one floor does for all of it. */
function groundIn({ floor, size, regions: places }: Scene, regions: readonly Scene[]): string | undefined {
  if (regions.every((it) => it.land === undefined && it.floor === floor)) return undefined
  const ground: JoinedGround = { floor, size, regions: regions.map((it, i) => ({ at: places[i]!.at, size: it.size, floor: it.floor, ...(it.land === undefined ? {} : { land: it.land }) })) }
  return groundText(ground)
}

/** A scene as a piece of a larger one. `gone`: who stays out. `within`: the files that ways do not need to lead to any more. */
function moved(scene: Scene, [dx, dy]: At, gone: ReadonlySet<string>, within: ReadonlySet<string>, region: boolean): Scene {
  const to = ([x, y]: readonly [number, number]): At => [x + dx, y + dy]
  const spot = ([x, y, height]: readonly [number, number, number]): [number, number, number] => [x + dx, y + dy, height]
  const square = (key: string) => to(key.split(',').map(Number) as At).join()
  const layered = (key: string) => { const [x, y, layer] = key.split(',').map(Number) as [number, number, number?]; return [x + dx, y + dy, ...(layer === undefined ? [] : [layer])].join() }
  const laid = <T extends { at?: At | undefined; squares: string[] }>(it: T): T => ({ ...it, ...(it.at ? { at: to(it.at) } : {}), squares: it.squares.map(layered) })
  const at = <T extends { at: At }>(it: T): T => ({ ...it, at: to(it.at) })
  const span = <T extends { from: At; to: At }>(it: T): T => ({ ...it, from: to(it.from), to: to(it.to) })
  const area = <T extends Pick<Territory, 'shapes' | 'squares' | 'outline'>>(it: T): T => ({ ...it, shapes: it.shapes.map(at), squares: it.squares.map(square), outline: it.outline.map(to) })
  const here = (keys: string[]) => keys.filter((key) => !gone.has(key))
  const coming = ({ raiders }: { raiders?: string[] | undefined }) => (raiders ? { raiders: here(raiders) } : {})
  const comingAll = <T extends NightRules>(it: T): T => ({ ...it, ...coming(it), ...(it.camps ? { camps: { ...it.camps, ...coming(it.camps) } } : {}) })
  const creatures = scene.creatures.filter((c) => !gone.has(c.key)).map(at)
  const { music, sound, danger, tags, comers, size: [width, height] } = scene
  // What a region says about all of itself counts for its piece of the larger scene.
  const country: Territory[] = region && (danger !== undefined || tags.length > 0 || comers !== undefined) ? [{ key: `region ${dx} ${dy}`, shapes: [{ at: [dx + width / 2, dy + height / 2], size: [width, height] }], squares: [], outline: [], ...(danger === undefined ? {} : { danger }), ...(tags.length > 0 ? { tags } : {}), ...(comers === undefined ? {} : { comers }) }] : []
  const around: MusicArea[] = region && (music || sound) ? [{ key: `region ${dx} ${dy}`, shapes: [{ at: [dx + width / 2, dy + height / 2], size: [width, height] }], music: music ?? {}, ...(sound ? { sound } : {}) }] : []
  return {
    ...scene, creatures,
    walls: scene.walls.map(span), stairs: scene.stairs.map(span),
    props: scene.props.map(at), secrets: scene.secrets.map(at), spots: scene.spots.map(at), camps: scene.camps.map((it) => ({ ...at(it), ...coming(it) })), landmarks: scene.landmarks.map(at), hills: scene.hills.map(at), floors: scene.floors.map(at),
    difficult: scene.difficult.map(square),
    ground: scene.ground.map(laid), traps: scene.traps.map((it) => ({ ...laid(it), ...(it.area ? { area: laid(it.area) } : {}) })),
    passages: scene.passages.filter((p) => !region || !within.has(p.to)).map(at),
    objects: scene.objects.map((it) => ({ ...('from' in it ? span(it) : at(it)), ...('target' in it && it.target ? { target: spot(it.target) } : {}) }) as typeof it),
    links: scene.links.map((it) => ({ ...it, from: spot(it.from), to: spot(it.to) })),
    groups: scene.groups.map((it) => ({ ...it, members: here(it.members) })).filter((it) => it.members.length > 0),
    patrols: scene.patrols.map((it) => ({ ...it, who: here(it.who), points: it.points.map(at) })).filter((it) => it.who.length > 0),
    // What counts for the whole scene counts for this piece of the larger one.
    nights: [...scene.nights].sort((a, b) => Math.sign(a.shapes.length) - Math.sign(b.shapes.length)).map((it) => ({ ...comingAll(it), shapes: it.shapes.length > 0 ? it.shapes.map(at) : region ? [{ at: [dx + width / 2, dy + height / 2] as At, size: [width, height] as At }] : [] })),
    places: scene.places.map((it) => ({ ...at(it), post: here(it.post) })),
    // "Always" means here, and not in every fight of the whole country.
    fights: region ? scene.fights.map((it) => ({ ...it, with: it.with ?? creatures.map((c) => c.key) })) : scene.fights,
    'music-areas': [...around, ...scene['music-areas'].map((it) => ({ ...it, shapes: it.shapes.map(at) }))],
    triggers: scene.triggers.map(area),
    // The smallest one counts first, so what the region says about all of itself comes last.
    territories: [...scene.territories.map((it) => ({ ...area(it), ...(it.nights ? { nights: comingAll(it.nights) } : {}) })), ...country],
  }
}

/** How far one sees over the edge of a region, in squares. */
const AROUND = 24
export interface Neighbour { file: string; name: string; at: At; size: At }
/**
 * A region with what lies around it, for whoever builds it. `whole`: the scene that joins them. The things of the neighbours come after those of the
 * region itself, and may lie below 0. Only for looking at: nobody can walk there.
 */
export function surrounded(scene: Scene, file: string, whole: Scene, find: FindScene): { scene: Scene; neighbours: Neighbour[] } {
  const own = whole.regions.find((region) => region.scene === file)
  if (!own) return { scene, neighbours: [] }
  const [width, height] = scene.size
  const near = ([x, y]: readonly number[], [wide, deep]: readonly number[] = [0, 0]) => x! + wide! > -AROUND && y! + deep! > -AROUND && x! < width + AROUND && y! < height + AROUND
  const beside = whole.regions.flatMap((region) => {
    const there = region.scene === file ? null : find(region.scene)
    const at: At = [region.at[0] - own.at[0], region.at[1] - own.at[1]]
    return there && near(at, there.size) ? [{ file: region.scene, there, at }] : []
  })
  const parts = [...beside.map(({ there, at }) => moved(there, at, new Set(), new Set(), true)), moved(whole, [-own.at[0], -own.at[1]], new Set(), new Set(), false)]
  const seen = <T extends object>(of: (part: Scene) => T[]): T[] => parts.flatMap(of).filter((it) => ('at' in it ? near(it.at as At) : 'from' in it && 'to' in it && (near(it.from as At) || near(it.to as At))))
  const ground: JoinedGround = { floor: scene.floor, size: scene.size, regions: [{ at: [0, 0], size: scene.size, floor: scene.floor, ...(scene.land === undefined ? {} : { land: scene.land }) }, ...beside.map(({ there, at }) => ({ at, size: there.size, floor: there.floor, ...(there.land === undefined ? {} : { land: there.land }) }))] }
  return {
    neighbours: beside.map(({ file: name, there, at }) => ({ file: name, name: there.name, at, size: there.size })),
    scene: lifted({
      ...scene, land: groundText(ground),
      walls: [...scene.walls, ...seen((p) => p.walls)], props: [...scene.props, ...seen((p) => p.props)], hills: [...scene.hills, ...parts.flatMap((p) => p.hills)], floors: [...scene.floors, ...seen((p) => p.floors)],
      stairs: [...scene.stairs, ...seen((p) => p.stairs)], objects: [...scene.objects, ...seen((p) => p.objects)], links: [...scene.links, ...seen((p) => p.links)],
      difficult: [...scene.difficult, ...parts.flatMap((p) => p.difficult).filter((key) => near(key.split(',').map(Number)))],
    }),
  }
}
