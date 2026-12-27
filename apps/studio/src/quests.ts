// Quests as a page to look at and to change: every step, every way on, every end, and who in the story makes it happen.
import { keyOf, kindOf, nameOf, pick, QuestSchema, refsOf, stamped, type Condition, type QuestDef, type RawDefinition, type StateDef } from '@fukuro/story'
import { parseDefinitions } from '@fukuro/story/yaml'
import { namesIn } from './screenplay.ts'
import { changeYaml, definitionText, withDefinition, withoutDefinition, type Change } from './yaml-edit.ts'

type Raw = Record<string, any>
/** The definitions of a story folder. `source` is seen from the folder "stories". */
export interface Told { definitions: readonly RawDefinition[]; hooks?: readonly { name: string; writes: readonly string[] }[] | undefined; sequences?: Readonly<Record<string, { effects?: readonly unknown[] }>> | undefined }

// ---- what there is in a story ----

export interface Thing { id: string; name: string; summary: string }
export interface Said extends Thing { /** Whose conversation it belongs to. */ who: string; source: string | undefined }
/** Who makes something happen: a line of a conversation, a reaction, the end of another quest. */
export interface Doer { words: string; source: string | undefined; /** Words that stand in the line of the file. */ at: string }
export interface Known {
  things: Record<'state' | 'character' | 'group' | 'item' | 'place' | 'dialogue' | 'quest', Thing[]>
  states: Map<string, Partial<StateDef>>
  options: Said[]
  objectives: (Thing & { quest: string })[]
  quests: Map<string, { outcomes: Thing[] }>
  doers: Map<string, Doer[]>
  name(id: string): string
}
const short = (text: string, most = 70) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text)
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const HEADS = ['set', 'change', 'add', 'remove', 'give', 'fate', 'hostile', 'quest', 'objective'] as const
/** What an effect changes, as it is asked for: "quest.a start" for a quest that begins. */
const touchedBy = (effect: Raw): string | null => {
  const head = HEADS.find((it) => typeof effect[it] === 'string')
  return head === undefined ? null : head === 'quest' ? `${effect['quest']} ${effect['do']}` : head === 'objective' ? keyOf(effect['objective']) : String(effect[head])
}

/** Everything a condition can ask for and an effect can change. Reads also what is not quite right yet. */
export function knownIn({ definitions, hooks = [], sequences = {} }: Told, more: readonly RawDefinition[] = []): Known {
  const all = [...definitions, ...more].flatMap((it): { data: Raw; source: string | undefined }[] => (it.data && typeof it.data === 'object' && typeof (it.data as Raw)['id'] === 'string' ? [{ data: it.data as Raw, source: it.source }] : []))
  const base = namesIn(all)
  const speakers = new Map(all.flatMap(({ data }) => (data['dialogue'] ? [[String(data['dialogue']), base(data['id'])] as const] : [])))
  const things: Known['things'] = { state: [], character: [], group: [], item: [], place: [], dialogue: [], quest: [] }
  const [states, quests, doers, names] = [new Map<string, Partial<StateDef>>(), new Map<string, { outcomes: Thing[] }>(), new Map<string, Doer[]>(), new Map<string, string>()]
  const [options, objectives]: [Said[], Known['objectives']] = [[], []]
  const seen = new Set<string>()
  const note = (effects: unknown, doer: Doer) => {
    for (const effect of Array.isArray(effects) ? effects : []) {
      const what = effect && typeof effect === 'object' ? touchedBy(effect as Raw) : null
      if (what) doers.set(what, [...(doers.get(what) ?? []), doer])
    }
  }
  const talk = (nodes: unknown, loose: unknown, who: string, source: string | undefined) => {
    const option = (o: Raw) => {
      if (typeof o?.['id'] !== 'string') return
      const text = String(o['text'] ?? base(o['id']))
      options.push({ id: o['id'], name: text, summary: String(o['summary'] ?? ''), who, source })
      names.set(keyOf(o['id']), text)
      note(o['effects'], { words: `${who}: “${short(text)}”`, source, at: `id: ${o['id']}` })
    }
    for (const o of Array.isArray(loose) ? loose : []) option(o)
    for (const n of Array.isArray(nodes) ? (nodes as Raw[]) : []) {
      note(n?.['effects'], { words: `${who} says “${short(String(n['text'] ?? n['lines']?.[0]?.text ?? base(String(n['id']))))}”`, source, at: `id: ${n['id']}` })
      for (const o of Array.isArray(n?.['options']) ? n['options'] : []) option(o)
    }
  }
  for (const { data, source } of all) {
    const id = data['id'] as string
    if (seen.has(id)) continue
    seen.add(id)
    const kind = kindOf(id)
    const thing: Thing = { id, name: kind === 'dialogue' ? speakers.get(id) ?? capital(base(id)) : capital(base(id)), summary: String(data['summary'] ?? '') }
    if (kind && kind in things) things[kind as 'state'].push(thing)
    const at = `id: ${id}`
    if (kind === 'state') states.set(id, data)
    if (kind === 'dialogue') {
      talk(data['nodes'], null, speakers.get(id) ?? base(String(data['voice'] ?? id)), source)
      note(data['early']?.effects, { words: `leaving ${thing.name} early`, source, at })
    }
    if (kind === 'contribution') talk(data['nodes'], [...(Array.isArray(data['add']) ? data['add'] : []), ...(Array.isArray(data['replace']) ? (data['replace'] as Raw[]).map((it) => it['by']) : [])], capital(base(id)), source)
    if (kind === 'reaction') note(data['effects'], { words: short(thing.summary || thing.name, 90), source, at })
    if (kind === 'quest') {
      const list = (it: unknown): Raw[] => (Array.isArray(it) ? it.filter((x) => x && typeof x === 'object' && typeof x.id === 'string') : [])
      quests.set(id, { outcomes: list(data['outcomes']).map((o) => ({ id: o['id'], name: capital(base(o['id'])), summary: String(o['text'] ?? '') })) })
      for (const o of list(data['stages']).flatMap((s) => list(s['objectives']))) {
        objectives.push({ id: o['id'], name: String(o['text'] ?? base(o['id'])), summary: '', quest: id })
        names.set(keyOf(o['id']), String(o['text'] ?? base(o['id'])))
      }
      for (const o of [...list(data['outcomes']), ...list(data['lock-outs'])]) note(o['effects'], { words: `“${thing.name}” ends with “${base(o['id'])}”`, source, at: `id: ${o['id']}` })
    }
  }
  const folder = definitions.find((it) => it.source)?.source?.replaceAll('\\', '/').split('/')[0]
  for (const [name, { effects }] of Object.entries(sequences)) note(effects, { words: `the sequence “${name}”`, source: `${folder}/sequences.ts`, at: name })
  for (const hook of hooks) for (const id of hook.writes) doers.set(id, [...(doers.get(id) ?? []), { words: `the code “${hook.name}”`, source: `${folder}/hooks.ts`, at: hook.name }])
  for (const list of Object.values(things)) list.sort((a, b) => a.name.localeCompare(b.name))
  return { things, states, options, objectives, quests, doers, name: (id) => names.get(keyOf(id)) ?? base(id) }
}

/** What makes a condition come true, and what nobody brings about yet. */
export function causesOf(condition: Condition, known: Known): { by: Doer[]; missing: string[] } {
  const [by, missing]: [Doer[], string[]] = [[], []]
  for (const { kind, id } of refsOf(condition)) {
    if (kind === 'option') {
      const option = known.options.find((it) => keyOf(it.id) === keyOf(id))
      if (option) by.push({ words: `${option.who}: “${short(option.name)}”`, source: option.source, at: `id: ${option.id}` })
      else missing.push(`There is no answer “${known.name(id)}”.`)
    } else if (kind === 'state') {
      const state = known.states.get(id)
      if (!state) missing.push(`There is no “${known.name(id)}” in this story.`)
      else if (state.when) by.push(...causesOf(state.when, known).by)
      else if (known.doers.has(id)) by.push(...known.doers.get(id)!)
      else missing.push(`Nothing in the story changes “${known.name(id)}” yet.`)
    } else if (kind === 'item') by.push(...(known.doers.get(id) ?? []))
  }
  return { by: by.filter((it, i) => by.findIndex((other) => other.words === it.words && other.at === it.at) === i), missing: [...new Set(missing)] }
}

// ---- the quests of a file ----

/** Where a stage leads. Exactly one of the two. */
export interface Way { stage?: string; outcome?: string; when?: Condition | undefined }
export interface Page { id: string; line: number; quest: QuestDef | null; /** Why it cannot be shown. */ faults: string[]; /** The line of a part. */ lineOf(at: readonly (string | number)[]): number }

export function questsIn(text: string): Page[] {
  return parseDefinitions(text).flatMap((raw): Page[] => {
    const id = (raw.data as Raw | null)?.['id']
    if (typeof id !== 'string' || kindOf(id) !== 'quest') return []
    const read = QuestSchema.safeParse(raw.data)
    const lineOf = (at: readonly (string | number)[]) => raw.line?.(at) ?? 1
    return [{ id, line: lineOf([]), quest: read.success ? read.data : null, faults: read.success ? [] : read.error.issues.map((it) => `${it.path.join('.')}: ${it.message}`), lineOf }]
  })
}
/** All ways on from a stage. Those that nobody has written are the engine's: the next stage, or the first good end. */
export function waysOf(quest: QuestDef, index: number): { ways: Way[]; written: boolean } {
  const stage = quest.stages[index]!
  if (stage.then) return { ways: stage.then.map((it): Way => ({ ...(it.stage === undefined ? {} : { stage: pick(quest.stages, it.stage)?.id ?? it.stage }), ...(it.outcome === undefined ? {} : { outcome: pick(quest.outcomes, it.outcome)?.id ?? it.outcome }), ...(it.when ? { when: it.when } : {}) })), written: true }
  const next = quest.stages[index + 1]
  return { ways: [next ? { stage: next.id } : { outcome: (quest.outcomes.find((o) => o.status === 'completed') ?? quest.outcomes[0]!).id }], written: false }
}

// ---- the picture of a quest ----

export interface Box { id: string; kind: 'stage' | 'good' | 'bad' | 'lost'; name: string; x: number; y: number; /** Nothing leads here. */ alone: boolean }
export interface Line { from: string; to: string; /** Only then. */ words: string; kind: 'way' | 'detour' | 'lost' }
export interface Picture { boxes: Box[]; lines: Line[]; columns: number; rows: number }
export const LOST = '(lost)'

/** Stages from left to right, ends on the right. `say`: a condition in words. */
export function pictureOf(quest: QuestDef, say: (condition: Condition) => string): Picture {
  const lines: Line[] = quest.stages.flatMap((stage, i) => waysOf(quest, i).ways.map((way): Line => ({ from: stage.id, to: way.stage ?? way.outcome!, words: way.when ? say(way.when) : '', kind: 'way' })))
  for (const need of quest.needs) {
    const other = need.otherwise === undefined ? undefined : pick(quest.stages, need.otherwise)
    if (other && other !== quest.stages[0]) lines.push({ from: quest.stages[0]!.id, to: other.id, words: need.because ?? '', kind: 'detour' })
  }
  const depth = new Map<string, number>([[quest.stages[0]!.id, 0]])
  // As far to the right as the longest way there. A way back does not count.
  const walk = (id: string, path: string[]) => {
    for (const { from, to } of lines) {
      if (from !== id || path.includes(to) || !quest.stages.some((s) => s.id === to) || (depth.get(to) ?? -1) >= path.length) continue
      depth.set(to, path.length)
      walk(to, [...path, to])
    }
  }
  walk(quest.stages[0]!.id, [quest.stages[0]!.id])
  const reached = new Set(lines.filter((it) => depth.has(it.from)).map((it) => it.to))
  const last = Math.max(0, ...depth.values())
  const heights = new Map<number, number>()
  const place = (x: number) => { const y = heights.get(x) ?? 0; heights.set(x, y + 1); return { x, y } }
  const boxes: Box[] = quest.stages.map((s, i) => ({ id: s.id, kind: 'stage', name: capital(namesIn([])(s.id)), ...place(depth.get(s.id) ?? Math.min(i, last)), alone: !depth.has(s.id) }))
  for (const o of quest.outcomes) boxes.push({ id: o.id, kind: o.status === 'failed' ? 'bad' : 'good', name: capital(namesIn([])(o.id)), ...place(last + 1), alone: !reached.has(o.id) })
  if (quest['lock-outs'].length > 0 || quest.needs.some((it) => it.otherwise === undefined)) boxes.push({ id: LOST, kind: 'lost', name: 'Lost on the way', ...place(last + 1), alone: false })
  return { boxes, lines, columns: last + 2, rows: Math.max(...heights.values()) }
}

// ---- changing ----

const random = (below: number) => Math.floor(Math.random() * below)
/** Words turned into the name in an ID: "Find the key!" is "find-the-key". */
export function slug(words: string, most = 40): string {
  const plain = words.normalize('NFKD').replace(/ß/g, 'ss').replace(/\p{M}/gu, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return plain.length <= most ? plain : plain.slice(0, most).replace(/-[^-]*$/, '')
}
/** A name nobody has yet. */
export function freeName(name: string, taken: Iterable<string>): string {
  const all = new Set([...taken].map(nameOf))
  let n = 1
  while (all.has(n === 1 ? name : `${name}-${n}`)) n++
  return n === 1 ? name : `${name}-${n}`
}
const permanent = (words: string, otherwise: string, taken: Iterable<string>) => stamped(freeName(slug(words) || otherwise, taken), random)
const idsIn = (quest: QuestDef) => [...quest.stages.flatMap((s) => [s.id, ...s.objectives.map((o) => o.id)]), ...quest.outcomes.map((o) => o.id), ...quest['lock-outs'].map((l) => l.id)]

/** A state that says that something has happened. Until something sets it, it is a reminder. */
const flagFor = (words: string, known: Known): Raw => ({ id: `state.${freeName(slug(words) || 'something-happened', [...known.states.keys()].map((id) => id.slice('state.'.length)))}`, summary: capital(words), name: capital(words), owner: 'world' })
/** Writes a new flag into the file and gives back its ID. */
export function addFlag(text: string, words: string, known: Known): { text: string; id: string } {
  const flag = flagFor(words, known)
  return { text: withDefinition(text, flag), id: flag['id'] }
}

/** The steps of the page that are more than one field. Each gives back the whole text, or null if it cannot be done. */
export const deeds = {
  /** An objective brings its own flag along: something in the story has to set it later. */
  addObjective(text: string, quest: QuestDef, stage: number, words: string, known: Known): string | null {
    const flag = flagFor(words, known)
    const next = changeYaml(text, quest.id, { at: ['stages', stage, 'objectives'], insert: { id: permanent(words, 'objective', idsIn(quest)), text: words, done: { state: flag['id'] } } })
    return next && withDefinition(next, flag)
  },
  /** Behind the last one, so everything that led to an end from there now leads through it. */
  addStage(text: string, quest: QuestDef, words: string, known: Known): string | null {
    const flag = flagFor(words, known)
    const id = permanent(words, 'step', idsIn(quest))
    const stage = { id, journal: '', objectives: [{ id: permanent(words, 'objective', [...idsIn(quest), id]), text: words, done: { state: flag['id'] } }] }
    const last = quest.stages.length - 1
    const ends = quest.stages[last]!.then
    // The branches at the end stay at the end.
    const freed = ends ? changeYaml(text, quest.id, { at: ['stages', last, 'then'], set: undefined }) : text
    const next = freed && changeYaml(freed, quest.id, { at: ['stages'], insert: { ...stage, ...(ends ? { then: ends } : {}) } })
    return next && withDefinition(next, flag)
  },
  /** Ways to it lead on to where it led, if there is only one such place. */
  removeStage(text: string, quest: QuestDef, index: number): string | null {
    if (quest.stages.length < 2) return null
    const gone = quest.stages[index]!
    const [on, ...more] = waysOf(quest, index).ways
    if (quest.stages.some((s, i) => i !== index && s.then?.some((w) => w.stage !== undefined && pick(quest.stages, w.stage) === gone)) && more.length > 0) return null
    let next: string | null = text
    for (const [i, stage] of quest.stages.entries()) {
      if (i === index || !stage.then || !next) continue
      const then = stage.then.map((way) => (way.stage !== undefined && pick(quest.stages, way.stage) === gone ? { ...on, ...(way.when ? { when: way.when } : {}) } : way))
      if (then.some((way, j) => way !== stage.then![j])) next = changeYaml(next, quest.id, { at: ['stages', i, 'then'], set: then })
    }
    // The last one hands its ends to the one before it.
    if (next && index === quest.stages.length - 1 && index > 0 && gone.then && !quest.stages[index - 1]!.then) next = changeYaml(next, quest.id, { at: ['stages', index - 1, 'then'], set: gone.then })
    return next && changeYaml(next, quest.id, { at: ['stages'], remove: index })
  },
  addOutcome(text: string, quest: QuestDef, words: string): string | null {
    return changeYaml(text, quest.id, { at: ['outcomes'], insert: { id: freeName(slug(words, 24) || 'end', quest.outcomes.map((o) => o.id)), text: words } })
  },
  /** Nothing may lead there any more. */
  removeOutcome(text: string, quest: QuestDef, index: number): string | null {
    const { id } = quest.outcomes[index]!
    if (quest.outcomes.length < 2 || quest.stages.some((s) => s.then?.some((w) => w.outcome !== undefined && pick(quest.outcomes, w.outcome)?.id === id))) return null
    return changeYaml(text, quest.id, { at: ['outcomes'], remove: index })
  },
  setWays(text: string, quest: QuestDef, stage: number, ways: readonly Way[]): string | null {
    return changeYaml(text, quest.id, { at: ['stages', stage, 'then'], set: ways.length === 0 ? undefined : ways })
  },
  addLockOut(text: string, quest: QuestDef, words: string, known: Known): string | null {
    const flag = flagFor(words, known)
    const next = changeYaml(text, quest.id, { at: ['lock-outs'], insert: { id: permanent(words, 'too-late', idsIn(quest)), when: { state: flag['id'] }, because: words } })
    return next && withDefinition(next, flag)
  },
  change: (text: string, quest: QuestDef, change: Change): string | null => changeYaml(text, quest.id, change),
}

/** A quest to begin with: one step, one end. It is marked as planned, so nothing in it is an error yet. */
export function newQuest(name: string, known: Known): { slug: string; id: string; text: string } {
  const own = freeName(slug(name) || 'quest', known.things.quest.map((it) => it.id.slice('quest.'.length)))
  const flag = flagFor(`${name}: first step`, known)
  const step = stamped('first-step', random)
  const quest = {
    id: `quest.${own}`, summary: `What "${name}" is about, in one sentence.`, name, 'not-built-yet': true,
    stages: [{ id: step, journal: 'What the journal says at this point.', objectives: [{ id: stamped('first-thing', random), text: 'What there is to do', done: { state: flag['id'] } }] }],
    outcomes: [{ id: 'done', text: 'How it ended.' }],
  }
  return { slug: own, id: quest.id, text: `${definitionText(quest)}---\n${definitionText(flag)}` }
}


/** The stories as they would be if everything were saved. `drafts`: path of a file and its text. */
export function toldNow(stories: Readonly<Record<string, Told>>, drafts: ReadonlyMap<string, string>): Record<string, Told> {
  const pathOf = (source: string | undefined) => `stories/${source?.replaceAll('\\', '/')}`
  return Object.fromEntries(Object.entries(stories).map(([name, told]) => {
    const changed = [...drafts].filter(([path]) => path.startsWith(`stories/${name}/`) && /\.ya?ml$/.test(path))
    if (changed.length === 0) return [name, told]
    const paths = new Set(changed.map(([path]) => path))
    return [name, { ...told, definitions: [...told.definitions.filter((it) => !paths.has(pathOf(it.source))), ...changed.flatMap(([path, text]) => parseDefinitions(text, path.slice('stories/'.length)))] }]
  }))
}
/** Flags that only this quest asked for, and does not any more, go with what asked for them. Nothing that somebody else uses or sets. */
export function tidy(before: string, after: string, { definitions }: Told, source: string): string {
  const mentions = (text: string, id: string) => text.match(new RegExp(`${id.replace('.', '\\.')}(?![\\w-])`, 'g'))?.length ?? 0
  const elsewhere = JSON.stringify(definitions.filter((it) => it.source?.replaceAll('\\', '/') !== source).map((it) => it.data))
  let text = after
  for (const { data } of parseDefinitions(before)) {
    const id = (data as Raw | null)?.['id']
    if (typeof id !== 'string' || kindOf(id) !== 'state' || mentions(before, id) < 2 || mentions(text, id) !== 1 || mentions(elsewhere, id) > 0) continue
    text = withoutDefinition(text, id)
  }
  return text
}
