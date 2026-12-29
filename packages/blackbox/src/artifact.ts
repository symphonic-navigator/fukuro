// Keeps the play log in the database of a claude.ai artifact. It belongs to whoever owns the page, and only if the page has declared one.
import type { Keeper, LogTable } from './play-log.ts'

interface Snapshot { id: string }
interface Collection {
  doc(id: string): { set(data: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
  where(field: string, op: string, value: unknown): { limit(n: number): { get(): Promise<{ docs: Snapshot[] }> } }
}
interface Database { collection(path: string): Collection }
/** What the page around an artifact offers. Anywhere else it is not there. */
export interface Host { use(name: string): Promise<unknown> }
/** Days a log is kept. The database has room for about 100 MB. */
const DAYS = 30

async function sweep(db: Database, now: Date): Promise<void> {
  const before = new Date(now.getTime() - DAYS * 86_400_000).toISOString()
  for (const table of ['playlogs', 'playgames'] satisfies LogTable[]) {
    const { docs } = await db.collection(table).where('at', '<', before).limit(200).get()
    for (const { id } of docs) await db.collection(table).doc(id).delete()
  }
}
export function artifactKeeper(host = (globalThis as { claude?: Partial<Host> }).claude, now = () => new Date()): Keeper {
  let database: Promise<Database | null> | null = null
  let swept = false
  return async (table, id, sheet) => {
    if (typeof host?.use !== 'function') return false
    const db = await (database ??= (host as Host).use('db') as Promise<Database | null>)
    if (!db) return false
    // Plain JSON only: the database refuses whatever is not.
    await db.collection(table).doc(id).set(JSON.parse(JSON.stringify(sheet)) as Record<string, unknown>)
    // Later, and without any harm if it does not work.
    if (!swept) { swept = true; void sweep(db, now()).catch(() => {}) }
    return true
  }
}
