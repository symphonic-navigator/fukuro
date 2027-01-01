// Who notices whom while nobody fights, and what people do who walk their rounds or have heard something.
// An enemy who notices the party begins the fight; this file only says so.
import { change, isWonOver, look, notice as noticeSecrets, space, type Secret, type World } from '@fukuro/rules'
import { CELLS, cutWay, findWay, hearing, layRound, LIGHTS, lightAt, roundAt, sees, shutAt, steer, WALKER, type Light, type Lighting, type LightSource, type Location, type Round } from '@fukuro/world'
import { squaresWith } from './fixtures.ts'
import { ambientOf, lampsOf, locationIn, standIn } from './ground.ts'
import { withHouses } from './houses.ts'
import { isLost, keepOut } from './party.ts'
import type { Scene, SceneCreature, SceneObject, ScenePatrol } from './scene.ts'
import { BEATS_PER_ROUND } from './beats.ts'
import { groundLies, shutFor } from './underfoot.ts'
import { stopAtTraps, trapsNear, unknownTraps } from './traps.ts'
import { freePlace, marching, placeAt, SETTINGS, walkerOf, type Draft, type Place, type RunDeps, type RunEvent, type RunSettings } from './run.ts'
import { HEROES, isFoe, isOurs } from './sides.ts'
import type { StoryWorld } from './story.ts'

/** How often they look, in beats. */
const GLANCE = 5
/** By how much Perception has to win to know, and not only to suspect. */
const SURE = 5
/** Three rounds of looking around, then they calm down. */
const SEARCHING = 3 * BEATS_PER_ROUND
/** Dice are kept for a minute. */
const KEPT = 10
/** Whoever walks behind somebody else keeps this distance, in beats. */
const BEHIND = 9
const STROLL = 6 / BEATS_PER_ROUND
const SECOND = BEATS_PER_ROUND / 6
/** Within so many feet nobody has to look twice, and within so many it takes half as long. */
const PLAIN = 10
const NEAR = 30
/** So sure they have to be to come and look. */
const HALF = 0.5
/** What is left of a look fades so fast, each second. */
const FADES = 0.35
/** Enemies so close to each other are one group, in feet. */
const GROUP = 40

/** The settings, and what this scene says otherwise. */
export const settingsOf = (deps: RunDeps): RunSettings => ({ ...SETTINGS, ...deps.settings, ...deps.scene.noise })
export const timeOf = (world: StoryWorld): number => world.game.clock * BEATS_PER_ROUND + world.beat

// ---- light ----

/** All the light there is: that of the scene, its lamps, and what people carry. */
export function lightOf(world: StoryWorld, { scene, ground, content }: RunDeps): Lighting {
  const carried = look(world.game, content, (w) => Object.entries(world.places).flatMap(([id, at]): LightSource[] => {
    const feet = world.game.creatures[id] ? Number(w.rule(id, 'sheds-light')) : 0
    return feet > 0 ? [{ at, feet }] : []
  }))
  return { ...ambientOf(scene, content), sources: [...lampsOf(ground), ...carried] }
}

// ---- seeing and hearing ----

export interface Regard {
  feet: number
  /** Plain: nothing hides them. Hidden: they can be found by somebody with sharp eyes. */
  sight: 'plain' | 'hidden' | 'none'
  why: 'light' | 'cover' | 'back' | 'dark' | 'wall' | 'far' | null
}
/** How a place appears to somebody. Whoever looks around has no back. */
export function regard(w: World, world: StoryWorld, deps: RunDeps, observer: string, at: Location, lighting: Lighting, around = false): Regard {
  const { ground } = deps
  const { sight, backs } = settingsOf(deps)
  const eye = world.places[observer]!
  const [dx, dy] = [at.x - eye.x, at.y - eye.y]
  const feet = Math.hypot(dx, dy, (ground.heightAt(at) - eye.height) / 5) * 5
  const none = (why: Regard['why']): Regard => ({ feet, sight: 'none', why })
  if (feet > sight || w.rule(observer, 'blind')) return none('far')
  const angle = (eye.facing * Math.PI) / 180
  const behind = backs && !around && feet > 3 && dx * Math.sin(angle) + dy * Math.cos(angle) < 0
  const line = sees(ground, eye, at, { objects: world.objects })
  if (line === 'blocked') return none('wall')
  const light: Light = feet <= Number(w.rule(observer, 'darkvision')) ? 'normal' : lightAt(ground, at, lighting, { objects: world.objects })
  if (light === 'dark') return none('dark')
  const dim = light === 'dim' && !w.rule(observer, 'low-light-vision')
  if (dim && feet > sight / 2) return none('light')
  if (behind) return none('back')
  if (dim) return { feet, sight: 'hidden', why: 'light' }
  return line === 'cover' ? { feet, sight: 'hidden', why: 'cover' } : { feet, sight: 'plain', why: null }
}
/** What a guard overlooks, for a hero who sneaks: where it looks, how far, and what it knows. */
export interface Gaze { id: string; at: Place; feet: number; around: boolean; level: 'none' | 'suspicious' | 'aware' }
export function gazes(world: StoryWorld, deps: RunDeps, near: readonly string[], feet = 80): Gaze[] {
  const { sight, backs } = settingsOf(deps)
  return watchers(world, deps).filter((id) => !isHidden(world, deps, id) && near.some((n) => { const [a, b] = [world.places[n], world.places[id]!]; return a && Math.hypot(a.x - b.x, a.y - b.y) * 5 <= feet })).map((id) => {
    const notices = Object.values(world.notices[id] ?? {})
    return { id, at: world.places[id]!, feet: sight, around: !backs, level: notices.some((n) => n.level === 'aware') ? 'aware' : notices.length > 0 ? 'suspicious' : 'none' }
  })
}
/** Enemies of the party who could notice it. */
export const watchers = (world: StoryWorld, deps: RunDeps): string[] =>
  look(world.game, deps.content, (w) => Object.keys(world.places).filter((id) => world.game.creatures[id] && !isOurs(world, id) && isFoe(world, deps, id) && w.isUp(id) && Boolean(w.rule(id, 'can-act')) && !isWonOver(w, id, HEROES))).sort()
export const isHidden = (world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, id: string): boolean => {
  if (world.spotted.includes(id)) return false
  return scene.creatures.some((c) => world.ids[c.key] === id && (c.hides || posed(world, scene, c) !== undefined) && (c.tell === undefined || (world.game.secrets[c.tell]?.found ?? null) === null))
}
type Chest = Extract<SceneObject, { kind: 'chest' }>
/** The chest a creature of the scene passes for, as long as nobody has seen through it. */
const posed = (world: StoryWorld, scene: Scene, entry: SceneCreature | undefined): Chest | undefined =>
  entry?.['poses-as'] === undefined || world.objects[entry['poses-as']] === 'gone' ? undefined : scene.objects.find((o): o is Chest => o.kind === 'chest' && o.key === entry['poses-as'])
export const posesAs = (world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, id: string): Chest | undefined => posed(world, scene, scene.creatures.find((c) => world.ids[c.key] === id))
/** Whoever has posed as a thing and does not know yet that anybody has seen through it. It goes on lying there: nothing it sees or hears makes it stir. */
export const liesStill = (world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, id: string): boolean =>
  scene.creatures.some((c) => c['poses-as'] !== undefined && world.ids[c.key] === id) && Object.keys(world.notices[id] ?? {}).length === 0
/** The thing is gone, and in its place there is a creature. */
function unmask(draft: Draft, id: string, chest: Chest): void {
  const { world, deps } = draft
  draft.setObject(chest.key, 'gone', null)
  world.places[id] = freePlace(world, deps, id, locationIn(deps.ground, chest), chest.turn)
  if (!world.spotted.includes(id)) world.spotted.push(id)
}
/** Somebody lays a hand on a chest that is none. That is the moment it has waited for. `armed`: they strike it, and so they are ready for anything. */
export function touchPoser(draft: Draft, key: string, who: string, armed: boolean): boolean {
  const { world, deps: { scene, content } } = draft
  const entry = scene.creatures.find((c) => c['poses-as'] === key)
  const id = entry && world.ids[entry.key]
  const chest = posed(world, scene, entry)
  if (!id || !chest || !world.places[id] || !look(world.game, content, (w) => w.isUp(id))) return false
  unmask(draft, id, chest)
  const { x, y, layer } = world.places[who]!
  world.notices[id] = { ...world.notices[id], [who]: { level: 'aware', at: { x, y, layer }, since: draft.time } }
  nowKnows(draft, id, who, !armed)
  return true
}
/** Whether a hero sees through somebody who poses as a thing: by the marks it leaves, or by a sharp look. */
function seeThrough(draft: Draft, heroes: readonly string[]): void {
  const { world, deps } = draft
  for (const id of watchers(world, deps)) {
    const chest = posesAs(world, deps, id)
    if (!chest) continue
    const { ambush } = settingsOf(deps)
    const by = !isHidden(world, deps, id) ? heroes[0] : heroes.find((hero) => {
      const [at, there] = [world.places[hero]!, world.places[id]!]
      if (Math.hypot(at.x - there.x, at.y - there.y) * 5 > ambush) return false
      const { feet, sight } = look(world.game, deps.content, (w) => regard(w, world, deps, hero, there, lightOf(world, deps), true))
      return sight !== 'none' && throwFor(draft, hero, 'perception', id) - Math.floor(feet / 10) >= throwFor(draft, id, 'disguise')
    })
    if (by === undefined) continue
    unmask(draft, id, chest)
    draft.events.push({ type: 'spotted', who: id, by })
  }
}
const isAbsorbed = (world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, id: string): boolean => scene.creatures.some((c) => c.absorbed && world.ids[c.key] === id)
/** Those who know nothing at all of the party. */
export const unawareOf = (world: StoryWorld, ids: readonly string[]): string[] => ids.filter((id) => Object.keys(world.notices[id] ?? {}).length === 0)

/** Seconds until an enemy so many feet away is sure of somebody in plain sight. */
export const timeToNotice = (feet: number, sure: number): number => (feet <= PLAIN ? 0 : feet <= NEAR ? sure / 2 : sure)
/** How full the eye of an enemy is, 0 to 1. Whoever has only heard something is half sure. */
export const eyeOf = (world: StoryWorld, id: string): number => {
  const notices = Object.values(world.notices[id] ?? {})
  return notices.some((n) => n.level === 'aware') ? 1 : Math.max(notices.length > 0 ? HALF : 0, world.eyes[id] ?? 0)
}
/** One look around by everybody. Says whether somebody has noticed the party, or the party somebody new: time stops there. `beats`: since the last one. */
export function watch(draft: Draft, beats = GLANCE): boolean {
  const { world, deps } = draft
  const all = marching(world, deps.content)
  if (all.length === 0) return false
  findSecrets(draft, all)
  seeThrough(draft, all)
  // Nobody raises an alarm because of somebody who takes no part.
  const out = keepOut(world.game, deps.content, all)
  const heroes = all.filter((id) => !out.has(id))
  const observers = watchers(world, deps).filter((id) => !liesStill(world, deps, id))
  const { sight, steps, sneaking, ambush, sure, sighting } = settingsOf(deps)
  const reach = Math.max(sight, steps, sneaking)
  const lighting = lightOf(world, deps)
  const now = { objects: world.objects }
  let found = false
  /** Who looks at whom, and is not sure yet. */
  const looks = new Map<string, { hero: string; feet: number }>()
  for (const hero of heroes) {
    const at = world.places[hero]!
    const close = observers.filter((id) => { const p = world.places[id]!; return Math.hypot(p.x - at.x, p.y - at.y) * 5 <= reach })
    if (close.length === 0) continue
    const tiptoe = world.sneaking.includes(hero)
    const heard = hearing(deps.ground, at, tiptoe ? sneaking : steps, now)
    for (const id of close) {
      const known = world.notices[id]?.[hero]
      if (known?.level === 'aware') continue
      const hidden = isHidden(world, deps, id)
      // Whoever was one of them until now need not turn round to know that they are there.
      const { feet, sight: seen } = look(world.game, deps.content, (w) => regard(w, world, deps, id, at, lighting, hidden || world.errands[id]?.do === 'search' || isLost(world.game, id)))
      if (hidden) {
        // The heroes look too, and their dice are thrown before the trap is sprung.
        const back = look(world.game, deps.content, (w) => regard(w, world, deps, hero, world.places[id]!, lighting, true))
        if (back.sight !== 'none' && throwFor(draft, hero, 'perception', id) - Math.floor(back.feet / 10) >= throwFor(draft, id, 'stealth')) {
          world.spotted.push(id)
          draft.events.push({ type: 'spotted', who: id, by: hero })
        }
        if (seen === 'none' || feet > ambush) continue
      }
      const ears = !isAbsorbed(world, deps, id) && heard(world.places[id]!) < Infinity
      let level: 'suspicious' | 'aware' | null = null
      if (seen === 'plain') level = 'aware'
      else if (!tiptoe) level = seen === 'hidden' ? 'aware' : ears && (moves(draft, hero) || known) ? 'suspicious' : null
      else if (seen === 'hidden' || ears) {
        const more = throwFor(draft, id, 'perception', hero) - Math.floor(feet / 10) - throwFor(draft, hero, 'stealth')
        // Ears alone tell that somebody is there, not who.
        level = more < 0 ? null : more >= SURE && seen === 'hidden' ? 'aware' : 'suspicious'
      }
      if (!level) continue
      if (level === 'aware' && !hidden && timeToNotice(feet, sure) > 0) {
        if (feet < (looks.get(id)?.feet ?? Infinity)) looks.set(id, { hero, feet })
        continue
      }
      world.notices[id] = { ...world.notices[id], [hero]: { level, at: { x: at.x, y: at.y, layer: at.layer }, since: draft.time } }
      if (level === 'aware') {
        found = true
        nowKnows(draft, id, hero, hidden && isHidden(world, deps, id))
        break
      }
      if (!known) draft.events.push({ type: 'suspects', by: id, who: hero })
      if (!hidden) goAndSee(draft, id, at, !known)
    }
    if (found) break
  }
  if (!found) found = lookLonger(draft, looks, sure, beats)
  const news = sighting ? comeInSight(draft, heroes, lighting) : null
  if (news && !found) draft.events.push(news)
  return found || news !== null
}
function nowKnows(draft: Draft, id: string, hero: string, ambush: boolean): void {
  const { world } = draft
  delete world.errands[id]
  delete world.walks[id]
  turn(draft, id, world.places[hero]!)
  draft.events.push({ type: 'noticed', by: id, who: hero, ambush })
}
/** The eyes of those who look at somebody fill up, and those of all others empty again. Says whether somebody is sure. */
function lookLonger(draft: Draft, looks: ReadonlyMap<string, { hero: string; feet: number }>, sure: number, beats: number): boolean {
  const { world } = draft
  for (const id of Object.keys(world.eyes)) {
    if (looks.has(id)) continue
    const left = world.eyes[id]! - (FADES * beats) / SECOND
    if (left > 1e-9) world.eyes[id] = left
    else delete world.eyes[id]
  }
  for (const [id, { hero, feet }] of looks) {
    const full = Math.min(1, eyeOf(world, id) + beats / SECOND / timeToNotice(feet, sure))
    const known = world.notices[id]?.[hero]
    const { x, y, layer } = world.places[hero]!
    world.eyes[id] = full
    if (full < HALF) continue
    const level = full > 1 - 1e-9 ? 'aware' : 'suspicious'
    world.notices[id] = { ...world.notices[id], [hero]: { level, at: { x, y, layer }, since: draft.time } }
    if (level === 'aware') {
      nowKnows(draft, id, hero, false)
      return true
    }
    if (!known) draft.events.push({ type: 'suspects', by: id, who: hero, sees: true })
    goAndSee(draft, id, { x, y, layer }, !known)
  }
  return false
}
/** Enemies in sight whom the party has not been told of yet. */
function comeInSight({ world, deps }: Draft, heroes: readonly string[], lighting: Lighting): Extract<RunEvent, { type: 'sighted' }> | null {
  const seen = foesInSight(world, deps, heroes, lighting)
  const fresh = seen.filter((id) => !world.sighted.includes(id))
  if (fresh.length === 0) return null
  const far = (a: string, b: string) => { const [p, q] = [world.places[a]!, world.places[b]!]; return Math.hypot(p.x - q.x, p.y - q.y) * 5 }
  // Whoever comes round the corner a moment after the others of the group is no news.
  const told = watchers(world, deps).filter((id) => world.sighted.includes(id))
  const old = fresh.every((f) => told.some((id) => far(id, f) <= GROUP))
  world.sighted.push(...fresh)
  if (old) return null
  const who = [...heroes].sort((a, b) => Math.min(...fresh.map((f) => far(a, f))) - Math.min(...fresh.map((f) => far(b, f))))[0]!
  return { type: 'sighted', foes: fresh, who }
}
const moves = ({ world, before }: Draft, id: string): boolean => { const [a, b] = [before[id], world.places[id]]; return a !== undefined && b !== undefined && Math.hypot(a.x - b.x, a.y - b.y) > 0.01 }
function turn({ world }: Draft, id: string, to: Location): void {
  const at = world.places[id]!
  if (Math.hypot(to.x - at.x, to.y - at.y) > 0.01) world.places[id] = { ...at, facing: Math.round((Math.atan2(to.x - at.x, to.y - at.y) * 180) / Math.PI) }
}
/** The dice of one creature for noticing or for hiding. They lie until a minute has passed. What counts only against `about`, such as a favored enemy, comes on top: the dice are the same for all. */
function throwFor(draft: Draft, id: string, skill: 'perception' | 'stealth' | 'disguise', about?: string): number {
  const { total } = diceFor(draft, id, skill)
  return about === undefined ? total : total + look(draft.world.game, draft.deps.content, (w) => w.stat(id, `skill.${skill}`, { target: about }).total - w.stat(id, `skill.${skill}`).total)
}
function diceFor(draft: Draft, id: string, skill: 'perception' | 'stealth' | 'disguise'): { total: number; clock: number } {
  const { world, deps } = draft
  const key = `${id} ${skill}`
  const old = world.rolls[key]
  if (old && world.game.clock - old.clock < KEPT) return old
  const done = change(world.game, deps.content, (w) => w.skillCheck(id, skill, 0, { unseen: true, ...(skill === 'disguise' ? { tags: ['posing'] } : {}) }).total)
  world.game = done.state
  return (world.rolls[key] = { total: done.result, clock: world.game.clock })
}
/** Whoever is this close, in feet, looks around with the one who sees something. Only where everybody has one try at each level. */
const COMPANY = 30
/** Hidden things in passing, as soon as a hero stands on another square. */
/** Traps are looked for before each step onto another square: whoever could have seen one does not walk into it between two looks around. */
export function lookOut(draft: Draft): void {
  const heroes = marching(draft.world, draft.deps.content)
  if (trapsNear(draft, heroes)) findSecrets(draft, heroes)
}
/** Somewhere in the square of a hidden thing. One in the middle of a wall shows nothing of itself: then the squares decide. */
const CORNERS = [0.5, 0.15, 0.85]
function inView(ground: RunDeps['ground'], from: Location, secret: Secret, spots: ReadonlyMap<string, Location>, now: { objects: StoryWorld['objects'] }): boolean {
  return [secret.at, ...(secret.around ?? [])].some((square) => {
    const height = ground.heightAt(spots.get(space.keyOf(square)) ?? { x: square.x + 0.5, y: square.y + 0.5, layer: square.layer })
    const free = CORNERS.flatMap((dx) => CORNERS.flatMap((dy): Location[] => {
      const [x, y] = [square.x + dx, square.y + dy]
      const cell = Math.floor(y * CELLS) * ground.width + Math.floor(x * CELLS)
      return ground.blocksOf(cell).some((b) => b.sight && b.bottom < height + 5 && b.top > height + 2) ? [] : [{ x, y, layer: square.layer }]
    }))
    return free.length === 0 || free.some((at) => sees(ground, from, at, now) !== 'blocked')
  })
}
function findSecrets(draft: Draft, heroes: readonly string[]): void {
  const { world, deps: { ground, content } } = draft
  if (!Object.values(world.game.secrets).some((s) => s.found === null)) return
  const moved = heroes.filter((id) => moves(draft, id))
  if (moved.length === 0) return
  const { map: plain, squareOf, spots } = squaresWith(ground, world.objects)
  const map = settingsOf(draft.deps).throughDoors ? plain : withHouses(ground, plain)
  const now = { objects: world.objects }
  const at = (id: string) => (world.places[id] ? squareOf(world.places[id]!) : null)
  const far = (a: string, b: string) => { const [p, q] = [world.places[a]!, world.places[b]!]; return Math.hypot(p.x - q.x, p.y - q.y) * 5 }
  const done = change(world.game, content, (w) => { for (const id of moved) { const from = at(id); if (from) noticeSecrets(w, id, { from: [from], map, at, company: heroes.filter((other) => far(id, other) <= COMPANY), view: (secret) => inView(ground, world.places[id]!, secret, spots, now) }) } })
  const unknown = unknownTraps(world.game)
  world.game = done.state
  for (const event of done.events) draft.events.push({ type: 'rules', event })
  stopAtTraps(draft, unknown)
}

// ---- rounds, and what interrupts them ----

const laid = new WeakMap<ScenePatrol, Round | null>()
/** The round a patrol walks, or null if there is no way. */
export function roundOf({ scene, ground }: Pick<RunDeps, 'scene' | 'ground'>, patrol: ScenePatrol): Round | null {
  let round = laid.get(patrol)
  if (round === undefined) {
    const points = patrol.points.map((p) => ({ at: standIn(ground, p), wait: p.wait * 10, ...(p.do === 'stand' ? {} : { does: p.do }) }))
    laid.set(patrol, (round = layRound(ground, { route: patrol.route, pace: patrol.pace / 5 / BEATS_PER_ROUND, points }, { objects: Object.fromEntries(scene.objects.map((o) => [o.key, o.state])) })))
  }
  return round
}
/** Where a member of a patrol is after so many beats on the way. */
function stationOf(deps: RunDeps, round: Round, beat: number, index: number): Place {
  const on = roundAt(round, beat - index * BEHIND)
  const { ground } = deps
  if (on.climbs) return { ...on.at, height: ground.heightAt(on.climbs.from) + (ground.heightAt(on.climbs.to) - ground.heightAt(on.climbs.from)) * on.climbs.share, facing: on.facing }
  const looks = on.does === 'look-around' ? on.facing + Math.round(70 * Math.sin(beat / 12)) : on.facing
  if (index === 0) return placeAt(ground, on.at, looks)
  // Beside each other, so that nobody stands inside somebody else during a rest.
  const angle = ((on.facing + 90) * Math.PI) / 180
  return placeAt(ground, steer(ground, on.at, [Math.sin(angle), Math.cos(angle)], 0.9 * Math.ceil(index / 2) * (index % 2 ? 1 : -1) || 0, { objects: {} }, { ...WALKER, opens: true }), looks)
}
export function patrolOf(world: StoryWorld, { scene }: Pick<RunDeps, 'scene'>, id: string): { patrol: ScenePatrol; index: number } | null {
  for (const patrol of scene.patrols) { const index = patrol.who.findIndex((key) => world.ids[key] === id); if (index >= 0) return { patrol, index } }
  return null
}
/** Puts everybody who walks a round where the clock says. */
export function setOut(world: StoryWorld, deps: RunDeps): void {
  world.watched = timeOf(world)
  for (const patrol of deps.scene.patrols) {
    const round = roundOf(deps, patrol)
    world.patrols[patrol.key] ??= world.watched
    if (round) patrol.who.forEach((key, i) => { const id = world.ids[key]; if (id && world.places[id]) world.places[id] = stationOf(deps, round, timeOf(world) - world.patrols[patrol.key]!, i) })
  }
}
/** One beat for everybody who is not with the party: they walk their rounds, go to look, and come back. `except`: those who are in a fight. */
export function keepWatch(draft: Draft, except: ReadonlySet<string> = new Set()): void {
  const { world, deps } = draft
  const { ground, content } = deps
  const now = draft.time
  const passed = now - world.watched
  if (passed <= 0) return
  // Rest, a journey, a long talk: nobody has watched them meanwhile. By now they are calm again.
  const long = passed > 2
  if (long) {
    for (const [id, errand] of Object.entries(world.errands)) if (!except.has(id)) { world.places[id] = errand.home; delete world.walks[id] }
    if (passed > SEARCHING) { world.errands = {}; world.notices = {}; world.eyes = {}; world.sneaking = world.sneaking.slice() }
  }
  world.watched = now
  const lies = groundLies(world)
  const shut = (id: string, from: Location, to: Location) => {
    if (!lies) return false
    const around = { objects: world.objects, effects: shutFor(world, deps, [id]) }
    return shutAt(ground, to, around).length > 0 && shutAt(ground, from, around).length === 0
  }
  for (const patrol of deps.scene.patrols) {
    const round = roundOf(deps, patrol)
    const members = patrol.who.map((key) => world.ids[key]).filter((id): id is string => id !== undefined && world.places[id] !== undefined && !world.game.creatures[id]!.dead)
    if (!round || members.length === 0) continue
    world.patrols[patrol.key] ??= now - passed
    const free = members.filter((id) => !except.has(id) && !world.errands[id])
    const lead = free[0] === undefined ? -1 : members.indexOf(free[0])
    // The round waits for whoever has gone to look.
    if (free.length === 0 || lead > 0 && members.some((id) => world.errands[id])) { world.patrols[patrol.key] = world.patrols[patrol.key]! + passed; continue }
    const walked = now - passed - world.patrols[patrol.key]!
    if (long) {
      const shut = round.doors.filter((d) => walked < d.beat && d.beat <= walked + passed || passed >= round.beats || d.beat + round.beats <= walked + passed).sort((a, b) => a.beat - b.beat)
      for (const door of shut) {
        if (world.objects[door.object] === 'closed') draft.setObject(door.object, 'open', free[0]!)
        else if (world.objects[door.object] === 'locked') { world.patrols[patrol.key] = now - door.beat; break }
      }
    }
    const next = members.map((_, i) => stationOf(deps, round, now - world.patrols[patrol.key]!, i))
    const stopped = !long && members.some((id, i) => {
      if (!free.includes(id)) return false
      const [from, to] = [world.places[id]!, next[i]!]
      const far = Math.hypot(to.x - from.x, to.y - from.y)
      if (far < 1e-4) return false
      if (from.layer === to.layer && !draft.openAhead(id, from, { x: to.x + ((to.x - from.x) / far) * 0.6, y: to.y + ((to.y - from.y) / far) * 0.6, layer: to.layer }, [])) return true
      // Nobody walks their round through a fire.
      if (shut(id, from, to)) return true
      // Somebody stands in the way: they wait until the way is free.
      return Object.entries(world.places).some(([other, p]) => !members.includes(other) && p.layer === to.layer && Math.hypot(p.x - to.x, p.y - to.y) < 0.7 && Math.hypot(p.x - to.x, p.y - to.y) < Math.hypot(p.x - from.x, p.y - from.y) && world.game.creatures[other] !== undefined && !look(world.game, content, (w) => space.isUnderfoot(w, other)))
    })
    if (stopped) world.patrols[patrol.key] = world.patrols[patrol.key]! + passed
    else for (const id of free) world.places[id] = next[members.indexOf(id)]!
  }
  for (const [id, errand] of Object.entries(world.errands)) {
    if (except.has(id)) continue
    if (!world.places[id] || world.game.creatures[id]?.dead) { delete world.errands[id]; continue }
    if (errand.do === 'search') {
      if (now < errand.until) { world.places[id] = { ...world.places[id]!, facing: world.places[id]!.facing + (now % 4 === 0 ? 11 : 0) }; continue }
      // Nothing there. Back to work, and calm again.
      if (world.notices[id]) draft.events.push({ type: 'calms', by: id })
      delete world.notices[id]
      delete world.eyes[id]
      const way = findWay(ground, world.places[id]!, errand.home, { objects: world.objects, effects: shutFor(world, deps, [id]) }, walkerOf(world.game, content, id))
      world.errands[id] = { ...errand, do: 'return' }
      // Behind a fire they wait until it is out.
      if (way?.through) { world.errands[id] = { ...errand, until: now + SEARCHING }; continue }
      if (way) world.walks[id] = { way, spent: 0, pace: STROLL }
    }
    if (world.walks[id]) { draft.walkOn(id, world.walks[id].pace ?? STROLL, []); if (world.walks[id]) continue }
    if (errand.do === 'look') world.errands[id] = { ...errand, do: 'search', until: now + SEARCHING }
    if (world.errands[id]!.do === 'return') {
      if (Math.hypot(world.places[id]!.x - errand.home.x, world.places[id]!.y - errand.home.y) < 0.5) world.places[id] = errand.home
      delete world.errands[id]
    }
  }
}
/** Somebody has seen or heard something: they turn to it, and go to look. */
export function goAndSee(draft: Draft, id: string, to: Location, startled = true): void {
  const { world, deps: { ground, content } } = draft
  const at = world.places[id]!
  const old = world.errands[id]
  if (old && !startled && old.do !== 'return' && Math.hypot(old.to.x - to.x, old.to.y - to.y) < 1.5) return
  const home = old?.home ?? { ...at }
  turn(draft, id, to)
  const found = findWay(ground, at, freePlace(world, draft.deps, id, to), { objects: world.objects, effects: shutFor(world, draft.deps, [id]) }, walkerOf(world.game, content, id))
  const way = found?.through ? cutWay(found, found.through.spent) : found
  world.errands[id] = { do: way ? 'look' : 'search', to: { x: to.x, y: to.y, layer: to.layer }, home, left: old?.left ?? draft.time, until: draft.time + SEARCHING }
  if (way) world.walks[id] = { way, spent: 0, pace: STROLL }
  else delete world.walks[id]
}
/** How much further than an enemy can notice somebody one keeps an eye open for it, in feet. */
const EARLY = 15
/** An enemy the party can see, or one who has grown suspicious: no moment to hurry. Whoever lies in wait or stands in the dark is not given away. */
export function nearDanger(world: StoryWorld, deps: RunDeps): boolean {
  const foes = watchers(world, deps).filter((id) => !isHidden(world, deps, id))
  if (foes.length === 0) return false
  const heroes = marching(world, deps.content)
  if (foes.some((id) => heroes.some((hero) => world.notices[id]?.[hero]))) return true
  return foesInSight(world, deps, heroes, lightOf(world, deps)).length > 0
}
/** Enemies the party can see: a little further than they can notice the party. */
export function foesInSight(world: StoryWorld, deps: RunDeps, heroes: readonly string[] = marching(world, deps.content), lighting: Lighting = lightOf(world, deps)): string[] {
  const now = { objects: world.objects }
  const far = (settingsOf(deps).sight + EARLY) / 5
  return watchers(world, deps).filter((id) => {
    if (isHidden(world, deps, id)) return false
    const at = world.places[id]!
    return heroes.some((hero) => { const eye = world.places[hero]!; return Math.hypot(at.x - eye.x, at.y - eye.y) <= far && sees(deps.ground, eye, at, now) !== 'blocked' }) && lightAt(deps.ground, at, lighting, now) !== 'dark'
  })
}
export const looksNow = (draft: Draft): boolean => draft.time % GLANCE === 0
/** What the light is like where somebody stands, for the display. */
export const lightWhere = (world: StoryWorld, deps: RunDeps, id: string): Light => (world.places[id] ? lightAt(deps.ground, world.places[id], lightOf(world, deps), { objects: world.objects }) : LIGHTS[2])
/** Squares guards look at, for a hero who sneaks. Watched: plainly in sight. Glimpsed: one can stay hidden there, with luck. */
export function watchedSquares(world: StoryWorld, deps: RunDeps, near: string, feet = 80): { watched: string[]; glimpsed: string[] } {
  const middle = world.places[near]
  if (!middle) return { watched: [], glimpsed: [] }
  const { ground, content, scene } = deps
  const lighting = lightOf(world, deps)
  const seen = new Map<string, 'plain' | 'hidden'>()
  const guards = gazes(world, deps, [near], feet)
  const r = Math.ceil(feet / 5 / 2)
  look(world.game, content, (w) => {
    for (const { id } of guards) for (let y = Math.max(0, Math.floor(middle.y) - r); y <= Math.min(scene.size[1] - 1, Math.floor(middle.y) + r); y++) for (let x = Math.max(0, Math.floor(middle.x) - r); x <= Math.min(scene.size[0] - 1, Math.floor(middle.x) + r); x++) {
      const at = ground.locate(x + 0.5, y + 0.5, middle.height)
      if (!at) continue
      const key = at.layer === 0 ? `${x},${y}` : `${x},${y},${at.layer}`
      if (seen.get(key) === 'plain') continue
      const { sight } = regard(w, world, deps, id, at, lighting, world.errands[id]?.do === 'search')
      if (sight !== 'none') seen.set(key, sight)
    }
  })
  const of = (what: 'plain' | 'hidden') => [...seen].filter(([, s]) => s === what).map(([key]) => key)
  return { watched: of('plain'), glimpsed: of('hidden') }
}
