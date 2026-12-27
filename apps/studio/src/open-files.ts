// The window with the files of the game: which one is open, what was changed and not saved, and what somebody else has written meanwhile.
import type { FileProblem, GameFile, Hit } from './project.ts'

export interface Written { status: 'saved'; version: string }
export interface Refused { status: 'refused'; problems: FileProblem[] }
/** Somebody else was faster. Null: the file is gone. */
export interface Changed { status: 'changed'; text: string | null; version: string | null }
export interface FileWays {
  /** Where nothing can be saved, such as online, everything is there to read. */
  canWrite: boolean
  list(): Promise<GameFile[]>
  read(path: string): Promise<{ text: string; version: string } | null>
  write(path: string, text: string, was: string | null): Promise<Written | Refused | Changed>
  search(words: string): Promise<Hit[]>
  /** Looks at a text before it is saved. */
  check(path: string, text: string): FileProblem[]
  keep(state: KeptFiles): void
  changed(): void
}
/** `was`: the version one has read. Null: a new file. */
export interface FileDraft { text: string; was: string | null }
/** Outlives the page, which loads anew after most saves. */
export type Shelf = 'files' | 'quests'
export interface KeptFiles { open: boolean; /** What the list beside the file shows. */ shelf?: Shelf; path: string | null; line: number; drafts: Record<string, FileDraft> }
export const NO_FILES: KeptFiles = { open: false, path: null, line: 1, drafts: {} }
export function readKept(raw: unknown): KeptFiles {
  const it = raw as Partial<KeptFiles> | null
  if (!it || typeof it !== 'object') return NO_FILES
  const drafts = Object.entries(it.drafts ?? {}).filter(([, d]) => typeof d?.text === 'string' && (d.was === null || typeof d.was === 'string'))
  return { open: it.open === true, shelf: it.shelf === 'quests' ? 'quests' : 'files', path: typeof it.path === 'string' ? it.path : null, line: typeof it.line === 'number' ? it.line : 1, drafts: Object.fromEntries(drafts) }
}

export interface OpenFile { path: string; fixed: boolean; /** As it is saved. Null: it is new. */ saved: string | null; text: string; version: string | null }

export class OpenFiles {
  files: readonly GameFile[] | null = null
  open = false
  shelf: Shelf = 'files'
  file: OpenFile | null = null
  problems: FileProblem[] = []
  /** What somebody else has made of the open file. */
  theirs: Omit<Changed, 'status'> | null = null
  /** The line to show. Counts up, so that the same line can be shown twice. */
  goal = { line: 1, times: 0 }
  /** What the last save came to. */
  news: string | null = null
  busy = false
  /** Where the cursor is. */
  line = 1
  #drafts: Record<string, FileDraft>
  #wanted: string | null
  #ways: FileWays
  #timer: ReturnType<typeof setTimeout> | undefined

  constructor(ways: FileWays, kept: KeptFiles = NO_FILES) {
    this.#ways = ways
    this.#drafts = { ...kept.drafts }
    this.#wanted = kept.path
    this.line = kept.line
    this.shelf = kept.shelf ?? 'files'
    if (kept.open) void this.show()
  }
  get canWrite(): boolean { return this.#ways.canWrite }
  get dirty(): boolean { return this.file !== null && this.file.text !== this.file.saved }
  /** Files with changes that are not saved. */
  get unsaved(): string[] { return Object.keys(this.#drafts) }
  /** Path → text of everything that is not saved. The same object until something changes. */
  get drafts(): ReadonlyMap<string, string> {
    const texts = Object.entries(this.#drafts).map(([path, { text }]): [string, string] => [path, text])
    if (texts.length !== this.#texts.size || texts.some(([path, text]) => this.#texts.get(path) !== text)) this.#texts = new Map(texts)
    return this.#texts
  }
  #texts: ReadonlyMap<string, string> = new Map()
  /** Shows the list of files or that of the quests. */
  showShelf(shelf: Shelf): void {
    this.shelf = shelf
    this.#tell()
  }

  async load(): Promise<readonly GameFile[]> { return (this.files ??= await this.#ways.list()) }
  async show(path?: string, line: number | string = 1): Promise<void> {
    this.open = true
    await this.load()
    if (path !== undefined) return this.look(path, line)
    if (!this.file && this.#wanted !== null) return this.look(this.#wanted, this.line)
    this.#tell()
  }
  hide(): void {
    this.open = false
    this.#tell()
  }
  /** Opens a file. What was changed before and not saved is still there. */
  /** `line`: a number, or words that stand in it. */
  async look(path: string, line: number | string = 1): Promise<void> {
    if (this.file?.path !== path) {
      const found = await this.#ways.read(path)
      const draft = this.#drafts[path]
      if (!found && !draft) {
        this.news = `There is no ${path}.`
        return this.#tell()
      }
      const fixed = !this.#ways.canWrite || this.files?.find((it) => it.path === path)?.fixed === true
      if (draft && draft.text === found?.text) delete this.#drafts[path]
      this.file = { path, fixed, saved: found?.text ?? null, text: draft?.text ?? found!.text, version: draft ? draft.was : found!.version }
      this.theirs = draft && draft.text !== found?.text && draft.was !== (found?.version ?? null) ? { text: found?.text ?? null, version: found?.version ?? null } : null
      if (draft && draft.text === found?.text) this.file.version = found!.version
      this.news = null
      this.#review()
    }
    this.line = typeof line === 'number' ? line : Math.max(1, (this.file?.text.split('\n').findIndex((it) => it.includes(line)) ?? 0) + 1)
    this.goal = { line: this.line, times: this.goal.times + 1 }
    this.#tell()
  }
  type(text: string): void {
    const { file } = this
    if (!file || file.fixed || text === file.text) return
    const before = this.dirty
    file.text = text
    if (this.dirty) this.#drafts[file.path] = { text, was: file.version }
    else delete this.#drafts[file.path]
    this.news = null
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => { this.#review(); this.#tell() }, 500)
    if (before !== this.dirty) this.#ways.changed()
  }
  /** Shows a change that did not come from the text field itself. */
  refresh(): void { this.#ways.changed() }
  /** `anyway`: over what somebody else has written. */
  async save(anyway = false): Promise<void> {
    const { file } = this
    if (!file || file.fixed || !this.dirty || this.busy) return
    this.#review()
    if (this.problems.some((it) => it.stops)) {
      this.news = 'Not saved: with these mistakes the game could not be loaded any more. Your text is kept here.'
      return this.#tell()
    }
    if (this.theirs && !anyway) return this.#tell()
    this.busy = true
    // A save lets the page load anew. Everything has to be written down before.
    const { text } = file
    this.flush()
    try {
      const done = await this.#ways.write(file.path, text, anyway && this.theirs ? this.theirs.version : file.version)
      if (done.status === 'refused') {
        this.problems = done.problems
        this.news = 'Not saved. Your text is kept here.'
      } else if (done.status === 'changed') this.theirs = { text: done.text, version: done.version }
      else {
        const isNew = file.saved === null
        Object.assign(file, { saved: text, version: done.version })
        this.theirs = null
        if (file.text === text) delete this.#drafts[file.path]
        else this.#drafts[file.path] = { text: file.text, was: done.version }
        this.news = 'Saved.'
        if (isNew) this.files = await this.#ways.list()
      }
    } catch (error) {
      this.news = `Not saved: ${(error as Error).message} Your text is kept here.`
    }
    this.busy = false
    this.#tell()
  }
  /** Throws the own changes away, and shows the file as it is now. */
  async revert(): Promise<void> {
    const { file } = this
    if (!file) return
    delete this.#drafts[file.path]
    this.file = null
    this.theirs = null
    this.problems = []
    if (file.saved !== null || (await this.#ways.read(file.path))) await this.look(file.path, this.line)
    this.#tell()
  }
  /** Begins a file. It is there once it is saved. Says what is wrong with the name, or null. */
  async begin(path: string, text: string): Promise<string | null> {
    if (this.files?.some((it) => it.path === path)) return 'There is a file of this name already.'
    this.#drafts[path] = { text, was: null }
    await this.look(path)
    return null
  }
  /** Opens the place where something is defined, such as "creature.wolf" or a person of the story. */
  async follow(id: string): Promise<void> {
    if (!id) return
    const own = (hit: Hit) => new RegExp(`\\bid: *["']?${id.replace(/[^\w-]/g, '\\$&')}(~\\w+)?["']?\\s*(#|,|}|$)`).test(hit.text)
    const hit = (await this.#ways.search(`id: ${id}`)).find(own)
    if (hit) return this.look(hit.path, hit.line)
    this.news = `"${id}" is defined nowhere.`
    this.#tell()
  }
  search(words: string): Promise<Hit[]> { return this.#ways.search(words) }
  /** Writes at once what has to outlive the page. */
  flush(): void {
    this.#ways.keep({ open: this.open, shelf: this.shelf, path: this.file?.path ?? this.#wanted, line: this.line, drafts: this.#drafts })
  }
  #review(): void {
    const { file } = this
    this.problems = file && !file.fixed ? this.#ways.check(file.path, file.text) : []
  }
  #tell(): void {
    this.flush()
    this.#ways.changed()
  }
}
