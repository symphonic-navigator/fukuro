// Who is against whom in a fight. Sides are only names; what they think of each other lies in the encounter.
import type { Encounter } from './state.ts'
import type { World } from './world.ts'

/** 0: friends. 1: enemies, also without a word. 2: more than anybody else. */
export type Enmity = Encounter['enmity'][number]
const same = (pair: readonly string[], a: string, b: string): boolean => (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a)
const sorted = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a])

export function enmityOf(encounter: Encounter, a: string, b: string): number {
  return a === b ? 0 : (encounter.enmity.find((e) => same(e.sides, a, b))?.level ?? 1)
}
const holds = (encounter: Encounter, a: string, b: string): boolean => encounter.truces.some((t) => t.state !== 'broken' && same(t.sides, a, b))
/** Friends for now, whatever the reason. */
export const atPeace = (encounter: Encounter, a: string, b: string): boolean => a === b || enmityOf(encounter, a, b) === 0 || holds(encounter, a, b)

export function setEnmity(encounter: Encounter, list: readonly Enmity[]): void {
  for (const { sides: [a, b], level } of list) {
    if (a === b) continue
    encounter.enmity = [...encounter.enmity.filter((e) => !same(e.sides, a, b)), { sides: sorted(a, b), level }]
  }
}
/** Sides that still have somebody on their feet. */
export const standing = (w: World): string[] =>
  [...new Set([...Object.keys(w.state.encounter!.positions).filter((id) => w.isUp(id) && !w.has(id, 'feature.collapsed')), ...w.state.encounter!.coming.filter((id) => w.state.creatures[id] && !w.creature(id).dead)].map((id) => w.creature(id).side))].sort()

/** Somebody both of them are against, and against whom they stand together. */
const commonFoe = (encounter: Encounter, sides: readonly string[], a: string, b: string, more: number): boolean =>
  sides.some((c) => c !== a && c !== b && enmityOf(encounter, a, c) > more && enmityOf(encounter, b, c) > more && !atPeace(encounter, a, c) && !atPeace(encounter, b, c))

/** Two sides stop fighting each other if both hate a third one more. The pair with the least between them comes first. */
export function makeTruces(w: World): void {
  const encounter = w.state.encounter!
  const sides = standing(w)
  const pairs = sides.flatMap((a, i) => sides.slice(i + 1).map((b) => ({ a, b, level: enmityOf(encounter, a, b) }))).filter((p) => p.level > 0).sort((p, q) => p.level - q.level)
  for (const { a, b, level } of pairs) {
    if (encounter.truces.some((t) => t.state !== 'ending' && same(t.sides, a, b)) || !commonFoe(encounter, sides, a, b, level)) continue
    encounter.truces = [...encounter.truces.filter((t) => !same(t.sides, a, b)), { sides: sorted(a, b), state: 'holds' }]
    w.touch()
    w.log({ type: 'truce', sides: sorted(a, b), change: 'made', by: null })
  }
}
/** Once their last common enemy has fallen, partners get the rest of the round. */
export function watchTruces(w: World): void {
  const encounter = w.state.encounter!
  const sides = standing(w)
  for (const truce of encounter.truces) {
    const [a, b] = truce.sides
    if (truce.state !== 'holds' || !sides.includes(a) || !sides.includes(b) || commonFoe(encounter, sides, a, b, 0)) continue
    truce.state = 'ending'
    w.log({ type: 'truce', sides: [a, b], change: 'ending', by: null })
  }
}
export function endTruces(w: World): void {
  const encounter = w.state.encounter!
  for (const { sides, state } of encounter.truces) if (state === 'ending') w.log({ type: 'truce', sides: [...sides], change: 'over', by: null })
  encounter.truces = encounter.truces.filter((t) => t.state !== 'ending')
  w.touch()
}
/** An aimed blow against a friend of another side: from now on they are enemies, for as long as this fight lasts. */
export function breakPeace(w: World, by: string, target: string): void {
  const { encounter } = w.state
  const [a, b] = [w.creature(by).side, w.creature(target).side]
  if (!encounter || a === b || !atPeace(encounter, a, b)) return
  encounter.truces = [...encounter.truces.filter((t) => !same(t.sides, a, b)), { sides: sorted(a, b), state: 'broken' }]
  if (enmityOf(encounter, a, b) === 0) setEnmity(encounter, [{ sides: [a, b], level: 1 }])
  w.touch()
  w.log({ type: 'truce', sides: sorted(a, b), change: 'broken', by })
}
