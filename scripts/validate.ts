// pnpm validate: checks all content and says in sentences what is wrong and where.
import { checkContent, CORE, formatIssue } from '../packages/rules/src/index.ts'
import { rulesPack } from '../packages/rules-data/src/index.ts'
import { loadDefinitions } from '../packages/rules-data/src/node.ts'

try {
  const definitions = loadDefinitions()
  const { issues } = checkContent([CORE, rulesPack(definitions)])
  if (issues.length > 0) throw new Error(`${issues.map(formatIssue).join('\n')}\n\n${issues.length} problem${issues.length === 1 ? '' : 's'} found.`)
  console.log(`${definitions.length} definitions, all fine.`)
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
