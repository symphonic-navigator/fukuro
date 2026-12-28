// Looks: the same face in another state. Painted from the first picture, so that it stays the same person.
import type { DefaultPortrait, Portrait } from './portrait.ts'

/** What a look can depend on. */
export interface Condition { /** Share of the hit points that is left. */ health: number; /** Looks that something else asks for, such as where the hero leans to. The first one counts most. */ asked?: readonly string[] }
export interface Look {
  id: string
  name: string
  /** What the painter is told to change. */
  words: string
  /** Shows by itself while this is true. Without it, the player chooses the look. */
  when?: (condition: Condition) => boolean
}
export const LOOKS: Look[] = [
  { id: 'wounded', name: 'Wounded', words: 'Now badly wounded in a fight: a bleeding cut on the brow, bruises, sweat and dirt on the skin, hair out of order, teeth clenched, still unbroken.', when: ({ health }) => health <= 0.5 },
  { id: 'heaven', name: 'Touched by heaven', words: 'Now touched by heaven: a faint golden light under the skin, fine glowing cracks of gold on temple and neck, eyes of pale gold, a soft warm glow behind the head.' },
  { id: 'hell', name: 'Marked by hell', words: 'Now marked by hell: fine black veins with ember light in them on temple and neck, eyes like glowing coals, a trace of smoke, small dark horns beginning at the hairline.' },
  { id: 'older', name: 'Years later', words: 'Now twenty-five years older: grey in the hair, deep lines, old scars faded, the armor or clothing worn from long use, calm eyes that have seen much.' },
]
export const lookNamed = (id: string): Look | undefined => LOOKS.find((l) => l.id === id)

/** The face of somebody who is badly hurt, in a default portrait. */
export const HURT = 'hurt'
/** The expression that a default portrait shows: wounds come by themselves, as they do in painted ones. */
export const expressionNow = ({ expression = 'calm' }: DefaultPortrait, { health }: Condition): string => (lookNamed('wounded')!.when!({ health }) ? HURT : expression)

/** The picture to show. What the player has chosen comes first, then what the hero has become, then what comes by itself. */
export function pictureNow({ picture, looks = {}, wearing }: Portrait, condition: Condition): string {
  if (wearing && looks[wearing]) return looks[wearing]
  const become = condition.asked?.find((id) => looks[id])
  if (become) return looks[become]!
  const own = LOOKS.find((l) => looks[l.id] && l.when?.(condition))
  return own ? looks[own.id]! : picture
}
