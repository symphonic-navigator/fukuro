// What those look like who have something to say. It stands in the scenes already, so nobody says it again for the voices.
import type { Voices } from '@fukuro/crpg'
import type { Look } from '@fukuro/render'
import type { Content } from '@fukuro/rules'
import { readScene } from './scene-file.ts'
import { wishFor } from './things.ts'

/** The look of a speaker of `voiceInventory`. `scenes`: name of the file → its text. Null for the narrator, and for whoever stands in no scene. */
export function lookOfSpeaker(speaker: string, { scenes, voices, content }: { scenes: Readonly<Record<string, string>>; voices: Pick<Voices, 'hero'>; content: Content }): Look | null {
  const hero = Object.hasOwn(voices.hero, speaker) ? voices.hero[speaker]! : null
  if (hero) return { asset: hero.for === 'he' ? 'figure.person-man' : 'figure.person-woman' }
  for (const text of Object.values(scenes)) {
    // Most scenes have nothing to do with them, and need not be read.
    if (!text.includes(speaker)) continue
    try {
      const read = readScene(text, content)
      const found = read.ok ? read.scene.creatures.find((it) => it.character === speaker) : undefined
      const wish = found && wishFor(found, content)
      if (wish && 'look' in wish) return wish.look
    } catch { /* A scene with a mistake in it says so elsewhere. */ }
  }
  return null
}
