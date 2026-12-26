// What each face of a d20 would mean, for whoever shows a roll before or after it falls.

/** Twenty letters for the faces 1 to 20: `m` a miss or failure, `h` a hit or success, `c` a hit that threatens a critical one. Empty: nothing was rolled. */
export type Faces = string
export interface Roll {
  /** What has to be reached. */
  goal: number
  bonus: number
  /** A 1 fails and a 20 succeeds, whatever the sum says. */
  one?: boolean
  twenty?: boolean
  /** From this face on a hit threatens a critical one. */
  threat?: number
}
export function facesOf({ goal, bonus, one = true, twenty = true, threat = 21 }: Roll): Faces {
  return Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
    const works = n === 1 && one ? false : n === 20 && twenty ? true : n + bonus >= goal
    return !works ? 'm' : n >= threat ? 'c' : 'h'
  }).join('')
}
/** How many faces succeed. */
export const goodFaces = (faces: Faces): number => faces.replaceAll('m', '').length
