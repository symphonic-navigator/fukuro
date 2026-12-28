// What the content scripts share: all handlers, and how to describe the params of one.
import { z } from 'zod'
import { CORE, type AnyHandler } from '../packages/rules/src/index.ts'
import { gameFolder, placesIn } from '../apps/studio/game-folder.ts'
import { readScripts } from '../apps/studio/scripts-folder.ts'
import { rulesContent, HANDLERS, rulesPack } from '../packages/rules-data/src/index.ts'
import { definitionsOf } from '../packages/rules-data/src/node.ts'

export { CORE, HANDLERS, rulesPack }
/** The content of the engine, and that of the game which is open. */
export const loadDefinitions = () => definitionsOf(gameFolder())
/** The scripts of the open game, as a pack for the rules. */
export function loadScripts() {
  const { pack, problems } = readScripts(placesIn(gameFolder(), 'scripts'))
  if (problems.length > 0) throw new Error(problems.join('\n'))
  return pack
}
export const loadAll = () => rulesContent(loadDefinitions(), loadScripts())

type Schema = { type?: string; enum?: unknown[]; anyOf?: Schema[]; pattern?: string; properties?: Record<string, Schema>; required?: string[]; default?: unknown; additionalProperties?: Schema; items?: Schema }
const short = (s: Schema): string => {
  if (s.enum) return s.enum.map(String).join(' or ')
  if (s.pattern?.startsWith('^')) return `${s.pattern.match(/^\^(\w+)/)?.[1] ?? 'text'} id`
  if (s.anyOf) return [...new Set(s.anyOf.map(short))].join(' or ').replace('number or string', 'value')
  if (s.type === 'array') return `list of ${short(s.items ?? {})}`
  if (s.type === 'object') return s.properties ? `{ ${Object.entries(s.properties).map(([k, v]) => `${k}: ${short(v)}`).join(', ')} }` : `map to ${short(s.additionalProperties ?? {})}`
  return s.type === 'integer' ? 'number' : (s.type ?? 'anything')
}
/** "feature: feature id, duration?: …" */
export function describeParams(handler: AnyHandler): string {
  const schema = z.toJSONSchema(handler.params as z.ZodType, { io: 'input', unrepresentable: 'any' }) as Schema
  return Object.entries(schema.properties ?? {}).map(([name, s]) => `\`${name}${schema.required?.includes(name) ? '' : '?'}\`: ${short(s)}`).join(', ')
}
export const momentsOf = (handler: AnyHandler): readonly string[] => (handler.type === 'action' ? [] : handler.moments)
