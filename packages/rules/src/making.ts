// A new hero from a few decisions: somebody picks a kind and some scores, and wishes in an order do the rest.
import { addHero, asksWhatFor, buildFaults, hasElsewhere, spellbooks, splitChoice, type HeroSpec } from './build.ts'
import { change } from './commands.ts'
import type { Content } from './content.ts'
import { featureOptions, openPicks, roomLeft, type LevelUp, type OpenPicks } from './level.ts'
import { excess, fitOf, listOf, preparable, readableIn, type Fit } from './prepare.ts'
import { ABILITIES, bareId, type Ability, type Favor, type HeroKind, type ReadyHero } from './schema.ts'
import { newGame, type GameState } from './state.ts'
import type { World } from './world.ts'

/** What it costs to buy a score, by the usual table. */
export const SCORE_COST: Readonly<Record<number, number>> = { 7: -4, 8: -2, 9: -1, 10: 0, 11: 1, 12: 2, 13: 3, 14: 5, 15: 7, 16: 10, 17: 13, 18: 17 }
export type HeroScores = Record<Ability, number>
/** Infinity if a score cannot be bought at all. */
export const pointsFor = (scores: HeroScores): number => ABILITIES.reduce((sum, a) => sum + (SCORE_COST[scores[a]] ?? Infinity), 0)

/** Such as "fighter" for "hero-kind.fighter": what scenes call it. */
export const heroKinds = (content: Content): HeroKind[] => content.ofKind('hero-kind').sort((a, b) => a.order - b.order)

/** What suits somebody of this kind with these archetypes. Whoever casts with another ability than their class puts their best score there, and the one they no longer cast with takes its place. */
export function suited(content: Content, kind: HeroKind, archetypes: readonly string[] = []): HeroKind {
  const was = content.progression(kind.class).casting?.ability
  const is = archetypes.map((id) => content.archetype(id).casting?.ability).findLast((it) => it !== undefined)
  if (!was || !is || was === is) return kind
  const other = (a: Ability): Ability => (a === was ? is : a === is ? was : a)
  return { ...kind, scores: Object.fromEntries(ABILITIES.map((a) => [a, kind.scores[other(a)]])) as HeroScores, freeScore: other(kind.freeScore) }
}

/** Everybody who is ready-made, by what scenes call them. */
export const readyHeroes = (content: Content): Map<string, ReadyHero> => new Map(content.ofKind('hero').map((it) => [bareId(it.id), it]))
/** One of them at a level. */
export function heroAt(it: ReadyHero, level: number, name = it.name): HeroSpec {
  const upTo = <T>(list: Record<string, T[]>): T[] => Object.entries(list).filter(([at]) => Number(at) <= level).flatMap(([, all]) => all)
  const { prepared = [], slots = {}, known } = it.spells ?? {}
  const count = slots[Math.max(...Object.keys(slots).map(Number).filter((at) => at <= level))] ?? []
  return {
    name, ancestry: it.ancestry, scores: it.scores, ...(it.alignment ? { alignment: it.alignment } : {}), ...(it.pronoun ? { pronoun: it.pronoun } : {}), ...(it.freeScore ? { freeScore: it.freeScore } : {}),
    ...(it.otherScore ? { otherScore: it.otherScore } : {}), ...(it.traits ? { traits: it.traits } : {}), ...(it.background ? { background: it.background } : {}), ...(it.favored ? { favored: { [it.class]: it.favored === 'hp' ? { hp: level } : { skills: level } } } : {}),
    classes: [{ id: it.class, level, ...(it.archetypes.length > 0 ? { archetypes: it.archetypes } : {}), choices: Object.fromEntries(Object.entries(it.choices).map(([choice, picks]) => [choice, upTo(picks)] as const).filter(([, picks]) => picks.length > 0)) }],
    feats: upTo(it.feats), raised: upTo(it.raised), skills: Object.fromEntries(it.skills.map((skill) => [skill, level])),
    ...(it.spells ? { spells: { [it.class]: {
      ...(known ? { known: upTo(known) } : {}),
      prepared: count.flatMap((n, of) => { const wishes = prepared[of] ?? []; return of === 0 || wishes.length === 0 ? [] : Array.from({ length: n }, (_, i) => ({ spell: wishes[i % wishes.length]!, level: of })) }),
    } } } : {}),
    equipment: it.equipment.filter(({ from = 1, until = Infinity }) => from <= level && level <= until).map(({ from: _from, until: _until, ...item }) => item),
  }
}
export function readyHero(content: Content, who: string, level: number, name?: string): HeroSpec {
  const all = readyHeroes(content)
  const found = all.get(who)
  if (!found) throw new Error(`there is no ready-made hero "${who}"; there are: ${[...all.keys()].join(', ') || 'none'}`)
  return heroAt(found, level, name)
}
/**
 * What somebody has picked by hand. A list that is not there is left to the wishes of the kind. One that is there counts as it is, even if it is empty: whatever does
 * not fit falls out, and nothing is put in its place.
 */
export type Picks = Pick<LevelUp, 'choices' | 'feats' | 'skills' | 'spells'>
export interface Making {
  name: string
  ancestry: string
  scores?: HeroScores
  freeScore?: Ability
  /** Only for a trait that raises two. */
  otherScore?: Ability
  /** Traits instead of the usual ones of their people. */
  traits?: string[]
  /** What they did before the game began. */
  background?: string
  archetypes?: string[]
  /** What the first level brings for the favored class, which is that of the kind. A hit point, if nothing is said. Null: still open. */
  favored?: Favor | null
  alignment?: HeroSpec['alignment']
  pronoun?: HeroSpec['pronoun']
  looks?: HeroSpec['looks']
  picks?: Picks
}
export interface Made {
  spec: HeroSpec
  /** Everything that was picked, by hand or by a wish. */
  picks: Picks
  /** What is still to be chosen. */
  open: OpenPicks
  /** What is still wrong, in sentences. Empty if the wishes were enough. */
  faults: string[]
}

const blank = (content: Content, kind: HeroKind, { picks: _, favored = 'hp', archetypes = [], scores = suited(content, kind, archetypes).scores, freeScore = suited(content, kind, archetypes).freeScore, ...who }: Making) =>
  ({ ...who, scores, freeScore, ...(content.ancestry(who.ancestry).favoredClasses > 0 ? { favored: { [kind.class]: favored === null ? {} : favored === 'hp' ? { hp: 1 } : { skills: 1 } } } : {}), classes: [{ id: kind.class, level: 1, ...(archetypes.length > 0 ? { archetypes } : {}), choices: {} as Record<string, string[]> }], feats: [] as string[], skills: {} as Record<string, number>, equipment: kind.equipment }) satisfies HeroSpec
/** The hero before anything is picked, for a window in which somebody picks. */
export function unmadeHero(content: Content, kind: HeroKind, making: Making): { state: GameState; id: string } {
  const { state, result: id } = change(newGame({ fingerprint: content.fingerprint }), content, (w) => addHero(w, blank(content, kind, making)))
  return { state, id }
}

/** A hero of level 1 who follows the rules and has nothing left to choose, whatever the scores are. `rest`: also fills what somebody has left open by hand. */
export function makeHero(content: Content, kind: HeroKind, making: Making, { rest = false }: { rest?: boolean } = {}): Made {
  const { picks = {} } = making
  const spec: ReturnType<typeof blank> & Pick<HeroSpec, 'spells'> = blank(content, kind, making)
  const entry = spec.classes[0]!
  const ask = <T>(read: (w: World, id: string) => T): T => change(newGame({ fingerprint: content.fingerprint }), content, (w) => read(w, addHero(w, spec))).result
  const wrong = () => ask((w, id) => buildFaults(w, id).filter((f) => !f.missing).length)

  const taken = new Set<string>()
  /** Takes wishes as long as there is room and nothing becomes wrong. */
  const fill = (list: string[], wishes: readonly string[], room: number) => {
    for (const wish of wishes) {
      if (room <= 0) return
      const [feature, whatFor] = splitChoice(wish)
      if (taken.has(wish) || !content.has(feature) || (whatFor === null && asksWhatFor(content, feature)) || ask((w, id) => hasElsewhere(w, id, wish))) continue
      const before = wrong()
      list.push(wish)
      if (wrong() > before) list.pop()
      else { taken.add(wish); room-- }
    }
  }
  const feats = (wishes: readonly string[]) => fill(spec.feats, wishes, ask(roomLeft).feats)
  const choices = (wishes: (choice: string) => readonly string[]) => { for (const { choice, count } of ask(roomLeft).choices) {
    fill(entry.choices[choice] ??= [], wishes(choice), count)
    // What was picked before may have taken this choice away.
    if (entry.choices[choice].length === 0 && !ask(roomLeft).choices.some((c) => c.choice === choice)) delete entry.choices[choice]
  } }
  const { feats: myFeats, choices: { [kind.class]: myChoices = {} } = {}, skills: mySkills, spells: mySpells = {} } = picks
  // One pick can open the way for another, wherever that one stands.
  const byHand = () => { for (let before = -1; before < taken.size;) { before = taken.size; choices((choice) => myChoices[choice] ?? []); feats(myFeats ?? []) } }
  byHand()
  const wishedFeats = () => { if (!myFeats || rest) feats(kind.feats) }
  wishedFeats()
  // One choice can bring another one, such as what a school of magic asks for.
  const inTurn = (wishes: (choice: string) => readonly string[]) => { for (let before = -1; before < taken.size;) { before = taken.size; choices((choice) => (!myChoices[choice] || rest ? wishes(choice) : [])) } }
  inTurn((choice) => kind.choices[choice] ?? [])
  wishedFeats()
  byHand()
  // The wishes are not enough: anything that fits, rather than nothing.
  inTurn((choice) => ask((w, id) => featureOptions(w, id, { progression: kind.class, choice })).map((o) => o.id))
  if ((!myFeats || rest) && ask(roomLeft).feats > 0) feats(ask((w, id) => featureOptions(w, id, 'feat')).map((o) => o.id))

  const skills = (names: readonly string[]) => {
    for (const name of names) {
      const skill = content.skill(name)
      if (skill && !spec.skills[bareId(skill.id)] && ask(roomLeft).skills > 0) spec.skills[bareId(skill.id)] = 1
    }
  }
  if (mySkills) skills(Object.keys(mySkills))
  if (!mySkills || rest) {
    skills(kind.skills)
    if (ask(roomLeft).skills > 0) skills([...content.progression(kind.class).skills, ...content.ofKind('skill').map((s) => s.id)])
  }

  // What is written into a book comes first in the list: only that can be prepared.
  for (const { book, kind: how, level, upTo } of ask(roomLeft).spells) {
    const own = ((spec.spells ??= {})[book] ??= {})
    const room = ask(roomLeft).spells.find((s) => s.book === book && s.kind === how && s.level === level && s.upTo === upTo)?.count ?? 0
    const [all, had, fit] = ask((w, id) => {
      const it = spellbooks(w, id).find((b) => b.id === book)!
      const list = (how === 'known' ? listOf(w, it) : preparable(w, id, it)).filter((s) => (upTo ? s.level > 0 : s.level === level)).map((s) => s.spell)
      const { slots, takes, reserved } = fitOf(w, id, it)
      // Read out here: outside of this call there is no world to ask.
      const cost = new Map(list.map((spell) => [spell, takes(spell)]))
      const own = reserved.map((r) => ({ ...r, spells: new Set(list.filter(r.has)) }))
      return [list, upTo ? readableIn(w, id, it) : [], { slots, takes: (spell: string) => cost.get(spell) ?? 1, reserved: own.map(({ name, slots: n, spells }) => ({ name, slots: n, has: (spell: string) => spells.has(spell) })) } satisfies Fit] as const
    })
    const mine = mySpells[book]?.[how]
    const byHand = how === 'known' ? mySpells[book]?.known ?? [] : (mySpells[book]?.prepared ?? []).filter((p) => p.level === level).map((p) => p.spell)
    const again = how === 'prepared'
    const list: string[] = []
    const fits = (spell: string) => (again ? excess(fit, [...list, spell].map((it) => ({ spell: it, level })), level).by === 0 : list.length < room && !list.includes(spell))
    const take = (spells: readonly string[]) => { for (const spell of spells) if (all.includes(spell) && !had.includes(spell) && fits(spell)) list.push(spell) }
    take(byHand)
    if (!mine || rest) {
      const wishes = (upTo ? kind.spells.slice(1, level + 1).flat() : kind.spells[level] ?? []).filter((s) => all.includes(s))
      // What costs two slots comes last.
      const others = [...new Set([...wishes, ...all])].sort((a, b) => fit.takes(a) - fit.takes(b) || Number(wishes.includes(b)) - Number(wishes.includes(a)))
      // Slots that are kept for some spells want one of them.
      for (const { has } of fit.reserved) if (!list.some(has)) take(others.filter(has).slice(0, 1))
      take(others.filter((s) => !list.includes(s) && (!again || wishes.length === 0 || wishes.includes(s))))
      if (again) for (let before = -1; before < list.length;) { before = list.length; take(others) }
    }
    if (how === 'known') own.known = [...(own.known ?? []), ...list]
    else own.prepared = [...(own.prepared ?? []), ...list.map((spell) => ({ spell, level }))]
  }
  const [open, faults] = ask((w, id) => [openPicks(w, id), buildFaults(w, id).filter((f) => !f.missing).map((f) => f.text)] as const)
  return { spec, picks: { feats: spec.feats, choices: { [kind.class]: entry.choices }, skills: Object.fromEntries(Object.entries(spec.skills).map(([skill, ranks]) => [`skill.${skill}`, ranks])), ...(spec.spells ? { spells: spec.spells } : {}) }, open, faults }
}
/** The names of what was picked, such as "Power Attack". */
export const picksOf = (content: Content, spec: HeroSpec): string[] =>
  [...(spec.feats ?? []), ...spec.classes.flatMap((c) => Object.values(c.choices ?? {}).flat())].map((pick) => content.feature(splitChoice(pick)[0]).name)
