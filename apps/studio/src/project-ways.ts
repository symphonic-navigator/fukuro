// What the page asks about projects, and where it asks.
import type { Outcome, ProjectsState, Wish, Work } from './projects.ts'
import type { SceneBranch } from './scene-tree.ts'
import { FOLDER, HEADERS } from './storage.ts'

const ask = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(`/__projects/${path}`, { ...init, headers: HEADERS })
  const body = (await response.json()) as T & { problem?: string }
  if (!response.ok) throw new Error(body.problem ?? 'The Studio does not answer.')
  return body
}
/** Only with a program behind the page. A Studio that was put online has none. */
export const HAS_PROJECTS = FOLDER
export const readProjects = (): Promise<ProjectsState> => ask('')
export const readSceneTree = (): Promise<SceneBranch[]> => ask('scenes')
export const readWork = (): Promise<Work> => ask('work')
/** Begins it. What came of it is in `readWork`, also after the page was loaded anew. */
export const wish = (it: Wish): Promise<Work> => ask('', { method: 'POST', body: JSON.stringify(it) })

/** The page loads itself anew when new files come in. Then this window opens again, to say what came of it. */
const AGAIN = 'fukuro.projects.window'
export const projectsWereOpen = (): boolean => { try { return sessionStorage.getItem(AGAIN) !== null } catch { return false } }
export const remember = (id: string | null) => { try { if (id === null) sessionStorage.removeItem(AGAIN); else sessionStorage.setItem(AGAIN, id) } catch { /* then it stays closed */ } }
export const recalled = () => { try { return sessionStorage.getItem(AGAIN) || null } catch { return null } }

/** The scene to open once its game is there. The page loads itself anew in between. */
const AIM = 'fukuro.scene.aim'
const setAim = (it: { game: string; file: string } | null) => { try { if (it === null) sessionStorage.removeItem(AIM); else sessionStorage.setItem(AIM, JSON.stringify(it)) } catch { /* then the game opens where it was left */ } }
/** The scene somebody has chosen from outside of this game. Only once, and only in the game it belongs to. */
export function takeAim(game: string): string | null {
  try {
    const aim = JSON.parse(sessionStorage.getItem(AIM) ?? 'null') as { game: string; file: string } | null
    if (aim?.game !== game) return null
    setAim(null)
    return aim.file
  } catch { return null }
}
/** Changes over to another game, and to a scene of it. If that works, the page loads itself anew. Otherwise it says why not. */
export async function openElsewhere({ id, game }: Pick<SceneBranch, 'id' | 'game'>, file: string): Promise<string | null> {
  setAim({ game, file })
  let last: Outcome | null = null
  try {
    let work = await wish({ do: 'open', id })
    while (work.busy !== null) {
      await new Promise((done) => { setTimeout(done, 500) })
      // The server starts anew at this moment. The page follows it.
      try { work = await readWork() } catch { return null }
    }
    last = work.last
  } catch (error) { last = { text: (error as Error).message, bad: true } }
  if (!last?.bad) return null
  setAim(null)
  return last.text
}

/** Which branches and twigs of the tree of scenes are unfolded, for all games together. */
const UNFOLDED = 'fukuro.scenes.unfolded'
export const readUnfolded = (): string[] => { try { const it: unknown = JSON.parse(localStorage.getItem(UNFOLDED) ?? '[]'); return Array.isArray(it) ? it.filter((id) => typeof id === 'string') : [] } catch { return [] } }
export const keepUnfolded = (ids: readonly string[]): void => { try { localStorage.setItem(UNFOLDED, JSON.stringify(ids)) } catch { /* then they are folded next time */ } }
