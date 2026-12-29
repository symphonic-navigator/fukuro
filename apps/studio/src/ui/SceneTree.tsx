// The scenes as a tree. A game is a branch: click it, and its scenes are there. A scene of another game opens that game along with it.
import game from 'virtual:game'
import { useEffect, useMemo, useState } from 'react'
import { HAS_PROJECTS, keepUnfolded, openElsewhere, readSceneTree, readUnfolded } from '../project-ways.ts'
import { leavesOf, sceneTree, searchTree, type SceneBranch } from '../scene-tree.ts'
import type { Studio } from '../studio.ts'

export function SceneTree({ studio, onOpen }: { studio: Studio; onOpen: (file: string) => void }) {
  const { scenes, editor: { file } } = studio
  const [others, setOthers] = useState<readonly SceneBranch[]>([])
  const [search, setSearch] = useState('')
  const [unfolded, setUnfolded] = useState(readUnfolded)
  /** The open game is always unfolded at first. Whoever folds it does so for this once. */
  const [folded, setFolded] = useState(false)
  const [going, setGoing] = useState<string | null>(null)
  const [trouble, setTrouble] = useState<string | null>(null)
  // Without an answer there is still the open game.
  useEffect(() => { if (HAS_PROJECTS) readSceneTree().then(setOthers, () => undefined) }, [scenes])
  const tree = useMemo(() => sceneTree({ game: game.id, name: game.name, scenes: leavesOf(scenes, game.start) }, others), [scenes, others])
  const shown = searchTree(tree, search)
  const searching = search.trim() !== ''
  const isUnfolded = (it: SceneBranch) => searching || (it.open ? !folded : unfolded.includes(it.id))
  const remember = (ids: string[]) => { setUnfolded(ids); keepUnfolded(ids) }
  const turn = (it: SceneBranch) => {
    if (it.open) setFolded(!folded)
    else remember(unfolded.includes(it.id) ? unfolded.filter((id) => id !== it.id) : [...unfolded, it.id])
  }
  const go = async (branch: SceneBranch, to: string, name: string) => {
    if (branch.open) return onOpen(to)
    setTrouble(null)
    setGoing(`Opening "${name}" in ${branch.name} …`)
    // The game that is left stays unfolded as well.
    const [now] = tree
    if (now?.id && !folded && !unfolded.includes(now.id)) remember([...unfolded, now.id])
    const problem = await openElsewhere(branch, to)
    // Otherwise the page is about to load anew.
    if (problem !== null) { setGoing(null); setTrouble(problem) }
  }
  return (
    <>
      {tree.reduce((n, it) => n + it.scenes.length, 0) > 7 && <input id="scene-search" type="search" className="field" placeholder="Search by name, file, story or game" aria-label="Search the scenes" value={search} onChange={(e) => setSearch(e.target.value)} />}
      <div role="status" className="empty:hidden">{going ? <p className="rounded bg-ground/60 px-3 py-2">{going}</p> : trouble && <p className="rounded border-l-4 border-blood bg-ground/60 px-3 py-2">{trouble}</p>}</div>
      <ul aria-label="Games and their scenes" className="grid max-h-[46vh] content-start gap-1.5 overflow-y-auto">
        {shown.map((branch) => {
          const open = isUnfolded(branch)
          return (
            <li key={branch.open ? 'open' : branch.id} className="grid gap-1.5">
              <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-raised" aria-expanded={open} disabled={searching} title={branch.problem} onClick={() => turn(branch)}>
                <span aria-hidden className={`w-3 flex-none text-center text-dim transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
                <b className="min-w-0 truncate">{branch.name}</b>
                {branch.open && <span className="flex-none text-sm text-jade">open now</span>}
                <span className="ml-auto flex-none text-sm tabular-nums text-dim">{branch.scenes.length}</span>
              </button>
              {open && (
                <ul className="ml-3.5 grid gap-1.5 border-l border-line pl-3">
                  {branch.scenes.map((it) => (
                    <li key={it.file} className="grid">
                      <button className="btn min-w-0 justify-between" aria-pressed={branch.open && it.file === file} disabled={going !== null} title={`scenes/${it.file}.yaml${it.story ? `, story: ${it.story}` : ''}`} onClick={() => void go(branch, it.file, it.name)}>
                        <span className="truncate">{it.name}</span>{it.first && <span className="flex-none text-sm opacity-70">the game begins here</span>}
                      </button>
                    </li>
                  ))}
                  {branch.scenes.length === 0 && <li className="text-dim">{branch.problem ?? 'No scenes yet.'}</li>}
                </ul>
              )}
            </li>
          )
        })}
        {shown.length === 0 && <li className="text-dim">No scene is called that.</li>}
      </ul>
    </>
  )
}
