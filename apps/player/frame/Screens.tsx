// Everything on the screen of a finished game: the table, the panels of the play, and the menus around them.
import { uiWidth } from '@fukuro/ui'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { GameStyles, ScreenView } from '@fukuro/game/view'
import { Hud, Pace } from '../../studio/src/ui/App.tsx'
import { MakeHero } from '../../studio/src/ui/MakeHero.tsx'
import { Fight } from '../../studio/src/gui/Fight.tsx'
import { Gui, Veil, World } from '../../studio/src/gui/World.tsx'
import { LostPicture, News, Reports } from '../../studio/src/ui/Reports.tsx'
import { Table } from '../../studio/src/ui/Table.tsx'
import { code, type Studio } from '../../studio/src/studio.ts'
import type { GameInfo, SaveInfo } from '../wire.ts'
import type { Around } from './main.tsx'
import { Options } from './Options.tsx'
import type { Player } from './player.ts'
import { Saves } from './Saves.tsx'
import { Sheet } from './Sheet.tsx'

export interface Shown { studio: Studio; player: Player; around: Around; game: GameInfo }
export const when = (at: string): string => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const saveTitle = (save: SaveInfo): string => (save.kind === 'named' ? save.name : `${save.name}, ${save.place}`)

export function Screens(all: Shown) {
  const { studio, player, around } = all
  useSyncExternalStore(studio.subscribe, studio.version)
  useSyncExternalStore(around.subscribe, around.version)
  const { notice, mode } = studio
  const making = studio.making !== null
  const [reports, setReports] = useState(false)
  const showReports = () => { studio.news = null; setReports(true) }
  const { page } = player
  const { screens, calls } = studio.backstage
  useEffect(() => { document.documentElement.toggleAttribute('data-pad-active', studio.pad.active) }, [studio, studio.pad.active])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => studio.say(null), notice.bad ? 9000 : 3500)
    return () => clearTimeout(timer)
  }, [notice, studio])
  // Behind the title nothing covers the table but the menu at its side.
  useEffect(() => {
    if (mode !== 'edit' || making) return
    const cover = () => screens.now ? studio.cover(0, 0, 0, 0) : studio.cover(innerWidth > innerHeight ? Math.min(380, uiWidth() * 0.4) : 0, 0, 0, 0)
    cover()
    addEventListener('resize', cover)
    return () => removeEventListener('resize', cover)
  }, [mode, studio, screens, screens.now, making])
  return (
    <div className="game" data-playing={player.playing || undefined}>
      <GameStyles css={code.css} />
      <Table key={studio.picture} studio={studio} />
      <Hud studio={studio} />
      {mode === 'play' && <Gui studio={studio}>{studio.tale && !studio.tale.fighting ? <World studio={studio} tale={studio.tale} /> : <Fight studio={studio} />}<Veil studio={studio} /></Gui>}
      {mode === 'play' && !studio.tale?.showing && (
        <div className="corner">
          {studio.settings.showPace && <div className="panel px-2 py-1"><Pace studio={studio} /></div>}
          <button className="btn menu-button" onClick={() => player.toggle()} title="Menu (Escape)" aria-label="Menu" data-pad="menu" data-ui-skip><i /><i /><i /></button>
        </div>
      )}
      {screens.now && <ScreenView screens={screens} calls={calls} />}
      {studio.making && <MakeHero studio={studio} making={studio.making} />}
      {page === 'title' && !screens.now && !studio.making && <Title {...all} onReports={showReports} />}
      {page === 'pause' && !screens.now && <Pause {...all} />}
      {page === 'options' && <Options {...all} onReports={showReports} />}
      {page === 'saves' && <Saves {...all} />}
      {page === 'confirm' && player.question && (
        <Sheet studio={studio} name="confirm" title={player.question.title} kind="menu" onBack={null}>
          <p>{player.question.text}</p>
          <div className="choices">
            <button className="btn" data-first onClick={() => player.back()}>No, go back</button>
            <button className="btn btn-main" onClick={() => void player.agree(player.question!.act)}>{player.question.yes}</button>
          </div>
        </Sheet>
      )}
      {reports && <Reports studio={studio} onClose={() => setReports(false)} />}
      {/* Nobody could press it below a page of the menus. The title has a line of its own for it. */}
      {!page || (page === 'title' && screens.now) ? <News studio={studio} onShow={showReports} /> : null}
      {!studio.guard.ok && <LostPicture studio={studio} />}
      {/* A window of the browser lies above everything, so the words have to be inside of one too. */}
      {notice && <Words key={page ?? 'play'} text={notice.text} bad={notice.bad} onClose={() => studio.say(null)} />}
    </div>
  )
}
function Words({ text, bad, onClose }: { text: string; bad: boolean; onClose: () => void }) {
  return <button ref={(it) => { if (it && !it.matches(':popover-open')) it.showPopover?.() }} popover="manual" role="status" className={`words panel ${bad ? 'border-blood' : ''}`} onClick={onClose}>{text}</button>
}

function Title({ studio, player, around, game, onReports }: Shown & { onReports: () => void }) {
  const { latest } = player
  const { install, update } = around.facts
  // The table turns slowly, unless somebody would rather have it still.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let last = performance.now()
    let frame = requestAnimationFrame(function turn(now) {
      studio.stage?.camera.rotate(Math.min(0.1, (now - last) / 1000) * 0.035, 0)
      last = now
      frame = requestAnimationFrame(turn)
    })
    return () => cancelAnimationFrame(frame)
  }, [studio])
  return (
    <Sheet key="title" studio={studio} name="title" kind="title" onBack={null}>
      <h1 className="title">{game.name}</h1>
      <nav className="menu">
        {latest && <button className="btn btn-main" disabled={player.busy} onClick={() => void player.resume()}><span>Continue</span><small>{saveTitle(latest)}, {when(latest.at)}</small></button>}
        <button className={`btn ${latest ? '' : 'btn-main'}`} disabled={player.busy} onClick={() => player.newGame()}>New game</button>
        <button className="btn" onClick={() => player.open('saves')}>Load</button>
        <button className="btn" onClick={() => player.open('options')}>Options</button>
        {code.screens.some((it) => it.name === 'credits') && <button className="btn" onClick={() => studio.backstage.screens.open('credits')}>Credits</button>}
        {install !== 'none' && <button className="btn" onClick={() => around.link.tell({ do: 'install' })}>{install === 'button' ? 'Install' : 'Put it on the home screen'}</button>}
        {studio.news && <button className="btn" onClick={onReports}><span>Show the error report</span><small>{studio.news.kind === 'error' ? 'Something went wrong' : 'The last visit ended badly'}</small></button>}
        {update && <button className="btn" onClick={() => around.link.tell({ do: 'update' })}>Start the new version</button>}
      </nav>
      <p className="turn-hint">Turn your device sideways for more room.</p>
      <p className="small">Version {game.version}</p>
    </Sheet>
  )
}
function Pause({ studio, player }: Shown) {
  return (
    <Sheet key="pause" studio={studio} name="pause" title="Paused" kind="menu" onBack={() => player.back()}>
      <nav className="menu">
        <button className="btn btn-main" data-first onClick={() => player.back()}>Go on</button>
        <button className="btn" onClick={() => player.open('saves')}>Save and load</button>
        <button className="btn" onClick={() => player.open('options')}>Options</button>
        <FullScreen />
        <button className="btn" onClick={() => void player.leave()}><span>Back to the title</span><small>Saves by itself</small></button>
      </nav>
    </Sheet>
  )
}
/** Not every phone has it. */
export function FullScreen() {
  const [on, setOn] = useState(document.fullscreenElement !== null)
  useEffect(() => {
    const look = () => setOn(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', look)
    return () => document.removeEventListener('fullscreenchange', look)
  }, [])
  if (!document.fullscreenEnabled) return null
  return <button className="btn" aria-pressed={on} onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>{on ? 'Leave full screen' : 'Full screen'}</button>
}
