// Collects definitions, checks their shape and answers questions about them. What they mean together is checked in check.ts.
import type { Vocabulary } from './host.ts'
import type { AnyHook } from './hooks.ts'
import { canonical, closest, hash, keyOf, kindOf, KINDS, nameOf, type Json, type Kind } from './names.ts'
import type { Problem } from './problems.ts'
import { SCHEMAS, SettingsSchema, type BarkDef, type CharacterDef, type ContributionDef, type Definition, type DialogueDef, type GameSettings, type GroupDef, type ItemDef, type MerchantDef, type NodeDef, type ObjectiveDef, type OptionDef, type PlaceDef, type PlaythroughDef, type QuestDef, type ReactionDef, type Settings, type StageDef, type StateDef } from './schema.ts'

export interface RawDefinition {
  data: unknown
  source?: string
  /** The line of something inside, for messages. */
  line?: (path: readonly PropertyKey[]) => number | undefined
}
interface ByKind { state: StateDef; character: CharacterDef; group: GroupDef; item: ItemDef; place: PlaceDef; dialogue: DialogueDef; quest: QuestDef; reaction: ReactionDef; bark: BarkDef; contribution: ContributionDef; merchant: MerchantDef; playthrough: PlaythroughDef }
export interface OptionHome { option: OptionDef; node: NodeDef | null; dialogue: DialogueDef | null; contribution: ContributionDef | null }
export interface NodeHome { node: NodeDef; dialogue: DialogueDef | null; contribution: ContributionDef | null }
export interface ObjectiveHome { quest: QuestDef; stage: StageDef; objective: ObjectiveDef }

export class StoryContent {
  /** As they count now: the level the player has chosen lies above those of the story and the game. */
  get settings(): Settings { return this.#settings }
  /** As the story and the game say it. */
  readonly ownSettings: Settings
  #settings: Settings
  readonly vocabulary: Vocabulary
  readonly hooks: ReadonlyMap<string, AnyHook>
  readonly fingerprint: string
  /** Old ID → today's ID. */
  readonly renamed: ReadonlyMap<string, string>
  readonly sources: ReadonlyMap<string, RawDefinition>
  readonly #defs = new Map<string, Definition>()
  readonly #kinds = new Map<Kind, Definition[]>()
  readonly #options = new Map<string, OptionHome>()
  readonly #nodes = new Map<string, NodeHome>()
  readonly #objectives = new Map<string, ObjectiveHome>()
  readonly #members = new Map<string, string[]>()
  readonly #written = new Map<string, number>()

  constructor(definitions: Definition[], settings: Settings, vocabulary: Vocabulary, hooks: AnyHook[], sources: ReadonlyMap<string, RawDefinition> = new Map()) {
    this.ownSettings = this.#settings = settings
    this.vocabulary = vocabulary
    this.hooks = new Map(hooks.map((h) => [h.name, h]))
    this.sources = sources
    const renamed = new Map<string, string>()
    for (const kind of KINDS) this.#kinds.set(kind, [])
    definitions.forEach((def, i) => this.#written.set(def.id, i))
    for (const def of [...definitions].sort((a, b) => (a.id < b.id ? -1 : 1))) {
      this.#defs.set(def.id, def)
      this.#kinds.get(kindOf(def.id)!)!.push(def)
      for (const old of def.was) renamed.set(old, def.id)
    }
    this.renamed = renamed
    for (const dialogue of this.all('dialogue')) for (const node of dialogue.nodes) {
      this.#nodes.set(keyOf(node.id), { node, dialogue, contribution: null })
      for (const option of node.options) this.#options.set(keyOf(option.id), { option, node, dialogue, contribution: null })
    }
    for (const contribution of this.all('contribution')) {
      for (const option of [...contribution.add, ...contribution.replace.map((r) => r.by)]) this.#options.set(keyOf(option.id), { option, node: null, dialogue: null, contribution })
      for (const node of contribution.nodes) {
        this.#nodes.set(keyOf(node.id), { node, dialogue: null, contribution })
        for (const option of node.options) this.#options.set(keyOf(option.id), { option, node, dialogue: null, contribution })
      }
    }
    for (const quest of this.all('quest')) for (const stage of quest.stages) for (const objective of stage.objectives) this.#objectives.set(keyOf(objective.id), { quest, stage, objective })
    for (const def of [...this.all('character'), ...this.all('item')]) for (const group of def.groups) this.#members.set(group, [...(this.#members.get(group) ?? []), def.id])
    // Tests are not part of the game, and neither are the words for people.
    this.fingerprint = hash(canonical([...this.#defs.values()].filter((d) => kindOf(d.id) !== 'playthrough')) + canonical(settings)).toString(36)
  }
  has(id: string): boolean {
    return this.#defs.has(id)
  }
  all<K extends Kind>(kind: K): ByKind[K][] {
    return this.#kinds.get(kind) as ByKind[K][]
  }
  /** The same in the order in which the author has written them. For what the player reads, never for what happens. */
  asWritten<K extends Kind>(kind: K): ByKind[K][] {
    return [...this.all(kind)].sort((a, b) => this.#written.get(a.id)! - this.#written.get(b.id)!)
  }
  find<K extends Kind>(kind: K, id: string): ByKind[K] | undefined {
    return kindOf(id) === kind ? (this.#defs.get(id) as ByKind[K] | undefined) : undefined
  }
  get<K extends Kind>(kind: K, id: string): ByKind[K] {
    const found = this.find(kind, id)
    if (!found) throw new Error(`There is no ${id}.`)
    return found
  }
  ids(): string[] {
    return [...this.#defs.keys()]
  }
  option(id: string): OptionHome | undefined {
    return this.#options.get(keyOf(id))
  }
  node(id: string): NodeHome | undefined {
    return this.#nodes.get(keyOf(id))
  }
  nodes(): NodeHome[] {
    return [...this.#nodes.values()]
  }
  optionIds(): string[] {
    return [...this.#options.values()].map((home) => home.option.id)
  }
  objective(id: string): ObjectiveHome | undefined {
    return this.#objectives.get(keyOf(id))
  }
  objectiveIds(): string[] {
    return [...this.#objectives.values()].map((home) => home.objective.id)
  }
  /** Characters and items of a group; anything else stands for itself. */
  members(id: string): string[] {
    return kindOf(id) === 'group' ? (this.#members.get(id) ?? []) : [id]
  }
  killable(character: string): boolean {
    return this.find('character', character)?.killable ?? this.settings['npcs-killable']
  }
  aggro(group: string): boolean {
    return this.find('group', group)?.aggro ?? this.settings.aggro
  }
  priority(contribution: ContributionDef): number {
    return this.settings.priorities[contribution.id] ?? contribution.priority
  }
  /** Lays the settings of a level above everything else, or takes them away again. They count from now on. */
  setLevel(said: GameSettings | null): void { this.#settings = said ? settingsUnder(this.ownSettings, said) : this.ownSettings }
  /** From the lowest to the highest, so that the highest has the last word. */
  ranked(): ContributionDef[] {
    return [...this.all('contribution')].sort((a, b) => this.priority(a) - this.priority(b) || (a.id < b.id ? -1 : 1))
  }
  /** What people call it. */
  nameOf(id: string): string {
    const def = this.#defs.get(id)
    return (def && 'name' in def && def.name) || (def?.summary ?? id)
  }
}

/** Finds a node, a stage or an outcome by its ID or by the name in front of the stamp. */
export const pick = <T extends { id: string }>(list: readonly T[], ref: string): T | undefined =>
  list.find((it) => keyOf(it.id) === keyOf(ref)) ?? list.find((it) => nameOf(it.id) === ref)

const isRecord = (it: unknown): it is Record<string, unknown> => typeof it === 'object' && it !== null && !Array.isArray(it)
/** Finished settings with others above them. In groups such as "trade" each line counts for itself. */
export const settingsUnder = (settings: Settings, above: GameSettings): Settings =>
  ({ ...settings, ...Object.fromEntries(Object.entries(above).map(([key, value]) => { const own = (settings as Record<string, unknown>)[key]; return [key, isRecord(value) && isRecord(own) ? { ...own, ...value } : value] })) }) as Settings
/** The definitions of a story with the settings of its game below its own. In groups such as "trade" each line counts for itself. */
export function withGameSettings(definitions: RawDefinition[], game: GameSettings = {}): RawDefinition[] {
  if (Object.keys(game).length === 0) return definitions
  const over = ({ data, ...raw }: RawDefinition): RawDefinition => {
    const own = data as Record<string, unknown>
    const both = Object.fromEntries(Object.entries(game).flatMap(([key, value]) => (isRecord(value) && isRecord(own[key]) ? [[key, { ...value, ...own[key] }]] : [])))
    return { ...raw, data: { ...game, ...own, ...both } }
  }
  const isSettings = ({ data }: RawDefinition) => isRecord(data) && data['id'] === 'settings'
  return definitions.some(isSettings) ? definitions.map((it) => (isSettings(it) ? over(it) : it)) : [...definitions, { data: { id: 'settings', ...game } }]
}

export interface ContentInput { definitions: RawDefinition[]; vocabulary: Vocabulary; hooks?: AnyHook[] }
/** What a game brings along, such as the items of its rules, and the definitions of a folder. The folder may say more about one of them. Whether something is a quest item is taken over if the folder says nothing about it. */
export function withKnown(known: readonly RawDefinition[], definitions: readonly RawDefinition[]): RawDefinition[] {
  type Said = { id?: string; quest?: Json; story?: Json } | null
  const theirs = new Map(known.map((d) => [(d.data as Said)?.id, d.data as Said]))
  const mine = new Set(definitions.map((d) => (d.data as Said)?.id))
  return [...known.filter((d) => !mine.has((d.data as Said)?.id)), ...definitions.map((d) => {
    const said = d.data as Said
    const quest = said?.id === undefined ? undefined : theirs.get(said.id)?.quest
    return quest === undefined || said!.quest !== undefined || said!.story !== undefined ? d : { ...d, data: { ...said, quest } as Json }
  })]
}
/** Reads the raw definitions. Whatever has the wrong shape is left out and reported. */
export function readContent({ definitions, vocabulary, hooks = [] }: ContentInput): { content: StoryContent; problems: Problem[] } {
  const problems: Problem[] = []
  const good: Definition[] = []
  const sources = new Map<string, RawDefinition>()
  let settings: Settings | null = null
  const report = (raw: RawDefinition, id: string | undefined, code: string, message: string, path: readonly PropertyKey[] = [], fix?: string) => {
    const line = raw.line?.(path)
    problems.push({ code, severity: 'error', message, ...(id === undefined ? {} : { id }), ...(raw.source === undefined ? {} : { file: raw.source }), ...(line === undefined ? {} : { line }), ...(path.length > 0 ? { path: path.join('.') } : {}), ...(fix === undefined ? {} : { fix }) })
  }
  for (const raw of definitions) {
    const broken = (raw.data as { broken?: Problem } | null)?.broken
    if (broken) {
      problems.push(broken)
      continue
    }
    const id = (raw.data as { id?: unknown } | null)?.id
    if (typeof id !== 'string') {
      report(raw, undefined, 'no-id', 'This is no definition: it has no id.')
      continue
    }
    const kind = kindOf(id)
    if (id !== 'settings' && !kind) {
      const guess = closest(id.split('.')[0]!, [...KINDS, 'settings'])
      report(raw, id, 'unknown-kind', `"${id}" has to begin with ${KINDS.map((k) => `${k}.`).join(', ')}, or be "settings".`, ['id'], guess ? `Did you mean "${guess}"?` : undefined)
      continue
    }
    const result = (kind ? SCHEMAS[kind] : SettingsSchema).safeParse(raw.data)
    if (!result.success) {
      for (const issue of result.error.issues) report(raw, id, 'shape', `${issue.path.length > 0 ? `${issue.path.join('.')}: ` : ''}${issue.message}`, issue.path)
      continue
    }
    if (sources.has(id)) {
      report(raw, id, 'declared-twice', `${id} is already declared in ${sources.get(id)!.source ?? 'another place'}.`, ['id'], 'Declare it once. If they are two different things, give one another name.')
      continue
    }
    sources.set(id, raw)
    if (kind) good.push(result.data as Definition)
    else settings = result.data as Settings
  }
  return { content: new StoryContent(good, settings ?? SettingsSchema.parse({ id: 'settings' }), vocabulary, hooks, sources), problems }
}
