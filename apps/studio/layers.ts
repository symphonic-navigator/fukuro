// The folders of a game and of its mods, one kind at a time: all their "scenes", all their "maps". Whoever lies above wins at the same name.
import { layNames, type Cover } from '@fukuro/rules'

export interface Place { /** Of a mod: "mod:" and its id. */ layer: string; dir: string }
/** One folder, or those of several layers from below to above. */
export type Where = string | readonly Place[]
export const placesOf = (where: Where): readonly Place[] => (typeof where === 'string' ? [{ layer: 'the game', dir: where }] : where)
export const dirsOf = (where: Where): string[] => placesOf(where).map((it) => it.dir)
/** What lies in the folders, by name, and who covers whom. `what`: the kind of folder, for messages. */
export const layFiles = <T>(where: Where, what: string, read: (dir: string) => Record<string, T>): { things: Record<string, T>; covers: Cover[]; faults: string[] } =>
  layNames(placesOf(where).map(({ layer, dir }) => ({ layer, things: read(dir) })), what)
