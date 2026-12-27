import license from 'virtual:rules-license'
import { LOOK_CHOICES } from './code.tsx'
import { useState } from 'react'
import { writeScene } from '../scene-file.ts'
import { readScene } from '../scene-file.ts'
import { download, dropSave, listSaves } from '../storage.ts'
import { content, type Studio } from '../studio.ts'
import { Keycap } from '@fukuro/ui'
import { PAD_HELP } from './PadBar.tsx'
import { Dialog, Field, Pick } from './parts.tsx'

export function Files({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  const [saves, setSaves] = useState(listSaves)
  const [name, setName] = useState(studio.tale ? studio.tale.scene.name : `Round ${studio.session?.snapshot.state.encounter?.round ?? 1}`)
  const [text, setText] = useState('')
  const { editor, session } = studio
  const open = (file: string | null) => {
    if (editor.dirty && studio.mode === 'edit' && !sure) return setSure(file ?? '')
    void studio.openScene(file).then(onClose)
  }
  const [sure, setSure] = useState<string | null>(null)
  const nameOf = (file: string) => {
    const read = readScene(studio.scenes[file]!, content)
    return read.ok ? read.scene.name : `${file} (cannot be read)`
  }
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
  return (
    <Dialog title="Scenes and saved games" onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-2">
        <section className="grid content-start gap-2">
          <h3 className="text-lg font-bold">Scenes</h3>
          {Object.keys(studio.scenes).map((file) => <button key={file} className="btn justify-start" aria-pressed={file === editor.file} onClick={() => open(file)}><span className="truncate">{nameOf(file)}</span></button>)}
          <button className="btn justify-start" onClick={() => open(null)}>New, empty scene</button>
          {sure !== null && <p className="rounded border border-blood p-2">The current scene has changes that are not saved. <button className="underline" onClick={() => void studio.openScene(sure || null).then(onClose)}>Open the other one anyway</button></p>}
          {studio.mode === 'edit' && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="btn btn-main" onClick={() => void studio.saveScene()}>Save this scene</button>
              <button className="btn" onClick={() => copy(writeScene(editor.scene, studio.album.find))}>Copy as text</button>
              <button className="btn" onClick={() => download(`${editor.file ?? 'scene'}.yaml`, writeScene(editor.scene, studio.album.find))}>Download</button>
            </div>
          )}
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

/** Pictures a second at most. */
export const LIMITS = [{ value: '0', label: 'As many as the screen shows' }, { value: '60', label: '60 a second' }, { value: '30', label: '30 a second, quiet and cool' }]

export function Settings({ studio, onClose, onHelp, onReports }: { studio: Studio; onClose: () => void; onHelp: () => void; onReports: () => void }) {
  const { settings, stage, quality } = studio
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="grid gap-3">
        <Field label="Picture"><Pick label="Picture quality" value={settings.quality} onPick={(v) => studio.set({ quality: v as typeof settings.quality })} options={[{ value: 'auto', label: `Automatic${settings.quality === 'auto' ? ` (now ${quality})` : ''}` }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }, { value: 'frugal', label: 'Frugal, for tablets' }]} /></Field>
        <p className="text-dim">Low draws fewer pixels and has plainer rock and water and no lamp shadows. Frugal draws still fewer pixels and fewer lamps. Automatic makes the picture a little smaller when it stutters, and only then steps down. Drawn with {stage?.backend ?? 'nothing yet'}.</p>
        <Field label="Pace"><Pick label="Pictures per second at most" value={String(settings.limit)} onPick={(v) => studio.set({ limit: Number(v) })} options={LIMITS} /></Field>
        <Field label="Look"><Pick label="Look of the picture" value={settings.look} onPick={(look) => studio.set({ look })} options={[{ value: '', label: 'As the scene says' }, { value: 'none', label: 'Always the usual one' }, ...LOOK_CHOICES]} /></Field>
        <label className="flex items-start gap-3"><input id="upscale" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.upscale} onChange={(e) => studio.set({ upscale: e.target.checked })} /><span>Upscale with FSR 1<br /><span className="text-dim">Draws about half the pixels or fewer and enlarges them with sharp edges.</span></span></label>
        <label className="flex items-start gap-3"><input id="pace" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showPace} onChange={(e) => studio.set({ showPace: e.target.checked })} /><span>Show pictures per second<br /><span className="text-dim">With the pixels drawn, the graphics interface and the time the program needs.</span></span></label>
        <Field label="Sound"><input id="volume" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of voices and dice" value={settings.volume} onChange={(e) => studio.set({ volume: Number(e.target.value) })} /></Field>
        <Field label="Music"><input id="music" type="range" min={0} max={1} step={0.1} className="w-full accent-jade" aria-label="Volume of music" value={settings.music} onChange={(e) => studio.set({ music: Number(e.target.value) })} /></Field>
        <Field label="Speed"><Pick label="Speed" value={String(settings.speed)} onPick={(v) => studio.set({ speed: Number(v) })} options={[{ value: '0.6', label: 'Slow' }, { value: '1', label: 'Normal' }, { value: '2', label: 'Fast' }, { value: '4', label: 'Very fast' }]} /></Field>
        <Field label="Dice"><Pick label="Dice on the table" value={settings.dice} onPick={(v) => studio.set({ dice: v as typeof settings.dice })} options={[{ value: 'mine', label: 'Show the rolls of my creatures' }, { value: 'all', label: 'Show all rolls' }, { value: 'off', label: 'Show none' }]} /></Field>
        <Field label="Enemies"><Pick label="How clever enemies are" value={settings.difficulty} onPick={(v) => studio.set({ difficulty: v as typeof settings.difficulty })} options={[{ value: 'easy', label: 'Think less' }, { value: 'normal', label: 'Think as they are' }, { value: 'hard', label: 'Think better' }]} /></Field>
        <p className="text-dim">Only how clever they are changes, never their numbers. Zombies stay as they are.</p>
        <label className="flex items-start gap-3"><input id="karmic" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.karmic} onChange={(e) => studio.set({ karmic: e.target.checked })} /><span>Karmic dice<br /><span className="text-dim">After a streak of bad rolls the next ones are kinder. Counts from the next fight.</span></span></label>
        <label className="flex items-start gap-3"><input id="grid" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showGrid} onChange={(e) => studio.set({ showGrid: e.target.checked })} /><span>Show the grid<br /><span className="text-dim">In a fight it shows while you plan. Squares you can walk to or aim at light up either way.</span></span></label>
        <label className="flex items-start gap-3"><input id="blocked" type="checkbox" className="mt-1 size-5 accent-jade" checked={settings.showBlocked} onChange={(e) => studio.set({ showBlocked: e.target.checked })} /><span>Show closed squares while editing<br /><span className="text-dim">Where walls and furniture leave no room to stand.</span></span></label>
        <button className="btn sm:hidden" onClick={onHelp}>How to play</button>
        <button className="btn" onClick={onReports}>Error reports{studio.recorder.reports.length > 0 && ` (${studio.recorder.reports.length})`}</button>
        <details className="border-t border-line pt-3"><summary className="font-bold">Rules and license</summary>
          <p className="py-2">The program is free software under the MPL 2.0. The rules it plays by are Open Game Content under the license below.</p>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-sm text-dim">{license}</pre>
        </details>
      </div>
    </Dialog>
  )
}

const KEYS: [string, string][] = [
  ['Drag, W A S D', 'Move the camera'], ['Right drag, middle drag, Ctrl + drag, Q E', 'Turn the camera. If your browser has mouse gestures, the right button belongs to them: use one of the others'], ['C', 'Show where the camera is, in numbers'], ['Wheel, pinch', 'Closer and farther'],
  ['Click', 'Walk there, strike them, or whatever is armed'], ['Shift + click', '5-foot step'], ['1 to 0', 'Upper row of the skill bar; with Shift the lower row'], ['Tab', 'Next hero; whoever can act now takes over'], ['B', 'Book of skills and spells'], ['H, I, K', 'Numbers of the hero, gear, and levels'], ['L', 'Combat log'], ['Drag an item', 'Put it on, or back into the backpack. Pointing at it tries it on'], ['Drag a symbol', 'Move it to another slot; outside of the bar it goes away'], ['Space', 'End the turn, or skip what is playing'], ['P', 'Score: write the turn down, then play it. There Space plays, Escape takes the last note back, Delete removes the chosen one'], ['Enter', 'Send off a spell with fewer targets'], ['Escape, right click', 'Take back the last target or put the spell away'], ['F', 'Look at the one whose turn it is'], ['G', 'Show or hide the grid'],
]
const TOUCH: [string, string][] = [['Tap', 'Shows what would happen. A second tap on the same place does it'], ['Hold', 'Opens the numbers of whoever is under your finger'], ['Drag', 'Move the camera'], ['Two fingers', 'Turn the camera, closer and farther']]
const EDIT_KEYS: [string, string][] = [['Click, drag', 'Select and move'], ['R', 'Turn a thing'], ['G', 'Show or hide the grid'], ['Delete', 'Remove'], ['Ctrl + D', 'Duplicate'], ['Ctrl + Z, Ctrl + Y', 'Undo, redo'], ['Ctrl + S', 'Save the scene']]
const STORY_KEYS: [string, string][] = [['Click', 'Walk there, talk to them, use a door or a lever, open a chest, search the fallen, have a look at the golden marks'], ['Tab', 'Another hero goes first and does the talking'], ['1 to 0', 'Give this answer'], ['Space', 'Go on, or skip what is playing'], ['Escape', 'Walk away from a conversation'], ['J', 'Journal'], ['H, I, K', 'Numbers of the hero, gear, and levels'], ['U', 'The bag. In a shop, Z takes the last deal back'], ['N', 'The company: rest, and choose who comes along'], ['X, then click', 'Attack somebody']]
const Keys = ({ keys }: { keys: [string, string][] }) => <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">{keys.map(([key, what]) => <div key={key} className="contents"><dt className="font-bold text-jade">{key}</dt><dd>{what}</dd></div>)}</dl>
const PadKeys = ({ studio }: { studio: Studio }) => (
  <>
    <h3 className="mb-1 mt-4 text-lg font-bold">Controller</h3>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-1">{PAD_HELP.map(([names, what]) => <div key={names.join()} className="contents"><dt className="flex gap-1">{names.map((n) => <Keycap key={n} name={n} type={studio.pad.type} />)}</dt><dd>{what}</dd></div>)}</dl>
  </>
)
/** How the play is steered, without the editor. */
export const Controls = ({ studio }: { studio: Studio }) => (
  <div>
    {studio.pad.active && <PadKeys studio={studio} />}
    <h3 className="mb-1 text-lg font-bold">On a touch screen</h3>
    <Keys keys={TOUCH} />
    <h3 className="mb-1 mt-4 text-lg font-bold">Walking around</h3><Keys keys={STORY_KEYS} />
    <h3 className="mb-1 mt-4 text-lg font-bold">Fighting</h3><Keys keys={KEYS.filter(([key]) => key !== 'C')} />
    {!studio.pad.active && <PadKeys studio={studio} />}
  </div>
)
export function Help({ studio, onClose }: { studio: Studio; onClose: () => void }) {
  return (
    <Dialog title="How it works" onClose={onClose}>
      {studio.pad.active && <PadKeys studio={studio} />}
      <p className="my-3">Pick something on the left and click into the scene. Select a creature to change what it wears, how it fights and who plays it. Then press Play and walk around, or Fight if the scene begins with one.</p>
      <h3 className="mb-1 text-lg font-bold">Editing</h3><Keys keys={EDIT_KEYS} />
      <h3 className="mb-1 mt-4 text-lg font-bold">Fighting</h3><Keys keys={KEYS} />
      <h3 className="mb-1 mt-4 text-lg font-bold">Walking around</h3><Keys keys={STORY_KEYS} />
      {!studio.pad.active && <PadKeys studio={studio} />}
      <h3 className="mb-1 mt-4 text-lg font-bold">On a touch screen</h3><Keys keys={TOUCH} />
    </Dialog>
  )
}
