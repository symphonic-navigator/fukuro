// Definitions as YAML text, with the line of everything. Works in the browser as well.
import { LineCounter, parseAllDocuments, type Node } from 'yaml'
import type { RawDefinition } from './content.ts'
import type { Problem } from './problems.ts'

interface Broken { broken: Problem }

/** The definitions in a text. A document that is no YAML becomes a problem of its own; see readContent. */
export function parseDefinitions(text: string, source?: string): RawDefinition[] {
  const lines = new LineCounter()
  const documents = parseAllDocuments(text, { lineCounter: lines })
  if ('empty' in documents) return []
  return documents.flatMap((document): RawDefinition[] => {
    const error = document.errors[0]
    if (error) {
      const broken: Problem = { code: 'yaml', severity: 'error', message: error.message.split('\n')[0]!, ...(source === undefined ? {} : { file: source }), line: lines.linePos(error.pos[0]).line }
      return [{ data: { broken } satisfies Broken, ...(source === undefined ? {} : { source }) }]
    }
    if (document.contents === null) return []
    const line = (path: readonly PropertyKey[]): number | undefined => {
      // The deepest part of the path that is really there; the missing rest belongs to it.
      for (let n = path.length; n >= 0; n--) {
        const node = (n === 0 ? document.contents : document.getIn(path.slice(0, n) as (string | number)[], true)) as Node | null | undefined
        if (node?.range) return lines.linePos(node.range[0]).line
      }
      return undefined
    }
    return [{ data: document.toJS() as unknown, line, ...(source === undefined ? {} : { source }) }]
  })
}
