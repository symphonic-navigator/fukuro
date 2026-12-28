/** What comes next in a list that goes around. Whatever is not in it counts as the first. */
export const after = <T,>(list: readonly T[], now: T, by: 1 | -1): T => list[(Math.max(0, list.indexOf(now)) + by + list.length) % list.length]!
