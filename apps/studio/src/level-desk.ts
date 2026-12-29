// The page "Difficulty" of the Studio: the levels of the game, side by side, and what players may change. What is changed is a draft until it is kept.
// Only what differs is written: a level of the engine becomes a "change:" with a few lines, an own one is a file of its own. docs/cookbook/make-a-level-of-difficulty.md
import { levelRows, levelsIn, startLevel, LevelRulesSchema, levelValues, type LevelRow, type LevelRules, type LevelValue } from '@fukuro/crpg'
import type { Content, DifficultyDef } from '@fukuro/rules'
import { parse, parseAllDocuments } from 'yaml'
import type { FileWays } from './open-files.ts'
import { slug } from './quests.ts'
import { changeYaml, definitionText, withoutDefinition } from './yaml-edit.ts'

export type DraftLevel = Pick<DifficultyDef, 'id' | 'name' | 'text' | 'order' | 'settings'>
export interface LevelDraft { levels: DraftLevel[]; rules: LevelRules }
export interface KeptLevels { open: boolean; draft: LevelDraft | null; news: string | null }
export interface LevelWays extends Pick<FileWays, 'canWrite' | 'list' | 'read' | 'write' | 'changed'> {
  content: Content
  /** The settings of the game, without any level. */
  usual(): object
  /** The levels the engine brings, also those this game goes without. */
  engine: readonly DraftLevel[]
  /** Outlives the page, which loads anew after every save. */
  keep(state: KeptLevels): void
}
type Settings = Readonly<Record<string, unknown>>
export interface TextFile { path: string; text: string }

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const sortedKeys = (it: Settings): [string, unknown][] => Object.entries(it).sort(([a], [b]) => (a < b ? -1 : 1))
const sameLevel = (a: DraftLevel, b: DraftLevel): boolean => a.name === b.name && a.text === b.text && a.order === b.order && same(sortedKeys(a.settings), sortedKeys(b.settings))
export const plainLevel = ({ id, name, text, order, settings }: DraftLevel): DraftLevel => ({ id, name, text: text ?? '', order, settings: { ...settings } })

/** The content of the game with these levels instead of its own, for everything that asks for levels. */
export const withLevels = (content: Content, levels: readonly DraftLevel[]): Content => ({
  ...content,
  has: (id: string) => (id.startsWith('difficulty.') ? levels.some((it) => it.id === id) : content.has(id)),
  ofKind: ((kind: Parameters<Content['ofKind']>[0]) => (kind === 'difficulty' ? [...levels] : content.ofKind(kind))) as Content['ofKind'],
})

// ---- writing ----

const RULES = LevelRulesSchema.parse({})
/** What is written as `change:` to make the one into the other. Undefined takes a line away, null what lies below. */
function linesOf(below: DraftLevel, wanted: DraftLevel): { at: string[]; set: unknown }[] {
  const lines = (['name', 'text', 'order'] as const).map((key) => ({ at: [key], set: same(below[key], wanted[key]) ? undefined : wanted[key] as unknown }))
  const [old, now] = [below.settings as Settings, wanted.settings as Settings]
  return [...lines, ...[...new Set([...Object.keys(old), ...Object.keys(now)])].map((key) => ({ at: ['settings', key], set: same(old[key], now[key]) ? undefined : now[key] ?? null }))]
}
const said = (lines: readonly { at: string[]; set: unknown }[]): Record<string, unknown> => {
  const result: Record<string, unknown> = {}
  const settings: Record<string, unknown> = {}
  for (const { at, set } of lines) if (set !== undefined) (at.length > 1 ? settings : result)[at.at(-1)!] = set
  return { ...result, ...(Object.keys(settings).length > 0 ? { settings } : {}) }
}
/** One line set or taken away, with the group it stands in. */
function put(text: string, id: string, [group, key]: [string, string], set: unknown): string | null {
  const now = (parseAllDocuments(text) as { toJS(): any }[]).map((it) => it.toJS()).find((it) => (it?.id ?? it?.change) === id)?.[group] as Settings | undefined
  if (set === undefined) return now?.[key] === undefined ? text : Object.keys(now).length === 1 ? changeYaml(text, id, { at: [group], set: undefined }) : changeYaml(text, id, { at: [group, key], set: undefined })
  return same(now?.[key], set) ? text : now ? changeYaml(text, id, { at: [group, key], set }) : changeYaml(text, id, { at: [group], set: { [key]: set } })
}
const stuck = (path: string): Error => new Error(`${path} is written in a way the Studio cannot change.`)

/** The files that have to be written so that the game has these levels and rules. `files`: "game.yaml" and what lies in "content". */
export function levelFiles(files: readonly TextFile[], engine: readonly DraftLevel[], saved: LevelDraft, wanted: LevelDraft): TextFile[] {
  const texts = new Map(files.map((it) => [it.path, it.text]))
  const change = (path: string, make: (text: string) => string | null): void => {
    const next = make(texts.get(path) ?? '')
    if (next === null) throw stuck(path)
    texts.set(path, next)
  }
  /** Where the game itself says something about a level. */
  const homeOf = (id: string): { path: string; how: 'id' | 'change' } | null => {
    for (const [path, text] of texts) {
      if (path === 'game.yaml' || !text.includes(id)) continue
      for (const it of parseAllDocuments(text) as { toJS(): any }[]) { const data = it.toJS(); if (data?.id === id) return { path, how: 'id' }; if (data?.change === id) return { path, how: 'change' } }
    }
    return null
  }
  const game = String((parse(texts.get('game.yaml') ?? '') as { id?: unknown } | null)?.id)
  const leftOut = (): string[] => ((parse(texts.get('game.yaml') ?? '') as { without?: unknown[] } | null)?.without ?? []).map(String)
  const bring = (id: string): void => { const at = leftOut().indexOf(id); if (at >= 0) change('game.yaml', (text) => changeYaml(text, game, { at: ['without'], remove: at })) }

  for (const was of saved.levels) {
    if (wanted.levels.some((it) => it.id === was.id)) continue
    const home = homeOf(was.id)
    if (home) change(home.path, (text) => withoutDefinition(text, was.id))
    if (engine.some((it) => it.id === was.id) && !leftOut().includes(was.id)) change('game.yaml', (text) => changeYaml(text, game, { at: ['without'], insert: was.id }))
  }
  for (const level of wanted.levels) {
    const before = saved.levels.find((it) => it.id === level.id)
    if (before && sameLevel(before, level)) continue
    if (!before) bring(level.id)
    const [home, below] = [homeOf(level.id), engine.find((it) => it.id === level.id)]
    if (!home) {
      const data = below ? said(linesOf(below, level)) : { name: level.name, text: level.text, order: level.order, ...(Object.keys(level.settings).length > 0 ? { settings: level.settings } : {}) }
      if (Object.keys(data).length > 0) change(freeName(texts, level.id), () => definitionText({ [below ? 'change' : 'id']: level.id, ...data }))
      continue
    }
    if (home.how === 'change' && below && Object.keys(said(linesOf(below, level))).length === 0) { change(home.path, (text) => withoutDefinition(text, level.id)); continue }
    const lines = home.how === 'change' && below ? linesOf(below, level) : [
      ...(['name', 'text', 'order'] as const).map((key) => ({ at: [key], set: level[key] as unknown })),
      ...[...new Set([...Object.keys(before?.settings ?? {}), ...Object.keys(level.settings)])].map((key) => ({ at: ['settings', key], set: (level.settings as Settings)[key] })),
    ]
    for (const { at, set } of lines) {
      const [first, second] = at as [string, string?]
      change(home.path, (text) => {
        if (second !== undefined) return put(text, level.id, [first, second], set)
        const now = (parseAllDocuments(text) as { toJS(): any }[]).map((it) => it.toJS()).find((it) => (it?.id ?? it?.change) === level.id)?.[first]
        return same(now, set) ? text : changeYaml(text, level.id, { at: [first], set })
      })
    }
  }
  const rule = (key: keyof LevelRules, value: unknown, usual: unknown): void => { if (!same(saved.rules[key], wanted.rules[key])) change('game.yaml', (text) => put(text, game, ['difficulty', key], same(value, usual) ? undefined : value)) }
  rule('start', wanted.rules.start?.replace(/^difficulty\./, ''), undefined)
  rule('own-level', wanted.rules['own-level'], RULES['own-level'])
  rule('change-while-playing', wanted.rules['change-while-playing'], RULES['change-while-playing'])
  rule('example', wanted.rules.example, undefined)
  rule('players-may-choose', wanted.rules['players-may-choose'], {})
  return [...texts].filter(([path, text]) => files.find((it) => it.path === path)?.text !== text).map(([path, text]) => ({ path, text }))
}
function freeName(texts: ReadonlyMap<string, string>, id: string): string {
  const name = `content/difficulties/${id.slice(id.indexOf('.') + 1)}`
  let path = `${name}.yaml`
  // A file that has nothing in it any more is as good as none.
  for (let n = 2; (texts.get(path) ?? '').trim() !== ''; n++) path = `${name}-${n}.yaml`
  return path
}

// ---- the desk ----

/** A level that has no name of its own in the files yet. */
const NEW = 'difficulty.new:'
export class LevelDesk {
  open: boolean
  busy = false
  news: string | null
  readonly saved: LevelDraft
  #draft: LevelDraft
  #ways: LevelWays
  #left = false
  constructor(ways: LevelWays, rules: LevelRules, kept: KeptLevels | null = null) {
    this.#ways = ways
    this.saved = { levels: levelsIn(ways.content).map(plainLevel), rules }
    this.open = kept?.open === true
    this.news = kept?.news ?? null
    this.#draft = kept?.draft ?? this.saved
  }
  get canWrite(): boolean { return this.#ways.canWrite }
  get levels(): readonly DraftLevel[] { return [...this.#draft.levels].sort((a, b) => a.order - b.order) }
  get rules(): LevelRules { return this.#draft.rules }
  get content(): Content { return withLevels(this.#ways.content, this.levels) }
  get rows(): LevelRow[] { return levelRows(this.content, this.#ways.usual(), this.rules) }
  get dirty(): boolean { return !same(this.saved.rules, this.rules) || this.saved.levels.length !== this.levels.length || this.levels.some((it) => { const was = this.saved.levels.find((l) => l.id === it.id); return !was || !sameLevel(was, it) }) }
  /** The level a new game offers first. */
  get startsWith(): string | null { return startLevel(this.content, this.rules)?.level ?? null }
  /** Which option each line has on this level. */
  values(level: DraftLevel): Record<string, number> { return levelValues(this.rows, this.content, { level: level.id }) }
  /** Those of the engine this game goes without. */
  get missing(): readonly DraftLevel[] { return this.#ways.engine.filter((it) => !this.#draft.levels.some((l) => l.id === it.id)) }

  show(): void { this.open = true; this.#tell() }
  hide(): void { this.open = false; this.news = null; this.#tell() }
  /** The page is about to load anew. Whatever breaks off now is no news. */
  leave(): void { this.#left = true }

  change(id: string, what: Partial<Pick<DraftLevel, 'name' | 'text'>>): void { this.#levels((all) => all.map((it) => (it.id === id ? { ...it, ...what } : it))) }
  /** One line of a level. The way the game was written is not said at all. */
  write(id: string, row: LevelRow, option: number): void {
    const to = row.options[option]
    if (!to) return
    this.#levels((all) => all.map((it) => {
      if (it.id !== id) return it
      const { [row.setting]: _, ...others } = it.settings as Record<string, unknown>
      return { ...it, settings: (option === row.usual ? others : { ...others, [row.setting]: to.value }) as DraftLevel['settings'] }
    }))
  }
  move(id: string, by: 1 | -1): void {
    const all = [...this.levels]
    const at = all.findIndex((it) => it.id === id)
    const [one, two] = [all[at], all[at + by]]
    if (!one || !two) return
    if (one.order !== two.order) return this.#levels((list) => list.map((it) => (it === one ? { ...it, order: two.order } : it === two ? { ...it, order: one.order } : it)))
    // Two with the same number: everybody gets a new one.
    all.splice(at, 1)
    all.splice(at + by, 0, one)
    this.#levels(() => all.map((it, i) => ({ ...it, order: (i + 1) * 10 })))
  }
  /** A copy of this level right of it, or an empty one at the end. */
  add(from?: string): void {
    const all = this.levels
    const old = all.find((it) => it.id === from)
    const next = old ? all[all.indexOf(old) + 1] : undefined
    const order = old && next ? (old.order + next.order) / 2 : (all.at(-1)?.order ?? 0) + 10
    const names = new Set(all.map((it) => it.name))
    const base = old?.name ?? 'New level'
    let name = old ? `${base} 2` : base
    for (let n = 2; names.has(name); n++) name = `${base} ${n}`
    let n = 1
    while (all.some((it) => it.id === `${NEW}${n}`)) n++
    this.#levels((list) => [...list, { id: `${NEW}${n}`, name, text: old?.text ?? '', order, settings: { ...old?.settings } }])
  }
  remove(id: string): void {
    if (this.levels.length < 2) return
    if (this.rules.start === id) this.#rules({ start: undefined })
    this.#levels((all) => all.filter((it) => it.id !== id))
  }
  bringBack(id: string): void { const it = this.missing.find((l) => l.id === id); if (it) this.#levels((all) => [...all, plainLevel(it)]) }

  start(id: string): void { this.#rules({ start: id }) }
  direct(what: Partial<Pick<LevelRules, 'own-level' | 'change-while-playing'>>): void { this.#rules(what) }
  /** Lets players choose an option for a level of their own, or not any more. */
  offer(row: LevelRow, option: number): void {
    const values = row.options.filter((it, i) => (i === option ? !it.open : it.open)).map((it) => it.value)
    const { [row.setting]: _, ...others } = this.rules['players-may-choose']
    // What would be open anyway need not be said.
    const usual = levelRows(this.content, this.#ways.usual(), { ...this.rules, 'players-may-choose': others }).find((it) => it.setting === row.setting)!.options.filter((it) => it.open).map((it) => it.value)
    this.#rules({ 'players-may-choose': same(values, usual) ? others : { ...others, [row.setting]: values as LevelValue[] } })
  }

  takeBack(): void { this.#draft = this.saved; this.news = null; this.#tell() }
  async save(): Promise<void> {
    if (!this.dirty || this.busy || !this.canWrite) return
    this.busy = true
    this.#tell()
    try {
      const wanted = this.#named()
      const paths = (await this.#ways.list()).map((it) => it.path).filter((it) => it === 'game.yaml' || /^content\/.*\.ya?ml$/.test(it))
      const read = await Promise.all(paths.map(async (path) => ({ path, was: await this.#ways.read(path) })))
      const files = read.flatMap(({ path, was }) => (was ? [{ path, text: was.text }] : []))
      const next = levelFiles(files, this.#ways.engine, this.saved, wanted)
      this.news = 'Saved.'
      // The page may load anew before the answer is here, and then the files say it.
      this.#keep(null)
      const done = await Promise.all(next.map((it) => this.#ways.write(it.path, it.text, read.find((r) => r.path === it.path)?.was?.version ?? null)))
      done.forEach((it, i) => {
        if (it.status === 'changed') throw new Error(`${next[i]!.path} was changed by somebody else just now. Try again.`)
        if (it.status === 'refused') throw new Error(`${next[i]!.path}: ${it.problems.map((p) => p.text).join(' ')}`)
      })
      Object.assign(this.saved, wanted)
      this.#draft = this.saved
    } catch (error) { this.news = `Not saved: ${(error as Error).message}` }
    this.busy = false
    this.#tell()
  }
  /** New levels get their id from their name when they are kept. It stays the same from then on: saves know it. */
  #named(): LevelDraft {
    const ids = new Map<string, string>()
    const taken = new Set([...this.levels, ...this.#ways.engine].map((it) => it.id))
    for (const it of this.levels) {
      if (!it.id.startsWith(NEW)) continue
      const base = `difficulty.${slug(it.name) || 'level'}`
      let id = base
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
      taken.add(id)
      ids.set(it.id, id)
    }
    const { start } = this.rules
    return { levels: this.levels.map((it) => ({ ...it, id: ids.get(it.id) ?? it.id })), rules: { ...this.rules, ...(start === undefined ? {} : { start: ids.get(start) ?? start }) } }
  }
  #levels(change: (all: DraftLevel[]) => DraftLevel[]): void { this.#draft = { ...this.#draft, levels: change([...this.#draft.levels]) }; this.news = null; this.#tell() }
  #rules(what: { [K in keyof LevelRules]?: LevelRules[K] | undefined }): void {
    const rules = { ...this.#draft.rules, ...what } as LevelRules
    if (rules.start === undefined) delete rules.start
    this.#draft = { ...this.#draft, rules }
    this.news = null
    this.#tell()
  }
  #keep(draft: LevelDraft | null): void { this.#ways.keep({ open: this.open, draft, news: this.news }) }
  #tell(): void {
    if (this.#left) return
    this.#keep(this.dirty ? this.#draft : null)
    this.#ways.changed()
  }
}
