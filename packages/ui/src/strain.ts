// How hard something is on the hands, in four levels. For tests, like hands.ts.
import type { Finger, Group, Use } from './hands.ts'

/** The worst one first. */
export const LEVELS = ['dark red', 'red', 'orange', 'yellow'] as const
export type Level = (typeof LEVELS)[number]
export const MEANING: Record<Level, string> = {
  'dark red': 'one deed needs two things at the same moment that belong to one finger',
  red: 'one deed needs a finger to change over quickly, such as L1 and L2, or stick and cross',
  orange: 'something frequent and important lies on Options or Create',
  yellow: 'two deeds that follow each other need a thumb to change over, such as from the stick to the cross',
}
/** Something the player wants, done with one or more presses. */
export interface Done {
  what: string
  uses: readonly Use[]
  /** Why it could not be done at all. */
  impossible?: string | undefined
  /** Frequent and important. */
  often?: boolean | undefined
  /** Nobody is in a hurry to get here from the deed before. */
  calm?: boolean | undefined
}
export interface Strain { level: Level; what: string; why: string }

const isFar = (group: Group) => group === 'Options' || group === 'Create'
const isThumb = (finger: Finger) => finger.endsWith('thumb')

export function strainOf(deeds: readonly Done[]): Strain[] {
  const found: Strain[] = []
  const last = new Map<Finger, Use>()
  let before: Done | null = null
  for (const deed of deeds) {
    const { what } = deed
    if (deed.impossible !== undefined) found.push({ level: 'dark red', what, why: deed.impossible })
    const own = new Set<Finger>()
    for (const use of deed.uses) {
      const { finger, group } = use
      const from = last.get(finger)?.group
      if (isFar(group)) {
        if (deed.often) found.push({ level: 'orange', what, why: `${group} is a long way for the ${finger}` })
      } else if (from !== undefined && from !== group && !isFar(from)) {
        if (own.has(finger)) found.push({ level: 'red', what, why: `${finger}: from ${from} to ${group}` })
        else if (isThumb(finger) && !deed.calm && before?.uses.some((it) => it.finger === finger)) found.push({ level: 'yellow', what: `${before.what}, then ${what}`, why: `${finger}: from ${from} to ${group}` })
      }
      own.add(finger)
      last.set(finger, use)
    }
    before = deed
  }
  return found
}
