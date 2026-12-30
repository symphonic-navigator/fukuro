// The minds of a scene: who behaves how, who belongs to whom, and what the heroes hear of it.
import { dialProblem, DIALS, dialsOf, DIFFICULTIES, EARSHOT, explain, type Difficulty, type Dials, type Extra, type Minds, type Orders, type Resolved, type Said, type Table } from '@fukuro/mind'
import { checkKind, copyState, look, type Content, type GameState, type World } from '@fukuro/rules'
import { z } from 'zod'
import { fightCounts, holds } from './direct.ts'
import { placesFor, postFor, squaresOfPlace, whoIs } from './fixtures.ts'
import type { LogLine } from './log.ts'
import { askScript, findOrders } from './orders.ts'
import type { RunDeps, RunSettings } from './run.ts'
import type { StoryWorld } from './story.ts'
import { prepare, type Scene } from './scene.ts'

export interface SceneTable extends Table {
  difficulty: Difficulty
  /** Every setting of a creature, with every step that has touched it. */
  explain(w: World, id: string): Record<string, Resolved>
  /** What went wrong with the scripts since somebody asked last. */
  troubles(): string[]
}
/** The running world a fight belongs to. Without it nobody knows of places, phases and scripts. */
export interface LiveFight { world: StoryWorld; deps: RunDeps }
/** How clever enemies are, and how far they go, by the settings of the game. */
export const difficultyOf = ({ cleverness = 1, tricks = true }: Partial<RunSettings>): Difficulty => ({ name: 'of the game', cleverness, tricks })
/** What everybody in a scene is like: their kind, their stat block, their group, themselves, and then the difficulty. */
export function tableOf(scene: Scene, ids: Readonly<Record<string, string>>, content: Content, difficulty: Difficulty = DIFFICULTIES.normal, live: () => LiveFight | null = () => null): SceneTable {
  const keyOf = new Map(Object.entries(ids).map(([key, id]) => [id, key]))
  const entries = new Map(scene.creatures.map((c) => [c.key, c]))
  const groups = new Map(scene.groups.flatMap((g) => g.members.map((key) => [key, g] as const)))
  const known = new Map<string, Dials>()
  const troubles = new Set<string>()
  const reported = new Set<string>()
  /** The phases somebody is in, in the order of the scene. */
  const phasesOf = (id: string) => {
    const happened = live()?.world.brawl?.happened
    return happened ? scene.fights.flatMap((f) => f.phases.filter((p) => happened[`${f.key}:${p.key}`] !== undefined && whoIs(scene, ids, p.of).includes(id))) : []
  }
  const more = (w: World, id: string) => {
    const { side, definition } = w.creature(id)
    const key = keyOf.get(id) ?? ''
    const [entry, group] = [entries.get(key), groups.get(key)]
    const extras: Extra[] = [
      ...(side === 'heroes' && definition === null ? [{ from: 'party', manners: { kind: 'kind.hero' } }] : []),
      ...(group ? [{ from: `group ${group.key}`, manners: group }] : []),
      ...(entry ? [{ from: entry.name ?? key, manners: entry }] : []),
      ...phasesOf(id).map((phase): Extra => ({ from: `phase ${phase.key}`, manners: phase })),
    ]
    // The difficulty is about whoever stands against the player.
    return { extras: extras.filter(({ manners }) => manners.kind === undefined || content.has(manners.kind)), difficulty: side === 'heroes' ? DIFFICULTIES.normal : difficulty }
  }
  const trouble = (text: string) => { if (!reported.has(text)) { reported.add(text); troubles.add(text) } }
  return {
    content, difficulty,
    dials(w, id) {
      const key = [id, ...phasesOf(id).map((p) => p.key)].join(' ')
      let dials = known.get(key)
      if (!dials) known.set(key, (dials = dialsOf(w, id, more(w, id))))
      return dials
    },
    places(w, id) { const it = live(); return it ? placesFor(it.deps, ids, it.world.objects, w.state, id) : [] },
    postOf(w, id) { const it = live(); return it ? postFor(it.deps, ids, it.world.objects, w.state, id) : null },
    ...(scene.fights.some((f) => f.orders.length > 0) ? { orders(w: World, id: string): Orders | null {
      const it = live()
      if (!it?.world.brawl) return null
      const mine = scene.fights.flatMap((f) => (fightCounts(f, it.world, it.deps, w.state) ? f.orders.filter((o) => whoIs(scene, ids, o.who).includes(id) && (!o.when || holds(o.when, f, it.world, it.deps, w.state))) .map((o) => ({ f, o })) : []))
      if (mine.length === 0) return null
      return look(copyState(w.state), content, (copy) => mine.reduce<Orders | null>((sum, { f, o }) => {
        const script = findOrders(o.script, it.deps.scripts)
        if (!script) { trouble(`There is no fight script "${o.script}".`); return sum }
        const said = askScript(script, {
          w: copy, me: id, round: copy.state.encounter!.round, creature: (key) => ids[key] ?? null, keyOf: (who) => keyOf.get(who) ?? null,
          place(key) { const place = scene.places.find((p) => p.key === key); return place ? [...squaresOfPlace(it.deps.ground, it.world.objects, place)] : [] },
          happened: (key) => it.world.brawl?.happened?.[key.includes(':') ? key : `${f.key}:${key}`] !== undefined,
        }, o.with, trouble)
        return said ? { ...sum, ...said, points: { ...sum?.points, ...said.points } } : sum
      }, null))
    } } : {}),
    troubles: () => { const all = [...troubles]; troubles.clear(); return all },
    explain: (w, id) => explain(w, id, more(w, id)),
    groupOf(id) {
      const group = groups.get(keyOf.get(id) ?? '')
      return group ? { key: `group ${group.key}`, leader: ids[group.leader ?? ''] ?? null, together: group.alarm !== 'by-ear' } : null
    },
  }
}
export interface Setting { name: string; value: string; /** Every step that has touched it, the last one counts. */ from: { from: string; value: string }[]; pinned: string | null; doc: string }
const settingWords = (value: unknown): string => (Array.isArray(value) ? value.join(', ') || 'none' : typeof value === 'number' ? String(Math.round(value * 100) / 100) : value === true ? 'yes' : value === false ? 'no' : String(value))
/** Every setting of a creature in a scene, in words, with where it comes from. */
export function settingsFor(table: SceneTable, state: GameState, id: string): Setting[] {
  return look(state, table.content, (w) => Object.entries(table.explain(w, id))).map(([name, r]) => ({ name, value: settingWords(r.value), from: r.from.map((s) => ({ from: s.from, value: settingWords(s.value) })), pinned: r.pinned, doc: (DIALS as Record<string, { doc: string }>)[name]?.doc ?? '' }))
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
  intention: z.strictObject({ what: z.strictObject({ kind: z.string(), key: z.string(), label: z.string(), target: z.string().optional(), thing: z.string().optional() }), from: Place, points: z.number(), because: Reasons, since: z.number() }).nullable(),
  occasions: z.array(z.string()), health: z.number(), mood: z.enum(['fights', 'flees', 'cornered']), begged: z.boolean(), seed: z.number(), orders: z.strictObject({ round: z.number(), times: z.number() }).optional(),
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
    case 'order-refused': return `${name(who)} was told to do something by a script, and thinks for themselves: ${about}.`
  }
}
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const aboutWords = (about: string, content: Content): string => (content.has(about) ? content.all().find((d) => d.id === about)!.name.toLowerCase() : checkKind(content, about)?.name ?? (about === 'spell' ? 'magic' : about.replaceAll('-', ' ')))
