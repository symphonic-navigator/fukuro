// Where the quests of the journal can be gone on with: for marks on the map and for the arrow that shows the way. It says nothing the journal does not say.
import { findWay, placeNear, WALKER, type Location, type Way } from '@fukuro/world'
import type { JournalEntry } from '@fukuro/story'
import type { OtherScenes } from './check.ts'
import { passageShown, whereabouts } from './elsewhere.ts'
import { locationIn } from './ground.ts'
import { objectShown } from './run.ts'
import { isHidden } from './meet.ts'
import { marching, type RunDeps } from './run.ts'
import type { Scene, ScenePassage } from './scene.ts'
import { isOurs } from './sides.ts'
import type { StoryWorld } from './story.ts'

/** Nobody is shown the way. */
export const NO_QUEST = 'none'
/** The quest the player follows: the one they have picked, or else the first that is open, main quests before the others. */
export function followed(world: Pick<StoryWorld, 'following'>, journal: readonly JournalEntry[]): JournalEntry | null {
  const open = journal.filter((q) => q.status === 'active')
  if (world.following === NO_QUEST || world.following?.startsWith('pin:')) return null
  return open.find((q) => q.quest === world.following) ?? open.find((q) => q.main) ?? open.find((q) => q.partOf === undefined) ?? open[0] ?? null
}

/** A quest and everything that is a part of it, however deep. */
export function withParts(quest: JournalEntry, journal: readonly JournalEntry[]): JournalEntry[] {
  const all = [quest]
  for (const it of all) all.push(...journal.filter((q) => q.partOf === it.quest && !all.includes(q)))
  return all
}
/** What is to be done next. A part says it more closely than the quest it belongs to. */
export function nextOf(quest: JournalEntry, journal: readonly JournalEntry[]): string | null {
  const [own, ...parts] = withParts(quest, journal).filter((q) => q.status === 'active')
  return [...parts, ...(own ? [own] : [])].flatMap((q) => q.objectives).find((o) => o.status === 'open')?.text ?? null
}

export interface QuestGoal {
  quest: string
  main: boolean
  objective: string
  /** What the journal says there is to do. */
  text: string
  /** Who or what is there. */
  name: string
  at: Location
  /** It is somebody, and this is where they are right now. */
  who: string | null
  /** The goal is in another scene, and `at` is the way there. */
  passage: string | null
}
interface Found { name: string; at: Location; who: string | null }

const cell = ([x, y]: readonly [number, number]): [number, number] => [Math.floor(x) + 0.5, Math.floor(y) + 0.5]
/** Something of a scene file that stands still, by its key or by what of the story it opens. Without what only authors know. */
function placed(scene: Scene, where: string): { name: string; at: [number, number]; height?: number | undefined; secret?: string | undefined } | null {
  const spot = scene.spots.find((s) => s.key === where || s.opens === where)
  if (spot) return { ...spot, at: cell(spot.at) }
  const thing = [...scene.landmarks, ...scene.passages, ...scene.camps].find((it) => it.key === where)
  if (thing) return thing
  const object = scene.objects.find((o) => o.key === where)
  if (object) return { name: object.name ?? object.key, height: object.height, at: object.kind === 'door' ? [(object.from[0] + object.to[0]) / 2, (object.from[1] + object.to[1]) / 2] : object.at }
  const place = scene.places.find((p) => p.key === where)
  return place ? { name: place.name ?? place.key, at: place.at, height: place.height } : null
}
/** The keys a goal can name in this scene. */
export const goalKeys = (scene: Scene): string[] => [...scene.spots, ...scene.landmarks, ...scene.passages, ...scene.camps, ...scene.objects, ...scene.places, ...scene.creatures].map((it) => it.key)

function here(world: StoryWorld, deps: RunDeps, where: string): Found | null {
  const { scene, ground } = deps
  const id = where.startsWith('character.') ? world.creatures[where] : world.ids[where]
  if (id !== undefined) {
    const at = world.places[id]
    // Whoever comes along needs no mark, and nobody hears of those who lie in wait.
    if (!at || !world.game.creatures[id] || isOurs(world, id) || isHidden(world, deps, id) || (where.startsWith('character.') && !world.here.includes(where))) return null
    return { name: world.game.creatures[id].name, at, who: id }
  }
  const it = placed(scene, where)
  if (!it) return null
  const passage = scene.passages.find((p) => p.key === where)
  const object = scene.objects.find((o) => o.key === where)
  return (passage && !passageShown(passage, world.game)) || (object && !objectShown(object, world.game)) ? null : { name: it.name, at: locationIn(ground, it), who: null }
}
/** Is it in this other scene, as far as one can tell from here? */
function there(world: StoryWorld, scene: Scene, file: string, where: string): boolean {
  const [folder, key] = where.includes('/') ? [where.slice(0, where.lastIndexOf('/')), where.slice(where.lastIndexOf('/') + 1)] : [null, where]
  if (folder !== null && folder !== file) return false
  if (!key.startsWith('character.')) return goalKeys(scene).includes(key) || scene.spots.some((s) => s.opens === key)
  const left = world.left[file]
  if (left && (left.since !== null || left.run.here.includes(key))) return left.run.here.includes(key)
  // Nobody has been there yet, so everybody is where the scene puts them, unless the party has met them somewhere else.
  const id = world.creatures[key]
  const elsewhere = world.here.includes(key) || Object.values(world.left).some((l) => l.run.here.includes(key)) || (id !== undefined && (isOurs(world, id) || (whereabouts(world, id) ?? file) !== file))
  return !elsewhere && scene.creatures.some((c) => c.character === key && !c.away)
}
/** The way out of here that leads to it, over as few scenes as possible. */
function wayOut(world: StoryWorld, deps: RunDeps, where: string, others: OtherScenes): ScenePassage | null {
  const shown = (file: string, p: ScenePassage) => p.secret === undefined || (world.left[file]?.packed.secrets[p.secret]?.found ?? null) !== null
  const been = new Set([world.scene ?? ''])
  let edge = deps.scene.passages.filter((p) => passageShown(p, world.game)).map((first) => ({ first, file: first.to }))
  while (edge.length > 0) {
    const next: typeof edge = []
    for (const { first, file } of edge) {
      if (been.has(file)) continue
      been.add(file)
      const scene = others.find(file)
      if (!scene) continue
      if (there(world, scene, file, where)) return first
      next.push(...scene.passages.filter((p) => shown(file, p)).map((p) => ({ first, file: p.to })))
    }
    edge = next
  }
  return null
}

/** Where the open objectives of these quests can be done. An objective whose author has said nothing about it, or whose people are nowhere, has no goal. */
export function questGoals(world: StoryWorld, deps: RunDeps, journal: readonly JournalEntry[], others?: OtherScenes): QuestGoal[] {
  return journal.filter((q) => q.status === 'active').flatMap(({ quest, main, objectives }) => objectives.filter((o) => o.status === 'open').flatMap((o) => (o.where ?? []).flatMap((where): QuestGoal[] => {
    const goal = { quest, main, objective: o.id, text: o.text }
    const own = world.scene !== null && where.startsWith(`${world.scene}/`) ? where.slice(world.scene.length + 1) : where
    const found = here(world, deps, own)
    if (found) return [{ ...goal, ...found, passage: null }]
    const out = others ? wayOut(world, deps, where, others) : null
    return out ? [{ ...goal, name: out.name, at: locationIn(deps.ground, out), who: null, passage: out.key }] : []
  }))).filter((goal, i, all) => all.findIndex((g) => g.objective === goal.objective && g.at.x === goal.at.x && g.at.y === goal.at.y) === i)
}

export interface Guide { goal: QuestGoal; way: Way }
/** The nearest of these goals, by the way one has to walk. Doors do not matter: whoever is locked out still wants to know where to go. */
export function guideTo(world: StoryWorld, deps: RunDeps, goals: readonly QuestGoal[]): Guide | null {
  const from = world.places[marching(world, deps.content)[0] ?? '']
  if (!from) return null
  const walker = { ...WALKER, keys: deps.scene.objects.map((o) => o.key) }
  const now = { objects: world.objects }
  const guides = goals.flatMap((goal): Guide[] => {
    // Somebody or something may stand right there.
    const to = placeNear(deps.ground, goal.at, now, walker, { from, within: 4 }) ?? goal.at
    const way = findWay(deps.ground, from, to, now, walker)
    return way ? [{ goal, way }] : []
  })
  return guides.sort((a, b) => a.way.cost - b.way.cost)[0] ?? null
}

export interface Bearing { /** Where the way goes on from here, one square long. */ toward: [number, number]; /** Squares left to walk. */ left: number; /** Squares from here to the way. Whoever has strayed far needs a new one. */ off: number }
/** Which way to go, for somebody who walks along it: an arrow, a needle or a word can be made of it. `ahead`: how many squares further on it points, so that it does not turn with every little bend. */
export function bearing({ points }: Way, from: { x: number; y: number }, ahead = 3): Bearing {
  let best = { off: Infinity, next: points.length, x: from.x, y: from.y }
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const share = Math.min(1, Math.max(0, ((from.x - a.x) * dx + (from.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
    const [x, y] = [a.x + dx * share, a.y + dy * share]
    const off = Math.hypot(x - from.x, y - from.y)
    // Where the way crosses itself, what lies further on counts.
    if (off <= best.off) best = { off, next: i, x, y }
  }
  let [at, left, aim] = [{ x: best.x, y: best.y }, 0, null as { x: number; y: number } | null]
  for (const b of points.slice(best.next)) {
    const step = Math.hypot(b.x - at.x, b.y - at.y)
    if (aim === null && left + step >= ahead) { const share = (ahead - left) / (step || 1); aim = { x: at.x + (b.x - at.x) * share, y: at.y + (b.y - at.y) * share } }
    left += step
    at = { x: b.x, y: b.y }
  }
  const [dx, dy] = [(aim ?? at).x - from.x, (aim ?? at).y - from.y]
  const far = Math.hypot(dx, dy)
  return { toward: far < 0.01 ? [0, 0] : [dx / far, dy / far], left, off: Number.isFinite(best.off) ? best.off : 0 }
}
