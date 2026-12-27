// Looks through the scene that is being built, a moment after each change, and through all of them when somebody asks.
import type { Content } from '@fukuro/rules'
import type { Scene } from '@fukuro/crpg'
import { checkScene, type Game, type SceneProblem } from './scene-check.ts'
import { readScene } from './scene-file.ts'

/** What one file lacks, for the list of all scenes. */
export interface FileProblems { file: string; problems: SceneProblem[] }
const failed = (text: string): SceneProblem => ({ severity: 'fault', code: 'unread', where: '', text, line: text })

export class Review {
  /** Null: not looked at yet. Faults come first. */
  problems: SceneProblem[] | null = null
  #game: Game
  #scene: Scene | null = null
  #changed: () => void
  #timer: ReturnType<typeof setTimeout> | undefined
  constructor(game: Game, changed: () => void) {
    this.#game = game
    this.#changed = changed
  }
  follow(scene: Scene, file: string | null = null, wait = 600): void {
    if (scene === this.#scene) return
    this.#scene = scene
    clearTimeout(this.#timer)
    this.#timer = setTimeout(() => {
      this.problems = this.look(scene, file)
      this.#changed()
    }, wait)
  }
  look(scene: Scene, file: string | null = null): SceneProblem[] {
    try {
      const found = checkScene(scene, this.#game, file)
      return [...found.filter((it) => it.severity === 'fault'), ...found.filter((it) => it.severity !== 'fault')]
    } catch (error) {
      return [failed(`The check cannot read this scene: ${(error as Error).message}`)]
    }
  }
  /** All files, one after the other, so that the page stays awake. */
  async all(scenes: Record<string, string>, content: Content, told: (done: number, of: number) => void = () => undefined): Promise<FileProblems[]> {
    const files = Object.entries(scenes)
    const out: FileProblems[] = []
    for (const [i, [file, text]] of files.entries()) {
      told(i, files.length)
      await new Promise((resolve) => setTimeout(resolve))
      const read = readScene(text, content)
      const problems = read.ok ? this.look(read.scene, file) : [failed(read.problem)]
      if (problems.length > 0) out.push({ file, problems })
    }
    return out
  }
}
