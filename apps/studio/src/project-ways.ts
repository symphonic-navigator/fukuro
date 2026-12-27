// What the page asks about projects, and where it asks.
import type { ProjectsState, Wish, Work } from './projects.ts'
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
export const readWork = (): Promise<Work> => ask('work')
/** Begins it. What came of it is in `readWork`, also after the page was loaded anew. */
export const wish = (it: Wish): Promise<Work> => ask('', { method: 'POST', body: JSON.stringify(it) })

/** The page loads itself anew when new files come in. Then this window opens again, to say what came of it. */
const AGAIN = 'fukuro.projects.window'
export const projectsWereOpen = (): boolean => { try { return sessionStorage.getItem(AGAIN) !== null } catch { return false } }
export const remember = (id: string | null) => { try { if (id === null) sessionStorage.removeItem(AGAIN); else sessionStorage.setItem(AGAIN, id) } catch { /* then it stays closed */ } }
export const recalled = () => { try { return sessionStorage.getItem(AGAIN) || null } catch { return null } }
