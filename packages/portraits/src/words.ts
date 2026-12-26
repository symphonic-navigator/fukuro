// The words a painter gets.

export interface Style { id: string; name: string; words: string }
export const STYLES: Style[] = [
  { id: 'oil', name: 'Oil painting', words: 'Fantasy character portrait in oil, visible brushwork, strong side light, deep shadows, muted colours with one warm accent.' },
  { id: 'ink', name: 'Ink and wash', words: 'Fantasy character portrait in black ink with loose watercolour washes on rough paper, few colours, confident lines.' },
  { id: 'glass', name: 'Stained glass', words: 'Fantasy character portrait as a gothic stained glass window, thick lead lines, glowing colours, light from behind.' },
  { id: 'woodcut', name: 'Woodcut', words: 'Fantasy character portrait as a late medieval woodcut, black lines on aged paper, a single red printed over it.' },
  { id: 'photo', name: 'Like a photograph', words: 'Fantasy character portrait like a still from a film, natural skin, shallow depth of field, soft window light.' },
]
const PLACING = 'One person, head and chest, upright picture, the face large in the upper half and a little left or right of straight on. Plain dark background. No text, no letters, no frame, no border.'
const trim = (text: string) => text.trim().replace(/\s+/g, ' ').replace(/[.\s]+$/, '')

/** A new face. `kin` is what the game knows, `words` what the player says. */
export function wordsFor({ kin, words, style }: { kin: string; words: string; style: string }): string {
  const { words: how } = STYLES.find((s) => s.id === style) ?? STYLES[0]!
  return [how, `${/^[aeiou]/i.test(kin) ? 'An' : 'A'} ${trim(kin)}.`, ...(trim(words) ? [`${trim(words)}.`] : []), PLACING].join(' ')
}
/** The same face, changed. This wording keeps it recognisable, so don't make it shorter. */
export const wordsToChange = (change: string): string =>
  `Keep exactly the same person, the same face, hair, scars, clothing, armor, pose, framing, light and style of painting. Change only this: ${trim(change)}. No text, no frame.`
