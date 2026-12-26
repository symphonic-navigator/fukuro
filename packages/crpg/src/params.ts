// What a piece of code wants to know from whoever puts it into a scene: music scripts, shows. The Studio makes fields of it.
import { z } from 'zod'

export type ParamValue = string | number | boolean
export const ParamValuesSchema = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({})
export type ParamValues = Readonly<Record<string, ParamValue>>
/** `music`: a track or a list. `color`: such as "#ff8c1a". `who`: the key of a creature of the scene. */
export type ParamKind = 'music' | 'number' | 'text' | 'yes-no' | 'color' | 'who'
export interface Param<Kind extends ParamKind = ParamKind> { kind: Kind; doc: string; /** Without it the parameter has to be given. */ default?: ParamValue }
export type Params = Record<string, Param>

const TYPES: Record<ParamKind, 'string' | 'number' | 'boolean'> = { music: 'string', text: 'string', number: 'number', 'yes-no': 'boolean', color: 'string', who: 'string' }
const WORDS: Record<ParamKind, string> = { music: 'the name of a track or a list', text: 'text', number: 'a number', 'yes-no': 'true or false', color: 'a color such as "#ff8c1a"', who: 'the key of a creature of the scene' }

export const withDefaults = (params: Params, given: ParamValues): Record<string, ParamValue> => ({
  ...Object.fromEntries(Object.entries(params).flatMap(([key, param]) => (param.default === undefined ? [] : [[key, param.default]]))),
  ...given,
})
/** Mistakes in what was given, as sentences that begin with `says`. `people`: the keys of the creatures of the scene. */
export function paramFaults(says: string, params: Params, given: ParamValues, people?: readonly string[]): string[] {
  return [
    ...Object.keys(given).filter((key) => !params[key]).map((key) => `${says} knows no "${key}". It knows: ${Object.keys(params).join(', ') || 'nothing'}.`),
    ...Object.entries(params).flatMap(([key, param]) => {
      const value = given[key]
      if (value === undefined) return param.default === undefined ? [`${says} needs "${key}": ${param.doc}`] : []
      const fits = typeof value === TYPES[param.kind] && (param.kind !== 'color' || /^#[0-9a-f]{6}$/i.test(String(value)))
      if (!fits) return [`${says}: "${key}" has to be ${WORDS[param.kind]}.`]
      return param.kind === 'who' && people && value !== '' && !people.includes(String(value)) ? [`${says}: "${key}" is "${value}", who is not in the scene. There are: ${people.join(', ') || 'none'}.`] : []
    }),
  ]
}
