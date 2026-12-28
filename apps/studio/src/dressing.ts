// The window "Interface": which look the game wears, where the pieces stand that are always on the screen, and which pages are the game's own.
// What is chosen shows at once and is a draft until it is kept. Pages are code, so choosing one writes at once.
import { layoutCss, LayoutSchema, PIECE_IDS, PIECES, type Layout, type PieceId, type PieceLayout } from '@fukuro/game'
import { parse, parseDocument, isMap } from 'yaml'
import type { FileWays } from './open-files.ts'
import { fileOf, FIRST_INDEX, importOf, listedIn, madeFrom, variableOf, withOwn, withoutOwn } from './own-parts.ts'
import { changeYaml } from './yaml-edit.ts'

export interface KeptDressing { open: boolean; look: string | null; pieces: Layout; /** Somebody was busy with the pages. */ pages: boolean; /** What the last save came to. */ news: string | null }
export interface DressingWays extends Pick<FileWays, 'canWrite' | 'list' | 'read' | 'write' | 'changed'> {
  /** Our page as a copy for a game. */
  original(id: string): Promise<string | null>
  /** Outlives the page, which loads anew after every save. */
  keep(state: KeptDressing): void
}
/** What the game shows in the place of one of our pages, and what it has. */
export interface PartNow { now: 'ours' | 'own'; /** The own version, wherever it is. Null: there is none, or it lies elsewhere. */ file: string | null; /** It is a copy, and ours is another by now. */ old: boolean }
const LAYOUT = 'interface/layout.yaml'
const FIELDS = ['at', 'by', 'flow', 'size', 'hide'] as const

/** Without what says nothing. */
function plain({ at, by, flow, size, hide }: PieceLayout): PieceLayout {
  return { ...(at ? { at } : {}), ...(at && by && (by[0] !== 0 || by[1] !== 0) ? { by } : {}), ...(at && flow ? { flow } : {}), ...(size !== undefined && size !== 1 ? { size } : {}), ...(hide ? { hide } : {}) }
}
const same = (a: PieceLayout = {}, b: PieceLayout = {}) => FIELDS.every((it) => JSON.stringify(a[it]) === JSON.stringify(b[it]))
/** The file with these pieces changed. Everything else in it stays as somebody has written it. An empty piece goes. */
export function layoutText(text: string, pieces: Layout): string {
  const document = parseDocument(text)
  if (!isMap(document.contents)) {
    const notes = document.contents === null ? document.commentBefore : null
    document.contents = document.createNode({}) as never
    document.commentBefore = notes
  }
  for (const id of PIECE_IDS) {
    const piece = pieces[id]
    if (!piece) continue
    if (Object.keys(piece).length === 0) document.delete(id)
    else if (!isMap(document.get(id, true))) document.set(id, document.createNode(piece, { flow: true }))
    else for (const field of FIELDS) {
      if (piece[field] === undefined) document.deleteIn([id, field])
      else if (JSON.stringify(piece[field]) !== JSON.stringify((document.toJS() as Layout)[id]?.[field])) document.setIn([id, field], field === 'by' ? document.createNode(piece.by, { flow: true }) : piece[field])
    }
  }
  return isMap(document.contents) && document.contents.items.length === 0 ? '' : document.toString({ lineWidth: 0 })
}

export class Dressing {
  open: boolean
  /** The look that is tried on. Null: the one the game has. */
  look: string | null
  /** What is wrong with the file of the layout. Until it is right again, the Studio leaves it alone. */
  fault: string | null = null
  news: string | null
  /** The list of pages is unfolded. */
  pages: boolean
  busy = false
  /** The piece that is pointed at in the window, to find it on the screen. */
  pointed: PieceId | null = null
  #pieces: Layout
  /** What the file of the game says. Mods may lie on top. */
  #file: Layout
  #saved: { look: string; layout: Layout }
  /** Own versions in the folder, and whether ours has changed since they were copied. */
  #parts: Record<string, boolean> = {}
  #index: { path: string; text: string } | null = null
  #ways: DressingWays
  /** `saved`: what the running game shows. */
  constructor(ways: DressingWays, saved: { look: string; layout: Layout }, kept: KeptDressing | null = null) {
    this.#ways = ways
    this.#saved = saved
    this.#file = saved.layout
    this.open = kept?.open === true
    this.pages = kept?.pages === true
    this.news = kept?.news ?? null
    this.look = kept?.look && kept.look !== saved.look ? kept.look : null
    this.#pieces = LayoutSchema.safeParse(kept?.pieces ?? {}).data ?? {}
    this.#tidy()
  }
  get canWrite(): boolean { return this.#ways.canWrite }
  get saved(): string { return this.#saved.look }
  get dirty(): boolean { return this.look !== null || Object.keys(this.#pieces).length > 0 }
  /** The layout as styles, with everything that is tried on. */
  get css(): string {
    const point = this.open && this.pointed ? `\n${PIECES[this.pointed].css.map((it) => `.gui ${it}`).join(', ')} { outline: 3px dashed #f0c56a; outline-offset: 4px }` : ''
    return layoutCss({ ...this.#saved.layout, ...this.#pieces }) + point
  }
  piece(id: PieceId): PieceLayout { return this.#pieces[id] ?? this.#file[id] ?? {} }
  async show(): Promise<void> {
    this.open = true
    this.#tell()
    await this.#read()
    this.#tell()
  }
  /** The page is about to load anew. Whatever breaks off now is no news. */
  leave(): void { this.#left = true }
  #left = false
  hide(): void {
    this.open = false
    this.pointed = null
    this.news = null
    this.#tell()
  }
  point(id: PieceId | null): void {
    if (this.pointed === id) return
    this.pointed = id
    this.#ways.changed()
  }
  wear(look: string): void {
    this.look = look === this.#saved.look ? null : look
    this.news = null
    this.#tell()
  }
  /** Changes one thing about a piece. Undefined: as the engine has it. */
  place(id: PieceId, change: PieceLayout): void {
    if (this.fault) return
    this.#pieces = { ...this.#pieces, [id]: plain({ ...this.piece(id), ...change }) }
    this.news = null
    this.#tidy()
    this.#tell()
  }
  takeBack(): void {
    this.look = null
    this.#pieces = {}
    this.news = null
    this.#tell()
  }
  async save(): Promise<void> {
    if (!this.dirty || this.busy || !this.canWrite) return
    const { look } = this
    const pieces = this.#pieces
    await this.#work(async () => {
      const jobs: [string, (text: string) => string | null][] = []
      if (look !== null) jobs.push(['game.yaml', (text) => changeYaml(text, String((parse(text) as { id?: unknown } | null)?.id), { at: ['interface'], set: look })])
      if (Object.keys(pieces).length > 0) jobs.push([LAYOUT, (text) => layoutText(text, pieces)])
      // Read first and written together: the page loads anew as soon as the first of them has changed.
      const texts = await Promise.all(jobs.map(async ([path, change]) => { const was = await this.#ways.read(path); return { path, was: was?.version ?? null, text: change(was?.text ?? '') } }))
      const stuck = texts.find((it) => it.text === null)
      if (stuck) throw new Error(`${stuck.path} is written in a way the Studio cannot change.`)
      this.news = 'Saved.'
      this.#tell()
      await this.#write(texts as { path: string; was: string | null; text: string }[])
      if (look !== null) this.#saved = { ...this.#saved, look }
      this.#saved = { ...this.#saved, layout: { ...this.#saved.layout, ...pieces } }
      this.#file = { ...this.#file, ...pieces }
      if (this.look === look) this.look = null
      this.#tidy()
      return 'Saved.'
    })
  }
  /** `active`: the code of the running game shows a page of its own here, from wherever. */
  partOf(id: string, active: boolean): PartNow {
    const old = this.#parts[id]
    return { now: active || (this.#index !== null && listedIn(this.#index.text, id)) ? 'own' : 'ours', file: old === undefined ? null : fileOf(id), old: old === true }
  }
  /** Copies our page into the game and brings it in. */
  async copy(id: string): Promise<void> {
    if (this.busy || !this.canWrite) return
    await this.#work(async () => {
      const path = fileOf(id)
      if (await this.#ways.read(path)) return `${path} is there already.`
      const text = await this.#ways.original(id)
      if (text === null) return `There is no page "${id}" to copy.`
      return this.#bring(id, true, { path, text, was: null })
    })
  }
  /** Shows our page again, or the game's own. The file of the game stays where it is. */
  async choose(id: string, which: 'ours' | 'own'): Promise<void> {
    if (this.busy || !this.canWrite) return
    await this.#work(() => this.#bring(id, which === 'own'))
  }
  async #bring(id: string, on: boolean, first?: { path: string; text: string; was: null }): Promise<string> {
    this.pages = true
    const path = this.#index?.path ?? 'code/index.ts'
    const was = await this.#ways.read(path)
    const text = was === null ? (on ? FIRST_INDEX(id) : null) : on ? withOwn(was.text, id) : withoutOwn(was.text, id)
    const news = text === null ? (on ? `${path} is written in a way the Studio cannot change. Write there: ${importOf(id)} and put ${variableOf(id)} into "parts".` : `${path} is written in a way the Studio cannot change. Take the page out of "parts" there.`) : on ? `The game shows its own version: ${fileOf(id)}.` : 'The game shows ours again. Your file is still there.'
    // The page may load anew before the answer is here.
    this.news = news
    this.#tell()
    await this.#write([...(first ? [first] : []), ...(text === null || text === was?.text ? [] : [{ path, text, was: was?.version ?? null }])])
    await this.#read()
    return news
  }
  async #write(files: readonly { path: string; text: string; was: string | null }[]): Promise<void> {
    const done = await Promise.all(files.map((it) => this.#ways.write(it.path, it.text, it.was)))
    const at = done.findIndex((it) => it.status !== 'saved')
    const it = done[at]
    if (it?.status === 'changed') throw new Error(`${files[at]!.path} was changed by somebody else just now. Try again.`)
    if (it?.status === 'refused') throw new Error(`${files[at]!.path}: ${it.problems.map((p) => p.text).join(' ')}`)
  }
  async #work(job: () => Promise<string>): Promise<void> {
    this.busy = true
    this.#tell()
    try { this.news = await job() } catch (error) { this.news = `Not saved: ${(error as Error).message}` }
    this.busy = false
    this.#tell()
  }
  /** What lies in the folder right now. */
  async #read(): Promise<void> {
    if (!this.canWrite) return
    try {
      const paths = (await this.#ways.list()).map((it) => it.path)
      const layout = await this.#ways.read(LAYOUT)
      this.fault = null
      if (layout) {
        try {
          const read = LayoutSchema.safeParse(parse(layout.text) ?? {})
          if (read.success) this.#file = read.data
          else this.fault = `${LAYOUT}: ${read.error.issues.map((it) => `${it.path.join('.')}: ${it.message}`).join('; ')}`
        } catch (error) { this.fault = `${LAYOUT}: ${(error as Error).message.split('\n')[0]!}` }
      } else this.#file = {}
      if (this.fault) this.#pieces = {}
      this.#tidy()
      const index = paths.find((it) => it === 'code/index.ts') ?? paths.find((it) => it === 'code/index.tsx')
      const code = index ? await this.#ways.read(index) : null
      this.#index = index && code ? { path: index, text: code.text } : null
      const parts: Record<string, boolean> = {}
      for (const path of paths) {
        const id = /^code\/parts\/([a-z0-9-]+)\.tsx$/.exec(path)?.[1]
        const text = id && (await this.#ways.read(path))?.text
        if (!id || !text) continue
        const from = madeFrom(text)
        const ours = from && (await this.#ways.original(from.id))
        parts[id] = !!ours && madeFrom(ours)!.stamp !== from.stamp
      }
      this.#parts = parts
    } catch (error) { this.news = `The files cannot be read: ${(error as Error).message}` }
  }
  /** Whatever is as in the file again is no change. */
  #tidy(): void { this.#pieces = Object.fromEntries(Object.entries(this.#pieces).filter(([id, it]) => !same(it, this.#file[id as PieceId]))) }
  #tell(): void {
    if (this.#left) return
    this.#ways.keep({ open: this.open, look: this.look, pieces: this.#pieces, pages: this.pages, news: this.news })
    this.#ways.changed()
  }
}
