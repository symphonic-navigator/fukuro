// The stories the Studio can tell, read from the folder "stories".
import { openStory, storyItems, type StoryWords, type StoryWorld } from '@fukuro/crpg'
import type { Content, ContentPack } from '@fukuro/rules'
import type { AnyHook, Story } from '@fukuro/story'

export interface StoryFolder { definitions: { data: unknown; source?: string }[]; hooks?: AnyHook[]; words?: StoryWords }

/** The items of all stories, for the rules. `known`: definitions the rules have already. */
export function itemsOfStories(folders: Record<string, StoryFolder>, known: readonly { data: unknown }[]): ContentPack {
  const idOf = (d: { data: unknown }) => String((d.data as { id?: unknown } | null)?.id)
  const ids = new Set(known.map(idOf))
  const pack = storyItems(Object.values(folders).flatMap((folder) => folder.definitions), { has: (id: string) => ids.has(id) })
  const seen = new Set<string>()
  return { ...pack, definitions: pack.definitions.filter((d) => !seen.has(idOf(d)) && seen.add(idOf(d))) }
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
    if (!story) this.#open.set(name, (story = openStory(this.#rules, this.folders[name])))
    return story
  }
}
