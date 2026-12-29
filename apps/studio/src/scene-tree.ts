// The scenes as a tree: every game on this computer is a branch, its scenes hang on it. The page, the development server and the desktop program speak of them in the same way.
import { nameIn } from './scene-file.ts'

export interface SceneLeaf { /** In the folder "scenes", without ".yaml". */ file: string; name: string; story: string | null; /** It begins with a fight. */ fight: boolean; /** The game begins here. */ first: boolean }
/** Scenes of one game that belong together. */
export interface SceneTwig { key: string; name: string; scenes: SceneLeaf[] }
export interface SceneBranch {
  /** The project it is. */
  id: string
  /** The id in game.yaml. Empty: it cannot be read. */
  game: string
  name: string
  open: boolean
  scenes: SceneLeaf[]
  /** Why it cannot be opened. */
  problem?: string
}

/** What a list needs to know of scenes, without reading them as a whole. */
export const leavesOf = (scenes: Readonly<Record<string, string>>, start?: string): SceneLeaf[] =>
  Object.entries(scenes).map(([file, text]) => ({ file, name: nameIn(text) || file, story: /^story: *["']?([\w-]+)/m.exec(text)?.[1] ?? null, fight: /^begins: *["']?fight\b/m.test(text), first: file === start }))

/** The scenes of a game by the story they tell. Those without one: fights, and places to walk around in. All of it is in the scenes already, so nobody has to sort them. */
export function twigsOf(scenes: readonly SceneLeaf[]): SceneTwig[] {
  const stories = [...new Set(scenes.flatMap((it) => it.story ?? []))].sort()
  const twigs = [
    ...stories.map((story) => ({ key: `story:${story}`, name: `Story: ${story}`, scenes: scenes.filter((it) => it.story === story) })),
    { key: 'fights', name: 'Fights without a story', scenes: scenes.filter((it) => it.story === null && it.fight) },
    { key: 'walks', name: 'Places without a story', scenes: scenes.filter((it) => it.story === null && !it.fight) },
  ]
  return twigs.filter((it) => it.scenes.length > 0)
}

/** The open game comes first, with its scenes as the Studio knows them. `others`: what the program behind the page says about all games. */
export function sceneTree(open: Pick<SceneBranch, 'game' | 'name' | 'scenes'>, others: readonly SceneBranch[]): SceneBranch[] {
  const same = others.find((it) => it.open)
  return [{ id: same?.id ?? '', open: true, ...open }, ...others.filter((it) => !it.open)]
}
/** Leaves what fits all the words. The name of a game stands for all of its scenes. */
export function searchTree(tree: readonly SceneBranch[], words: string): SceneBranch[] {
  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean)
  if (wanted.length === 0) return [...tree]
  return tree.map((branch) => ({ ...branch, scenes: branch.scenes.filter((it) => { const text = `${branch.name} ${it.name} ${it.file} ${it.story ?? ''}`.toLowerCase(); return wanted.every((word) => text.includes(word)) }) })).filter((it) => it.scenes.length > 0)
}
