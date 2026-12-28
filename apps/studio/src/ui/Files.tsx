// Scenes and saved games: open, save, copy, delete.
import game from 'virtual:game'
import { useMemo, useState } from 'react'
import { nameIn, writeScene } from '../scene-file.ts'
import { download, dropSave, listSaves } from '../storage.ts'
import type { Studio } from '../studio.ts'
import { Dialog } from './parts.tsx'

const words = (text: string) => text.toLowerCase().split(/\s+/).filter(Boolean)

export function Files({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const [saves, setSaves] = useState(listSaves)
  const [name, setName] = useState(studio.tale ? studio.tale.scene.name : `Round ${studio.session?.snapshot.state.encounter?.round ?? 1}`)
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  /** Something that cannot be taken back and has to be asked first. */
  const [sure, setSure] = useState<{ question: string; yes: string; act(): void | Promise<void> } | null>(null)
  const { editor, session } = studio
  const { scenes } = studio
  const all = useMemo(() => Object.entries(scenes).map(([file, body]) => ({ file, name: nameIn(body) || file, story: /^story: *["']?([\w-]+)/m.exec(body)?.[1] ?? null })), [scenes])
  const shown = all.filter((it) => words(search).every((word) => `${it.name} ${it.file} ${it.story ?? ''}`.toLowerCase().includes(word)))
  const open = (file: string | null) => { void studio.go(file, onClose) }
  const copy = (what: string) => {
    setText(what)
    navigator.clipboard?.writeText(what).then(() => studio.say('Copied.'), () => studio.say('The text is in the box below, ready to be copied.'))
  }
  const read = async (body: string) => { if (await studio.loadText(body)) onClose() }
  /** A portrait card is a picture, everything else is text. */
  const readFile = async (file: File) => {
    if (!file.type.startsWith('image/')) return read(await file.text())
    const card = await studio.readCard(new Uint8Array(await file.arrayBuffer()))
    if (!card?.entry) return studio.say(card ? `The character on this card does not fit here: only the portrait of ${card.name} was read. Use it in the portrait window.` : 'This picture is not a portrait card. To use it as a portrait, select a creature first.', true)
    if (studio.mode === 'play') studio.edit()
    studio.editor.use({ type: 'creature', entry: card.entry })
    studio.say(`Click where ${card.name} shall stand.`)
    onClose()
  }
  const { file } = editor
  return (
    <Dialog title="Scenes and saved games" onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="grid content-start gap-2">
          <h3 className="text-lg font-bold">Scenes ({all.length})</h3>
          {studio.mode === 'edit' && (
            <div className="grid gap-2 rounded bg-ground/50 p-2">
              <p><b>{editor.scene.name}</b> <span className="text-dim">{file ? `scenes/${file}.yaml` : 'has no file yet'}{editor.dirty && ', not saved'}</span></p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-main" onClick={() => void studio.saveScene()} title="Ctrl + S">Save</button>
                <button className="btn" onClick={() => void studio.copyScene()} title="The same scene once more, in a file of its own">Save a copy</button>
                {editor.dirty && file && <button className="btn" onClick={() => setSure({ question: 'All changes since the last save will be gone.', yes: 'Throw them away', act: () => studio.revertScene() })}>Back to the file</button>}
                {file && <button className="btn" disabled={file === game.start} title={file === game.start ? 'The game begins here. Name another scene in game.yaml first: "start"' : undefined} onClick={() => setSure({ question: `scenes/${file}.yaml will be gone.`, yes: 'Delete it', act: () => studio.deleteScene(file) })}>Delete</button>}
                {file && studio.files && <button className="btn" title="As it is saved" onClick={() => { onClose(); studio.showText() }}>Show as text</button>}
                <button className="btn" onClick={() => copy(writeScene(editor.scene, studio.album.find))}>Copy as text</button>
                <button className="btn" onClick={() => download(`${file ?? 'scene'}.yaml`, writeScene(editor.scene, studio.album.find))}>Download</button>
              </div>
            </div>
          )}
          {sure && (
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded border border-blood p-2"><span className="flex-1">{sure.question}</span>
              <button className="btn btn-main" onClick={() => { const { act } = sure; setSure(null); void act() }}>{sure.yes}</button><button className="btn" onClick={() => setSure(null)}>Keep it</button></div>
          )}
          {all.length > 7 && <input id="scene-search" type="search" className="field" placeholder="Search by name, file or story" aria-label="Search the scenes" value={search} onChange={(e) => setSearch(e.target.value)} />}
          <div className="grid max-h-[46vh] content-start gap-1.5 overflow-y-auto">
            {shown.map((it) => <button key={it.file} className="btn justify-between" aria-pressed={it.file === file} title={`scenes/${it.file}.yaml`} onClick={() => open(it.file)}><span className="truncate">{it.name}</span><span className="text-sm opacity-70">{[it.file === game.start && 'the game begins here', it.story && `story: ${it.story}`].filter(Boolean).join(', ')}</span></button>)}
            {shown.length === 0 && <p className="text-dim">No scene is called that.</p>}
          </div>
          <button className="btn justify-start" onClick={() => open(null)}>New, empty scene</button>
        </section>
        <section className="grid content-start gap-2">
          <h3 className="text-lg font-bold">Saved games</h3>
          {session && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { studio.saveFight(name.trim()); setSaves(listSaves()) } }}>
              <input id="save-name" className="field" aria-label="Name of the save" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn btn-main">Save</button>
            </form>
          )}
          {session && <div className="flex gap-2"><button className="btn flex-1" onClick={() => copy(studio.saveText()!)}>Copy as text</button><button className="btn flex-1" onClick={() => download(`${name.trim() || 'game'}.json`, studio.saveText()!)}>Download</button></div>}
          {saves.length === 0 && <p className="text-dim">Nothing saved yet. A game can be saved at any moment, even in the middle of a fight. A conversation begins anew.</p>}
          {saves.map((slot) => (
            <div key={slot.name} className="flex gap-2">
              <button className="btn min-w-0 flex-1 justify-between" onClick={() => void read(slot.text)}><span className="truncate">{slot.name}</span><span className="text-sm text-dim">{new Date(slot.at).toLocaleString()}</span></button>
              <button className="btn" aria-label={`Delete ${slot.name}`} onClick={() => { dropSave(slot.name); setSaves(listSaves()) }}>Delete</button>
            </div>
          ))}
        </section>
      </div>
      <section className="mt-6 grid gap-2">
        <h3 className="text-lg font-bold">From a file or from text</h3>
        <textarea id="paste" className="field h-28 font-mono text-sm" placeholder="Paste a scene or a saved game here. As a file, a portrait card works as well." value={text} onChange={(e) => setText(e.target.value)} />
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn" disabled={!text.trim()} onClick={() => void read(text)}>Open this text</button>
          <input id="file" type="file" accept=".yaml,.yml,.json,.png" aria-label="Open a file" onChange={(e) => { const [file] = e.target.files ?? []; if (file) void readFile(file) }} />
        </div>
        {studio.notice && <p role="status">{studio.notice.text}</p>}
      </section>
    </Dialog>
  )
}

/** Before another scene is opened over changes that are not saved. */
export function Leaving({ studio }: { studio: Studio }) {
  const close = () => { studio.leaving = null; studio.refreshPicture() }
  return (
    <Dialog title="Not saved yet" onClose={close}>
      <p className="mb-4"><b>{studio.editor.scene.name}</b> has changes that are not saved.</p>
      <div className="grid gap-2">
        <button autoFocus className="btn btn-main" onClick={() => void studio.leaveNow(true)}>Save it, then open the other one</button>
        <button className="btn" onClick={() => void studio.leaveNow(false)}>Open the other one and lose the changes</button>
        <button className="btn" onClick={close}>Stay here</button>
      </div>
    </Dialog>
  )
}
/** A save wants mods that are not here. */
export function Lacking({ studio }: { studio: Studio }) {
  const { words, go } = studio.lacking!
  const close = () => { studio.lacking = null; studio.refreshPicture() }
  return (
    <Dialog title="Something is missing" onClose={close}>
      <p className="mb-4">{words}</p>
      <div className="grid gap-2">
        <button className="btn" onClick={() => { studio.lacking = null; void go() }}>Go on without it</button>
        <button autoFocus className="btn btn-main" onClick={close}>Leave it</button>
      </div>
    </Dialog>
  )
}
/** Two have changed the same scene. Nobody's work gets lost without a word. */
export function Conflict({ studio, file }: { studio: Studio; file: string }) {
  const close = () => { studio.conflict = null; studio.refreshPicture() }
  return (
    <Dialog title="Who is right?" onClose={close}>
      <p className="mb-4">Somebody has changed <b>scenes/{file}.yaml</b> since you opened it, perhaps an agent. You have changes of your own.</p>
      <div className="grid gap-2">
        <button className="btn btn-main" onClick={() => void studio.copyScene()}>Save mine as a copy, and look at both</button>
        <button className="btn" onClick={() => void studio.saveScene('anyway')}>Mine counts: write over the file</button>
        <button className="btn" onClick={() => void studio.revertScene()}>The file counts: throw mine away</button>
      </div>
    </Dialog>
  )
}
