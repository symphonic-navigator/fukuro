// Lines that a game adds to pages: what stands in interface/lines.yaml, and what comes out of it.
import { paramFaults, withDefaults, type ParamValues } from '@fukuro/crpg'
import { z } from 'zod'
import type { Calls } from './calls.ts'
import { LINE_PLACES, type GameView, type LineScript, type LineValue, type Part, type Person } from './contract.ts'

const Value = z.union([z.string(), z.number(), z.boolean()])
export const LineSchema = z.strictObject({ at: z.string(), name: z.string().min(1), text: z.string().optional(), script: z.string(), with: z.looseObject({ source: z.string().optional(), target: z.string().optional() }).catchall(Value).default({}) })
export const LineFileSchema = z.array(LineSchema)
export type Line = z.infer<typeof LineSchema>
export interface LineOnPage { name: string; text: string | undefined; value: Exclude<LineValue, null> }

/** What is wrong with the lines of a game, in sentences. */
export function faultsOfLines(lines: readonly Line[], { lines: scripts, parts }: { lines: readonly LineScript[]; parts: readonly Part<never>[] }): string[] {
  const places = [...Object.keys(LINE_PLACES), ...parts.flatMap((it) => it.places ?? [])]
  return lines.flatMap(({ at, name, script, with: { source: _, target: __, ...params } }) => {
    const known = scripts.find((it) => it.name === script)
    const say = (text: string) => `interface/lines.yaml: the line "${name}" ${text}`
    return [
      ...(places.includes(at) ? [] : [say(`stands at "${at}", which is no place. There are: ${places.join(', ')}.`)]),
      ...(known ? paramFaults(`interface/lines.yaml: the line "${name}"`, known.params ?? {}, params as ParamValues) : [say(`asks the script "${script}", which is not in "lines" of code/index.ts.${scripts.length > 0 ? ` There are: ${scripts.map((it) => it.name).join(', ')}.` : ''}`)]),
    ]
  })
}
/** Somebody by key, story, ID or name. "brana" also finds character.brana. */
export const somebody = (people: readonly Person[], name: string): Person | null =>
  people.find((p) => p.key === name || p.character === name || p.id === name) ?? people.find((p) => p.character?.split(/[.:]/).at(-1) === name || p.name.toLowerCase() === name.toLowerCase()) ?? null
/** The state of a story is not to be changed by looking at it. */
const onlyLooking = (game: GameView): GameView => ({ ...game, state: (id) => { const it = game.state(id); return it !== null && typeof it === 'object' ? structuredClone(it) : it } })
function clean(value: unknown): LineValue {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') return value
  const { bar, text } = value as { bar?: unknown; text?: unknown }
  if (typeof bar === 'number' && Number.isFinite(bar)) return { bar: Math.max(0, Math.min(1, bar)), ...(typeof text === 'string' ? { text } : {}) }
  throw new Error('it has to give back a number, a text, { bar: 0 to 1 } or null')
}
/** The lines at a place of a page that is about somebody. A script that breaks costs only its line. */
export function linesAt(place: string, about: string, { lines, scripts, people, game, calls }: { lines: readonly Line[]; scripts: readonly LineScript[]; /** Everybody in the game, wherever they are. */ people: readonly Person[]; game: GameView; calls: Calls }): LineOnPage[] {
  return lines.filter((it) => it.at === place).flatMap(({ name, text, script: wanted, with: { source: from, target: to, ...params } }) => {
    const script = scripts.find((it) => it.name === wanted)
    const source = somebody(people, from ?? about)
    const target = to === undefined ? null : somebody(people, to)
    // Whoever is not in the game yet has no line, and nobody has one with themselves.
    // Broken once, broken for good: a page is drawn many times.
    if (calls.notes.get(`the line "${name}"`)?.failed) return []
    if (!script || !source || (to !== undefined && (!target || target.id === source.id))) return []
    let value: LineValue = null
    calls.run(`the line "${name}"`, () => { value = clean(script.value({ source, target, params: withDefaults(script.params ?? {}, params as ParamValues), game: onlyLooking(game) })) })
    return value === null ? [] : [{ name, text, value }]
  })
}
