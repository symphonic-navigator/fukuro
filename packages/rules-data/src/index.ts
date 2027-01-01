// The rules content as a pack for the engine. The definitions come from the folder "content":
// use loadDefinitions() from "@fukuro/rules-data/node", or the module "virtual:rules-data" in a Vite app.
import { buildContent, CORE, type Content, type ContentPack } from '@fukuro/rules'
import { HANDLERS } from './handlers/index.ts'

export type RawDefinition = ContentPack['definitions'][number]
export { HANDLERS }

/** Rules that only this content knows. */
const RULES_OF_CONTENT = {
  'burns-undead': { default: 0, word: 'damage against the undead with channeled energy', each: 'class.cleric', doc: '1: channeled energy adds the cleric level to its damage against the undead.' },
  'awes-undead': { default: 0, doc: 'Makes the save against channeled energy that burns the undead harder by so much.' },
}
export const rulesPack = (definitions: RawDefinition[]): ContentPack => ({ name: 'rules-data', definitions, handlers: HANDLERS, rules: RULES_OF_CONTENT })
export const rulesContent = (definitions: RawDefinition[], ...more: ContentPack[]): Content => buildContent([CORE, rulesPack(definitions), ...more])
export { CONDENSED_SKILLS } from './condensed.ts'
