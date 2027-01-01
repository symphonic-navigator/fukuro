// Answers what the game asks. Whatever is not in ../wire.ts is refused, and every answer is about this one game only.
import { AskSchema, type AboutSave, type Ask, type Facts, type SaveInfo } from '../wire.ts'
import type { Keeper } from '@fukuro/blackbox'
import type { Store } from './store.ts'

export interface Around {
  store: Store
  /** Names of the files that belong to the game. */
  files: ReadonlySet<string>
  now(): string
  /** Which build of the game this is. */
  built: string
  fetchFile(name: string): Promise<ArrayBuffer>
  painter: { state(id: string): Promise<unknown>; check(id: string): Promise<unknown>; connect(id: string): Promise<unknown>; disconnect(id: string): Promise<unknown>; paint(id: string, order: { model: string; words: string; after?: string | undefined }): Promise<unknown> }
  download(name: string, content: string | ArrayBuffer): void
  install(): void
  update(): void
  restart(): void
  saved(): void
  playing(on: boolean): void
  facts(): Facts
  loading(share: number | null): void
  drawn(): void
  /** Null: this game writes no play log. */
  log: Keeper | null
}
/** A sentence for the player. */
export class Refusal extends Error {}
type About = AboutSave & { at: string; built: string }

export class Clerk {
  #around: Around
  constructor(around: Around) { this.#around = around }

  async answer(raw: unknown): Promise<unknown> {
    const read = AskSchema.safeParse(raw)
    if (!read.success) throw new Refusal(`The game asked for something that does not exist or is too large (${String((raw as { do?: unknown } | null)?.do).slice(0, 40)}).`)
    return this.#do(read.data)
  }
  async #do(ask: Ask): Promise<unknown> {
    const { store, painter } = this.#around
    switch (ask.do) {
      case 'shelf': return store.change({ table: 'shelf', key: ask.key, value: ask.text })
      case 'saves.list': return this.#saves()
      case 'saves.read': {
        const text = await store.get(ask.older ? 'older' : 'saves', ask.slot)
        if (typeof text !== 'string') throw new Refusal('This save is not there any more.')
        return text
      }
      case 'saves.write': {
        const old = (await store.get('about', ask.slot)) as About | undefined
        const text = await store.get('saves', ask.slot)
        // What an earlier build of the game has written stays as a copy, in case the new one spoils it. Its version may be the same: not everybody raises it.
        const outdated = old !== undefined && old.built !== this.#around.built && typeof text === 'string'
        return store.change(
          { table: 'saves', key: ask.slot, value: ask.text }, { table: 'about', key: ask.slot, value: { ...ask.about, at: this.#around.now(), built: this.#around.built } },
          ...(outdated ? [{ table: 'older', key: ask.slot, value: text } as const, { table: 'about', key: `older ${ask.slot}`, value: old } as const] : []),
        )
      }
      case 'saves.drop': return store.change(...(['saves', 'older', 'about'] as const).map((table) => ({ table, key: ask.slot, value: undefined })), { table: 'about', key: `older ${ask.slot}`, value: undefined })
      case 'store.all': return store.all(ask.table)
      case 'store.put': {
        if (JSON.stringify(ask.value ?? null).length > 12_000_000) throw new Refusal('This picture is too large.')
        return store.change({ table: ask.table, key: ask.key, value: ask.value ?? null })
      }
      case 'store.drop': return store.change({ table: ask.table, key: ask.key, value: undefined })
      case 'file': {
        if (!this.#around.files.has(ask.name)) throw new Refusal(`The game has no file "${ask.name}".`)
        return this.#around.fetchFile(ask.name)
      }
      case 'painter': return painter[ask.what](ask.painter)
      case 'paint': return painter.paint(ask.painter, ask.order)
      case 'download': return this.#around.download(ask.name, ask.content)
      case 'install': return this.#around.install()
      case 'update': return this.#around.update()
      case 'restart': return this.#around.restart()
      case 'saved': return this.#around.saved()
      case 'playing': return this.#around.playing(ask.on)
      case 'log': return this.#around.log?.(ask.table, ask.id, ask.sheet) ?? false
      case 'facts': return this.#around.facts()
      case 'loading': return this.#around.loading(ask.share)
      case 'drawn': return this.#around.drawn()
    }
  }
  async #saves(): Promise<SaveInfo[]> {
    const about = new Map((await this.#around.store.all('about')) as [string, About][])
    return [...about].filter(([key]) => !key.startsWith('older ')).map(([slot, { built: _, ...it }]) => ({ ...it, slot, older: about.get(`older ${slot}`)?.version ?? null })).sort((a, b) => (a.at < b.at ? 1 : -1))
  }
}
