// The scenes as a tree. A game is a branch, and in it scenes hang together by their story. A scene of another game opens that game along with it.
import game from 'virtual:game'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { HAS_PROJECTS, keepUnfolded, openElsewhere, readSceneTree, readUnfolded } from '../project-ways.ts'
import { leavesOf, sceneTree, searchTree, twigsOf, type SceneBranch, type SceneLeaf } from '../scene-tree.ts'
import type { Studio } from '../studio.ts'

interface FoldProps { name: string; count: number; open: boolean; /** Says "open now". */ here: boolean; strong?: boolean; fixed: boolean; onTurn: () => void; children: ReactNode }
function Fold({ name, count, open, here, strong = false, fixed, onTurn, children }: FoldProps) {
  return (
    <li className="grid gap-1.5">
      <button className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-raised" aria-expanded={open} disabled={fixed} onClick={onTurn}>
        <span aria-hidden className={`w-3 flex-none text-center text-dim transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
        <span className={`min-w-0 truncate ${strong ? 'font-bold' : ''}`}>{name}</span>
        {here && <span className="flex-none text-sm text-jade">open now</span>}
        <span className="ml-auto flex-none text-sm tabular-nums text-dim">{count}</span>
      </button>
      {open && <ul className="ml-3.5 grid gap-1.5 border-l border-line pl-3">{children}</ul>}
    </li>
  )
}

const keyOf = (branch: SceneBranch, twig?: string) => `${branch.game || branch.id}${twig === undefined ? '' : `/${twig}`}`

export function SceneTree({ studio, onOpen }: { studio: Studio; onOpen: (file: string) => void }) {
  const { scenes, editor: { file } } = studio
  const [others, setOthers] = useState<readonly SceneBranch[]>([])
  const [search, setSearch] = useState('')
  const [unfolded, setUnfolded] = useState(readUnfolded)
  /** The way to the open scene is always unfolded at first. Whoever folds it does so for this once. */
  const [folded, setFolded] = useState<readonly string[]>([])
  const [going, setGoing] = useState<string | null>(null)
  const [trouble, setTrouble] = useState<string | null>(null)
  // Without an answer there is still the open game.
  useEffect(() => { if (HAS_PROJECTS) readSceneTree().then(setOthers, () => undefined) }, [scenes])
  const tree = useMemo(() => sceneTree({ game: game.id, name: game.name, scenes: leavesOf(scenes, game.start) }, others), [scenes, others])
  const shown = searchTree(tree, search)
  const searching = search.trim() !== ''
  const isOpen = (key: string, here: boolean) => searching || (here ? !folded.includes(key) : unfolded.includes(key))
  const turned = (keys: readonly string[], key: string) => (keys.includes(key) ? keys.filter((it) => it !== key) : [...keys, key])
  const remember = (keys: string[]) => { setUnfolded(keys); keepUnfolded(keys) }
  const turn = (key: string, here: boolean) => { if (here) setFolded(turned(folded, key)); else remember(turned(unfolded, key)) }
  const isHere = (branch: SceneBranch, leaves: readonly SceneLeaf[]) => branch.open && leaves.some((it) => it.file === file)
  const go = async (branch: SceneBranch, to: SceneLeaf) => {
    if (branch.open) return onOpen(to.file)
    setTrouble(null)
    setGoing(`Opening "${to.name}" in ${branch.name} …`)
    // The game that is left stays unfolded as well.
    const left = keyOf(tree[0]!)
    if (!folded.includes(left) && !unfolded.includes(left)) remember([...unfolded, left])
    const problem = await openElsewhere(branch, to.file)
    // Otherwise the page is about to load anew.
    if (problem !== null) { setGoing(null); setTrouble(problem) }
  }
  const leaves = (branch: SceneBranch, all: readonly SceneLeaf[]) => all.map((it) => (
    <li key={it.file} className="grid">
      <button className="btn min-w-0 justify-between" aria-pressed={branch.open && it.file === file} disabled={going !== null} title={`scenes/${it.file}.yaml${it.story ? `, story: ${it.story}` : ''}`} onClick={() => void go(branch, it)}>
        <span className="truncate">{it.name}</span>{it.first && <span className="flex-none text-sm opacity-70">the game begins here</span>}
      </button>
    </li>
  ))
  return (
    <>
      {tree.reduce((n, it) => n + it.scenes.length, 0) > 7 && <input id="scene-search" type="search" className="field" placeholder="Search by name, file, story or game" aria-label="Search the scenes" value={search} onChange={(e) => setSearch(e.target.value)} />}
      <div role="status" className="empty:hidden">{going ? <p className="rounded bg-ground/60 px-3 py-2">{going}</p> : trouble && <p className="rounded border-l-4 border-blood bg-ground/60 px-3 py-2">{trouble}</p>}</div>
      <ul aria-label="Games and their scenes" className="grid max-h-[46vh] content-start gap-1.5 overflow-y-auto">
        {shown.map((branch) => {
          const key = keyOf(branch)
          // As many as there are without a search, so that nothing jumps while somebody types.
          const single = twigsOf(tree.find((it) => it.id === branch.id)!.scenes).length < 2
          return (
            <Fold key={branch.id} name={branch.name} strong count={branch.scenes.length} here={branch.open} open={isOpen(key, branch.open)} fixed={searching} onTurn={() => turn(key, branch.open)}>
              {single ? leaves(branch, branch.scenes) : twigsOf(branch.scenes).map((twig) => {
                const [at, here] = [keyOf(branch, twig.key), isHere(branch, twig.scenes)]
                return <Fold key={twig.key} name={twig.name} count={twig.scenes.length} here={false} open={isOpen(at, here)} fixed={searching} onTurn={() => turn(at, here)}>{leaves(branch, twig.scenes)}</Fold>
              })}
              {branch.scenes.length === 0 && <li className="text-dim">{branch.problem ?? 'No scenes yet.'}</li>}
            </Fold>
          )
        })}
        {shown.length === 0 && <li className="text-dim">No scene is called that.</li>}
      </ul>
    </>
  )
}
