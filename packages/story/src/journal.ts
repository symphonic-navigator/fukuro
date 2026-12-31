import { evaluate, objectiveStatus, type Reader } from './conditions.ts'
import { pick } from './content.ts'
import { filler } from './fill.ts'
import { questName } from './quests.ts'
import type { QuestStatus } from './schema.ts'

export interface JournalEntry {
  quest: string
  name: string
  main: boolean
  status: QuestStatus
  /** What the stage or the outcome says. */
  text: string
  because: string | null
  /** The quest it is a part of, if the player knows of that one. */
  partOf?: string
  /** What it was called before. */
  before?: string
  objectives: { id: string; text: string; status: 'open' | 'done' | 'passed'; optional: boolean; /** Where it can be done right now, as the author says. Only while it is open. */ where?: string[] }[]
}
/** What the player knows of quests: a view, which holds nothing. */
export function journal<W>(r: Reader<W>): JournalEntry[] {
  const told = filler(r.host, r.content, r.world)
  const entries = r.content.asWritten('quest').flatMap((def): JournalEntry[] => {
    const quest = r.story.quests[def.id]
    if (!quest || quest.status === 'unknown') return []
    const missed = def.missed ?? r.content.settings['missed-quests']
    if (quest.status === 'missed' ? missed === 'none' || (missed === 'known' && !quest.known) : !quest.known) return []
    const stage = quest.stage === null ? undefined : pick(def.stages, quest.stage)
    const outcome = quest.outcome === null ? undefined : pick(def.outcomes, quest.outcome)
    const shown = quest.status === 'active' ? def.stages.slice(0, def.stages.indexOf(stage!) + 1).filter((s) => s === stage || s.objectives.some((o) => objectiveStatus(r, o.id) !== 'open')) : def.stages
    return [{
      quest: def.id, name: questName(r.story, def), main: def.main, status: quest.status, text: told(outcome?.text ?? stage?.journal ?? ''), because: quest.because === null ? null : told(quest.because),
      ...(def['part-of'] === undefined ? {} : { partOf: def['part-of'] }), ...(quest.called.length > 1 ? { before: quest.called.at(-2)! } : {}),
      objectives: shown.flatMap((s) => s.objectives).map((o) => ({ id: o.id, text: told(o.text), status: objectiveStatus(r, o.id), optional: o.optional, hidden: o.hidden, where: o.where }))
        // Of a quest that is over, only what was done; hidden ones never before.
        .filter((o) => o.status === 'done' || (quest.status === 'active' && !o.hidden)).map(({ hidden: _, where = [], ...o }) => {
          const now = o.status === 'open' ? where.filter((it) => it.when === undefined || evaluate(it.when, r).met).map((it) => it.at) : []
          return now.length > 0 ? { ...o, where: now } : o
        }),
    }]
  })
  const known = new Set(entries.map((q) => q.quest))
  return entries.map(({ partOf, ...q }) => (partOf !== undefined && known.has(partOf) ? { ...q, partOf } : q))
}
