// pnpm validate: checks all content and says in sentences what is wrong and where.
import { canBeJudged, checkManners } from '../packages/mind/src/index.ts'
import { checkContent, formatIssue } from '../packages/rules/src/index.ts'
import { aidFault, levelFaults, rationFault } from '../packages/crpg/src/index.ts'
import { gameFolder } from '../apps/studio/game-folder.ts'
import { houseOf, levelRulesIn } from '../apps/studio/stories-folder.ts'
import { CORE, loadAll, loadDefinitions, loadScripts, rulesPack } from './content.ts'

try {
  const definitions = loadDefinitions()
  const { issues } = checkContent([CORE, rulesPack(definitions), loadScripts()])
  if (issues.length > 0) throw new Error(`${issues.map(formatIssue).join('\n')}\n\n${issues.length} problem${issues.length === 1 ? '' : 's'} found.`)
  const content = loadAll()
  const manners = checkManners(content)
  if (manners.length > 0) throw new Error(`${manners.join('\n')}\n\n${manners.length} problem${manners.length === 1 ? '' : 's'} found.`)
  const levels = levelFaults(content, levelRulesIn(gameFolder()))
  if (levels.length > 0) throw new Error(`${levels.join('\n')}\n\n${levels.length} problem${levels.length === 1 ? '' : 's'} found.`)
  const food = rationFault(content, houseOf(gameFolder())?.['rations'])
  if (food) throw new Error(`game.yaml → settings.rations: ${food}`)
  const aid = aidFault(content, houseOf(gameFolder())?.['first-aid'])
  if (aid) throw new Error(`game.yaml → settings.first-aid: ${aid}`)
  // No mistake, but nobody whom the player does not lead will ever do it.
  const puzzling = content.ofKind('action').filter((a) => !canBeJudged(a, { content }))
  if (puzzling.length > 0) console.log(`No mind can tell what these are good for. Give each a "worth":\n${puzzling.map((a) => `  ${a.id}`).join('\n')}`)
  console.log(`${definitions.filter((it) => Object.hasOwn(it.data as object, 'id')).length} definitions, all fine.`)
} catch (error) {
  console.error((error as Error).message)
  process.exit(1)
}
