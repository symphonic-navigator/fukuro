// Locks and those who pick them. How often everybody may try is a rule of the game: `tries` in the settings.
import { facesOf, goodFaces, look, tryProblem } from '@fukuro/rules'
import { keyHere } from './experience.ts'
import { marching, type RunDeps } from './run.ts'
import type { StoryWorld } from './story.ts'

export const PICKING = 'disable-device'
/** Under this name the rules keep who has failed at a lock. The same key in another scene is another lock. */
export const lockName = (world: Pick<StoryWorld, 'scene'>, key: string): string => `lock:${keyHere(world, key)}`

export interface Picker { who: string; /** In percent. */ chance: number; dc: number; bonus: number }
/** Whoever of these is best at this lock and may still try it, usually of the whole party. Null: nobody. */
export function bestPicker(world: StoryWorld, { content, scene }: Pick<RunDeps, 'content' | 'scene'>, key: string, among = marching(world, content)): Picker | null {
  const dc = scene.objects.find((o) => o.key === key)?.dc
  if (dc === undefined) return null
  return look(world.game, content, (w) => among.flatMap((who): Picker[] => {
    if (w.skillProblem(who, PICKING, dc) || tryProblem(w, who, lockName(world, key))) return []
    const bonus = w.stat(who, `skill.${PICKING}`, { tags: ['lock'] }).total
    return [{ who, dc, bonus, chance: goodFaces(facesOf({ goal: dc, bonus, one: false, twenty: false })) * 5 }]
  })).reduce<Picker | null>((best, it) => (best === null || it.bonus > best.bonus ? it : best), null)
}
/** Who of these has failed at this lock and may not try it now. */
export const triedLock = (world: StoryWorld, { content }: Pick<RunDeps, 'content'>, key: string, among = marching(world, content)): string[] =>
  look(world.game, content, (w) => among.filter((who) => tryProblem(w, who, lockName(world, key)) !== null))
