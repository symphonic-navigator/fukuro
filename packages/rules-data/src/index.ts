// The rules content as a pack for the engine. The definitions come from the folder "content":
// use loadDefinitions() from "@fukuro/rules-data/node", or the module "virtual:rules-data" in a Vite app.
import { buildContent, CORE, type Content, type ContentPack } from '@fukuro/rules'
import { HANDLERS } from './handlers/index.ts'

export type RawDefinition = ContentPack['definitions'][number]
export { HANDLERS }

export const rulesPack = (definitions: RawDefinition[]): ContentPack => ({ name: 'rules-data', definitions, handlers: HANDLERS })
export const rulesContent = (definitions: RawDefinition[], ...more: ContentPack[]): Content => buildContent([CORE, rulesPack(definitions), ...more])
export { hero, HEROES } from './heroes.ts'
