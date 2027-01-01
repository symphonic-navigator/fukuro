import { Glossaries, uiWidth } from '@fukuro/ui'
import { Suspense, useEffect, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import { GamePanels, GameStyles, ScreenView } from '@fukuro/game/view'
import type { Use } from '../controls.ts'
import type { Dressing } from '../dressing.ts'
import type { LevelDesk } from '../level-desk.ts'
import type { OpenFiles } from '../open-files.ts'
import { code, library, storyThings, type Studio } from '../studio.ts'
import type { RawDefinition } from '@fukuro/story'
import type { Told } from '../quests.ts'
import { CameraPanel } from './CameraPanel.tsx'
import { Help, Settings } from './dialogs.tsx'
import { Conflict, Files, Lacking, Leaving } from './Files.tsx'
import { chosenIn } from '../game/making.ts'
import { Finder } from './Finder.tsx'
import { CharacterScreen } from '../gui/making/Screen.tsx'
import { LevelsWindow } from '../gui/LevelsWindow.tsx'
import { QualityWindow } from '../gui/QualityWindow.tsx'
import { MapWindow } from './MapWindow.tsx'
import { Inspector } from './Inspector.tsx'
import { FileScripts, SceneScripts, usesOf } from './scripts.tsx'
import { PadBar } from './PadBar.tsx'
import { Palette } from './Palette.tsx'
import { faultsIn, Problems } from './Problems.tsx'
import { Insight } from './Insight.tsx'
import { Mixer } from './Mixer.tsx'
import { Voices } from './Voices.tsx'
import { NextRoll, wishWords } from './NextRoll.tsx'
import { Notes } from '../gui/Notes.tsx'
import { Playing } from '../gui/Playing.tsx'
import { LostPicture, News, Reports } from './Reports.tsx'
import { Table } from './Table.tsx'

/** Pictures per second, counted over the last second, and what they are drawn with. */
export function Pace({ studio }: { studio: Studio }) {
  const [pace, setPace] = useState<number | null>(null)
  useEffect(() => {
    let [frames, at] = [studio.stage?.frames ?? 0, performance.now()]
    const timer = setInterval(() => {
      const [count, now] = [studio.stage?.frames ?? 0, performance.now()]
      setPace(((count - frames) * 1000) / (now - at))
      ;[frames, at] = [count, now]
    }, 1000)
    return () => clearInterval(timer)
  }, [studio])
  const { stage } = studio
  return <span className="whitespace-nowrap px-1 text-sm tabular-nums text-dim">{pace === null ? '…' : pace < 10 ? pace.toFixed(1) : Math.round(pace)} fps, {studio.settings.quality === 'own' ? 'custom' : studio.quality}{stage && <span className="max-sm:hidden">, {stage.drawn.width} × {stage.drawn.height}{studio.settings.upscale && ' with FSR'}, {stage.backend}, {stage.effort.toFixed(1)} ms script</span>}</span>
}
/** What the game itself puts over the picture while somebody plays. */
export function Hud({ studio }: { studio: Studio }) {
  const { backstage, mode, tale } = studio
  if (mode !== 'play' || studio.making || !studio.session || tale?.showing || code.panels.length === 0) return null
  // In a fight the order of turns stands above it, and the belt below it.
  const own = studio.leave ? '0px' : '60px'
  const room = { '--game-top': `calc(${own} + ${!tale || tale.fighting ? 6.9 : 0.8} * var(--unit))`, '--game-bottom': 'calc(12 * var(--unit))' } as CSSProperties
  return <div className="pointer-events-none absolute inset-0" style={room}><GamePanels panels={code.panels} game={backstage.view()} change={backstage.change} every={backstage.every} calls={backstage.calls} /></div>
}
function ProblemsButton({ studio, open, onClick }: { studio: Studio; open: boolean; onClick: () => void }) {
  const { problems } = studio.review
  const [faults, all] = [faultsIn(problems), problems?.length ?? 0]
  const title = problems === null ? 'Looks through the scene' : all === 0 ? 'Nothing is wrong with this scene' : `${faults} that do not work, ${all - faults} to think about`
  return <button className="btn" aria-pressed={open} title={title} onClick={onClick}><i className={`size-2.5 rounded-full ${faults > 0 ? 'bg-blood' : all > 0 ? 'bg-[#d9b45f]' : 'bg-jade'}`} /><span className="max-sm:hidden">Problems</span>{all > 0 && ` ${all}`}</button>
}
/** The title, the credits: nothing of the Studio but the way back. */
function OnScreen({ studio }: { studio: Studio }) {
  const { screens, calls } = studio.backstage
  useEffect(() => {
    studio.cover(0, 0, 0, 0)
    const leave = (event: KeyboardEvent) => { if (event.key === 'Escape') screens.close() }
    addEventListener('keydown', leave)
    return () => removeEventListener('keydown', leave)
  }, [studio, screens])
  return (
    <div className="absolute inset-0" data-screen-of-game>
      <ScreenView screens={screens} calls={calls} />
      <button className="btn absolute right-2 top-2 opacity-60 hover:opacity-100" title="Back to the Studio (Escape)" onClick={() => screens.close()}>Back to the Studio</button>
    </div>
  )
}
/** `Project`: the window with the files. `Projects`: the one with the games on this computer. They come from outside, so that no finished game carries them along. */
export function App({ studio, Project, Projects, Movements, Interface, Levels, begin = null }: { studio: Studio; /** The levels of difficulty, for whoever makes the game. */ Levels?: ComponentType<{ studio: Studio; desk: LevelDesk }>; /** The look, the pieces on the screen, the pages. */ Interface?: ComponentType<{ studio: Studio; desk: Dressing; live: boolean }>; Projects?: ComponentType<{ studio: Studio; onClose: () => void }> | undefined; /** The window that is open from the start. */ begin?: 'projects' | 'movements' | null; /** The workshop for movements. */ Movements?: ComponentType<{ studio: Studio; onClose: () => void }>; Project?: ComponentType<{ files: OpenFiles; stories: Readonly<Record<string, Told>>; items: readonly RawDefinition[]; names: (path: string) => (id: string) => string; usesOf: (path: string, text: string) => Use[]; scripts: (it: { uses: readonly Use[]; text: string; fixed: boolean; onText: (text: string) => void; onLine: (line: number) => void }) => ReactNode; live: boolean; onClose: () => void }> }) {
  useSyncExternalStore(studio.subscribe, studio.version)
  const [dialog, setDialog] = useState<'files' | 'settings' | 'help' | 'reports' | 'projects' | 'movements' | 'voices' | null>(begin)
  const [problems, setProblems] = useState(false)
  /** Everything the story remembers, while it is played. */
  const [insight, setInsight] = useState(false)
  const [tuning, setTuning] = useState(false)
  /** What the next die shall show, while somebody tries out the game. */
  const [rolling, setRolling] = useState(false)
  const [finding, setFinding] = useState(false)
  /** The list of things is drawn wide. */
  const [wide, setWide] = useState(false)
  /** On small screens only one side panel is open at a time. */
  const [side, setSide] = useState<'palette' | 'inspector' | null>(null)
  const { editor, mode, notice, dressing, levelDesk } = studio
  const { screens } = studio.backstage
  const onScreen = screens.now !== null
  const { selection } = editor
  useEffect(() => { document.documentElement.toggleAttribute('data-pad-active', studio.pad.active) }, [studio, studio.pad.active])
  useEffect(() => { if (selection) setSide((now) => (now === 'palette' ? null : now)) }, [selection])
  useEffect(() => {
    if (!notice || notice.bad) return
    const timer = setTimeout(() => studio.say(null), 4000)
    return () => clearTimeout(timer)
  }, [notice, studio])

  useEffect(() => {
    if (mode !== 'edit' || onScreen) return
    const cover = () => (uiWidth() >= 1024 ? studio.cover(256, 356, 0, 0) : studio.cover(0, 0, 56, 56))
    cover()
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [mode, studio, onScreen])

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'e' || !studio.files || document.querySelector('dialog[open]')) return
      event.preventDefault()
      void studio.files.show()
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [studio])
  const telling = mode === 'play' && !onScreen && studio.tale !== null
  useEffect(() => {
    if (!telling) return
    const keys = (event: KeyboardEvent) => {
      if (event.key !== 'F2' || event.repeat || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setInsight((now) => !now)
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [telling])
  const playing = mode === 'play' && !onScreen
  useEffect(() => {
    if (!playing) return
    const keys = (event: KeyboardEvent) => {
      if (event.key !== 'F4' || event.altKey || event.repeat || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setRolling((now) => !now)
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [playing])
  const editing = mode === 'edit' && !onScreen
  useEffect(() => {
    if (!editing) return setFinding(false)
    const keys = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || document.querySelector('dialog[open]')) return
      event.preventDefault()
      setFinding(true)
    }
    addEventListener('keydown', keys)
    return () => removeEventListener('keydown', keys)
  }, [editing])
  const makeAndPlay = () => void studio.make().then((scene) => { if (scene) studio.play(undefined, scene) })
  const commands = [
    ...(chosenIn(editor.shown) ? [{ name: 'Make the hero, then play', act: makeAndPlay }] : []),
    { name: studio.walks(editor.scene) ? 'Play this scene' : 'Fight in this scene', act: () => studio.play() },
    { name: 'Save the scene', keys: 'Ctrl + S', act: () => void studio.saveScene() }, { name: 'Save a copy of the scene', act: () => void studio.copyScene() },
    { name: 'Files of the game', keys: 'Ctrl + E', act: () => void studio.files?.show() }, { name: 'Quests of the game', act: () => studio.showQuests() }, { name: 'This scene as text', act: () => studio.showText() },
    { name: 'New, empty scene', act: () => void studio.go(null) }, { name: 'Scenes and saved games', act: () => setDialog('files') },
    ...(Projects ? [{ name: 'Projects: open another game, get and send changes', act: () => setDialog('projects') }] : []),
    ...(Movements ? [{ name: 'Movements: how figures walk, fight and dance', act: () => setDialog('movements') }] : []),
    ...(Interface && dressing ? [{ name: 'Interface: the look, what is on the screen, the pages', act: () => void dressing.show() }] : []),
    ...(Levels && levelDesk ? [{ name: 'Difficulty: the levels, and what players may change', act: () => levelDesk.show() }] : []),
    { name: 'Select several things', keys: 'Shift + drag', act: () => studio.editor.use({ type: 'several' }) }, { name: 'Map of the scene', keys: 'M', act: () => studio.showMap(!studio.mapOpen) }, { name: 'Problems of the scene', act: () => setProblems(true) },
    { name: 'Mixer: how loud everything is', act: () => studio.showMixer(true) }, { name: 'Voices: which lines are recorded', act: () => setDialog('voices') }, { name: 'Settings', act: () => setDialog('settings') }, { name: 'Help and keys', act: () => setDialog('help') }, { name: 'Error reports', act: () => setDialog('reports') },
    { name: 'Show or hide the grid', keys: 'G', act: () => studio.set({ showGrid: !studio.settings.showGrid }) }, { name: 'Camera in numbers', keys: 'C', act: () => studio.set({ showCamera: !studio.settings.showCamera }) },
  ]
  return (
    <div className="relative h-full overflow-hidden">
      <GameStyles css={code.css} />
      <Table key={studio.picture} studio={studio} />
      {(studio.leveling || studio.tuning || studio.making) && (
        <Glossaries value={studio.glossary}>
          {studio.leveling && <LevelsWindow studio={studio} page={studio.leveling} />}
          {studio.tuning && <QualityWindow studio={studio} />}
          {studio.making && <CharacterScreen studio={studio} making={studio.making} />}
          {/* While somebody plays, the game brings the card itself. */}
          {(studio.making || mode === 'edit') && <Notes />}
        </Glossaries>
      )}
      {studio.making ? null : screens.now ? <OnScreen studio={studio} /> : <><Hud studio={studio} />
      <header className="pointer-events-none absolute inset-x-0 top-0 z-[1] flex items-center gap-2 p-2 *:pointer-events-auto">
        <div className="panel flex min-w-0 items-center gap-1.5 px-2 py-1.5 sm:gap-2 sm:px-3">
          <h1 className="title hidden text-2xl sm:block">Fukuro</h1>
          <button className="btn min-w-0 max-w-56 shrink" onClick={() => setDialog('files')} title="Scenes and saved games"><span className="truncate">{(studio.session?.scene ?? editor.scene).name}{mode === 'edit' && editor.dirty ? ' •' : ''}</span></button>
          {mode === 'edit' ? (
            <>
              <button className="btn px-2.5" disabled={!editor.canUndo} onClick={() => editor.undo()} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
              <button className="btn hidden px-2.5 sm:inline-flex" disabled={!editor.canRedo} onClick={() => editor.redo()} title="Redo (Ctrl+Y)" aria-label="Redo">↷</button>
              <button className="btn hidden sm:inline-flex" disabled={!editor.dirty} onClick={() => void studio.saveScene()} title="Save the scene (Ctrl+S)">Save</button>
              <button className="btn btn-main" onClick={() => studio.play()}>{studio.walks(editor.scene) ? 'Play' : 'Fight'}</button>
              {chosenIn(editor.shown) && <button className="btn" title="Play as players do: they make the hero first" onClick={makeAndPlay}>Make the hero</button>}
            </>
          ) : (
            <>
              <button className="btn" onClick={() => studio.edit()}>Edit</button>
              <button className="btn" title="Play once more from the beginning, with new dice. Nothing of this game is kept" onClick={() => studio.replay()}>Restart</button>
            </>
          )}
          {mode === 'play' && studio.tale && <button className="btn" aria-pressed={insight} title="Everything the story remembers, and how to change it (F2)" onClick={() => setInsight(!insight)}>Story</button>}
          {mode === 'play' && <button className="btn whitespace-nowrap" aria-pressed={rolling} title="Choose what the next die of the party shows (F4)" onClick={() => setRolling(!rolling)}>{wishWords(studio)}</button>}
          {mode === 'play' && <button className="btn max-lg:hidden" aria-pressed={tuning && !studio.mixerOpen} title="What the shows and the music of this scene can be told, while they run" onClick={() => { setTuning(!tuning || studio.mixerOpen); studio.showMixer(false) }}>Scripts</button>}
          {mode === 'play' && <button className="btn" aria-pressed={studio.mixerOpen} title="How loud everything is that you hear" onClick={() => studio.showMixer(!studio.mixerOpen)}>Mixer</button>}
          {mode === 'edit' && <button className="btn" aria-pressed={studio.mapOpen} title="The scene from above, floor by floor (M)" onClick={() => studio.showMap(!studio.mapOpen)}>Map</button>}
          {mode === 'edit' && <button className="btn max-xl:hidden" aria-pressed={editor.tool.type === 'several'} title="Draw a frame around several things, to move or remove them together (Shift + drag)" onClick={() => editor.use({ type: 'several' })}>Select several</button>}
          {mode === 'edit' && <button className="btn max-sm:hidden" title="Find anything (Ctrl+K)" onClick={() => setFinding(true)}>Find</button>}
          {mode === 'edit' && <ProblemsButton studio={studio} open={problems} onClick={() => setProblems(!problems)} />}
        </div>
        <div className="panel ml-auto flex flex-none items-center gap-2 px-2 py-1.5">
          {Projects && <button className="btn max-[1360px]:hidden" title="The games on this computer: open another one, get the newest version, send your changes" onClick={() => setDialog('projects')}>Projects</button>}
          {studio.files && <button className="btn max-sm:hidden" title="Everything the game is made of, as text (Ctrl+E)" onClick={() => { studio.files!.shelf = 'files'; void studio.files!.show() }}>Files{studio.files.unsaved.length > 0 && ' •'}</button>}
          {studio.files && library.names.length > 0 && <button className="btn max-sm:hidden" title="Every quest with its steps and ends, to look at and to change" onClick={() => studio.showQuests()}>Quests</button>}
          {library.names.length > 0 && <button className="btn max-[1440px]:hidden" title="Every line somebody has to say, and which of them are recorded" onClick={() => setDialog('voices')}>Voices</button>}
          {Movements && studio.workshop && mode === 'edit' && <button className="btn max-[1180px]:hidden" title="How figures walk, fight and dance: to look at, to change, and to give to others" onClick={() => setDialog('movements')}>Movements{studio.workshop.dirty && ' •'}</button>}
          {Interface && dressing && <button className="btn max-lg:hidden" aria-pressed={dressing.open} title="The look of the game, what is always on the screen, and which pages are its own" onClick={() => (dressing.open ? dressing.hide() : void dressing.show())}>Interface{dressing.dirty && ' •'}</button>}
          {studio.settings.showPace && <Pace studio={studio} />}
          <button className="btn hidden sm:inline-flex" aria-pressed={studio.settings.showGrid} onClick={() => studio.set({ showGrid: !studio.settings.showGrid })} title="Show or hide the grid (G)">Grid</button>
          <button className="btn hidden sm:inline-flex" aria-pressed={studio.settings.showCamera} onClick={() => studio.set({ showCamera: !studio.settings.showCamera })} title="Where the camera is, in numbers (C)">Camera</button>
          <button className="btn" onClick={() => setDialog('settings')}>Settings</button>
          <button className="btn hidden px-3 sm:inline-flex" onClick={() => setDialog('help')} aria-label="Help" data-pad="help">?</button>
        </div>
      </header>

      {mode === 'edit' ? (
        <>
          <aside className={`panel absolute bottom-16 left-2 top-16 ${wide ? 'z-10 w-[min(720px,60vw)]' : 'w-60'} overflow-y-auto p-3 lg:bottom-2 lg:block ${side === 'palette' ? '' : 'hidden'}`}><Palette studio={studio} wide={wide} onWide={setWide} /></aside>
          <aside className={`panel absolute bottom-16 right-2 top-16 w-[min(340px,calc(100vw-16px))] overflow-y-auto p-3 lg:bottom-2 lg:block ${side === 'inspector' ? '' : 'hidden'}`}><Inspector studio={studio} /></aside>
          {studio.mapOpen && <MapWindow studio={studio} onClose={() => studio.showMap(false)} />}
          {problems && <Problems studio={studio} onClose={() => setProblems(false)} />}
          <nav className="absolute inset-x-0 bottom-2 flex justify-center gap-2 lg:hidden">
            <button className="btn" aria-pressed={side === 'palette'} onClick={() => setSide(side === 'palette' ? null : 'palette')}>Add things</button>
            <button className="btn" aria-pressed={side === 'inspector'} onClick={() => setSide(side === 'inspector' ? null : 'inspector')}>{selection ? 'Change this' : editor.several.length > 0 ? `${editor.several.length} things` : 'Scene'}</button>
          </nav>
          <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center px-2 lg:bottom-2 lg:left-64 lg:right-[356px]"><PadBar studio={studio} /></div>
        </>
      ) : <Playing studio={studio} />}
      {mode === 'play' && studio.tale && insight && <Insight studio={studio} tale={studio.tale} onClose={() => setInsight(false)} />}
      {/* It has the place of the mixer. */}
      {mode === 'play' && tuning && !studio.mixerOpen && <SceneScripts studio={studio} onClose={() => setTuning(false)} />}
      {studio.mixerOpen && <Mixer studio={studio} />}
      {mode === 'play' && rolling && <NextRoll studio={studio} onClose={() => setRolling(false)} />}
      {Interface && dressing?.open && <Suspense fallback={null}><Interface studio={studio} desk={dressing} live={import.meta.env.DEV} /></Suspense>}
      {Levels && levelDesk?.open && <Suspense fallback={null}><Levels studio={studio} desk={levelDesk} /></Suspense>}
      </>}
      {studio.settings.showCamera && <CameraPanel studio={studio} />}

      {notice && (
        <button role="status" onClick={() => studio.say(null)} className={`panel absolute left-1/2 top-20 z-20 max-w-[90vw] -translate-x-1/2 px-4 py-2 text-left ${notice.bad ? 'border-blood' : ''}`}>{notice.text}</button>
      )}
      {dialog === 'files' && <Files studio={studio} onClose={() => setDialog(null)} />}
      {dialog === 'settings' && <Settings studio={studio} onClose={() => setDialog(null)} onHelp={() => setDialog('help')} onReports={() => setDialog('reports')} />}
      {dialog === 'voices' && <Voices studio={studio} onClose={() => setDialog(null)} />}
      {dialog === 'reports' && <Reports studio={studio} onClose={() => setDialog(null)} />}
      {Project && studio.files?.open && <Suspense fallback={null}><Project files={studio.files} stories={library.folders} items={storyThings} names={studio.namesFor} usesOf={(path, text) => usesOf(studio, path, text)} scripts={(it) => <FileScripts studio={studio} {...it} />} live={import.meta.env.DEV} onClose={() => studio.files!.hide()} /></Suspense>}
      {Projects && dialog === 'projects' && <Suspense fallback={null}><Projects studio={studio} onClose={() => setDialog(null)} /></Suspense>}
      {Movements && dialog === 'movements' && <Suspense fallback={null}><Movements studio={studio} onClose={() => setDialog(null)} /></Suspense>}
      {finding && editing && <Finder studio={studio} commands={commands} onClose={() => setFinding(false)} />}
      {studio.leaving && <Leaving studio={studio} />}
      {studio.lacking && <Lacking studio={studio} />}
      {studio.conflict && <Conflict studio={studio} file={studio.conflict} />}
      <News studio={studio} onShow={() => setDialog('reports')} />
      {!studio.guard.ok && <LostPicture studio={studio} />}
      {dialog === 'help' && <Help studio={studio} onClose={() => setDialog(null)} />}
    </div>
  )
}
