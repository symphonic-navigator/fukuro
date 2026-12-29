// The whole state of a story that is being played, for whoever writes it: every state, quest, person and item,
// what is still missing and why, and the effect that would change it.
import { Draft, evaluate, keyOf, nameOf, ownersOf as ownersFor, partsOf, sameId, say, startOf, stepName, stepsOf, type Condition, type Effect, type FateName, type Json, type QuestStatus, type StateDef, type Story } from '@fukuro/story'

type Game<W> = Parameters<Story<W>['value']>[0]

export interface StateRow {
  id: string
  /** Whose value it is, or "a>b" for what a has towards b. Null: there is only one. */
  of: string | null
  name: string; summary: string; kind: StateDef['kind']; value: Json
  /** Everything a stage or a set may be. */
  values: string[]; range: [number, number] | null
  /** The name of the step it stands on, or of what lies between them. */
  step: string | null
  /** No longer what it was in the beginning. */
  changed: boolean
  /** Worked out from other things, so it cannot be set. Says from what. */
  because: string | null
}
export interface Step { id: string; text: string; status: 'open' | 'done' | 'passed'; optional: boolean; /** What it takes, and how much of that is there. */ because: string }
export interface QuestRow { id: string; name: string; summary: string; status: QuestStatus; stage: string | null; steps: Step[]; outcomes: { id: string; text: string }[]; outcome: string | null; reopens: boolean }
export interface PersonRow { id: string; name: string; fate: FateName; hostile: boolean; here: boolean; travels: boolean }
export interface ItemRow { id: string; name: string; count: number }
export interface Insight { quests: QuestRow[]; states: StateRow[]; people: PersonRow[]; items: ItemRow[] }

export const wordsFor = (id: string): string => { const words = nameOf(id.slice(id.indexOf('.') + 1)).replaceAll('-', ' '); return words.charAt(0).toUpperCase() + words.slice(1) }
const same = (a: Json, b: Json): boolean => JSON.stringify(a) === JSON.stringify(b)

export function insightOf<W>(story: Story<W>, game: Game<W>): Insight {
  const { content, host } = story
  const reader = new Draft({ content, host }, game).reader()
  const why = (condition: Condition, owner: string | null = null) => say(evaluate(condition, { ...reader, asker: { owner } }), content, 'author')
  const party = host.party(game.world)
  const travelling = [...new Set([party.main, ...party.present])].filter((id) => id !== '')

  const ownersOf = (def: StateDef): (string | null)[] => {
    // Everybody who comes along towards the main character, and whoever has begun or moved somewhere else.
    if (def.owner === 'pair') return [...new Set([...travelling.filter((id) => id !== party.main).map((id) => `${id}>${party.main}`), ...def.starts.flatMap((s) => ownersFor(reader, def, s.of, s.toward)), ...Object.entries(game.story.values).filter(([, values]) => def.id in values).map(([owner]) => owner)])]
    if (def.owner !== 'character' && def.owner !== 'faction') return [null]
    const touched = Object.entries(game.story.values).filter(([, values]) => def.id in values).map(([owner]) => owner)
    return [...new Set([...(def.owner === 'character' ? travelling : content.all('group').map((g) => g.id)), ...touched])]
  }
  const states = content.all('state').flatMap((def) => ownersOf(def).map((of): StateRow => {
    const owner = of ?? (def.owner === 'player' ? 'player' : def.owner)
    const start = startOf(reader, def, owner)
    const kept = game.story.values[owner]?.[def.id]
    const value = def.when ? evaluate(def.when, { ...reader, asker: { owner: of } }).met : kept ?? start
    return {
      id: def.id, of, name: def.name ?? wordsFor(def.id), summary: def.summary, kind: def.kind, value, values: def.values ?? [], range: def.range ?? null, step: stepName(def, stepsOf(reader, def, owner)) ?? null,
      changed: !same(value, start), because: def.when ? why(def.when, of) : null,
    }
  }))
  const quests = content.all('quest').map((def): QuestRow => {
    const now = game.story.quests[def.id]
    const at = def.stages.findIndex((s) => now?.stage != null && sameId(s.id, now.stage))
    // Before it begins: what the first stage will ask for.
    const steps = (def.stages[Math.max(0, at)]?.objectives ?? []).map((o): Step => ({
      id: o.id, text: o.text, optional: o.optional, because: why(o.done),
      status: now?.objectives[keyOf(o.id)] ?? 'open',
    }))
    return {
      id: def.id, name: def.name, summary: def.summary, status: now?.status ?? 'unknown', stage: now?.stage ? wordsFor(now.stage) : null, steps,
      outcomes: def.outcomes.map(({ id, text }) => ({ id, text })), outcome: now?.outcome ? wordsFor(now.outcome) : null, reopens: def.reopens,
    }
  })
  const present = new Set(host.here(game.world))
  const people = content.all('character').map((def): PersonRow => ({
    id: def.id, name: def.name, fate: game.story.fates[def.id]?.is ?? 'alive', hostile: game.story.hostile.includes(def.id), here: present.has(def.id), travels: travelling.includes(def.id),
  }))
  const held = host.holdings(game.world)
  const items = content.all('item').map((def): ItemRow => ({ id: def.id, name: def.name, count: held.reduce((sum, h) => sum + (h.item === def.id ? h.count : 0), 0) }))
  return { quests, states, people, items }
}
/** Puts a state where the author wants it. */
export function setting(row: StateRow, to: Json): Effect[] {
  const whose = row.of === null ? null : partsOf(row.of)
  const of = whose === null ? {} : whose.toward === null ? { of: whose.of } : { of: whose.of, toward: whose.toward }
  if (row.kind !== 'set') return [{ set: row.id, ...of, to }]
  const [before, after] = [row.value as string[], to as string[]]
  return [...before.filter((v) => !after.includes(v)).map((value) => ({ remove: row.id, ...of, value })), ...after.filter((v) => !before.includes(v)).map((value) => ({ add: row.id, ...of, value }))]
}
/** Everything that has one of these words in its name, its ID or its summary. */
export function seek<T extends { id: string; name: string }>(rows: readonly T[], words: string): T[] {
  const wanted = words.toLowerCase().split(/\s+/).filter((w) => w !== '')
  return rows.filter((row) => { const text = `${row.id} ${row.name} ${'summary' in row ? String(row.summary) : ''}`.toLowerCase(); return wanted.every((w) => text.includes(w)) })
}
