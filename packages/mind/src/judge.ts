// What a deed is worth to somebody: hit points gained or saved, as a share of what a creature of their level does in a usual round.
// Deeds are judged by what their data says they do, never by their names.
import {
  actionBy,
  aimProblem, areaPreview, canReach, cantripsOf, castsSpells, change, climbDc, damageFate, edgesAt, fullAttack, groundPreview, harmOf, hitChance, insteadOfAttack, mainWeapon, moreByDice, parseDice, pendingWork, pitOf, previewAttack, profile, space, spellbooks, tagsOf,
  type Action, type AimedOption, type AnyCommand, type AttackSlot, type DamagePart, type GroundPreview, type Options, type Performance, type Point, type Role, type SpellOption, type World,
} from '@fukuro/rules'
import type { Dials } from './dials.ts'
import { trust, usual, type Guess } from './perceive.ts'
import type { GroupMind, MindState, PlaceSeen, Post, Reason } from './state.ts'

/** Everything a judgement needs. `w` is the world as somebody imagines it, never the true one. */
export interface Judge {
  w: World
  me: string
  dials: Dials
  mind: MindState
  guess: Record<string, Guess>
  group: GroupMind | null
  round: number
  /** Enemies it knows the place of and who still stand, those who are down, and friends. */
  foes: string[]
  fallen: string[]
  friends: string[]
  unit: number
  /** What features add to a blow, asked once per target and kind of blow. */
  added: Map<string, number>
  places: readonly PlaceSeen[]
  post: Post | null
  points: Readonly<Record<string, number>>
  /** Worked out once. */
  roles?: Role[]
  coming?: { squares: Set<string>; blow: number }[]
  tolls?: Tolls
  /** What its spells would make of the ground, tried once for each aim. */
  grounds?: Map<string, GroundPreview | null>
  fates?: Map<string, Map<string, GroundPreview['who'][string] | null>>
}
export type DeedKind = 'attack' | 'full-attack' | 'charge' | 'cast' | 'use' | 'item' | 'operate' | 'smash' | 'defend' | 'go' | 'wait'
export interface Deed {
  kind: DeedKind
  /** The deed with its target: two ways to do the same have the same key. */
  key: string
  label: string
  target?: string
  /** A thing it uses or breaks. */
  thing?: string
  weapon?: string
  thrown?: boolean
  style?: string[]
  option?: AimedOption | SpellOption
  aim?: { targets?: string[]; at?: Point }
  /** What it takes, and from how far away it works. Null: anywhere. */
  takes: 'standard' | 'full' | 'less'
  range: { min: number; max: number } | null
  base: number
  because: Reason[]
  /** Where a charge runs along. */
  run?: Point[]
}
const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x))
export const averageOf = (dice: string): number => { const { count, sides, bonus } = parseDice(dice); return (count * (sides + 1)) / 2 + bonus }
const EMPTY: AttackSlot = { weapon: '', label: 'attack', penalty: 0, offHand: false }

/** What somebody does in a usual round, in hit points. Of friends one knows it, of others one guesses. */
export function outputOf(j: Judge, id: string): number {
  const { w, guess } = j
  if (!w.rule(id, 'can-act')) return usual(guess[id]?.level ?? 1) * 0.2
  if (guess[id]) return guess[id].perRound * (j.mind.known[id]?.heals ? 1.25 : 1)
  const p = profile(w, id, mainWeapon(w, id))
  const level = w.stat(id, 'level').total
  return Math.max(usual(level) * (w.creature(id).spellbooks && Object.keys(w.creature(id).spellbooks).length > 0 ? 1 : 0.6), averageOf(p.dice === '0' ? '1' : p.dice) * 0.6)
}
/** How much rather this target than any other, for somebody who sees what matters. */
export function merit(j: Judge, id: string): { factor: number; why: string | null } {
  const { w, dials, foes } = j
  if (foes.length < 2) return { factor: 1, why: null }
  const mean = (f: (id: string) => number) => foes.reduce((sum, x) => sum + f(x), 0) / foes.length
  const [strong, weak] = [outputOf(j, id) / Math.max(1, mean((x) => outputOf(j, x))) - 1, 1 - w.hp(id) / Math.max(1, mean((x) => w.hp(x)))]
  const factor = clamp(1 + dials.focus * (0.5 * strong + 0.7 * weak), 0.5, 1.6)
  return { factor, why: factor < 1.05 ? null : weak > strong ? 'nearly-down' : 'dangerous' }
}
/** Whom it goes for by nature, from 0 to 1. */
function taste(j: Judge, id: string): number {
  const { w, dials: { hunts }, foes, me, mind } = j
  const top = (f: (id: string) => number) => foes.every((x) => f(x) <= f(id) + 1e-9)
  switch (hunts) {
    case 'nearest': return top((x) => -w.distance(me, x)) ? 1 : 0
    case 'weakest': return top((x) => -w.hp(x)) ? 1 : 0
    case 'strongest': return top((x) => outputOf(j, x)) ? 1 : 0
    case 'healer': return mind.known[id]?.heals ? 1 : 0
    case 'caster': return mind.known[id]?.casts ? 1 : 0
    default: return 0
  }
}
/** What it brings to do this much damage to somebody. */
export function harm(j: Judge, id: string, damage: number, about: readonly string[]): { points: number; because: Reason[] } {
  const { w, me, dials, mind, group, round, unit } = j
  const because: Reason[] = []
  const believed = damage * trust(mind, id, about, dials, round)
  if (believed < damage * 0.7) because.push({ why: 'did-not-work', about: id, points: (believed - damage) / unit })
  const hp = Math.max(1, w.hp(id))
  const dealt = Math.min(believed, hp)
  // Somebody who falls does nothing more.
  const falls = clamp((believed / hp) ** 1.5, 0, 1)
  const ends = falls * outputOf(j, id) * (0.4 + dials.foresight)
  if (falls > 0.4) because.push({ why: 'could-fall', about: id, points: ends / unit })
  const { factor, why } = merit(j, id)
  let points = ((dealt + ends) * factor * (w.rule(id, 'can-act') ? 1 : 0.85)) / unit
  // Whoever is at work on something great has to be stopped.
  const work = points > 0 && dials.tactics > 0 ? w.state.encounter!.casting[id] : undefined
  if (work) {
    // Some work is only over when whoever does it is down.
    const action = work['type'] === 'use' ? work['action'] : work['type'] === 'operate' ? w.state.encounter!.fixtures[String(work['thing'])]?.use?.action : undefined
    const steady = work['type'] === 'operate' && !action || (typeof action === 'string' && w.content.action(action).tags.includes('steady'))
    const more = 0.5 * dials.tactics * (steady ? falls : Math.min(1, believed / unit + 0.4))
    points += more; because.push({ why: 'stops-the-work', about: id, points: more }) }
  if (why) because.push({ why, about: id, points: points * (1 - 1 / factor) })
  if (points > 0 && group?.target === id && dials.teamwork > 0) {
    const more = 0.6 * dials.teamwork * Math.min(1, believed / unit + 0.3)
    points += more
    because.push({ why: 'as-agreed', about: id, points: more })
  }
  const liked = points > 0 ? taste(j, id) * 0.25 : 0
  if (liked > 0) { points += liked; because.push({ why: `likes-the-${dials.hunts}`, about: id, points: liked }) }
  if (points > 0 && mind.intention?.what.target === id && id !== me) points += 0.05
  return { points, because }
}

// ---- weapons ----

/** What its features put on top of a blow like this, such as the strike at somebody who is flanked. It tries it out in its head. */
function addedTo(j: Judge, target: string, weapon: string, tags: string[], type: string): number {
  const { w, me } = j
  if (!w.actives(me).some((a) => a.feature.on['damage.building'] !== undefined && a.instance.bearer.kind === 'creature')) return 0
  const key = [target, weapon, ...[...tags].sort()].join(' ')
  const known = j.added.get(key)
  if (known !== undefined) return known
  const part = { amount: 0, type, label: '' } as DamagePart
  const tries = 4
  const { result } = change(w.state, w.content, (inside) => Array.from({ length: tries }, () => inside.emit('damage.building', { source: me, target, parts: [{ ...part }], tags: [...tags], weapon, critical: false }).parts
    .reduce((sum, p) => sum + p.amount, 0)).reduce((a, b) => a + b, 0) / tries)
  j.added.set(key, result)
  return result
}
function blow(j: Judge, target: string, slot: AttackSlot, tags: string[] = [], thrown = false): { damage: number; flanks: boolean; types: string[] } {
  const { w, me, dials } = j
  const preview = previewAttack(w, { attacker: me, target, slot, tags, thrown })
  const p = preview.profile
  const chance = hitChance(w, preview, me) / 100
  const each = (p.dice === '0' ? 4 : averageOf(p.dice)) + w.stat(me, 'damage.weapon', { tags: preview.tags, target, weapon: p.ref, ability: p.ability, strength: p.strength }).total
  const crit = 1 + ((21 - p.crit[0]) / 20) * (p.crit[1] - 1) * 0.6
  return { damage: chance * (Math.max(1, each) * crit + Math.min(1, 0.2 + 1.2 * dials.tactics) * addedTo(j, target, p.ref, preview.tags, p.types[0] ?? 'untyped')), flanks: preview.tags.includes('flanking'), types: p.types }
}
/** The worth of an attack from where it stands now. */
export function attackWorth(j: Judge, deed: Deed): { points: number; because: Reason[] } {
  const { w, me, dials } = j
  const target = deed.target!
  const weapon = deed.weapon!
  const p = profile(w, me, weapon, deed.thrown ? { thrown: true } : {})
  const blows = deed.kind === 'full-attack' ? fullAttack(w, me, deed.style ?? []).filter((s) => canReach(w, me, target, s.weapon) === null).map((s) => blow(j, target, s))
    : [blow(j, target, { ...EMPTY, weapon }, deed.kind === 'charge' ? ['charge'] : [], deed.thrown)]
  // A stance makes more of it, such as a cleave: about as much as `effectOn` sees in such an action.
  const more = deed.kind === 'attack' && insteadOfAttack(w, me, target, weapon, deed.thrown) ? 1.4 : 1
  if (blows.length === 0) return { points: 0, because: [] }
  const total = blows.reduce((sum, b) => sum + b.damage, 0) * (deed.kind === 'charge' ? 1.1 : more)
  const { points, because } = harm(j, target, total, blows[0]!.types)
  const down = !w.isUp(target)
  const liked = (p.ranged ? dials.shoot : dials.strike) * (down ? dials.cruelty : 1)
  if (down) because.push({ why: 'cruel', about: target, points: points * liked })
  let sum = points * liked
  if (blows[0]!.flanks && dials.tactics > 0) { const more = 0.12 * dials.tactics + 0.1 * dials.teamwork; sum += more; because.push({ why: 'flank', about: target, points: more }) }
  return { points: sum, because: [{ why: 'damage', about: target, points: points * liked }, ...because] }
}

// ---- spells and other abilities ----

/** What a feature takes from an enemy per round, as a share of its turn. */
function grip(w: World, feature: string, id?: string): number {
  const { rules, modifiers, on } = w.content.feature(feature)
  if (rules.some((r) => (r.rule === 'can-act' && r.set === false) || (r.rule === 'helpless' && r.set === true))) return 1
  // Somebody who changes sides is worth more than somebody who is only gone.
  const control = rules.find((r) => r.rule === 'control' && r.set !== 'own')?.set
  if (control !== undefined) return control === 'serves' ? 1.8 : control === 'berserk' ? 1.2 : 1
  // What may take hold of it, turn after turn.
  const maybe = [on['turn.started'] ?? []].flat().flatMap((h) => Object.values(h.params)).filter((v): v is string => typeof v === 'string' && v.startsWith('feature.') && v !== feature && w.content.has(v))
  if (maybe.length > 0) return 0.75 * Math.max(...maybe.map((f) => grip(w, f, id)))
  if (rules.some((r) => (['can-attack', 'can-cast'].includes(r.rule) && r.set !== true) || (r.rule === 'move-only' && r.set === true))) return 0.7
  if (rules.some((r) => ['single-action', 'blind'].includes(r.rule))) return 0.5
  if ([on['turn.started'] ?? []].flat().some((h) => h.handler === 'suffer')) return 0.3
  if (rules.some((r) => r.rule === 'can-move' && r.set === false)) {
    if (id === undefined) return 0.5
    // Being stuck is nothing to somebody who shoots or casts, and everything to somebody who has to walk to their enemies.
    const caster = castsSpells(w, id)
    const near = w.present().some((other) => w.isUp(other) && !w.isAlly(other, id) && w.distance(id, other) <= w.stat(id, 'reach').total)
    return near ? 0.2 : caster || profile(w, id, mainWeapon(w, id)).ranged ? 0.15 : 0.6
  }
  const drop = modifiers.reduce((sum, m) => sum + (typeof m.value === 'number' ? Math.max(0, -m.value) : m.value.startsWith('-') ? 2 : 0), 0)
  return Math.min(0.5, drop * 0.06)
}
const roundsOf = (duration: unknown, value: (expr: number | string | undefined, fallback: number) => number): number => {
  const rounds = typeof duration === 'object' && duration !== null && 'rounds' in duration ? (duration as { rounds: number | string }).rounds : undefined
  return rounds === undefined ? Infinity : value(rounds, 1)
}
/** What a feature gives to a friend per round, as a share of a turn. */
function lift(w: World, feature: string): number {
  const { modifiers, on, rules, reductions } = w.content.feature(feature)
  const gain = modifiers.reduce((sum, m) => sum + (typeof m.value === 'number' ? Math.max(0, m.value) * (m.stat.startsWith('skill') ? 0 : m.stat === 'speed' ? 0.05 : 1) : m.value.startsWith('-') ? 0 : 2), 0)
  return Math.min(1, gain * 0.05 + (on['attacks.assembling'] ? 0.45 : 0) + (on['attack.hit'] ? 0.3 : 0) + (rules.some((r) => r.rule === 'invisible') ? 0.4 : 0) + (reductions.length > 0 ? 0.2 : 0))
}
/** What it puts an end to, on whoever it is used on. */
const cures = (action: Action): string[] => (action.handler === 'end-features' ? [action.params['features']].flat() : action.handler === 'shake-off' ? [action.params['feature']] : []).filter((f): f is string => typeof f === 'string')
const features = (action: Action): string[] => [
  ...action.apply.filter((a) => a.to === 'target').map((a) => a.feature),
  ...(action.zone ? [action.zone.feature] : []),
  ...(action.pours ? [typeof action.pours === 'string' ? action.pours : action.pours.ground] : []),
  // Handlers say in their params which features they hand out.
  ...(cures(action).length > 0 ? [] : Object.values(action.params).filter((v): v is string => typeof v === 'string' && v.startsWith('feature.'))),
]
/** Works as far as the weapon reaches: it is a blow with it, and maybe more. */
const strikes = (action: Action): boolean => action.target.kind === 'creature' && action.target.range === 'weapon' && action.target.who === 'enemies'
/** It gets its doer out of whatever holds them. */
export const getsLoose = (action: Action): boolean => action.tags.includes('gets-loose')
/** What that is worth to whoever wants to get somewhere. A wall that nobody like them can climb is not worth the try. */
export function looseWorth({ w, me }: Judge): number {
  const pit = pitOf(w, me)
  if (!pit) return 0.3
  if (Number(w.rule(me, 'climb-speed')) > 0) return 0.6
  const chance = Math.min(1, Math.max(0, (21 + w.stat(me, pit.deep.climb.skill, { tags: ['climbing'] }).total - climbDc(w, pit)) / 20))
  return chance === 0 ? 0 : 0.2 + 0.4 * chance
}
/** Whether anything in its data tells what it does. If not, its author has to say what it is `worth`. */
export function canBeJudged(action: Action, w: Pick<World, 'content'>): boolean {
  if (action.worth !== undefined || action.toggle !== undefined || action.damage.length > 0 || action.heal !== undefined || cures(action).length > 0 || strikes(action)) return true
  if (getsLoose(action) || (action.pours && w.content.ground(typeof action.pours === 'string' ? action.pours : action.pours.ground).deep)) return true
  return features(action).some((f) => grip(w as World, f) > 0 || lift(w as World, f) > 0)
}
export interface Use {
  option: AimedOption | SpellOption; aim: { targets?: string[]; at?: Point }
  /** Where it works, if a thing does it and not the creature itself. */
  squares?: ReadonlySet<string>
}
const isSpell = (o: AimedOption | SpellOption): o is SpellOption => 'casterLevel' in o
const levelOf = (j: Judge, o: AimedOption | SpellOption): number => (isSpell(o) ? o.casterLevel : j.w.stat(j.me, 'level').total)
const actionOf = (j: Judge, o: AimedOption | SpellOption): Action => actionBy(j.w, j.me, isSpell(o) ? o.spell : o.id)

/** What one use of it does to one creature, in points: more than 0 is good for whoever uses it, if that creature is an enemy. */
function effectOn(j: Judge, use: Use, id: string): { hurt: number; hold: number; about: string[] } {
  const { w, me } = j
  const action = actionOf(j, use.option)
  const casterLevel = levelOf(j, use.option)
  const value = (expr: number | string | undefined, fallback: number) => (expr === undefined ? fallback : w.value(expr, undefined, { casterLevel }, me))
  const tags = tagsOf(action)
  if (tags.some((tag) => w.rule(id, `immune.${tag}`)) || w.is(id, action.target.except) || (action.target.only.length > 0 && !w.is(id, action.target.only))) return { hurt: 0, hold: 0, about: [] }
  const pool = Number(action.params['pool'] ?? Infinity)
  const level = j.guess[id]?.level ?? w.stat(id, 'level').total
  if (level > pool || (action.target.maxHitDice !== undefined && level > value(action.target.maxHitDice, 0))) return { hurt: 0, hold: 0, about: [] }
  const parts = action.damage.filter((d) => (d.only.length === 0 || w.is(id, d.only)) && !w.is(id, d.except) && damageFate(w, id, [d.type]).fate === 'hurts')
  const damage = parts.reduce((sum, d) => sum + (d.dice ? averageOf(d.dice) * value(d.times, 1) + moreByDice(w, me, action, parseDice(d.dice).count * value(d.times, 1)).total : 0) + value(d.bonus, 0), 0)
  const kind = action.save?.type ?? (typeof action.params['save'] === 'string' ? (action.params['save'] as 'will') : null)
  const dc = isSpell(use.option) ? use.option.dc : value(action.save?.dc, 12)
  // Those who fight against it are on their guard, against some spells more than against others.
  const wary = w.isAlly(id, me) ? 0 : (action.save?.wary ?? 0)
  const fails = kind === null || action.save?.harmless ? 1 : clamp((dc - 1 - w.stat(id, `save.${kind}`).total - wary) / 20, 0.05, 0.95)
  if (strikes(action) && canReach(w, me, id, mainWeapon(w, me)) === null) {
    const { damage: struck, types } = blow(j, id, { ...EMPTY, weapon: mainWeapon(w, me) })
    // There is a little more to it than to a plain blow, if there is anybody beside the target.
    const beside = j.foes.some((x) => x !== id && space.distanceOf(space.map(w), space.squaresOf(w, x), space.squaresOf(w, id)) <= 5)
    return { hurt: struck * (beside ? 1.4 : 0.9), hold: 0, about: [...types, action.id] }
  }
  let hits = 1
  if (action.attack) {
    const touch = 10 + (w.rule(id, 'helpless') ? -5 : w.mod(id, 'dex'))
    hits = clamp((21 - (touch - w.stat(me, 'attack', { tags: [action.attack === 'ranged-touch' ? 'ranged' : 'melee', 'touch'], ability: action.attack === 'ranged-touch' ? 'dex' : 'str' }).total)) / 20, 0.05, 0.95)
  }
  const fresh = features(action).filter((f) => !w.has(id, f))
  const strongest = fresh.reduce((best, f) => Math.max(best, grip(w, f, id)), 0)
  const lasts = Math.min(2.5, ...action.apply.map((a) => roundsOf(a.duration, value)), ...(action.handler === undefined ? [] : [action.params['duration'] === undefined ? 1 : roundsOf(action.params['duration'], value)]))
  return {
    hurt: hits * damage * (action.save?.effect === 'negates' ? fails : action.save?.effect === 'half' ? (1 + fails) / 2 : 1) * (action.shots === undefined || (use.aim.targets?.length ?? 1) > 1 ? 1 : use.option.count),
    hold: hits * strongest * (w.rule(id, 'can-act') ? 1 : 0) * (action.save?.effect === 'partial' ? 1 : fails) * lasts, about: [...parts.map((d) => d.type), ...tags, action.id],
  }
}
/** The worth of a spell or an ability from where it stands now. */
export function useWorth(j: Judge, use: Use, roughly = false): { points: number; because: Reason[] } {
  const { w, me, dials, unit, foes, friends, round } = j
  const action = actionOf(j, use.option)
  const casterLevel = levelOf(j, use.option)
  const because: Reason[] = []
  let points = 0
  const add = (why: string, amount: number, about?: string) => { if (amount === 0) return; points += amount; because.push({ why, points: amount, ...(about === undefined ? {} : { about }) }) }
  const own = [me, ...friends]
  const touched = (): string[] => {
    if (use.aim.targets) return use.aim.targets
    if (action.target.kind === 'self') return [me]
    if (use.squares) return [...own, ...foes, ...j.fallen].filter((id) => space.squaresOf(w, id).some((s) => use.squares!.has(space.keyOf(s))))
    const at = use.aim.at ?? w.state.encounter!.positions[me]!
    const squares = new Set(areaPreview(w, me, action.id, casterLevel, at).map(space.keyOf))
    return [...own, ...foes, ...j.fallen].filter((id) => space.squaresOf(w, id).some((s) => squares.has(space.keyOf(s))))
  }
  const within = touched()
  const hit = within.filter((id) => (action.target.self || id !== me) && (action.target.who === 'anyone' || (action.target.who === 'allies') === own.includes(id)))
  if (action.heal) {
    const amount = averageOf(action.heal.dice) * w.value(action.heal.times ?? 1, undefined, { casterLevel }, me) + w.value(action.heal.bonus ?? 0, undefined, { casterLevel }, me)
    for (const id of hit) {
      if (w.is(id, action.target.except) || w.rule(id, 'heals-from-negative')) continue
      const gets = Math.min(amount, Math.max(0, w.stat(id, 'hp').total - w.hp(id)))
      const share = w.hp(id) / Math.max(1, w.stat(id, 'hp').total)
      if (!own.includes(id)) { add('heals-enemies', -gets / unit, id); continue }
      // Somebody who is up again acts again. A scratch can wait.
      const urgent = !w.isUp(id) ? 1.2 : share < 0.35 ? 1.3 : share < 0.6 ? 0.7 : 0.2
      add('heals', ((gets * urgent + (!w.isUp(id) && amount > -w.hp(id) ? outputOf(j, id) * 0.5 : 0)) / unit) * (id === me ? Math.max(1, dials.heal) : dials.heal), id)
    }
  }
  const harmful = action.damage.length > 0 || strikes(action) || features(action).some((f) => grip(w, f) > 0)
  if (harmful) {
    const allowance = typeof action.params['pool'] === 'number' ? 2 : Infinity
    let count = 0
    for (const id of hit) {
      const { hurt, hold, about } = effectOn(j, use, id)
      if (hurt === 0 && hold === 0) continue
      if (own.includes(id)) { add('hits-friends', (-(id === me && action.target.kind === 'self' ? 0.5 : dials.comradeship) * (2 * Math.min(hurt, w.hp(id) + 5) + hold * outputOf(j, id) * 1.5)) / unit, id); continue }
      if (++count > allowance) continue
      if (!w.isUp(id)) { add('cruel', (Math.min(hurt, unit) / unit) * dials.cruelty * 0.5, id); continue }
      if (hurt > 0) { const h = harm(j, id, hurt, about); add('damage', h.points * dials.cast, id); because.push(...h.because) }
      const { factor } = merit(j, id)
      const held = hold * outputOf(j, id) * trust(j.mind, id, about, dials, round) * factor * 0.7
      if (held > 0) add('holds', (held / unit) * dials.hinder, id)
    }
  } else if (!action.heal && action.worth === undefined) {
    // A blessing is worth more before the blades meet, and nothing if there is nobody to fight.
    const early = (round <= 1 ? 2.5 : round === 2 ? 1.8 : round === 3 ? 1 : 0.6) * (foes.length > 0 ? 1 : 0)
    for (const id of hit) if (own.includes(id) && w.isUp(id)) {
      const gain = features(action).filter((f) => !w.has(id, f)).reduce((sum, f) => sum + lift(w, f), 0)
      add('strengthens', ((gain * outputOf(j, id) * early * 0.6) / unit) * dials.boost, id)
    }
  }
  // What it makes of the ground: oil under them catches, water carries it on to others.
  if (action.pours || Object.keys(w.state.zones).length > 0) {
    const { option, aim } = use
    const deed: Performance = { actor: me, action, aim, casterLevel, dc: isSpell(option) ? option.dc : 12, tags: [], level: isSpell(option) ? option.level : 0 }
    const after = action.handler !== undefined && !action.pours && action.damage.length === 0 ? {} : roughly ? groundRoughly(j, deed, within) : groundAfter(j, deed)?.who ?? {}
    for (const [id, { now, harm: later }] of Object.entries(after)) {
      // What has not worked on them does not work from below either.
      const believed = trust(j.mind, id, [...new Set([...(now?.types ?? []), ...(later?.types ?? [])])], dials, round)
      const damage = ((now?.damage ?? 0) + (later ? later.damage * 0.6 : 0)) * believed
      const held = later && later.also.length > 0 ? later.chance * (later.stuck ? 1.2 * dials.hinder : 0.35) * outputOf(j, id) : 0
      if (own.includes(id)) add('ground-hits-friends', (-dials.comradeship * 2 * (Math.min(damage, w.hp(id) + 5) + held)) / unit, id)
      else if (foes.includes(id) && w.isUp(id)) add('ground', ((Math.min(damage, w.hp(id) + 5) + held) / unit) * dials.cast, id)
    }
  }
  // Its author can say what each of them is worth, for what looks harmless.
  const ends = new Set(cures(action))
  if (ends.size > 0) for (const id of hit) if (own.includes(id)) {
    const bad = Object.values(w.state.instances).filter((i) => i.bearer.kind === 'creature' && i.bearer.id === id && ends.has(i.feature))
    if (bad.length > 0) add('frees', (action.worth !== undefined ? w.value(action.worth, undefined, { casterLevel }, me) * bad.length : outputOf(j, id) * 1.5 * Math.max(...bad.map((i) => grip(w, i.feature))) * (action.params['save'] ? 0.6 : 1)) / unit, id)
  }
  if (action.worth !== undefined && ends.size === 0 && !features(action).some((f) => w.has(me, f))) {
    const worth = w.value(action.worth, undefined, { casterLevel }, me)
    const target = hit[0]
    if (use.aim.targets === undefined || (target !== undefined && own.includes(target) === (action.target.who !== 'enemies'))) add('useful', (worth / unit) * (action.handler === undefined ? 1 : dials.cast), target)
  }
  if (points > 0) {
    if (dials.favourites.includes(action.id)) add('favourite', 0.3)
    // What runs out is kept for when it matters.
    if (isSpell(use.option) && use.option.level > 0 && use.option.left !== Infinity) points *= 1 - 0.12 * dials.foresight * (foes.length <= 1 ? 1 : 0)
    if (isSpell(use.option)) points *= 1 - use.option.failure / 100
    if (action.cost === '1-round') points *= 0.7
  }
  // Giving up what it is concentrating on costs what that is worth.
  if (isSpell(use.option) && Object.values(w.state.instances).some((i) => i.ends.some((e) => e.on === 'concentration' && e.creature === me))) add('breaks-concentration', -0.5)
  return { points, because }
}

/** All sensible ways to aim an ability, whoever may be out of range for now. */
export function aims(j: Judge, option: AimedOption | SpellOption): { targets?: string[]; at?: Point }[] {
  const { w, me, foes, friends, fallen } = j
  const action = actionOf(j, option)
  if (option.kind === 'self') return [{}]
  const helps = action.heal !== undefined || action.target.who === 'allies' || Array.isArray(action.params['features'])
  const harms = action.damage.length > 0 || strikes(action) || features(action).some((f) => grip(w, f) > 0) || action.target.who === 'enemies'
  if (option.kind === 'creatures') {
    const pool = [...(helps || !harms ? [me, ...friends] : []), ...(harms ? foes : []), ...(harms && j.dials.cruelty > 0 ? fallen : [])]
      .filter((id) => !w.is(id, action.target.except) && (action.target.only.length === 0 || w.is(id, action.target.only)) && (!action.tags.includes('only-dying') || w.has(id, 'feature.dying')))
    if (option.count > 1 && action.shots === undefined) {
      const worth = new Map(pool.map((id) => [id, useWorth(j, { option, aim: { targets: [id] } }).points]))
      const near = pool.filter((id) => worth.get(id)! > 0 && (id === me || w.distance(me, id) <= option.range)).sort((a, b) => worth.get(b)! - worth.get(a)!).slice(0, option.count)
      return near.length > 0 ? [{ targets: near }] : []
    }
    return pool.map((id) => ({ targets: [id] }))
  }
  // Places: around the enemies, a little beside them too, so that friends are spared.
  const positions = w.state.encounter!.positions
  const seen = new Set<string>()
  const around = harms || action.handler !== undefined || action.pours !== undefined ? foes : friends
  const size = action.target.kind === 'burst' ? [[0, 0], [1, 1], [-1, 0], [0, -1], [2, 2], [-2, -2], [2, -1], [-1, 2]] : action.target.kind === 'square' ? space.NEIGHBOURS : [[0, 0]]
  return around.flatMap((id) => size.map(([dx, dy]) => ({ x: positions[id]!.x + dx!, y: positions[id]!.y + dy!, layer: positions[id]!.layer })))
    .filter((at) => { const k = space.keyOf(at); return !seen.has(k) && Boolean(seen.add(k)) }).slice(0, 40).map((at) => ({ at }))
}
export const useProblem = (j: Judge, use: Use): string | null => aimProblem(j.w, { actor: j.me, action: actionOf(j, use.option), casterLevel: levelOf(j, use.option) }, use.aim)
export const isCast = isSpell

// ---- places ----

/** It thinks about the same spell from many places. Where it stands itself matters only for what begins there, or if it would stand in it. */
function groundAfter(j: Judge, deed: Performance): GroundPreview | null {
  const { w, me } = j
  const { action, aim, casterLevel } = deed
  const tried = (j.grounds ??= new Map())
  const { kind } = action.target
  const at = aim.at
  const own = space.squaresOf(w, me).map(space.keyOf)
  const here = !at || kind === 'cone' || kind === 'line' || areaPreview(w, me, action.id, casterLevel, at).some((p) => own.includes(space.keyOf(p)))
  const key = JSON.stringify([action.id, aim, deed.level, here ? own : null])
  if (!tried.has(key)) tried.set(key, groundPreview(w.state, w.content, deed))
  return tried.get(key)!
}
/** What it does to each of these, without trying every aim: whoever has been looked at once is not looked at again. */
function groundRoughly(j: Judge, deed: Performance, within: readonly string[]): GroundPreview['who'] {
  const { action, level } = deed
  const seen = ((j.fates ??= new Map()).get(`${action.id} ${level}`) ?? new Map()) as Map<string, GroundPreview['who'][string] | null>
  j.fates.set(`${action.id} ${level}`, seen)
  if (within.some((id) => !seen.has(id))) {
    const who = groundAfter(j, deed)?.who ?? {}
    for (const id of within) if (!seen.has(id)) seen.set(id, who[id] ?? null)
  }
  return Object.fromEntries(within.flatMap((id) => { const fate = seen.get(id); return fate ? [[id, fate]] : [] }))
}
export type Tolls = Map<string, { zone: string; price: number }[]>
/** What it costs this one to be on each square where something bad lies, in points: the same dry run that the players see. */
function tolls(j: Judge): Tolls {
  const { w, me, unit, dials } = j
  const found: Tolls = new Map()
  // The simple-minded see a fire and do not think about it for long.
  const heed = Math.min(1, 0.3 + 0.7 * dials.tactics)
  for (const zone of Object.values(w.state.zones)) {
    const harm = harmOf(w.state, w.content, zone.id, me)
    const holds = !harm && Object.values(w.state.instances).some((i) => i.bearer.kind === 'zone' && i.bearer.id === zone.id && grip(w, i.feature) > 0)
    const price = harm ? (harm.damage + (harm.damage >= w.hp(me) ? unit * 2 : 0)) / unit + (harm.also.length > 0 ? (harm.stuck ? 2 : 0.6) * harm.chance : 0) : holds || zone.difficult ? 0.3 : 0
    if (price > 0) for (const square of zone.squares) found.set(square, [...(found.get(square) ?? []), { zone: zone.id, price: price * heed }])
  }
  return found
}
/** The price of a way: each patch once, and nothing for what it stands in already. */
export function tollOf(j: Judge, path: readonly Point[]): number {
  const all = (j.tolls ??= tolls(j))
  if (all.size === 0 || path.length === 0) return 0
  const { w, me } = j
  const m = space.map(w)
  const side = space.sideOf(w, me)
  const paid = new Set(space.squaresOf(w, me).flatMap((s) => (all.get(space.keyOf(s)) ?? []).map((t) => t.zone)))
  let sum = 0
  for (const at of path) for (const s of space.squaresAt(m, at, side)) for (const { zone, price } of all.get(space.keyOf(s)) ?? []) if (!paid.has(zone)) { paid.add(zone); sum += price }
  return sum
}
/** What it costs to stay there until the next turn. */
function tollAt(j: Judge, at: Point): number {
  const all = (j.tolls ??= tolls(j))
  if (all.size === 0) return 0
  const { w, me } = j
  const here = new Map(space.squaresAt(space.map(w), at, space.sideOf(w, me)).flatMap((s) => (all.get(space.keyOf(s)) ?? []).map((t) => [t.zone, t.price] as const)))
  // Beside a pit whose edge slopes, for those who think of such things.
  const heed = Math.min(1, 0.3 + 0.7 * j.dials.tactics)
  const edges = edgesAt(w, me, at).reduce((sum, { harm }) => sum + (harm.damage / j.unit + 2 * harm.chance) * heed, 0)
  return [...here.values()].reduce((sum, price) => sum + price, edges)
}
/** How much it is likely to get hurt on each square until its next turn. One map for the whole turn. */
export interface Danger { at(square: Point): number; nearest(square: Point): number; threat(square: Point): number; blows(path: readonly Point[]): number }
export function dangerMap(j: Judge): Danger {
  const { w, me, foes, friends, guess, unit } = j
  const m = space.map(w)
  const side = space.sideOf(w, me)
  // Blows are shared with friends who stand near. Whoever runs ahead gets them all.
  const beside = friends.filter((id) => w.isUp(id)).map((id) => space.squaresOf(w, id))
  const all = foes.map((id) => {
    const p = profile(w, id, mainWeapon(w, id))
    const active = w.rule(id, 'can-act')
    const far = p.ranged || j.mind.known[id]?.casts === true
    return { squares: space.squaresOf(w, id), reach: p.reach?.max ?? (p.ranged ? 0 : w.stat(id, 'reach').total), speed: w.rule(id, 'can-move') ? w.stat(id, 'speed').total : 0, far, out: active ? (guess[id]?.perRound ?? unit) : 0 }
  })
  const cache = new Map<string, { danger: number; nearest: number; threat: number }>()
  const at = (square: Point) => {
    const key = space.keyOf(square)
    const old = cache.get(key)
    if (old) return old
    const own = space.squaresAt(m, square, side)
    let [danger, nearest, threat] = [0, Infinity, 0]
    for (const foe of all) {
      const d = space.distanceOf(m, own, foe.squares)
      nearest = Math.min(nearest, d)
      if (foe.reach > 0 && d <= foe.reach) threat += foe.out
      danger += foe.out * (foe.far ? 0.7 : d <= foe.reach ? 1 : d <= foe.speed + foe.reach ? 0.75 : d <= 2 * foe.speed + foe.reach ? 0.3 : 0.05)
    }
    const near = beside.filter((squares) => space.distanceOf(m, own, squares) <= 20).length
    const found = { danger: danger / Math.sqrt(1 + near) / unit, nearest, threat: threat / unit }
    cache.set(key, found)
    return found
  }
  // Whoever leaves a square somebody can strike invites one blow from each of them.
  const blows = (path: readonly Point[]) => {
    const left = path.slice(0, -1).map((p) => space.squaresAt(m, p, side))
    return all.reduce((sum, foe) => sum + (foe.reach > 0 && left.some((own) => space.distanceOf(m, own, foe.squares) <= foe.reach) ? foe.out : 0), 0) / unit
  }
  return { blows, at: (s) => at(s).danger, nearest: (s) => at(s).nearest, threat: (s) => at(s).threat }
}
/** The worth of a place by itself: danger, distance it likes, and cover. */
export function placeWorth(j: Judge, danger: Danger, at: Point, closely: boolean): { points: number; because: Reason[] } {
  const { w, me, dials, foes } = j
  const because: Reason[] = []
  const share = Math.max(0.1, w.hp(me) / Math.max(1, w.stat(me, 'hp').total))
  let risk = danger.at(at) * dials.caution * 0.12 * (share < 0.5 ? 1.5 : 1)
  if (closely && dials.tactics > 0) {
    const m = space.map(w)
    const from = space.squaresAt(m, at, space.sideOf(w, me))
    const shooters = foes.filter((id) => profile(w, id, mainWeapon(w, id)).ranged || j.mind.known[id]?.casts).slice(0, 3)
    const covered = shooters.filter((id) => space.coverBetween(m, space.squaresOf(w, id), from) > 0).length
    if (covered > 0) { const less = Math.max(0.12, risk * 0.5) * (covered / shooters.length) * dials.tactics; risk -= less; because.push({ why: 'cover', points: less }) }
  }
  let points = -risk
  if (risk > 0.05) because.push({ why: 'danger', points: -risk })
  const toll = tollAt(j, at) * 0.7
  if (toll > 0) { points -= toll; because.push({ why: 'bad-ground', points: -toll }) }
  const { points: good, because: why } = placesWorth(j, at)
  points += good
  because.push(...why)
  if (dials.distance > 0) {
    const near = danger.nearest(at)
    if (near < dials.distance) { const less = -0.35 * (1 - near / dials.distance); points += less; because.push({ why: 'too-close', points: less }) }
  }
  return { points, because }
}
/** What somebody is out for at the moment, for the places that suit it. */
export function rolesOf(j: Judge): Role[] {
  const { w, me } = j
  const caster = Object.values(w.creature(me).spellbooks).some((b) => b.known.length > 0 || b.prepared.some((p) => !p.used)) || spellbooks(w, me).some((b) => cantripsOf(w, b).length > 0)
  return ['any', w.hp(me) < w.stat(me, 'hp').total * 0.5 ? 'hurt' : null, caster ? 'cast' : profile(w, me, mainWeapon(w, me)).ranged ? 'shoot' : 'strike'].filter((r): r is Role => r !== null)
}
/** Places that somebody has marked as good, and squares on which something is about to come down. */
function placesWorth(j: Judge, at: Point): { points: number; because: Reason[] } {
  const { w, me, dials, places } = j
  const because: Reason[] = []
  if (places.length === 0 && Object.keys(w.state.encounter!.casting).length === 0) return { points: 0, because }
  const own = space.squaresAt(space.map(w), at, space.sideOf(w, me)).map(space.keyOf)
  const roles = places.length > 0 ? (j.roles ??= rolesOf(j)) : []
  let points = 0
  for (const place of places) {
    if (!own.some((s) => place.squares.includes(s))) continue
    const others = j.friends.filter((id) => space.squaresOf(w, id).some((s) => place.squares.includes(space.keyOf(s)))).length
    if (others >= place.room) continue
    const told = j.points[place.key] ?? 0
    if (told !== 0) { points += told; because.push({ why: 'script', points: told }) }
    for (const id of place.means) {
      const worth = roles.reduce((sum, role) => sum + (w.content.meaning(id).worth[role] ?? 0), 0) * Math.min(1, 0.4 + dials.tactics)
      if (worth !== 0) { points += worth; because.push({ why: 'good-place', about: id, points: worth }) }
    }
  }
  for (const { squares, blow } of (j.coming ??= blowsToCome(j))) if (own.some((s) => squares.has(s))) {
    const less = Math.min(2, blow / j.unit) * Math.min(1, 0.2 + dials.tactics) * clamp(0.5 + dials.caution, 0.5, 1.5)
    points -= less
    because.push({ why: 'about-to-strike-here', points: -less })
  }
  return { points, because }
}
const blowsToCome = (j: Judge): { squares: Set<string>; blow: number }[] => pendingWork(j.w).flatMap(({ action, squares }) => {
  const damage = action ? j.w.content.action(action).damage : []
  return squares.length > 0 && damage.length > 0 ? [{ squares: new Set(squares), blow: damage.reduce((sum, d) => sum + (d.dice ? averageOf(d.dice) * j.w.value(d.times ?? 1, undefined, { casterLevel: 5 }, j.me) : 5), 0) }] : []
})
export type { AnyCommand, Options }
