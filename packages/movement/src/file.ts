// The file of a movement: what a person reads and writes.
import { parse } from 'yaml'
import { z } from 'zod'
import { CHANNELS, PARTS, partOf, type PartId } from './channels.ts'
import { line, type Key, type Library, type Movement, type Note } from './movement.ts'
import { POSES, type Uses } from './uses.ts'

const PART_IDS = PARTS.map((it) => it.id) as [PartId, ...PartId[]]
/** "0s 38, 0.9s 40", or one number for the whole movement. */
const Numbers = z.union([z.number(), z.string()])
const Schema = z.strictObject({
  name: z.string().min(1),
  follows: z.string().optional(),
  recording: z.string().optional(),
  seconds: z.number().positive().max(120).optional(),
  loop: z.boolean().optional(),
  needs: z.array(z.enum(['wings', 'tail'])).optional(),
  marks: z.array(z.strictObject({ at: z.number().min(0), name: z.string().min(1) })).optional(),
  keys: z.record(z.string(), z.record(z.string(), Numbers)).optional(),
  notes: z.array(z.strictObject({ at: z.number().min(0), part: z.enum(PART_IDS), by: z.string(), text: z.string(), done: z.boolean().optional() })).optional(),
})
/** How long the clips are that bodies bring along. */
export type Recordings = Readonly<Record<string, number>>

function readKeys(value: number | string, where: string, problems: string[]): Key[] {
  if (typeof value === 'number') return [[0, value]]
  const keys = value.split(',').map((piece): Key => {
    const found = /^\s*(\d*\.?\d+)\s*s\s+(-?\d*\.?\d+)\s*$/.exec(piece)
    if (!found) problems.push(`${where}: "${piece.trim()}" is no key. Write the moment and the number, such as "0.4s 25"`)
    return [Number(found?.[1] ?? 0), Number(found?.[2] ?? 0)]
  })
  keys.forEach(([at], i) => { if (i > 0 && at <= keys[i - 1]![0]) problems.push(`${where}: the key at ${at}s has to come after the one at ${keys[i - 1]![0]}s`) })
  return keys
}
/** Reads one file. What is wrong is said in sentences; then there is no movement. */
export function readMovement(text: string): { movement: Movement | null; problems: string[] } {
  let raw: unknown
  try { raw = parse(text) } catch (error) { return { movement: null, problems: [(error as Error).message.split('\n')[0]!] } }
  const read = Schema.safeParse(raw)
  if (!read.success) return { movement: null, problems: read.error.issues.map((it) => `${it.path.join('.') || 'the file'}: ${it.message}`) }
  const it = read.data
  const problems: string[] = []
  const keys: Record<string, Key[]> = {}
  for (const [id, words] of Object.entries(it.keys ?? {})) {
    const part = partOf(id)
    if (!part) { problems.push(`keys: there is no part "${id}". There are ${PART_IDS.join(', ')}`); continue }
    for (const [word, value] of Object.entries(words)) {
      const channel = part.channels.find((c) => c.word === word)
      if (channel) keys[channel.key] = readKeys(value, `keys.${id}.${word}`, problems)
      else problems.push(`keys.${id}: there is no "${word}". There are ${part.channels.map((c) => c.word).join(', ')}`)
    }
  }
  if (it.follows !== undefined) for (const word of ['seconds', 'loop', 'marks', 'recording'] as const) if (it[word] !== undefined) problems.push(`${word}: whoever follows "${it.follows}" has that from there. Leave it out`)
  if (it.follows === undefined && it.seconds === undefined) problems.push('seconds: how long does it take?')
  if (problems.length > 0) return { movement: null, problems }
  const { name, follows, recording, seconds = 0, loop = false, needs = [], marks = [], notes = [] } = it
  return { problems, movement: { name, ...(follows === undefined ? {} : { follows }), ...(recording === undefined ? {} : { recording }), seconds, loop, needs, marks, keys, notes: notes as Note[] } }
}
/** Reads a folder: one text per movement, by the name of its file. A movement with something wrong is left out, and said. */
export function readLibrary(files: Readonly<Record<string, string>>, recordings: Recordings | null = null): { all: Library; problems: string[] } {
  const [all, problems]: [Record<string, Movement>, string[]] = [{}, []]
  for (const [id, text] of Object.entries(files)) {
    const { movement, problems: wrong } = readMovement(text)
    problems.push(...wrong.map((it) => `${id}: ${it}`))
    if (movement) all[id] = movement
  }
  // Whoever follows somebody who is not there cannot move either.
  const wrongWith = (id: string): string | null => {
    const { follows, recording } = all[id]!
    if (follows !== undefined && !all[follows]) return `follows: there is no movement "${follows}"`
    if (follows !== undefined && all[line(all, id).at(-1)!.follows ?? '']) return 'follows: it follows itself in the end'
    if (recording !== undefined && recordings && recordings[recording] === undefined) return `recording: there is no clip "${recording}". There are ${Object.keys(recordings).join(', ')}`
    return null
  }
  for (let lost = true; lost;) {
    const wrong = Object.keys(all).flatMap((id) => { const why = wrongWith(id); return why ? [{ id, why }] : [] })
    lost = wrong.length > 0
    for (const { id, why } of wrong) { problems.push(`${id}: ${why}`); delete all[id] }
  }
  for (const [id, it] of Object.entries(all)) if (it.recording !== undefined && recordings) all[id] = { ...it, seconds: recordings[it.recording]! }
  for (const [id, it] of Object.entries(all)) {
    const { seconds } = line(all, id).at(-1)!
    if (seconds > 0) for (const [channel, keys] of Object.entries(it.keys)) if (keys.at(-1)![0] > seconds + 0.002) problems.push(`${id}: keys.${channel}: the key at ${keys.at(-1)![0]}s comes after the end at ${seconds}s`)
  }
  return { all, problems }
}

const plain = (n: number) => String(Math.round(n * 1000) / 1000 + 0)
/** Degrees and centimeters need no more than a tenth. */
const tidy = (n: number, fine: boolean) => String(Math.round(n * (fine ? 1000 : 10)) / (fine ? 1000 : 10) + 0)
/** The file "uses.yaml": for everybody, for a figure or for a person, which movement is for what. */
export function readUses(text: string, all: Library): { uses: Uses; problems: string[] } {
  let raw: unknown
  try { raw = parse(text) ?? {} } catch (error) { return { uses: {}, problems: [`uses: ${(error as Error).message.split('\n')[0]!}`] } }
  const read = z.record(z.string(), z.record(z.string(), z.string())).safeParse(raw)
  if (!read.success) return { uses: {}, problems: read.error.issues.map((it) => `uses: ${it.path.join('.') || 'the file'}: ${it.message}`) }
  const problems = Object.entries(read.data).flatMap(([who, moves]) => Object.entries(moves).flatMap(([pose, id]) => [
    ...(POSES.includes(pose) ? [] : [`uses: ${who}: nobody does "${pose}". There are ${POSES.join(', ')}`]), ...(all[id] ? [] : [`uses: ${who}.${pose}: there is no movement "${id}"`]),
  ]))
  return { uses: read.data, problems }
}
export const writeUses = (uses: Uses): string => Object.keys(uses).length === 0 ? '{}\n' : Object.entries(uses).map(([who, moves]) => `${said(who)}: { ${Object.entries(moves).map(([pose, id]) => `${pose}: ${id}`).join(', ')} }\n`).join('')
/** Plain words need no quotes. */
const said = (text: string) => (/^[A-Za-z][A-Za-z0-9 -]*$/.test(text) && !/^(true|false|null|yes|no|on|off|y|n)$/i.test(text) && text === text.trim() ? text : JSON.stringify(text))
export function writeMovement(it: Movement): string {
  const lines = [`name: ${said(it.name)}`]
  if (it.follows !== undefined) lines.push(`follows: ${it.follows}`)
  else {
    if (it.recording !== undefined) lines.push(`recording: ${it.recording}`)
    lines.push(`seconds: ${plain(it.seconds)}`)
    if (it.loop) lines.push('loop: true')
  }
  if (it.needs.length > 0) lines.push(`needs: [${it.needs.join(', ')}]`)
  if (it.follows === undefined && it.marks.length > 0) lines.push('marks:', ...it.marks.map((mark) => `  - { at: ${plain(mark.at)}, name: ${said(mark.name)} }`))
  const parts = PARTS.map((part) => ({ part, channels: part.channels.filter((channel) => it.keys[channel.key]) })).filter((found) => found.channels.length > 0)
  if (parts.length > 0) lines.push('keys:')
  for (const { part, channels } of parts) {
    lines.push(`  ${part.id}:`)
    for (const { key, word, unit } of channels) {
      const keys = it.keys[key]!
      lines.push(`    ${word}: ${keys.length === 1 ? tidy(keys[0]![1], unit === '') : keys.map(([at, value]) => `${plain(at)}s ${tidy(value, unit === '')}`).join(', ')}`)
    }
  }
  if (it.notes.length > 0) lines.push('notes:', ...it.notes.map((note) => `  - { at: ${plain(note.at)}, part: ${note.part}, by: ${said(note.by)}, text: ${JSON.stringify(note.text)}${note.done ? ', done: true' : ''} }`))
  return `${lines.join('\n')}\n`
}
/** What changed since `before`, and what somebody still has to say, for whoever corrects it. */
export function report(all: Library, id: string, before: Movement | undefined): string {
  const it = all[id]!
  const lines = [`Movement "${it.name}" (${id})`]
  const open = it.notes.filter((note) => !note.done)
  if (open.length > 0) lines.push('Notes:', ...open.map((note) => `- ${plain(note.at)} s, ${partOf(note.part)!.name.toLowerCase()}, ${note.by}: ${note.text}`))
  if (!before) lines.push(it.follows === undefined ? 'It is new.' : `It is new and follows "${it.follows}".`)
  else {
    const written = (keys: readonly Key[] | undefined) => keys ? keys.map(([at, value]) => `${plain(at)}s ${plain(value)}`).join(', ') : 'nothing'
    const changed = [...CHANNELS.keys()].filter((key) => JSON.stringify(it.keys[key]) !== JSON.stringify(before.keys[key]))
    if (it.seconds !== before.seconds) lines.push(`Length: ${plain(before.seconds)} s before, ${plain(it.seconds)} s now`)
    if (changed.length > 0) lines.push('Changed:', ...changed.map((key) => `- ${key}: ${written(it.keys[key])} (before: ${written(before.keys[key])})`))
  }
  if (lines.length === 1) lines.push('No notes and no changes.')
  return lines.join('\n')
}
