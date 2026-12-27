// The games on this computer and what Git knows about them. The page, the development server and the desktop program speak of them in the same way.

export interface GitState {
  /** Null: no branch is checked out. */
  branch: string | null
  /** The repository on the server, without a password. Null: there is none. */
  server: string | null
  /** Files that are saved here, but in no commit. */
  changed: string[]
  /** Commits that only this computer has. */
  ahead: number
  /** Commits that only the server has, as of the last look. */
  behind: number
  /** Changed on both sides, so that somebody has to choose. */
  conflicts: string[]
  /** A merge or rebase from the terminal waits for its end. */
  unfinished: boolean
}
export interface GameProject {
  id: string
  name: string
  /** Where it lies on the disk. */
  dir: string
  engine: boolean
  open: boolean
  /** Null: the folder has no repository of its own. */
  git: GitState | null
  /** Why it cannot be opened. */
  problem?: string
}
/** What came of the last thing that was asked for. */
export interface Outcome { text: string; bad?: true; /** The project it is about. */ id?: string; /** A page to go on with. */ link?: string }
export interface Work { busy: string | null; last: Outcome | null }
export interface ProjectsState extends Work { projects: GameProject[] }
export type Side = 'mine' | 'theirs'
/** Everything the Studio can ask for. There is no way to run any other command. */
export type Wish =
  | { do: 'look' }
  | { do: 'connect'; address: string }
  | { do: 'open' | 'get'; id: string }
  | { do: 'send' | 'aside'; id: string; message: string }
  | { do: 'settle'; id: string; choices: Record<string, Side> }

/** One or two sentences about how things stand. */
export function standing({ git, engine }: Pick<GameProject, 'git' | 'engine'>): string {
  if (!git) return 'Only a folder, without Git.'
  if (git.unfinished) return 'A merge that was begun in the terminal is not finished.'
  if (git.branch === null) return 'No branch is checked out.'
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  if (git.conflicts.length > 0) return `You and somebody else changed ${count(git.conflicts.length, 'file', 'files')} differently.`
  const parts = [
    ...(git.behind > 0 ? [`${count(git.behind, 'new version', 'new versions')} to get`] : []),
    ...(git.changed.length > 0 ? [`${count(git.changed.length, 'file', 'files')} changed here`] : []),
    ...(git.ahead > 0 ? [`${count(git.ahead, 'commit', 'commits')} not sent yet`] : []),
  ]
  if (parts.length > 0) return `${parts.join(', ')}.`
  return git.server === null ? 'Only on this computer.' : engine ? 'Up to date.' : 'Up to date, nothing to send.'
}
