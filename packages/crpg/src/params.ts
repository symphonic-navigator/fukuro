// What a piece of code wants to know from whoever uses it: scripts of every kind, shows. The Studio makes a control of each: ui/params.tsx.
import { z } from 'zod'

/** The smaller one first. */
export type Span = [number, number]
export type ParamValue = string | number | boolean | Span
export const ParamValuesSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.tuple([z.number(), z.number()])])).default({})
export type ParamValues = Readonly<Record<string, ParamValue>>
/** `share`: a number from 0 to 1, shown in percent. `span`: two numbers, such as [2, 4.5]. `music`: a track or a list. `sound`: a recording out of the folder "sounds". `choice`: one of `options`. `color`: such as "#ff8c1a". `who`: the key of a creature of the scene. */
export type ParamKind = 'number' | 'share' | 'span' | 'text' | 'yes-no' | 'choice' | 'color' | 'music' | 'sound' | 'who'
export interface Param<Kind extends ParamKind = ParamKind> {
  kind: Kind
  /** One sentence for whoever sets it. */
  doc: string
  /** What stands beside the control. Without it: the key, in words. */
  name?: string
  /** Without it the parameter has to be given. */
  default?: ParamValue | Readonly<Span>
  /** The least and the most, for numbers, shares and spans. With both of them a number is a slider. */
  from?: number
  to?: number
  /** How far one step of the slider goes. */
  step?: number
  /** Behind the number, such as "s" or "ft". */
  unit?: string
  /** What there is to choose from. */
  options?: readonly string[]
}
export type Params = Readonly<Record<string, Param>>

const WORDS: Record<ParamKind, string> = {
  number: 'a number', share: 'a number', span: 'two numbers such as [2, 4.5], the smaller one first', text: 'text', 'yes-no': 'true or false', choice: 'one of', color: 'a color such as "#ff8c1a"',
  music: 'the name of a track or a list', sound: 'the name of a recording', who: 'the key of a creature of the scene',
}
const COLOR = /^#[0-9a-f]{6}$/i
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isNumeric = (kind: ParamKind) => kind === 'number' || kind === 'share' || kind === 'span'
/** How far a number may go. A share goes from 0 to 1, if nobody says otherwise. */
export const boundsOf = ({ kind, from, to }: Param): { from?: number; to?: number } => {
  const [least, most] = kind === 'share' ? [from ?? 0, to ?? 1] : [from, to]
  return { ...(least === undefined ? {} : { from: least }), ...(most === undefined ? {} : { to: most }) }
}
/** One step of a slider: what the parameter says, or about a hundredth of the way, in a number people would choose. */
export function stepOf(param: Param): number {
  if (param.step !== undefined) return param.step
  const { from = 0, to = 100 } = boundsOf(param)
  const rough = (to - from) / 100
  if (!(rough > 0)) return 1
  const ten = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].find((it) => it * ten >= rough * 0.999)! * ten
  // A slider for rounds or for years stands on whole numbers.
  const whole = param.kind !== 'share' && Number.isInteger(from) && Number.isInteger(to) && to - from >= 10
  return Number((whole ? Math.max(1, step) : step).toPrecision(1))
}

const between = ({ from, to }: { from?: number; to?: number }, unit = '') => {
  const behind = unit && ` ${unit}`
  return from !== undefined && to !== undefined ? `from ${from} to ${to}${behind}` : from !== undefined ? `${from}${behind} or more` : `${to}${behind} or less`
}
/** What is wrong with a value, as the end of a sentence: "has to be a number". Null: nothing. */
export function valueFault(param: Param, value: unknown): string | null {
  const { kind, options = [], unit } = param
  if (kind === 'choice') return typeof value === 'string' && options.includes(value) ? null : `has to be one of: ${options.join(', ')}`
  if (!isNumeric(kind)) return (kind === 'yes-no' ? typeof value === 'boolean' : typeof value === 'string' && (kind !== 'color' || COLOR.test(value))) ? null : `has to be ${WORDS[kind]}`
  const numbers = kind === 'span' ? value : [value]
  if (!Array.isArray(numbers) || !numbers.every(isNumber) || (kind === 'span' && (numbers.length !== 2 || numbers[0]! > numbers[1]!))) return `has to be ${WORDS[kind]}`
  const bounds = boundsOf(param)
  return numbers.every((it) => it >= (bounds.from ?? -Infinity) && it <= (bounds.to ?? Infinity)) ? null : `is ${kind === 'span' ? `[${numbers.join(', ')}]` : numbers[0]}, and it goes ${between(bounds, unit)}`
}

export const withDefaults = (params: Params, given: ParamValues): Record<string, ParamValue> => ({
  ...Object.fromEntries(Object.entries(params).flatMap(([key, param]) => (param.default === undefined ? [] : [[key, param.default as ParamValue]]))),
  ...given,
})
/** Mistakes in what was given, as sentences that begin with `says`. `people`: the keys of the creatures of the scene. */
export function paramFaults(says: string, params: Params, given: ParamValues, people?: readonly string[]): string[] {
  return [
    ...Object.keys(given).filter((key) => !Object.hasOwn(params, key)).map((key) => `${says} knows no "${key}". It knows: ${Object.keys(params).join(', ') || 'nothing'}.`),
    ...Object.entries(params).flatMap(([key, param]) => {
      const value = given[key]
      if (value === undefined) return param.default === undefined ? [`${says} needs "${key}": ${param.doc}`] : []
      const fault = valueFault(param, value)
      if (fault !== null) return [`${says}: "${key}" ${fault}.`]
      return param.kind === 'who' && people && value !== '' && !people.includes(String(value)) ? [`${says}: "${key}" is "${value}", who is not in the scene. There are: ${people.join(', ') || 'none'}.`] : []
    }),
  ]
}
/** Mistakes in how a script declares its parameters, as sentences that begin with `says`. */
export function declarationFaults(says: string, params: Params): string[] {
  return Object.entries(params).flatMap(([key, param]) => {
    const { kind, options, from, to, step } = param
    const about = `${says}: the parameter "${key}"`
    if (!Object.hasOwn(WORDS, kind)) return [`${about} is of the kind "${kind}", which nobody knows. There are: ${Object.keys(WORDS).join(', ')}.`]
    if (kind === 'choice' && !options?.length) return [`${about} is a choice, so it needs "options".`]
    if (kind !== 'choice' && options) return [`${about} has "options", so it has to be a choice.`]
    if (!isNumeric(kind) && [from, to, step].some((it) => it !== undefined)) return [`${about} is no number, so it has no "from", "to" and "step".`]
    const bounds = boundsOf(param)
    if (bounds.from !== undefined && bounds.to !== undefined && bounds.from >= bounds.to) return [`${about} goes from ${bounds.from} to ${bounds.to}. "from" has to be less than "to".`]
    if (step !== undefined && !(step > 0)) return [`${about}: "step" has to be more than 0.`]
    // A creature is known only in a scene, and nobody at all is a usual choice.
    const fault = param.default === undefined ? null : valueFault(param, param.default)
    return fault === null ? [] : [`${about}: its default ${fault}.`]
  })
}
