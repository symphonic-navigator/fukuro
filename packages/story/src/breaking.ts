// Before a step: which quests would it break? Nobody keeps a list. The step is tried on a copy, and the quests say it themselves.
import { pick, type StoryContent } from './content.ts'
import { questName } from './quests.ts'
import type { StoryState } from './state.ts'

export interface Broken {
  quest: string
  /** What the player knows it as. */
  name: string
  /** What the author wants to say beforehand. Null: nothing of their own. */
  warning: string | null
  /** What the journal would say afterwards. */
  because: string | null
}

/** Quests the player has in the journal, and that have failed afterwards. Those marked with `warning: false` keep quiet. */
export function brokenBy(content: StoryContent, before: StoryState, after: StoryState): Broken[] {
  return content.all('quest').flatMap((quest): Broken[] => {
    const [was, is] = [before.quests[quest.id], after.quests[quest.id]]
    if (was?.status !== 'active' || !was.known || is?.status !== 'failed') return []
    const cause = is.outcome === null ? quest['lock-outs'].find((l) => l.because === is.because) : pick(quest.outcomes, is.outcome)
    if (cause?.warning === false) return []
    return [{ quest: quest.id, name: questName(before, quest), warning: cause?.warning ?? null, because: is.because }]
  })
}
