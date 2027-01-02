// The whole validator: reads, plays through, and runs the playthroughs.
import { checkContent } from './check.ts'
import { StoryContent } from './content.ts'
import { explore, outsetOf, wayText, type Budget, type Explored, type Wanted } from './explore.ts'
import type { Host } from './host.ts'
import type { Game } from './state.ts'
import { keyOf, kindOf } from './names.ts'
import { endOf, runPlaythrough, type PlaythroughReport, type Sim } from './play.ts'
import type { Problem } from './problems.ts'
import { refsOf } from './refs.ts'
import type { QuestDef } from './schema.ts'
import { Questions, sliceOf } from './slice.ts'
import { allDefinitions, sitesOf } from './sites.ts'

export interface QuestReport {
  quest: string
  cast: string
  /** proven: everything was tried. sampled: the budget ran out, the rest are random games. */
  verdict: 'proven' | 'sampled' | 'not covered'
  situations: number
  samples: number
  problems: number
}
export interface StoryReport { problems: Problem[]; quests: QuestReport[]; playthroughs: PlaythroughReport[] }
export interface CheckOptions<W> { host: Host<W>; /** The parties it is played with. */ casts: Record<string, W>; budget?: Budget | undefined }
export const DEFAULT_BUDGET: Budget = { situations: 20_000, steps: 400_000 }

/** So many situations of a quest that is not built yet. */
const PLANNED = 60
/** So many of what waits for a state that is not built yet. */
const COMING = 3000
/** So many at first when looking for what no quest has led to. What one party looks for in vain, another one often finds at the first step, so everybody has a short look before anybody has a long one. */
const SHORT = 100

export function checkStory<W>(content: StoryContent, { host, casts, budget = DEFAULT_BUDGET }: CheckOptions<W>): StoryReport {
  const problems = checkContent(content)
  const report: StoryReport = { problems, quests: [], playthroughs: [] }
  const uncovered = (verdict: 'not covered'): StoryReport => ({ ...report, quests: content.all('quest').flatMap((q) => Object.keys(casts).map((cast) => ({ quest: q.id, cast, verdict, situations: 0, samples: 0, problems: 0 }))) })
  // Nothing can be played while something is missing. What is only planned is left out.
  const later = new Set(allDefinitions(content).filter((d) => d['not-built-yet']).map((d) => d.id))
  const planned = new Set(problems.filter((p) => p.severity === 'note' && p.id !== undefined).map((p) => p.id!))
  const playable = planned.size === 0 ? content : new StoryContent(allDefinitions(content).filter((d) => !planned.has(d.id)), content.settings, content.vocabulary, [...content.hooks.values()], content.sources)
  if (problems.some((p) => p.severity === 'error') || (planned.size > 0 && checkContent(playable).some((p) => p.severity === 'error'))) return uncovered('not covered')

  const add = (p: Omit<Problem, 'file' | 'line'>) => {
    if (problems.some((q) => q.code === p.code && q.id === p.id)) return
    const source = p.id === undefined ? undefined : content.sources.get(p.id)
    const line = source?.line?.([])
    problems.push({ ...p, ...(p.id !== undefined && later.has(p.id) ? { severity: 'note' as const } : {}), ...(source?.source === undefined ? {} : { file: source.source }), ...(line === undefined ? {} : { line }) })
  }
  const nodes = new Set<string>()
  const options = new Set<string>()
  const reactions = new Set<string>()
  /** What hooks have asked. Whoever comes later knows it from the beginning. */
  const asked = new Questions()
  const needs = (quest: string) => [...sliceOf(playable, [quest], asked).tokens].filter((t) => t !== quest && ['quest', 'state', 'item', 'character'].includes(kindOf(t) ?? '')).sort()
  const play = (cast: string, world: W, tokens: readonly string[], goal?: string, wanted?: Wanted, limit = budget, coming: readonly string[] = [], begin?: Game<Sim<W>>): Explored => {
    const result = explore(playable, host, world, tokens, asked, limit, goal, wanted, coming, begin)
    for (const [mine, theirs] of [[nodes, result.nodes], [options, result.options], [reactions, result.reactions]] as const) theirs.forEach((x) => mine.add(x))
    for (const p of result.problems) add({ ...p, message: `${p.message}\n    (cast: ${cast})` })
    return result
  }
  /** What was found out for one party holds for every other one that makes no difference to the quest. */
  const alike = new Map<string, QuestReport>()
  /** Where the proof of a quest begins: with every cast at the beginning of the game, or where its playthroughs end. */
  const beginnings = (quest: QuestDef): { cast: string; world: W; begin?: Game<Sim<W>>; after?: string }[] => {
    const all = Object.entries(casts).map(([cast, world]) => ({ cast, world }))
    if (quest['proof-begins-after'].length === 0) return all
    return quest['proof-begins-after'].flatMap((id) => {
      const def = playable.find('playthrough', id)
      const cast = def?.cast ?? Object.keys(casts)[0]!
      const world = casts[cast]
      // A playthrough that fails is reported below, as one.
      if (!def || world === undefined || !runPlaythrough(playable, host, world, def).ok) return []
      return [{ cast: `${cast}, after ${id}`, world, begin: endOf(playable, host, world, def), after: id }]
    })
  }
  for (const quest of playable.all('quest')) for (const { cast, world, begin, after } of beginnings(quest)) {
    const before = begin ? null : outsetOf(playable, host, world, [quest.id], asked, budget)
    const same = before === null ? undefined : alike.get(`${quest.id} ${before}`)
    if (same) { report.quests.push({ ...same, cast }); continue }
    // One that nobody can end yet would lead through the whole story, and everything found is only a note.
    const planned = later.has(quest.id)
    const result = play(cast, world, [quest.id], quest.id, undefined, planned ? { situations: Math.min(budget.situations, PLANNED), steps: budget.steps } : budget, [], begin)
    const stuck = result.stuck(quest.id)
    for (const { situation, status, waits } of stuck) {
      const way = `${after === undefined ? '' : `\n    It begins where ${after} ends.`}${wayText(result.way(situation))}\n    (cast: ${cast})`
      if (waits) add({ code: 'waits-for-step', severity: 'error', id: quest.id, message: `The quest has begun, and here it can only be completed on another step of ${[...sliceOf(playable, [quest.id], asked).given].map((id) => playable.nameOf(id)).join(' or ')}. Nobody knows whether the player can still get there.${way}`, fix: 'Give another way, or say with "lock-outs" when it is over. A quest that is only for one step can ask for it in "start".' })
      else if (status === 'active') add({ code: 'stuck', severity: 'error', id: quest.id, message: `The quest can no longer be completed, but it stays open.${way}`, fix: 'Give another way, make the item "story: true", or say with "needs" or "lock-outs" when it is over.' })
      else add({ code: 'silently-lost', severity: 'error', id: quest.id, message: `The quest can no longer be completed or even begun, and nobody says so.${way}`, fix: 'Say with "needs" or "lock-outs" when it is too late.' })
    }
    if (result.restless) add({ code: 'not-proven', severity: 'warning', id: quest.id, message: `The hook "${result.restless}" asks something new every time, so nothing is proven.\n    (cast: ${cast})`, fix: 'Ask with fixed numbers, such as "at least 3", and not with ones that are worked out from the game.' })
    else if (!result.complete && !planned) add({ code: 'not-proven', severity: 'warning', id: quest.id, message: `There are too many situations to try them all: more than ${result.situations}. The quest depends on ${needs(quest.id).join(', ')}.\n    (cast: ${cast})`, fix: 'Look for what need not be there. A condition on a quest, state or item that has nothing to do with this one multiplies the situations. See close-a-quest.md.' })
    const found: QuestReport = { quest: quest.id, cast, verdict: result.complete ? 'proven' : 'sampled', situations: result.situations, samples: result.samples, problems: stuck.length }
    report.quests.push(found)
    // A hook shows what it asks only on the way.
    const outset = begin ? null : outsetOf(playable, host, world, [quest.id], asked, budget)
    if (outset !== null) alike.set(`${quest.id} ${outset}`, found)
  }
  // ---- playthroughs ----
  for (const def of playable.all('playthrough')) {
    const cast = def.cast ?? Object.keys(casts)[0]!
    const world = casts[cast]
    if (world === undefined) {
      add({ code: 'unknown-cast', severity: 'error', id: def.id, message: `There is no cast "${cast}".`, fix: `Possible: ${Object.keys(casts).join(', ')}.` })
      continue
    }
    const result = runPlaythrough(playable, host, world, def)
    report.playthroughs.push(result)
    if (!result.ok) add({ code: 'playthrough-failed', severity: 'error', id: def.id, message: result.because! })
  }

  // The rest of the story, as far as no quest has led there. A state that is not built yet and that nobody sets is taken to come some day, at any time.
  const coming = playable.all('state').filter((s) => later.has(s.id) && s.owner === 'world' && !s.when && problems.some((p) => p.code === 'never-written' && p.id === s.id)).map((s) => s.id)
  /** What hangs on such a state may lie at the end of a long story. There the playthroughs say that it can be reached, one party is enough, and the search is a short one. What it does not find is only a note. */
  const waiting = new Set<string>()
  const played = { nodes: new Set(report.playthroughs.flatMap((p) => p.reached.nodes)), options: new Set(report.playthroughs.flatMap((p) => p.reached.options)), reactions: new Set(report.playthroughs.flatMap((p) => p.reached.reactions)) }
  const search = (cast: string, world: W, id: string, tokens: (lost: Wanted) => string[], lost: Wanted, most: number): void => {
    if (waiting.has(id)) return
    if (coming.length > 0) { const slice = sliceOf(playable, tokens(lost), asked).tokens; if (coming.some((state) => slice.has(state))) waiting.add(id) }
    // Where a playthrough has been, nobody has to look for a way.
    const left: Wanted = { nodes: lost.nodes.filter((k) => !played.nodes.has(k)), options: lost.options.filter((k) => !played.options.has(k)), reactions: lost.reactions.filter((k) => !played.reactions.has(k)) }
    for (const [mine, was, now] of [[nodes, lost.nodes, left.nodes], [options, lost.options, left.options], [reactions, lost.reactions, left.reactions]] as const) was.filter((k) => !now.includes(k)).forEach((k) => mine.add(k))
    if (left.nodes.length + left.options.length + left.reactions.length === 0) return
    if (waiting.has(id)) play(cast, world, tokens(left), undefined, left, { situations: Math.min(budget.situations, COMING), steps: budget.steps }, coming)
    else play(cast, world, tokens(left), undefined, left, { situations: most, steps: budget.steps })
  }
  const talks = (lost: Wanted) => [...lost.nodes.map((k) => `node:${k}`), ...lost.options.map((k) => `option:${k}`)]
  for (const most of budget.situations > SHORT ? [SHORT, budget.situations] : [budget.situations]) for (const [cast, world] of Object.entries(casts)) {
    for (const d of playable.all('dialogue')) {
      const lost = { nodes: d.nodes.map((n) => keyOf(n.id)).filter((k) => !nodes.has(k)), options: d.nodes.flatMap((n) => n.options).map((o) => keyOf(o.id)).filter((k) => !options.has(k)), reactions: [] }
      if (lost.nodes.length + lost.options.length > 0) search(cast, world, d.id, talks, lost, most)
    }
    for (const c of playable.all('contribution')) {
      const lost = { nodes: c.nodes.map((n) => keyOf(n.id)).filter((k) => !nodes.has(k)), options: [...c.add, ...c.replace.map((r) => r.by), ...c.nodes.flatMap((n) => n.options)].map((o) => keyOf(o.id)).filter((k) => !options.has(k)), reactions: [] }
      if (lost.nodes.length + lost.options.length > 0) search(cast, world, c.id, talks, lost, most)
    }
    for (const r of playable.all('reaction')) if (!reactions.has(r.id)) search(cast, world, r.id, () => [r.id], { nodes: [], options: [], reactions: [r.id] }, most)
  }
  const never = (id: string, what: string) => problems.push({ code: 'never-reached', severity: waiting.has(id) ? 'note' : 'warning', id, message: `No way leads to ${what}.`, ...(content.sources.get(id)?.source === undefined ? {} : { file: content.sources.get(id)!.source! }) })
  for (const { node, dialogue, contribution } of playable.nodes()) if (!nodes.has(keyOf(node.id))) never((dialogue ?? contribution)!.id, `the node ${node.id}`)
  for (const id of playable.optionIds()) if (!options.has(keyOf(id))) { const home = playable.option(id)!; if (!home.node || nodes.has(keyOf(home.node.id))) never((home.dialogue ?? home.contribution)!.id, `the option ${id}`) }
  for (const r of playable.all('reaction')) if (!reactions.has(r.id)) never(r.id, r.id)

  for (const quest of playable.all('quest')) {
    const mine = report.playthroughs.filter((p) => { const def = playable.get('playthrough', p.playthrough); return sitesOf(def).some((s) => s.is === 'condition' && refsOf(s.value).some((r) => r.id === quest.id || (r.kind === 'objective' && playable.objective(r.id)?.quest.id === quest.id))) })
    if (mine.length === 0) add({ code: 'untested', severity: 'warning', id: quest.id, message: 'No playthrough says what should come of this quest.', fix: 'Add a "playthrough." that expects something of it.' })
    else {
      if (!mine.some((p) => p.early.includes(quest.id))) add({ code: 'untested-order', severity: 'warning', id: quest.id, message: 'No playthrough does something for this quest before it begins.', fix: 'Add one that gets the item or visits the place first.' })
      const mortal = quest.needs.filter((n) => kindOf(n.character) && playable.killable(n.character))
      if (mortal.length > 0 && !mine.some((p) => mortal.some((n) => p.killed.includes(n.character)))) add({ code: 'untested-death', severity: 'warning', id: quest.id, message: `No playthrough shows what happens if ${mortal.map((n) => n.character).join(' or ')} dies.`, fix: 'Add one with "kill:".' })
    }
  }
  return report
}
