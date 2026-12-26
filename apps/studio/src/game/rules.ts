// The rules of the open game. The worker with the minds makes the same from the same.
import type { Content, ContentPack } from '@fukuro/rules'
import { rulesContent, type RawDefinition } from '@fukuro/rules-data'
import type { GameInfo } from '../../game-folder.ts'

/** Plain data, so it can be sent to a worker. */
export interface GameRules { definitions: RawDefinition[]; /** What stories bring along. */ items: ContentPack; experience?: GameInfo['experience'] | undefined }
export const contentOf = ({ definitions, items, experience }: GameRules): Content =>
  rulesContent(definitions, items, { name: 'game.yaml', definitions: [], ...(experience ? { experience } : {}) })
