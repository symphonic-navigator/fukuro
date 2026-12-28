// What a scene can name of its story, for the lists of the editor.
import type { StoryWorld } from '@fukuro/crpg'
import type { Story } from '@fukuro/story'

type Named = { value: string; label: string }
/** Dialogues about things, and places. */
export function thingsOf(story: Story<StoryWorld> | null): Named[] {
  if (!story) return []
  const { content } = story
  const words = (id: string) => { const word = id.slice(id.indexOf('.') + 1).replaceAll('-', ' '); return word.charAt(0).toUpperCase() + word.slice(1) }
  return [...content.all('dialogue').filter((d) => d.thing), ...content.all('place')].map(({ id }) => ({ value: id, label: words(id) }))
}
export function barksOf(story: Story<StoryWorld> | null): Named[] {
  return story ? story.content.all('bark').map(({ id, summary, lines }) => ({ value: id, label: summary ?? lines[0]!.text })) : []
}
export function charactersOf(story: Story<StoryWorld> | null): Named[] {
  return story ? story.content.all('character').map(({ id }) => ({ value: id, label: story.content.nameOf(id) })) : []
}
