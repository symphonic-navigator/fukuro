// The stories the Studio can tell, read from the folder "stories".
import { openStory, sequenceActions, type Sequence, storyItems, type StoryWords, type StoryWorld } from '@fukuro/crpg'
import type { Content, ContentPack } from '@fukuro/rules'
import { EffectSchema, refsOfEffect, type AnyHook, type Story } from '@fukuro/story'

export interface StoryFolder { definitions: { data: unknown; source?: string }[]; hooks?: AnyHook[]; words?: StoryWords; sequences?: Record<string, Sequence> }

/** The items of all stories, for the rules. `known`: definitions the rules have already. */
export function itemsOfStories(folders: Record<string, StoryFolder>, known: readonly { data: unknown }[]): ContentPack {
  const idOf = (d: { data: unknown }) => String((d.data as { id?: unknown } | null)?.id)
  const ids = new Set(known.map(idOf))
  const pack = storyItems(Object.values(folders).flatMap((folder) => folder.definitions), { has: (id: string) => ids.has(id) })
  const seen = new Set<string>()
  return { ...pack, definitions: pack.definitions.filter((d) => !seen.has(idOf(d)) && seen.add(idOf(d))) }
}
const withSequences = ({ sequences, ...folder }: StoryFolder): StoryFolder => (sequences ? { ...folder, words: { ...folder.words, actions: { ...folder.words?.actions, ...sequenceActions(sequences) } } } : folder)

/** What is wrong with the effects of sequences, in sentences. */
export function sequenceFaults(story: Story<StoryWorld>, sequences: StoryFolder['sequences'] = {}): string[] {
  return Object.entries(sequences).flatMap(([name, { effects = [] }]) => effectFaults(story, effects, `the sequence "${name}"`))
}
/** Effects that stand outside of the story, in a sequence or in a fight: whether the story can read and do them. */
export function effectFaults({ content, host }: Story<StoryWorld>, effects: readonly unknown[], of: string): string[] {
  return effects.flatMap((effect, i) => {
    const where = `effect ${i + 1} of ${of}`
    const read = EffectSchema.safeParse(effect)
    if (!read.success) return read.error.issues.map((issue) => `${where}: ${issue.path.join('.') || 'the effect'}: ${issue.message}`)
    return refsOfEffect(read.data).flatMap(({ kind, id }) => {
      const known = kind === 'effect' ? id in host.vocabulary.effects : kind === 'action' ? id in host.vocabulary.actions : kind === 'objective' ? content.objective(id) !== undefined : content.find(kind as 'state', id) !== undefined
      return known ? [] : [`${where} speaks of "${id}", which does not exist.`]
    })
  })
}

export class Library {
  readonly folders: Record<string, StoryFolder>
  #rules: Content
  #open = new Map<string, Story<StoryWorld>>()
  constructor(folders: Record<string, StoryFolder>, rules: Content) {
    this.folders = folders
    this.#rules = rules
  }
  get names(): string[] { return Object.keys(this.folders) }
  /** Read when it is needed for the first time. */
  find(name: string | undefined): Story<StoryWorld> | null {
    if (name === undefined || !this.folders[name]) return null
    let story = this.#open.get(name)
    if (!story) this.#open.set(name, (story = openStory(this.#rules, withSequences(this.folders[name]))))
    return story
  }
}
