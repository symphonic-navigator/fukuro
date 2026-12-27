// The games on this computer: open one, get what is new, send what is ours. Only where a program is behind the page.
import { useEffect, useState } from 'react'
import { readProjects, readWork, recalled, remember, wish } from '../project-ways.ts'
import { standing, type GameProject, type ProjectsState, type Side, type Wish } from '../projects.ts'
import type { Studio } from '../studio.ts'
import { Dialog } from './parts.tsx'

function Mark({ git, problem }: GameProject) {
  const color = problem || git?.unfinished || (git?.conflicts.length ?? 0) > 0 ? 'bg-blood' : git && git.behind + git.ahead + git.changed.length > 0 ? 'bg-[#d9b45f]' : git ? 'bg-jade' : 'bg-line'
  return <i className={`size-2.5 flex-none rounded-full ${color}`} />
}
function Settle({ files, busy, onSettle }: { files: readonly string[]; busy: boolean; onSettle: (choices: Record<string, Side>) => void }) {
  const [choices, setChoices] = useState<Record<string, Side>>({})
  const open = files.filter((file) => !choices[file]).length
  const button = (file: string, side: Side, text: string) => <button className="btn" aria-pressed={choices[file] === side} onClick={() => setChoices({ ...choices, [file]: side })}>{text}</button>
  return (
    <div className="grid gap-2 rounded border border-blood p-3">
      <p><b>Which version counts?</b> These files were changed here and by somebody else, in the same places. All other changes are joined by themselves.</p>
      <ul className="grid max-h-56 gap-1.5 overflow-y-auto">
        {files.map((file) => <li key={file} className="flex flex-wrap items-center gap-1.5"><span className="min-w-0 flex-1 break-all">{file}</span>{button(file, 'mine', 'Mine')}{button(file, 'theirs', 'The other one')}</li>)}
      </ul>
      <button className="btn btn-main" disabled={busy || open > 0} onClick={() => onSettle(Object.fromEntries(files.map((file) => [file, choices[file]!])))}>{open > 0 ? `Choose for ${open} more` : 'Join both as chosen'}</button>
      <p className="text-sm text-dim">Your version from before is kept in a branch. If you need something from both, send yours as a branch of its own below, and let Claude or somebody else join it.</p>
    </div>
  )
}
function Details({ studio, project, busy, onWish }: { studio: Studio; project: GameProject; busy: boolean; onWish: (it: Wish) => void }) {
  const [message, setMessage] = useState('')
  const { id, git, engine } = project
  const unsaved = project.open ? [...(studio.editor.dirty ? [`the scene "${studio.editor.scene.name}"`] : []), ...(studio.files?.unsaved ?? [])] : []
  const mine = git !== null && git.changed.length + git.ahead > 0
  const stuck = git === null || git.unfinished || git.branch === null
  const work = (what: 'send' | 'aside') => { onWish({ do: what, id, message }); setMessage('') }
  return (
    <section aria-label={project.name} className="grid content-start gap-3">
      <div>
        <h3 className="text-lg font-bold">{project.name}</h3>
        <p className="break-all text-sm text-dim">{project.dir}</p>
        {git && <p className="break-all text-sm text-dim">{git.branch && `Branch ${git.branch}`}{git.server && `, ${git.server}`}</p>}
      </div>
      {project.problem && <p className="rounded border-l-4 border-blood bg-ground/60 px-2.5 py-1.5">{project.problem}</p>}
      <p>{standing(project)}</p>
      <div className="flex flex-wrap gap-2">
        {project.open ? <span className="self-center px-1 text-jade">Open now</span> : <button className="btn btn-main" disabled={busy || project.problem !== undefined} onClick={() => { remember(null); onWish({ do: 'open', id }) }}>Open this game</button>}
        <button className={`btn ${git && git.behind > 0 && git.conflicts.length === 0 ? 'btn-main' : ''}`} disabled={busy || stuck || git.server === null} title="Fetch what others have sent, and join it with what is here" onClick={() => onWish({ do: 'get', id })}>Get the newest version</button>
      </div>
      {git && git.conflicts.length > 0 && <Settle key={git.conflicts.join('\n')} files={git.conflicts} busy={busy} onSettle={(choices) => onWish({ do: 'settle', id, choices })} />}
      {git && !stuck && mine && (
        <div className="grid gap-2 rounded bg-ground/50 p-3">
          <h4 className="font-bold">Your changes</h4>
          {git.changed.length > 0 && <ul className="max-h-40 overflow-y-auto text-sm">{git.changed.slice(0, 500).map((file) => <li key={file} className="break-all">{file}</li>)}{git.changed.length > 500 && <li>and {git.changed.length - 500} more</li>}</ul>}
          {git.ahead > 0 && <p className="text-sm text-dim">{git.ahead === 1 ? 'One commit is' : `${git.ahead} commits are`} only on this computer.</p>}
          {unsaved.length > 0 && <p className="text-sm text-[#d9b45f]">Not saved, so it will not go along: {unsaved.join(', ')}.</p>}
          {engine && <p className="text-sm text-[#d9b45f]">These are changes to the engine, not to your game. They go to a branch, where somebody looks at them first. If the repository is public, everybody can read them.</p>}
          {git.server === null ? <p className="text-sm text-dim">This repository has no server to send to.</p> : (
            <>
              {git.changed.length > 0 && <input id="projects-message" className="field" maxLength={500} placeholder="What did you do? A few words" aria-label="What did you do?" value={message} onChange={(e) => setMessage(e.target.value)} />}
              <div className="flex flex-wrap gap-2">
                {!engine && <button className="btn btn-main" disabled={busy || git.conflicts.length > 0} title="Commit, join with what is new, and push" onClick={() => work('send')}>Send my changes</button>}
                <button className="btn" disabled={busy} title="For somebody else to join. The branch you work on stays as it is on the server" onClick={() => work('aside')}>Send as a branch of its own</button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  )
}
export default function Projects({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const [state, setState] = useState<ProjectsState | null>(null)
  const [chosen, setChosen] = useState<string | null>(recalled)
  const [address, setAddress] = useState('')
  const [trouble, setTrouble] = useState<string | null>(null)
  /** Counts up with every wish, so that the waiting begins again. */
  const [round, setRound] = useState(0)
  useEffect(() => {
    let gone = false
    let timer: ReturnType<typeof setTimeout>
    const follow = async (): Promise<void> => {
      try {
        const work = await readWork()
        if (gone) return
        if (work.busy === null) {
          const now = await readProjects()
          if (gone) return
          setState(now)
          setTrouble(null)
          if (now.last?.id && !now.last.bad) setChosen(now.last.id)
          return
        }
        setState((old) => ({ projects: old?.projects ?? [], ...work }))
      } catch { if (gone) return } // The server starts anew at this moment. The page follows it.
      timer = setTimeout(() => void follow(), 700)
    }
    void follow()
    return () => { gone = true; clearTimeout(timer) }
  }, [round])
  const project = state?.projects.find((it) => it.id === chosen) ?? state?.projects.find((it) => it.open) ?? null
  const ask = (it: Wish) => {
    if (it.do !== 'open') remember('id' in it ? it.id : '')
    setTrouble(null)
    wish(it).then((work) => { setState((old) => ({ projects: old?.projects ?? [], ...work })); setRound((n) => n + 1) }, (error: Error) => setTrouble(error.message))
  }
  const close = () => { remember(null); onClose() }
  const busy = state === null || state.busy !== null
  const { last } = state ?? {}
  return (
    <Dialog title="Projects" onClose={close} wide>
      <div className="mb-4 grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-dim">The games on this computer. Each one is a Git repository of its own.</p>
          <button className="btn" disabled={busy} onClick={() => ask({ do: 'look' })} title="Asks the servers. Changes nothing here">Look for new versions</button>
        </div>
        <div role="status" className="empty:hidden">
          {state?.busy ? <p className="rounded bg-ground/60 px-3 py-2">{state.busy}</p>
            : trouble ? <p className="rounded border-l-4 border-blood bg-ground/60 px-3 py-2">{trouble}</p>
              : last ? <p className={`whitespace-pre-line rounded border-l-4 bg-ground/60 px-3 py-2 ${last.bad ? 'border-blood' : 'border-jade'}`}>{last.text}{last.link && <> <a className="underline" href={last.link} target="_blank" rel="noreferrer">Make a pull request</a></>}</p> : null}
        </div>
      </div>
      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="grid content-start gap-2">
          <h3 className="text-lg font-bold">On this computer</h3>
          {state?.projects.map((it) => (
            <button key={it.id} className="btn h-auto justify-start text-left" aria-pressed={it === project} onClick={() => setChosen(it.id)}>
              <Mark {...it} /><span className="grid min-w-0"><span className="truncate font-bold">{it.name}{it.open && ', open'}</span><span className="whitespace-normal text-sm opacity-80">{standing(it)}</span></span>
            </button>
          ))}
          <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); ask({ do: 'connect', address }) }}>
            <h3 className="text-lg font-bold">Connect another one</h3>
            <input id="projects-address" className="field" placeholder="https://github.com/somebody/a-game" aria-label="Address of the repository" value={address} onChange={(e) => setAddress(e.target.value)} />
            <button className="btn" disabled={busy || !address.trim()}>Fetch it</button>
            <p className="text-sm text-dim">It comes into the folder "games" of the engine. A game brings code that runs on your computer, so only take those you trust. The Studio uses the sign-in Git already has.</p>
          </form>
        </section>
        {project && <Details key={project.id} studio={studio} project={project} busy={busy} onWish={ask} />}
      </div>
    </Dialog>
  )
}
