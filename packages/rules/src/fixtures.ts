// Things that stand in a fight: levers, barrels, catapults. They can be used, and some can be broken.
import { areaOf, aimProblem, perform, rangeSquares, type Aim } from './actions.ts'
import { fight, mainWeapon, profile, provoke, weaponNames, weaponsOf } from './combat.ts'
import { facesOf, goodFaces, type Roll } from './faces.ts'
import { stack, type CountedPart, type Part } from './bonus.ts'
import { parseDice } from './expr.ts'
import type { Action, Json } from './schema.ts'
import * as space from './space.ts'
import { touchThing } from './traps.ts'
import type { Fixture, Point } from './state.ts'
import type { Content } from './content.ts'
import type { DamageWork } from './moments.ts'
import type { World } from './world.ts'

export const BROKEN = 'broken'

export const squaresOfFixture = (thing: Fixture): Point[] => thing.squares.map(space.fromKey)
/** The things this creature knows of. */
export function fixturesFor(w: World, id: string): [string, Fixture][] {
  const { side } = w.creature(id)
  return Object.entries(fight(w).fixtures).filter(([, thing]) => thing.sides === null || thing.sides.includes(side))
}
const known = (w: World, id: string, thing: string): Fixture | null => fixturesFor(w, id).find(([key]) => key === thing)?.[1] ?? null
/** What comes after its state, if somebody uses it now; null if nothing does. */
export function nextState(thing: Fixture): string | null {
  const { use } = thing
  if (!use || thing.state === BROKEN || (use.uses !== undefined && use.uses < 1)) return null
  return use.next ? (use.next[thing.state] ?? null) : thing.state
}
export const isNextTo = (w: World, id: string, thing: Fixture, at?: Point): boolean => space.isAdjacent(space.map(w), space.squaresOf(w, id, at), squaresOfFixture(thing))

/** What a thing does is worked out as if whoever uses it did it, but from where the thing stands or at the place it is made for. */
const deed = (w: World, actor: string, action: Action) => {
  const casterLevel = w.stat(actor, 'level').total
  return { actor, action, casterLevel, dc: action.save?.dc === undefined ? 10 : w.value(action.save.dc, undefined, { casterLevel }, actor), tags: ['thing'], level: 0 }
}
/** Every square its action reaches from whoever uses it. Empty if there is no limit to show. */
export const fixtureRange = (w: World, actor: string, { use }: Fixture): Point[] => (use?.action && !use.at ? rangeSquares(w, deed(w, actor, w.content.action(use.action))) : [])
/** The squares its action covers, wherever it is aimed at. */
export function fixtureArea(w: World, actor: string, thing: Fixture, action: Action, at?: Point): Point[] {
  return areaOf(w, { ...deed(w, actor, action), from: squaresOfFixture(thing) }, thing.use?.at ?? at)
}
export function operateProblem(w: World, c: { actor: string; thing: string } & Aim): string | null {
  const thing = known(w, c.actor, c.thing)
  if (!thing) return 'there is no such thing here'
  if (!thing.use) return 'cannot be used'
  if (thing.state === BROKEN) return 'is broken'
  if (nextState(thing) === null) return 'there is nothing left to do with it'
  if (!w.rule(c.actor, 'uses-things')) return 'has no hands for it'
  if (!isNextTo(w, c.actor, thing)) return 'too far away'
  if (!thing.use.action || thing.use.at) return null
  const action = w.content.action(thing.use.action)
  return action.target.kind === 'burst' && action.target.range === 0 ? null : aimProblem(w, deed(w, c.actor, action), c)
}
/** The thing has been used: it is in its next state now, and does what it is there for. */
export function operate(w: World, c: { actor: string; thing: string } & Aim): void {
  const thing = known(w, c.actor, c.thing)
  const to = thing && nextState(thing)
  if (!thing?.use || !to) return
  const { state: from, use } = thing
  thing.state = to
  if (use.uses !== undefined) use.uses--
  w.touch()
  const { finished, round } = w.state.encounter!
  finished.push({ who: c.actor, what: c.thing, round })
  w.log({ type: 'operated', who: c.actor, thing: c.thing, name: thing.name, from, to })
  touchThing(w, c.actor, c.thing)
  if (use.action) perform(w, { ...deed(w, c.actor, w.content.action(use.action)), aim: use.at ? { at: use.at } : c, from: squaresOfFixture(thing) })
}

// ---- breaking ----

export function smashProblem(w: World, id: string, name: string, weapon: string, thrown: boolean): string | null {
  const thing = known(w, id, name)
  if (!thing) return 'there is no such thing here'
  if (!thing.breaks) return 'cannot be broken'
  if (thing.state === BROKEN) return 'is broken'
  if (!weaponsOf(w, id).includes(weapon) && weapon !== 'unarmed') return 'does not hold this weapon'
  const p = profile(w, id, weapon, { thrown })
  const [from, to] = [space.squaresOf(w, id), squaresOfFixture(thing)]
  const m = space.map(w)
  if (p.ranged) {
    if (space.distanceOf(m, from, to) > p.range * (p.tags.includes('thrown') ? 5 : 10)) return 'too far away'
    if (w.rule(id, 'prone') && !p.tags.includes('thrown') && !p.tags.includes('crossbow')) return 'not while prone'
  } else {
    const reach = p.reach ?? { min: 0, max: w.stat(id, 'reach').total }
    if (!space.withinReach(m, from, to, reach.max)) return 'out of reach'
    if (reach.min > 0 && space.isAdjacent(m, from, to)) return 'too close for this weapon'
  }
  return space.hasLine(m, from, to) ? null : 'no line of effect'
}
/** A blow against a thing before the dice fall. It stands still, and cannot be wounded critically. */
export function previewSmash(w: World, id: string, name: string, weapon = mainWeapon(w, id), thrown = false): { roll: Roll; parts: CountedPart[]; damage: CountedPart[]; dice: string; types: string[]; ranged: boolean; label: string } {
  const thing = fight(w).fixtures[name]!
  const p = profile(w, id, weapon, { thrown })
  const query = { tags: [...p.tags, 'attack', 'thing'], weapon, ability: p.ability, strength: p.strength }
  const extra: Part[] = []
  const add = (value: number, label: string) => value !== 0 && extra.push({ value, type: 'untyped', label, source: `situation/${label}` })
  if (p.ranged) add(-2 * Math.max(0, Math.ceil(space.distanceOf(space.map(w), space.squaresOf(w, id), squaresOfFixture(thing)) / Math.max(5, p.range)) - 1), 'range')
  if (p.weapon && !w.rule(id, 'proficient', { tags: [p.weapon.training, ...weaponNames(w.content, w.itemState(weapon).base)] })) add(-4, 'not proficient')
  const attack = stack([...w.stat(id, 'attack', query).parts, ...extra])
  return { roll: { goal: thing.breaks!.ac, bonus: attack.total }, parts: attack.parts, damage: w.stat(id, 'damage.weapon', query).parts, dice: p.dice, types: p.types, ranged: p.ranged, label: p.name }
}
export const smashChance = (w: World, id: string, name: string, weapon?: string, thrown?: boolean): number => goodFaces(facesOf(previewSmash(w, id, name, weapon, thrown).roll)) * 5

export function smash(w: World, id: string, name: string, weapon: string, thrown: boolean): void {
  const thing = fight(w).fixtures[name]!
  const p = previewSmash(w, id, name, weapon, thrown)
  if (p.ranged && w.rule(id, 'provokes-by-shooting', { tags: ['ranged'] })) provoke(w, id, 'shooting')
  if (!w.isUp(id) || !w.rule(id, 'can-act')) return
  const { natural, bonus: more } = w.d20(id, 'attack', ['attack', 'thing'])
  const bonus = p.roll.bonus + more
  const total = natural + bonus
  const hit = natural !== 1 && (natural === 20 || total >= p.roll.goal)
  let amount = 0
  let work: DamageWork | undefined
  if (hit && p.dice !== '0') {
    const { count, sides, bonus: fixed } = parseDice(p.dice)
    const results = Array.from({ length: count }, () => w.die(sides))
    work = { dice: p.dice, results, times: 1, parts: p.damage }
    amount = results.reduce((sum, n) => sum + n, 0) + fixed + p.damage.reduce((sum, part) => sum + (part.counts ? part.value : 0), 0)
  }
  const taken = suffered(w.content, thing, [{ amount: Math.max(hit ? 1 : 0, amount), type: p.types[0]! }])
  thing.breaks!.hp -= taken
  const broken = thing.breaks!.hp <= 0
  w.log({ type: 'smashed', who: id, thing: name, name: thing.name, label: p.label, ranged: p.ranged, natural, bonus, total, ac: p.roll.goal, hit, amount: taken, left: Math.max(0, thing.breaks!.hp), broken, parts: p.parts, faces: facesOf({ ...p.roll, bonus }), ...(p.dice === '0' ? {} : { dice: p.dice }), ...(work ? { work } : {}) })
  if (broken) breakThing(w, name, id)
}
/** What somebody does to a thing that stands still, if they take a whole round for each blow: nobody has to roll for a hit then. With what they hold for close combat, or with their hands. */
export function blowOf(w: World, id: string): { weapon: string; dice: string; more: number; least: number; most: number } {
  const blows = [...new Set([...weaponsOf(w, id), 'unarmed'])].flatMap((weapon) => {
    const p = profile(w, id, weapon)
    if (p.ranged || p.dice === '0') return []
    const { count, sides, bonus } = parseDice(p.dice)
    const more = w.stat(id, 'damage.weapon', { tags: [...p.tags, 'attack', 'thing'], weapon, ability: p.ability, strength: p.strength }).total
    return [{ weapon, dice: p.dice, more, least: Math.max(1, count + bonus + more), most: Math.max(1, count * sides + bonus + more) }]
  })
  return blows.reduce((a, b) => (b.least + b.most > a.least + a.most ? b : a))
}
/** Such a blow. Says how much it does, before the hardness of the thing. */
export function strike(w: World, id: string): number {
  const { dice, more } = blowOf(w, id)
  return Math.max(1, w.roll(dice, id, 'a blow', 1, { use: 'damage', bonus: more }))
}
/** What gets through: energy does half, unless the thing is weak against it, and then hardness takes its part. */
export function suffered(content: Content, thing: Fixture, parts: { amount: number; type: string }[]): number {
  const { breaks } = thing
  if (!breaks || thing.state === BROKEN) return 0
  const all = parts.reduce((sum, { amount, type }) => sum + (content.isPhysical(type) || breaks.weak.includes(type) ? amount : Math.floor(amount / 2)), 0)
  return Math.max(0, all - breaks.hardness)
}
/** An area does not ask who is in it. */
export function hurtThings(w: World, by: string, squares: string[], parts: { amount: number; type: string }[]): void {
  if (!w.state.encounter || parts.length === 0) return
  for (const [name, thing] of Object.entries(w.state.encounter.fixtures)) {
    if (!thing.squares.some((s) => squares.includes(s))) continue
    const taken = suffered(w.content, thing, parts)
    if (taken === 0) continue
    thing.breaks!.hp -= taken
    if (thing.breaks!.hp <= 0) breakThing(w, name, by)
  }
}
function breakThing(w: World, name: string, by: string): void {
  const encounter = fight(w)
  const thing = encounter.fixtures[name]!
  if (thing.state === BROKEN) return
  const from = thing.state
  thing.state = BROKEN
  thing.breaks!.hp = 0
  // Nothing stands in the way any more. A map never changes, there is a new one instead.
  encounter.map = { ...encounter.map, obstacles: encounter.map.obstacles.filter((s) => !thing.squares.includes(s)) }
  w.touch()
  w.log({ type: 'broken', thing: name, name: thing.name, from, by })
  touchThing(w, by, name)
  if (thing.breaks!.action) perform(w, { ...deed(w, by, w.content.action(thing.breaks!.action)), aim: {}, from: squaresOfFixture(thing) })
}

// ---- work that takes rounds ----

/** Something that is being done and is not done yet, for everybody to see. */
export interface Work {
  who: string
  /** The id of the action or spell, or null if a thing is used that has none. */
  action: string | null
  thing: string | null
  left: number
  of: number
  /** Where it will strike. */
  squares: string[]
}
export function pendingWork(w: World): Work[] {
  const { encounter } = w.state
  if (!encounter) return []
  return Object.entries(encounter.casting).map(([who, stored]): Work => {
    const c = stored as Record<string, Json> & Aim
    const thing = typeof c['thing'] === 'string' ? c['thing'] : null
    const fixture = thing ? encounter.fixtures[thing] : undefined
    const action = (c['spell'] ?? c['action'] ?? fixture?.use?.action ?? null) as string | null
    const found = action ? w.content.action(action) : null
    const at = fixture?.use?.at ?? c.at
    const area = !found || !['burst', 'cone', 'line', 'square'].includes(found.target.kind) ? []
      : fixture ? fixtureArea(w, who, fixture, found, at) : encounter.positions[who] ? areaOf(w, deed(w, who, found), at) : []
    return { who, action, thing, left: Number(c['left'] ?? 1), of: Number(c['of'] ?? c['left'] ?? 1), squares: area.map(space.keyOf) }
  })
}
/** What a blow with this does to a thing on average, before its hardness. */
export function averageDamage(w: World, id: string, name: string, weapon: string): number {
  const p = previewSmash(w, id, name, weapon)
  if (p.dice === '0') return 0
  const { count, sides, bonus } = parseDice(p.dice)
  return (count * (sides + 1)) / 2 + bonus + p.damage.reduce((sum, part) => sum + (part.counts ? part.value : 0), 0)
}
