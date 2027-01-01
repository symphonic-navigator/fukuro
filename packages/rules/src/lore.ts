// What the party knows about creatures. Whoever meets one rolls a fitting skill, and what is found out stays known.
// Every fact comes from the creature itself. Nobody writes a page of the bestiary.
import { addMonster } from './build.ts'
import { mainWeapon, naturalAttack, naturals, profile, secondaryPenalty, sees, weaponsOf } from './combat.ts'
import type { Content } from './content.ts'
import { ABILITIES, bareId, type Ability, type DamageType, type Feature, type Fame, type Size } from './schema.ts'
import { sizeOf } from './stats.ts'
import { newGame, type CreatureState } from './state.ts'
import { World, type Query } from './world.ts'

/** What each step reveals, in this order. Defence and attack are numbers of this one version, nature and gifts belong to all of its kin. */
export const LORE_STEPS = ['defence', 'nature', 'attack', 'gifts'] as const
export type LoreStep = (typeof LORE_STEPS)[number]
export const ALL_KNOWN = LORE_STEPS.length
/** Every 5 points above the DC are one more step. */
const STEP = 5
const BASE: Record<Fame, number> = { common: 5, usual: 10, rare: 15 }

/** Under which name somebody is remembered: their definition, or themselves if there is only one of them. */
export const loreKey = (creature: Pick<CreatureState, 'id' | 'definition'>): string => creature.definition ?? creature.id
/** How hard it is to know anything about somebody. */
export const loreDc = (w: World, id: string): number => {
  const { definition } = w.creature(id)
  return Math.floor(BASE[definition ? w.content.creature(definition).fame : 'usual'] + w.stat(id, 'challenge').total)
}
/** What the roll has to reach for this step, from 1. */
export const stepDc = (dc: number, step: number): number => dc + (step - 1) * STEP
/** Skills that are about creatures of this type or one of these subtypes. */
export const loreSkills = (content: Content, creature: Pick<CreatureState, 'type' | 'subtypes'>): string[] =>
  content.ofKind('skill').filter((s) => [creature.type, ...creature.subtypes].some((t) => content.studies(s.id).includes(t))).map((s) => s.id)

/** The skill with which somebody knows most about it, and their bonus. Null: they cannot even try. */
export function loreOf(w: World, who: string, about: string): { skill: string; bonus: number } | null {
  return bestLore(w, who, loreSkills(w.content, w.creature(about)), loreDc(w, about), { target: about })
}
function bestLore(w: World, who: string, skills: readonly string[], dc: number, of: Pick<Query, 'target' | 'about'>): { skill: string; bonus: number } | null {
  const query = { ...of, tags: ['recalling'] }
  const can = skills.filter((skill) => !w.skillProblem(who, skill, dc, query)).map((skill) => ({ skill, bonus: w.stat(who, skill, query).total }))
  return can.reduce<{ skill: string; bonus: number } | null>((best, one) => (best && best.bonus >= one.bonus ? best : one), null)
}

const entry = (w: World, key: string) => (w.state.lore[key] ??= { level: 0, met: 0, beaten: 0, last: 0, place: null })
/** The party finds out something without a roll: from a book, or because somebody tells them. */
export function learn(w: World, key: string, level: number = ALL_KNOWN): void {
  w.mustWrite('learn')
  const known = entry(w, key)
  const before = known.level
  known.level = Math.max(before, Math.min(ALL_KNOWN, level))
  if (known.level > before) w.log({ type: 'lore', about: key, name: nameOf(w, key), before, level: known.level, rolls: [] })
}
const nameOf = (w: World, key: string): string => (w.content.has(key) ? w.content.creature(key).name : w.name(key))

/** The party looks at whoever has turned up against it. Each hero rolls once for each sort in each fight, and the best roll counts. */
export function recognise(w: World): void {
  const { encounter, party } = w.state
  if (!encounter) return
  const heroes = party.map((m) => m.creature).filter((id) => encounter.positions[id] && w.isUp(id))
  const first = heroes[0]
  if (first === undefined) return
  const seen = new Set(encounter.recognised)
  for (const id of Object.keys(encounter.positions)) {
    const creature = w.creature(id)
    const key = loreKey(creature)
    if (seen.has(key) || creature.dead || creature.side === w.creature(first).side) continue
    const watching = heroes.filter((who) => sees(w, who, id))
    if (watching.length === 0) continue
    seen.add(key)
    encounter.recognised.push(key)
    const known = entry(w, key)
    known.met++
    known.last = 1 + Math.max(...Object.values(w.state.lore).map((it) => it.last))
    known.place ??= encounter.place
    if (known.level >= ALL_KNOWN) continue
    const before = known.level
    const dc = loreDc(w, id)
    const rolls = watching.flatMap((who) => {
      const best = loreOf(w, who, id)
      if (!best) return []
      const { natural, bonus, total, dc: asked, parts } = w.skillCheck(who, best.skill, dc, { target: id, tags: ['recalling'], unseen: true })
      return natural === null ? [] : [{ who, skill: best.skill, natural, bonus, total, dc: asked, level: total < asked ? 0 : Math.min(ALL_KNOWN, 1 + Math.floor((total - asked) / STEP)), parts }]
    })
    known.level = Math.max(before, ...rolls.map((r) => r.level))
    if (rolls.length > 0) w.log({ type: 'lore', about: key, name: nameOf(w, key), before, level: known.level, rolls })
  }
}
/** Whoever the party has beaten counts. Called when somebody dies. */
export function countBeaten(w: World, id: string): void {
  const { encounter, party } = w.state
  const first = party[0]?.creature
  if (!encounter || first === undefined || !w.state.creatures[first] || w.creature(id).side === w.creature(first).side || w.creature(id).link?.as === 'summon') return
  entry(w, loreKey(w.creature(id))).beaten++
}

// ---- what there is to know ----

export interface StudiedAttack { name: string; count: number; bonus: number; dice: string; damage: number; types: DamageType[]; crit: [number, number]; ranged: boolean; touch: boolean; riders: { id: string; name: string; text: string }[] }
/** Something it has. `nature` protects or betrays it, the rest are gifts. */
export interface StudiedGift { id: string; name: string; text: string; nature: boolean }
/** Everything there is to know about one creature, whether the party knows it or not. */
export interface Study {
  key: string; name: string; text: string
  type: string; subtypes: string[]; alignment: string; size: Size; challenge: number; fame: Fame; dc: number; skills: string[]
  hp: number; ac: number; touch: number; flat: number; saves: { fort: number; ref: number; will: number }; cmd: number; initiative: number; speed: number
  /** What does nothing to it: types of damage and words such as "poison". */
  immune: string[]
  weak: string[]
  resist: { type: string; amount: number }[]
  /** What of each hit is ignored, unless it is one of these. */
  reductions: { amount: number; bypass: string[] }[]
  spellResistance: number; fastHealing: number
  attacks: StudiedAttack[]
  gifts: StudiedGift[]
  scores: Record<Ability, number | null>
  trained: { skill: string; bonus: number }[]
}
const PROTECTS = /^(resist\..+|spell-resistance|fast-healing|miss-chance)$/
const BETRAYS = /^(immune\..+|vulnerable\..+|incorporeal|precision-immune|crit-immune|heals-from-negative)$/
/** Does it say how one hurts its bearer, or how one does not? */
const isNature = (f: Feature): boolean => f.reductions.length > 0 || f.modifiers.some((m) => PROTECTS.test(m.stat)) || f.rules.some((r) => BETRAYS.test(r.rule))
/** Trained with what it carries: true of all of them, and news to nobody. */
const isHousekeeping = (f: Feature): boolean => f.rules.length > 0 && f.rules.every((r) => r.rule === 'proficient') && f.modifiers.length === 0 && f.actions.length === 0 && Object.keys(f.on).length === 0

/** Reads a creature that stands in this world, with whatever works on it right now. */
export function study(w: World, id: string): Study {
  const creature = w.creature(id)
  const { content } = w
  const block = creature.definition ? content.creature(creature.definition) : null
  const actives = w.actives(id).filter((a) => a.owner === id)
  const told = (feature: Feature) => ({ id: feature.id, name: feature.name, text: feature.text ?? '' })
  const types = content.ofKind('damage-type').map((it) => bareId(it.id))
  const named = (prefix: string) => [...new Set([...types, ...actives.flatMap((a) => a.feature.rules.map((r) => r.rule)).filter((r) => r.startsWith(prefix)).map((r) => r.slice(prefix.length))])].filter((what) => w.rule(id, prefix + what) === true)
  const onWeapons = new Set<string>()
  // Fists nobody would fight with are not worth a line. They fight with something they do.
  const attacks = [...new Set([mainWeapon(w, id), ...weaponsOf(w, id)])].filter((ref) => ref !== 'unarmed' || !block).flatMap((ref) => [ref, ...(naturals(w, id).find((it) => it.ref === ref)?.instead.map((it) => it.ref) ?? [])]).map((ref): StudiedAttack => {
    const p = profile(w, id, ref)
    const query = { tags: p.tags, weapon: ref, ability: p.ability, strength: p.strength }
    const natural = ref.startsWith('natural:') ? naturalAttack(w, id, ref) : undefined
    const riders = actives.filter((a) => a.item === ref && a.feature.attacks.length === 0).map((a) => told(a.feature))
    riders.forEach((r) => onWeapons.add(r.id))
    return { name: natural?.against === undefined ? p.name : `${p.name} (against ${[natural.against].flat().join(', ')})`, count: natural?.count ?? 1, bonus: w.stat(id, 'attack', query).total + (natural?.secondary ? secondaryPenalty(w, id) : 0), dice: p.dice, damage: w.stat(id, 'damage.weapon', query).total, types: p.types, crit: p.crit, ranged: p.ranged, touch: p.touch, riders }
  })
  const gifts = [...new Map(actives.filter((a) => a.instance.source === 'build' && a.instance.bearer.kind === 'creature' && (a.feature.text || isNature(a.feature)) && !onWeapons.has(a.feature.id) && !isHousekeeping(a.feature)).map((a) => [a.feature.id, { ...told(a.feature), nature: isNature(a.feature) }])).values()]
  const total = (name: string, tags: string[] = []) => w.stat(id, name, { tags }).total
  return {
    key: loreKey(creature), name: block?.name ?? creature.name, text: block?.text ?? '',
    type: creature.type, subtypes: [...creature.subtypes], alignment: creature.alignment, size: sizeOf(w, id), challenge: total('challenge'), fame: block?.fame ?? 'usual', dc: loreDc(w, id), skills: loreSkills(content, creature),
    hp: total('hp'), ac: total('ac'), touch: total('ac', ['touch']), flat: total('ac', ['flat-footed']), saves: { fort: total('save.fort'), ref: total('save.ref'), will: total('save.will') }, cmd: total('cmd'), initiative: total('initiative'), speed: total('speed'),
    immune: named('immune.'), weak: [...named('vulnerable.'), ...(w.rule(id, 'heals-from-negative') ? ['positive'] : [])], resist: types.map((type) => ({ type, amount: total(`resist.${type}`) })).filter((r) => r.amount > 0),
    reductions: actives.filter((a) => w.holds(a.feature.when, a, {})).flatMap((a) => a.feature.reductions.map((r) => ({ amount: w.value(r.amount, a), bypass: [...r.bypass] }))),
    spellResistance: total('spell-resistance'), fastHealing: total('fast-healing'),
    attacks, gifts,
    scores: Object.fromEntries(ABILITIES.map((a) => [a, creature.scores[a] === null ? null : total(`score.${a}`)])) as Study['scores'],
    trained: content.ofKind('skill').filter((s) => content.skillNames(s.id).some((n) => (creature.skills[n] ?? 0) > 0)).map((s) => ({ skill: s.id, bonus: total(s.id) })),
  }
}
const studied = new WeakMap<Content, Map<string, Study>>()
/** A creature as the book has it: fresh, unhurt, with what it usually carries. */
export function studyOf(content: Content, definition: string): Study {
  const known = studied.get(content) ?? new Map<string, Study>()
  studied.set(content, known)
  const old = known.get(definition)
  if (old) return old
  const w = new World(newGame(), content)
  const fresh = study(w, addMonster(w, definition))
  known.set(definition, fresh)
  return fresh
}

/** Who of these would find out most about it, and what the die has to show for this step, from 1. More than 20: too hard for now. Null: nobody of them is trained in it. */
export function whoKnows(w: World, heroes: readonly string[], about: Pick<Study, 'dc' | 'skills' | 'type' | 'subtypes' | 'alignment'>, step: number): { who: string; skill: string; die: number } | null {
  const best = heroes.flatMap((who) => { const can = bestLore(w, who, about.skills, about.dc, { about }); return can ? [{ who, ...can }] : [] }).reduce<{ who: string; skill: string; bonus: number } | null>((a, b) => (a && a.bonus >= b.bonus ? a : b), null)
  return best && { who: best.who, skill: best.skill, die: Math.max(1, stepDc(about.dc, step) - best.bonus) }
}

/** What the party knows of a creature. */
export interface Known {
  /** How far it has got with this very version, and what it has seen of it. */
  level: number; met: number; beaten: number
  /** Numbers of this version: only from having looked at it. */
  defence: boolean; attack: boolean; scores: boolean
  /** Whether all of its nature is known. */
  nature: boolean
  /** Whether all of its gifts are known. */
  gifts: boolean
  /** Features that are known, also from its kin. */
  features: ReadonlySet<string>
}
/** What holds for one of a kin holds for all of it: a feature is known as soon as somebody who has it is known well enough. */
export function knownOf(w: World, about: Study): Known {
  const { lore } = w.state
  const own = new Set([...about.gifts, ...about.attacks.flatMap((a) => a.riders)].map((f) => f.id))
  const { level, met, beaten } = lore[about.key] ?? { level: 0, met: 0, beaten: 0 }
  const features = new Set<string>()
  const tell = (one: Study, upTo: number) => {
    for (const gift of one.gifts) if (own.has(gift.id) && upTo >= (gift.nature ? 2 : 4)) features.add(gift.id)
    // What rides on a blow is an ability like others.
    if (upTo >= 4) for (const attack of one.attacks) for (const rider of attack.riders) if (own.has(rider.id)) features.add(rider.id)
  }
  tell(about, level)
  for (const kin of w.content.kin(about.key)) if (kin !== about.key && (lore[kin]?.level ?? 0) >= 2) tell(studyOf(w.content, kin), lore[kin]!.level)
  const all = (list: { id: string }[]) => list.every((f) => features.has(f.id))
  const natures = about.gifts.filter((g) => g.nature)
  return {
    level, met, beaten, features, defence: level >= 1, attack: level >= 3, scores: level >= 4,
    nature: level >= 2 || (natures.length > 0 && all(natures)),
    gifts: level >= 4 || (about.gifts.some((g) => !g.nature) && all(about.gifts.filter((g) => !g.nature)) && all(about.attacks.flatMap((a) => a.riders))),
  }
}
