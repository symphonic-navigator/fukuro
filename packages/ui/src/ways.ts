// The language of questions: which button of a controller stands for which answer. Everybody who asks something uses this, so that a button means the same in every window.
import type { Control } from './deeds.ts'

/** What the answers after the first one are pressed with, in this order. */
const NEXT: readonly Control[] = ['x', 'y']
/**
 * A button for each answer, in the order in which they stand there. The light begins on the first one, so that is A. The one that changes nothing (`back`) is B,
 * wherever it stands. The others are X, then Y. Whatever comes after that has none: one goes there with the light, and presses A.
 * Where something would be lost for good, the way back stands first: then A and B both stay, and only X does it.
 */
export function wayKeys(ways: readonly { back?: boolean | undefined; key?: Control | undefined }[]): (Control | null)[] {
  const left = NEXT.filter((key) => !ways.some((it) => it.key === key))
  return ways.map(({ back, key }, i) => key ?? (back ? 'b' : i === 0 ? 'a' : left.shift() ?? null))
}
