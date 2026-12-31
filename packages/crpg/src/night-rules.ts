// The words for the rules of a night. Scenes, parts of the country and the settings of a game all say them.
import { z } from 'zod'

/** What a night is like. Every level says only what it wants otherwise: the game, the scene, a part of it, a territory, the camp. */
export const NightRules = {
  /** How likely the party is attacked in a night, 0 to 1. */
  risk: z.number().min(0).max(1).optional(),
  /** Who may come: creatures and groups of this scene. One of them is chosen, and a group comes as a whole. Also those with "away: true", who are nowhere before. Whoever is dead stays away. */
  raiders: z.array(z.string()).optional(),
  /** There is something to eat: nobody touches the rations of the party. "true" for good, a number for so many nights, "false" to take away what a level below gives. */
  supplies: z.union([z.boolean(), z.number().int().min(1)]).optional(),
  /** What everybody who comes along gets from a whole night: a feature of the rules, for so many hours. "none" takes away what a level below gives. */
  boon: z.union([z.literal('none'), z.strictObject({ feature: z.string(), hours: z.number().positive().default(24) })]).optional(),
  /** What the party learns from beating those who come. "once-a-level": every hero only once at each level in each territory, so that nobody sleeps for experience. "always": like any other fight. "never": nothing. Without a word it is "once-a-level". */
  experience: z.enum(['once-a-level', 'always', 'never']).optional(),
}
/** The same block for a whole scene, or for whatever else wants to be a level. `camps`: only for resting places, over everything that is said for the open. */
export const NightRulesSchema = z.strictObject({ ...NightRules, camps: z.strictObject(NightRules).optional() })
export type NightRules = z.infer<typeof NightRulesSchema>
