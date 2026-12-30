// The files of the game: a tree, a search through everything, and the text itself. For those who write, and for those who only want to look.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Use } from '../controls.ts'
import type { RawDefinition } from '@fukuro/story'
import { find } from '../find.ts'
import type { OpenFiles } from '../open-files.ts'
import { aboutFolder, firstText, MOST, type FileProblem, type GameFile, type Hit } from '../project.ts'
import { recall, keep } from '../storage.ts'
import { CodeText } from './CodeText.tsx'
import { knownIn, toldNow, type Told } from '../quests.ts'
import { Quests } from './Quest.tsx'
import { QuestShelf } from './QuestShelf.tsx'
import { Script } from './Script.tsx'

interface Folder { name: string; path: string; folders: Folder[]; files: GameFile[]; count: number }
function treeOf(files: readonly GameFile[]): Folder {
  const root: Folder = { name: '', path: '', folders: [], files: [], count: 0 }
  for (const file of files) {
    let at = root
    at.count++
    for (const name of file.path.split('/').slice(0, -1)) {
      let next = at.folders.find((it) => it.name === name)
      if (!next) at.folders.push((next = { name, path: at.path ? `${at.path}/${name}` : name, folders: [], files: [], count: 0 }))
      next.count++
      at = next
    }
    at.files.push(file)
  }
  return root
}
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const folderOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')))

function Leaf({ files, path }: { files: OpenFiles; path: string }) {
  const here = files.file?.path === path
  return <button className={`flex w-full items-center gap-1.5 rounded px-2 py-0.5 text-left hover:bg-raised ${here ? 'bg-raised font-bold text-jade' : ''}`} aria-current={here || undefined} title={path} onClick={() => void files.look(path)}><span className="truncate">{nameOf(path)}</span>{files.unsaved.includes(path) && <span title="Not saved" className="text-blood">•</span>}</button>
}
function Branch({ files, folder, depth = 0 }: { files: OpenFiles; folder: Folder; depth?: number }) {
  const now = files.file?.path ?? ''
  const holds = now.startsWith(`${folder.path}/`)
  const [open, setOpen] = useState(holds)
  useEffect(() => { if (holds) setOpen(true) }, [holds, now])
  return (
    <div>
      <button className="flex w-full items-baseline gap-1.5 rounded px-1 py-0.5 text-left hover:bg-raised" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={`w-3 flex-none text-dim transition-transform ${open ? 'rotate-90' : ''}`}>›</span><b>{folder.name}</b><span className="truncate text-sm text-dim">{depth === 0 && aboutFolder(folder.name) || folder.count}</span>
      </button>
      {open && <div className="ml-2.5 border-l border-line pl-1.5">{folder.folders.map((it) => <Branch key={it.path} files={files} folder={it} depth={depth + 1} />)}{folder.files.map((it) => <Leaf key={it.path} files={files} path={it.path} />)}</div>}
    </div>
  )
}
/** Marks the words in a line. */
function Marked({ text, words }: { text: string; words: string }) {
  const at = text.toLowerCase().indexOf(words.trim().toLowerCase())
  return at < 0 ? <>{text}</> : <>{text.slice(0, at)}<mark className="rounded bg-[#d9b45f55] text-bone">{text.slice(at, at + words.trim().length)}</mark>{text.slice(at + words.trim().length)}</>
}
function Tree({ files, words, onWords }: { files: OpenFiles; words: string; onWords: (words: string) => void }) {
  const [hits, setHits] = useState<Hit[] | null>(null)
  const tree = useMemo(() => treeOf(files.files ?? []), [files.files])
  const named = useMemo(() => (words.trim() ? find(words, (files.files ?? []).map((it) => ({ ...it, name: nameOf(it.path), words: it.path })), 30) : []), [words, files.files])
  useEffect(() => {
    setHits(null)
    if (words.trim().length < 2) return
    let here = true
    const timer = setTimeout(() => void files.search(words).then((found) => { if (here) setHits(found) }, () => { if (here) setHits([]) }), 250)
    return () => { here = false; clearTimeout(timer) }
  }, [words, files])
  return (
    <>
      <input type="search" id="file-search" className="field flex-none" placeholder="A file, or any words in it" aria-label="Search the files" value={words} onChange={(e) => onWords(e.target.value)} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!words.trim() ? (
          <>{tree.folders.map((it) => <Branch key={it.path} files={files} folder={it} />)}{tree.files.map((it) => <Leaf key={it.path} files={files} path={it.path} />)}</>
        ) : (
          <>
            {named.map((it) => <button key={it.path} className="block w-full rounded px-2 py-0.5 text-left hover:bg-raised" onClick={() => void files.look(it.path)}><span>{it.name}</span> <span className="text-sm text-dim">{folderOf(it.path)}</span></button>)}
            {words.trim().length > 1 && <h3 className="mb-1 mt-2 font-bold">{hits === null ? 'Looking into the files …' : hits.length === 0 ? 'No file has these words in it.' : `In the text (${hits.length >= MOST ? `the first ${MOST}` : hits.length})`}</h3>}
            {hits?.map((it, i) => (
              <button key={i} className="block w-full rounded px-2 py-1 text-left text-sm hover:bg-raised" onClick={() => void files.look(it.path, it.line)}>
                {it.path !== hits[i - 1]?.path && <span className="block truncate text-dim" title={it.path}>{it.path}</span>}
                <span className="line-clamp-2 break-words"><span className="tabular-nums text-dim">{it.line} </span><Marked text={it.text} words={words} /></span>
              </button>
            ))}
          </>
        )}
      </div>
    </>
  )
}
function Faults({ files, problems }: { files: OpenFiles; problems: readonly FileProblem[] }) {
  return (
    <ul className="grid max-h-[26dvh] flex-none content-start gap-1 overflow-y-auto border-t border-line p-2" aria-label="Problems of this file">
      {problems.map((it, i) => (
        <li key={i} className={`rounded border-l-4 bg-ground/60 px-2.5 py-1 ${it.stops ? 'border-blood' : 'border-[#d9b45f]'}`}>
          {it.line !== undefined || it.path ? <button className="text-left underline decoration-line underline-offset-4 hover:decoration-jade" onClick={() => void files.look(it.path ?? files.file!.path, it.line ?? 1)}>{it.path && `${it.path}: `}{it.line !== undefined && `Line ${it.line}: `}{it.text}</button> : it.text}
        </li>
      ))}
    </ul>
  )
}
function Begin({ files, onDone }: { files: OpenFiles; onDone: () => void }) {
  const now = files.file && !files.file.path.startsWith('engine/') ? folderOf(files.file.path) : 'stories'
  const [path, setPath] = useState(`${now ? `${now}/` : ''}new.yaml`)
  const [fault, setFault] = useState<string | null>(null)
  const begin = async () => {
    const text = firstText(path)
    const wrong = text === null ? 'The name needs an ending, such as .yaml, .ts or .md.' : !path.includes('/') ? 'It needs a folder, such as stories/ or content/.' : await files.begin(path.trim(), text)
    if (wrong) setFault(wrong)
    else onDone()
  }
  return (
    <form className="flex flex-wrap items-center gap-2 border-b border-line p-2" onSubmit={(e) => { e.preventDefault(); void begin() }}>
      <input autoFocus className="field flex-1 basis-60" aria-label="Path of the new file" value={path} onChange={(e) => { setPath(e.target.value); setFault(null) }} /><button className="btn btn-main">Begin</button><button type="button" className="btn" onClick={onDone}>Cancel</button>
      {fault && <p role="alert" className="basis-full text-blood">{fault}</p>}
    </form>
  )
}

export default function Project({ files, stories, items, names, usesOf, scripts, live, onClose }: { files: OpenFiles; /** The stories as they are saved. */ stories: Readonly<Record<string, Told>>; /** Items every story can name. */ items: readonly RawDefinition[]; /** The scripts a file names. */ usesOf: (path: string, text: string) => Use[]; /** Draws them with their controls. */ scripts: (it: { uses: readonly Use[]; text: string; fixed: boolean; onText: (text: string) => void; onLine: (line: number) => void }) => ReactNode; /** What the things of a story are called. */ names: (path: string) => (id: string) => string; /** Everything that is saved shows at once. Otherwise some of it needs a new start. */ live: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [words, setWords] = useState('')
  const [begins, setBegins] = useState(false)
  const [sure, setSure] = useState(false)
  /** Conversations are shown as a play, until somebody wants the text. */
  const [plays, setPlays] = useState(() => recall('files-as-play', true))
  const asPlay = (on: boolean) => { keep('files-as-play', on); setPlays(on) }
  const undoing = useRef(() => {})
  useEffect(() => { ref.current!.showModal() }, [])
  // On the whole page: a field that has just closed leaves the focus nowhere.
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !(e.ctrlKey || e.metaKey)) return
      if (e.key.toLowerCase() === 's') { e.preventDefault(); void files.save() }
      if (e.key.toLowerCase() === 'z' && !e.shiftKey && !/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName) && !(e.target as HTMLElement).isContentEditable) { e.preventDefault(); undoing.current() }
      if (e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); document.getElementById('file-search')?.focus() }
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [files])
  useEffect(() => setSure(false), [files.file, files.dirty])
  const { file, problems, theirs, dirty, news } = files
  const inStory = file?.path.startsWith('stories/') === true
  const [talks, asks] = [inStory && /^id: *["']?dialogue\./m.test(file!.text), inStory && /^id: *["']?quest\./m.test(file!.text)]
  const { drafts } = files
  const told = useMemo(() => toldNow(stories, drafts), [stories, drafts])
  const own = asks ? told[file!.path.split('/')[1]!] ?? null : null
  const known = useMemo(() => own && knownIn(own, items), [own, items])
  /** What this file was before each change on its page. */
  const past = useRef<{ path: string; texts: string[] }>({ path: '', texts: [] })
  if (past.current.path !== file?.path) past.current = { path: file?.path ?? '', texts: [] }
  const write = (text: string) => { past.current.texts.push(file!.text); files.type(text); files.refresh() }
  const undo = () => { const before = past.current.texts.pop(); if (before !== undefined) { files.type(before); files.refresh() } }
  const uses = useMemo(() => (file ? usesOf(file.path, file.text) : []), [file?.path, file?.text])
  /** The controls of the scripts, in the place of the text. */
  const [setting, setSetting] = useState(false)
  const sets = setting && uses.length > 0
  const reads = (talks || known !== null) && plays && !sets
  const called = useMemo(() => names(file?.path ?? ''), [names, file?.path])
  const toText = (line: number) => { asPlay(false); setSetting(false); void files.look(file!.path, line) }
  undoing.current = () => { if (reads || sets) undo() }
  const later = files.canWrite && !live && file && /^(content|stories|code|engine)\/|^game\.yaml$/.test(file.path)
  return (
    <dialog ref={ref} aria-label="Files of the game" className="panel h-[94dvh] max-h-none w-[min(1400px,calc(100vw-24px))] max-w-none overflow-hidden p-0" onClose={onClose}
      onCancel={(e) => { if (words || begins) { e.preventDefault(); setWords(''); setBegins(false) } }}>
      <div className="flex h-full flex-col">
        <header className="flex flex-none flex-wrap items-center gap-2 border-b border-line p-2 pl-4">
          <h2 className="title text-2xl">Files</h2>
          <span className="min-w-0 flex-1 truncate px-2">{file?.path}{file?.fixed && <span className="text-dim"> (to read{file.path.startsWith('engine/') && files.canWrite ? ', it belongs to the engine' : ''})</span>}{dirty && <span className="text-blood"> • not saved</span>}</span>
          {(talks || known || uses.length > 0) && <div role="group" aria-label="How to show it" className="flex gap-1">
            {(talks || known) && <button className="btn" aria-pressed={reads} onClick={() => { asPlay(true); setSetting(false) }}>Read</button>}
            {uses.length > 0 && <button className="btn" aria-pressed={sets} title="The scripts this file names, with a control for everything they want to know" onClick={() => setSetting(true)}>Scripts ({uses.length})</button>}
            <button className="btn" aria-pressed={!reads && !sets} onClick={() => { asPlay(false); setSetting(false) }}>Text</button>
          </div>}
          {(reads || sets) && past.current.texts.length > 0 && <button className="btn" title="Take back the last change on this page (Ctrl + Z)" onClick={undo}>Undo</button>}
          {files.canWrite && files.shelf === 'files' && <button className="btn" onClick={() => setBegins(true)}>New file</button>}
          {dirty && <button className="btn" onClick={() => { if (sure) void files.revert(); else setSure(true) }}>{sure ? 'Really? Click again' : 'Throw changes away'}</button>}
          {files.canWrite && <button className="btn btn-main" disabled={!dirty || files.busy} title="Ctrl + S" onClick={() => void files.save()}>Save</button>}
          <button className="btn" onClick={onClose}>Close</button>
        </header>
        <div className="grid min-h-0 flex-1 max-md:grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col gap-2 border-line p-3 max-md:max-h-[38dvh] max-md:border-b md:border-r">
            <div role="group" aria-label="What to look for" className="flex flex-none gap-1.5"><button className="btn flex-1" aria-pressed={files.shelf === 'files'} onClick={() => files.showShelf('files')}>Files</button><button className="btn flex-1" aria-pressed={files.shelf === 'quests'} onClick={() => files.showShelf('quests')}>Quests</button></div>
            {files.shelf === 'files' ? <Tree files={files} words={words} onWords={setWords} /> : <QuestShelf files={files} told={told} onRead={() => asPlay(true)} />}
          </aside>
          <section className="flex min-h-0 min-w-0 flex-col">
            {begins && <Begin files={files} onDone={() => setBegins(false)} />}
            {theirs && (
              <div role="alert" className="flex flex-none flex-wrap items-center gap-2 border-b border-blood p-2">
                <span className="flex-1 basis-60">{theirs.text === null ? 'Somebody has deleted this file.' : 'Somebody has changed this file since you opened it, perhaps an agent.'} You have changes of your own.</span>
                <button className="btn btn-main" onClick={() => void files.save(true)}>Mine counts</button>{theirs.text !== null && <button className="btn" onClick={() => void files.revert()}>Theirs counts</button>}
              </div>
            )}
            <div className="min-h-0 flex-1">
              {file && sets ? scripts({ uses, text: file.text, fixed: file.fixed, onText: write, onLine: toText })
                : file && reads ? (
                <Script key={file.path} text={file.text} names={called} fixed={file.fixed} goal={files.goal} onText={write} onLine={toText}>
                  {known && own && <Quests text={file.text} known={known} told={own} source={file.path.slice('stories/'.length)} of={{ fixed: file.fixed, onText: write, onLine: toText, onOpen: (source, at) => void files.look(`stories/${source.replaceAll('\\', '/')}`, at) }} />}
                </Script>
              )
                : file ? <CodeText key={`${file.path} ${file.saved === null}`} path={file.path} text={file.text} fixed={file.fixed} problems={problems} goal={files.goal} onText={(text) => files.type(text)} onLine={(line) => { files.line = line }} onSave={() => void files.save()} onFollow={(name) => void files.follow(name)} onUses={setWords} />
                : <div className="grid h-full content-center justify-items-center gap-2 p-6 text-center text-dim"><p className="text-lg">Everything your game is made of, as text.</p><p>{files.shelf === 'quests' ? 'Pick a quest on the left, or begin a new one.' : 'Pick a file on the left, or search for words that somebody says.'}</p></div>}
            </div>
            {problems.length > 0 && (reads && !problems.some((it) => it.stops)
              ? <details key={file!.path} className="flex-none border-t border-line"><summary className="cursor-pointer px-3 py-1 text-sm"><span aria-hidden className="mr-1.5 inline-block size-2 rounded-full bg-[#d9b45f]" />{problems.length === 1 ? 'One thing is still open' : `${problems.length} things are still open`}</summary><Faults files={files} problems={problems} /></details>
              : <Faults files={files} problems={problems} />)}
            <p role="status" className="flex-none truncate border-t border-line px-3 py-1 text-sm text-dim">{news ?? (later ? 'Your game shows changes here after the next "pnpm studio".' : sets ? (file!.fixed ? 'To look at. It belongs to the engine, or nothing can be saved here.' : 'A control changes its one value in the file. Ctrl + Z takes back, Ctrl + S saves.')  : reads ? (file!.fixed ? 'To read, without the text of the file.' : 'Click on any words to change them. Ctrl + Z takes back, Ctrl + S saves.') : 'Ctrl + click or F12: where a name is defined. Shift + F12: where it is used. Ctrl + F: search in this file.')}</p>
          </section>
        </div>
      </div>
    </dialog>
  )
}
