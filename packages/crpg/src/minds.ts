// The minds of a scene: who behaves how, who belongs to whom, and what the heroes hear of it.
import { dialProblem, dialsOf, DIFFICULTIES, EARSHOT, explain, type Difficulty, type Dials, type Extra, type Minds, type Resolved, type Said, type Table } from '@fukuro/mind'
import { checkKind, look, type Content, type GameState, type World } from '@fukuro/rules'
import { z } from 'zod'
import type { LogLine } from './log.ts'
import { prepare, type Scene } from './scene.ts'

export interface SceneTable extends Table {
  difficulty: Difficulty
  /** Every setting of a creature, with every step that has touched it. */
  explain(w: World, id: string): Record<string, Resolved>
}
/** What everybody in a scene is like: their kind, their stat block, their group, themselves, and then the difficulty. */
export function tableOf(scene: Scene, ids: Readonly<Record<string, string>>, content: Content, difficulty: Difficulty = DIFFICULTIES.normal): SceneTable {
  const keyOf = new Map(Object.entries(ids).map(([key, id]) => [id, key]))
  const entries = new Map(scene.creatures.map((c) => [c.key, c]))
  const groups = new Map(scene.groups.flatMap((g) => g.members.map((key) => [key, g] as const)))
  const known = new Map<string, Dials>()
  const more = (w: World, id: string) => {
    const { side, definition } = w.creature(id)
    const key = keyOf.get(id) ?? ''
    const [entry, group] = [entries.get(key), groups.get(key)]
    const extras: Extra[] = [
      ...(side === 'heroes' && definition === null ? [{ from: 'party', manners: { kind: 'kind.hero' } }] : []),
      ...(group ? [{ from: `group ${group.key}`, manners: group }] : []),
      ...(entry ? [{ from: entry.name ?? key, manners: entry }] : []),
    ]
    // The difficulty is about whoever stands against the player.
    return { extras: extras.filter(({ manners }) => manners.kind === undefined || content.has(manners.kind)), difficulty: side === 'heroes' ? DIFFICULTIES.normal : difficulty }
  }
  return {
    content, difficulty,
    dials(w, id) {
      let dials = known.get(id)
      if (!dials) known.set(id, (dials = dialsOf(w, id, more(w, id))))
      return dials
    },
    explain: (w, id) => explain(w, id, more(w, id)),
    groupOf(id) {
      const group = groups.get(keyOf.get(id) ?? '')
      return group ? { key: `group ${group.key}`, leader: ids[group.leader ?? ''] ?? null } : null
    },
  }
}
/** What is wrong with the way somebody in a scene is meant to behave, in sentences. */
export function mannerFaults(scene: Scene, content: Content): string[] {
  return [...scene.groups.map((g) => ({ where: `Group "${g.key}"`, it: g })), ...scene.creatures.map((c) => ({ where: `Creature "${c.key}"`, it: c }))].flatMap(({ where, it }) => [
    ...(it.kind !== undefined && !content.has(it.kind) ? [`${where}: there is no "${it.kind}". There are ${content.ofKind('kind').map((k) => k.id).join(', ')}.`] : []),
    ...(it.traits ?? []).filter((id) => !content.has(id)).map((id) => `${where}: there is no "${id}". There are ${content.ofKind('trait').map((k) => k.id).join(', ')}.`),
    ...Object.entries(it.values ?? {}).flatMap(([dial, value]) => dialProblem(dial, value) ?? []).map((problem) => `${where}: ${problem}.`),
    ...(it.pinned ?? []).filter((dial) => dialProblem(dial, null)?.startsWith('there is no dial')).map((dial) => `${where}: there is no dial "${dial}" to pin.`),
  ])
}

/** Characters a quest wants dead, who could run away or be spared instead. In sentences. */
export function runaways(scene: Scene, content: Content, quests: readonly { id: string }[]): string[] {
  const wanted = new Map<string, string>()
  const search = (quest: string, value: unknown): void => {
    if (typeof value !== 'object' || value === null) return
    const { fate, is } = value as { fate?: unknown; is?: unknown }
    if (typeof fate === 'string' && is !== undefined && [is].flat().includes('dead') && ![is].flat().includes('departed')) wanted.set(fate, quest)
    for (const inner of Object.values(value)) search(quest, inner)
  }
  for (const quest of quests) search(quest.id, quest)
  if (wanted.size === 0) return []
  const { state, ids } = prepare(scene, content)
  const table = tableOf(scene, ids, content)
  return look(state, content, (w) => scene.creatures.flatMap(({ key, character }) => {
    const quest = wanted.get(character ?? '')
    if (quest === undefined || !ids[key] || w.creature(ids[key]).side === 'heroes') return []
    const { flees, begs } = table.dials(w, ids[key])
    return flees || begs ? [`Creature "${key}" ${flees ? 'can run away' : 'can beg for mercy'}, but ${quest} wants ${character} dead. Let the quest take { fate: ${character}, is: [dead, departed] }, or give the creature values: { flees: false, begs: false }.`] : []
  }))
}

// ---- saving ----

const Place = z.strictObject({ x: z.number(), y: z.number(), layer: z.number().default(0) })
const Reasons = z.array(z.strictObject({ why: z.string(), about: z.string().optional(), points: z.number() }))
const Known = z.strictObject({
  at: Place.nullable(), round: z.number(), by: z.enum(['sight', 'sound', 'word']), health: z.enum(['unhurt', 'hurt', 'bleeding', 'staggering', 'down']),
  lost: z.number(), ac: z.tuple([z.number(), z.number()]), dealt: z.number(), blows: z.number(), casts: z.boolean(), heals: z.boolean(),
})
const One = z.strictObject({
  known: z.record(z.string(), Known), learned: z.record(z.string(), z.array(z.strictObject({ about: z.string(), worked: z.number(), failed: z.number(), round: z.number() }))),
  intention: z.strictObject({ what: z.strictObject({ kind: z.string(), key: z.string(), label: z.string(), target: z.string().optional() }), from: Place, points: z.number(), because: Reasons, since: z.number() }).nullable(),
  occasions: z.array(z.string()), health: z.number(), mood: z.enum(['fights', 'flees', 'cornered']), begged: z.boolean(), seed: z.number(),
})
const Saved = z.strictObject({ by: z.record(z.string(), One), groups: z.record(z.string(), z.strictObject({ leader: z.string().nullable(), target: z.string().nullable(), since: z.number(), broken: z.number().nullable() })), seed: z.number() })
/** The minds of a saved fight. Null: there are none, or nobody can read them any more; then everybody makes up their mind anew. */
export function readMinds(raw: unknown): Minds | null {
  const read = Saved.safeParse(raw)
  return read.success ? (read.data as Minds) : null
}

// ---- what one hears ----

/** What the heroes hear and see of the minds of the others. Nobody hears it if all heroes are far away. */
export function describeSaid(said: readonly Said[], state: GameState, content: Content): LogLine[] {
  if (said.length === 0) return []
  return look(state, content, (w) => said.flatMap((s): LogLine[] => {
    const speaker = state.creatures[s.who]
    if (!speaker || !state.encounter) return []
    const heroes = w.present().filter((id) => w.creature(id).side === 'heroes' && w.isUp(id))
    if (state.encounter.positions[s.who] && !heroes.some((id) => id === s.who || w.distance(id, s.who) <= EARSHOT)) return []
    const words = wordsOf(s, w)
    return words === null ? [] : [{ seq: 0, tone: 'plain', text: words, details: [] }]
  }))
}
function wordsOf({ who, what, target, about }: Said, w: World): string | null {
  const name = (id: string | undefined) => w.state.creatures[id ?? '']?.name ?? 'somebody'
  const whom = name(target)
  switch (what) {
    case 'target': return `${name(who)} shouts: “Get ${whom}!”`
    case 'lesson': return `${name(who)} shouts: “${capital(aboutWords(about ?? '', w.content))} can't hurt ${whom}!”`
    case 'leader-fell': return `${name(who)} falls, and nobody gives orders any more.`
    case 'flees': return `${name(who)} has had enough and wants to get away.`
    case 'cornered': return `${name(who)} is cornered.`
    case 'changes-mind': return null
  }
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const aboutWords = (about: string, content: Content): string => (content.has(about) ? content.all().find((d) => d.id === about)!.name.toLowerCase() : checkKind(content, about)?.name ?? (about === 'spell' ? 'magic' : about.replaceAll('-', ' ')))
