// A new hero from a few decisions: somebody picks a kind and some scores, and wishes in an order do the rest.
import { addHero, buildFaults, splitChoice, type HeroSpec } from './build.ts'
import { change } from './commands.ts'
import type { Content } from './content.ts'
import { openPicks } from './level.ts'
import { ABILITIES, bareId, type Ability, type HeroKind, type ReadyHero } from './schema.ts'
import { newGame } from './state.ts'
import type { World } from './world.ts'

/** What it costs to buy a score, by the usual table. */
export const SCORE_COST: Readonly<Record<number, number>> = { 7: -4, 8: -2, 9: -1, 10: 0, 11: 1, 12: 2, 13: 3, 14: 5, 15: 7, 16: 10, 17: 13, 18: 17 }
export type HeroScores = Record<Ability, number>
/** Infinity if a score cannot be bought at all. */
export const pointsFor = (scores: HeroScores): number => ABILITIES.reduce((sum, a) => sum + (SCORE_COST[scores[a]] ?? Infinity), 0)

/** Such as "fighter" for "hero-kind.fighter": what scenes call it. */
export const heroKinds = (content: Content): HeroKind[] => content.ofKind('hero-kind').sort((a, b) => a.order - b.order)

/** Everybody who is ready-made, by what scenes call them. */
export const readyHeroes = (content: Content): Map<string, ReadyHero> => new Map(content.ofKind('hero').map((it) => [bareId(it.id), it]))
/** One of them at a level. */
export function heroAt(it: ReadyHero, level: number, name = it.name): HeroSpec {
  const upTo = <T>(list: Record<string, T[]>): T[] => Object.entries(list).filter(([at]) => Number(at) <= level).flatMap(([, all]) => all)
  const { prepared = [], slots = {}, known } = it.spells ?? {}
  const count = slots[Math.max(...Object.keys(slots).map(Number).filter((at) => at <= level))] ?? []
  return {
    name, ancestry: it.ancestry, scores: it.scores, ...(it.alignment ? { alignment: it.alignment } : {}), ...(it.pronoun ? { pronoun: it.pronoun } : {}), ...(it.freeScore ? { freeScore: it.freeScore } : {}),
    classes: [{ id: it.class, level, ...(it.archetypes.length > 0 ? { archetypes: it.archetypes } : {}), choices: Object.fromEntries(Object.entries(it.choices).map(([choice, picks]) => [choice, upTo(picks)])) }],
    feats: upTo(it.feats), raised: upTo(it.raised), skills: Object.fromEntries(it.skills.map((skill) => [skill, level])),
    ...(it.spells ? { spells: { [it.class]: {
      ...(known ? { known: upTo(known) } : {}),
      prepared: count.flatMap((n, of) => { const wishes = prepared[of] ?? []; return wishes.length === 0 ? [] : Array.from({ length: of === 0 ? Math.min(n, wishes.length) : n }, (_, i) => ({ spell: wishes[i % wishes.length]!, level: of })) }),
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
export interface Making {
  name: string
  ancestry: string
  scores?: HeroScores
  freeScore?: Ability
  alignment?: HeroSpec['alignment']
  pronoun?: HeroSpec['pronoun']
  looks?: HeroSpec['looks']
}
export interface Made { spec: HeroSpec; /** What is still wrong, in sentences. Empty if the wishes were enough. */ faults: string[] }

/** A hero of level 1 who follows the rules, whatever the scores are. */
export function makeHero(content: Content, kind: HeroKind, making: Making): Made {
  const { scores = kind.scores, freeScore = kind.freeScore, ...who } = making
  const entry = { id: kind.class, level: 1, choices: {} as Record<string, string[]> }
  const spec = { ...who, scores, freeScore, classes: [entry], feats: [] as string[], skills: {} as Record<string, number>, equipment: kind.equipment } satisfies HeroSpec
  const ask = <T>(read: (w: World, id: string) => T): T => change(newGame({ fingerprint: content.fingerprint }), content, (w) => read(w, addHero(w, spec))).result
  const wrong = () => ask((w, id) => buildFaults(w, id).filter((f) => !f.missing).length)

  const taken = new Set<string>()
  /** Takes wishes as long as there is room and nothing becomes wrong. */
  const fill = (list: string[], wishes: readonly string[], room: number) => {
    for (const wish of wishes) {
      if (room <= 0) return
      if (taken.has(wish)) continue
      const before = wrong()
      list.push(wish)
      if (wrong() > before) list.pop()
      else { taken.add(wish); room-- }
    }
  }
  fill(spec.feats, kind.feats, ask(openPicks).feats)
  for (const { choice, count } of ask(openPicks).choices) fill(entry.choices[choice] = [], kind.choices[choice] ?? [], count)
  // A choice can open the way for a feat that was not possible before.
  fill(spec.feats, kind.feats, ask(openPicks).feats)
  for (const skill of kind.skills.slice(0, ask(openPicks).skills)) spec.skills[skill] = 1

  const spells: NonNullable<HeroSpec['spells']> = {}
  for (const { book, kind: how, level, count, upTo } of ask(openPicks).spells) {
    const own = (spells[book] ??= {})
    // A book that is written: the highest level first is no use without the slots, so the wishes go up level by level.
    if (upTo) { own.known = kind.spells.slice(1, level + 1).flat().slice(0, count); continue }
    const all = kind.spells[level] ?? []
    // Only what was written can be prepared.
    const wishes = how === 'prepared' && level > 0 && own.known ? all.filter((s) => own.known!.includes(s)) : all
    if (wishes.length === 0) continue
    // One of each cantrip will do.
    const picks = level === 0 ? wishes.slice(0, count) : Array.from({ length: count }, (_, i) => wishes[i % wishes.length]!)
    if (how === 'known') (own.known ??= []).push(...wishes.slice(0, count))
    else (own.prepared ??= []).push(...picks.map((spell) => ({ spell, level })))
  }
  const done: HeroSpec = Object.values(spells).some((s) => s.known || s.prepared) ? { ...spec, spells } : spec
  const faults = change(newGame({ fingerprint: content.fingerprint }), content, (w) => buildFaults(w, addHero(w, done)).map((f) => f.text)).result
  return { spec: done, faults }
}
/** The names of what was picked, such as "Power Attack". */
export const picksOf = (content: Content, spec: HeroSpec): string[] =>
  [...(spec.feats ?? []), ...spec.classes.flatMap((c) => Object.values(c.choices ?? {}).flat())].map((pick) => content.feature(splitChoice(pick)[0]).name)
