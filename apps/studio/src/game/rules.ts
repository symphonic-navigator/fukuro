// The rules of the open game. The worker with the minds makes the same from the same.
import { FIGHT_SCRIPTS, MUSIC_SCRIPTS } from '@fukuro/crpg'
import { NO_SCRIPTS, openScripts, type OpenScripts } from '@fukuro/game/scripts'
import type { Content, ContentPack } from '@fukuro/rules'
import { HANDLERS, rulesContent, type RawDefinition } from '@fukuro/rules-data'
import type { GameInfo } from '../../game-folder.ts'

/** Plain data, so it can be sent to a worker. */
export interface GameRules { definitions: RawDefinition[]; /** What stories bring along. */ items: ContentPack; experience?: GameInfo['experience'] | undefined }
/** `scripts`: those of the game. They are code, so the worker has its own copy of them. */
export const contentOf = ({ definitions, items, experience }: GameRules, scripts: OpenScripts = NO_SCRIPTS): Content =>
  rulesContent(definitions, items, scripts.pack, { name: 'game.yaml', definitions: [], ...(experience ? { experience } : {}) })
/** What the engine brings. A game may say it anew under the same name. */
export const OF_THE_ENGINE: readonly string[] = [...HANDLERS, ...FIGHT_SCRIPTS, ...MUSIC_SCRIPTS].map((it) => it.name)
export const scriptsOf = (layers: Parameters<typeof openScripts>[0]): OpenScripts => openScripts(layers, OF_THE_ENGINE)
