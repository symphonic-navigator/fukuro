// Turns the sheets of a play log back into something one can read.
import type { LogLines } from './play-log.ts'

interface Piece { game: string; piece: number; pieces: number; at: string; why: string; packed: string }
export interface KeptGame { id: string; at: string; why: string; packed: string; /** All its pieces are there. */ whole: boolean }
const isSheet = (it: unknown): it is LogLines => typeof it === 'object' && it !== null && 'visit' in it && Array.isArray((it as LogLines).lines)
const isPiece = (it: unknown): it is Piece => typeof it === 'object' && it !== null && typeof (it as Piece).packed === 'string' && typeof (it as Piece).game === 'string'

/** `texts`: JSON, or lines of which some are JSON, as a database tool writes them. The same sheet may come twice; the longer one counts. */
export function readSheets(texts: readonly string[]): { logs: LogLines[]; games: KeptGame[] } {
  const logs = new Map<string, LogLines>()
  const pieces = new Map<string, Map<number, Piece>>()
  const take = (it: unknown): void => {
    if (Array.isArray(it)) return it.forEach(take)
    if (isSheet(it)) {
      const key = `${it.visit} ${String(it.part).padStart(4, '0')}`
      if ((logs.get(key)?.lines.length ?? -1) < it.lines.length) logs.set(key, it)
    } else if (isPiece(it)) {
      if (!pieces.has(it.game)) pieces.set(it.game, new Map())
      pieces.get(it.game)!.set(it.piece, it)
    } else if (typeof it === 'object' && it !== null) for (const key of ['data', 'docs', 'documents']) if (key in it) take((it as Record<string, unknown>)[key])
  }
  const read = (text: string): boolean => { try { take(JSON.parse(text)); return true } catch { return false } }
  for (const text of texts) if (!read(text)) for (const line of text.split('\n')) if (/^\s*[[{]/.test(line)) read(line)
  return {
    logs: [...logs].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, it]) => it),
    games: [...pieces].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, all]) => {
      const sorted = [...all.values()].sort((a, b) => a.piece - b.piece)
      return { id, at: sorted[0]!.at, why: sorted[0]!.why, packed: sorted.map((it) => it.packed).join(''), whole: sorted.length === sorted[0]!.pieces }
    }),
  }
}
/** One line for each thing that happened, with the time of day (UTC). */
export function tellLog(logs: readonly LogLines[], { since, visit, only }: { since?: string | undefined; visit?: string | undefined; only?: string[] | undefined } = {}): string {
  const from = since === undefined ? -Infinity : Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(since) ? since : `${since}Z`)
  if (Number.isNaN(from)) throw new Error(`"${since}" is not a time.`)
  const told: string[] = []
  let last = ''
  for (const sheet of logs) {
    if (visit !== undefined && sheet.visit !== visit) continue
    const first = sheet.lines[0]
    if (!first) continue
    // The first line was written when the sheet was begun.
    const zero = Date.parse(sheet.at) - first.t * 1000
    const lines = sheet.lines.filter((it) => zero + it.t * 1000 >= from && (!only || only.includes(it.kind)))
    if (lines.length === 0) continue
    if (sheet.visit !== last) told.push(`${told.length > 0 ? '\n' : ''}# Visit ${last = sheet.visit}`, ...Object.entries(sheet.about).map(([key, value]) => `- ${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`), '')
    for (const { t, kind, text, ...more } of lines) {
      told.push(`${new Date(zero + t * 1000).toISOString().slice(11, 21)} ${kind.padEnd(8)} ${text}`)
      for (const [key, value] of Object.entries(more)) for (const one of Array.isArray(value) ? value : [value]) told.push(`${' '.repeat(20)}${key}: ${typeof one === 'string' ? one.replaceAll('\n', `\n${' '.repeat(22)}`) : JSON.stringify(one)}`)
    }
  }
  return told.join('\n') || 'Nothing was written down.'
}
