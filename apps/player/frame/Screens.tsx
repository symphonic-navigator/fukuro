// Everything on the screen of a finished game: the table, the panels of the play, and the menus around them.
import { Glossaries, Row, Ways } from '@fukuro/ui'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { GameStyles, ScreenView } from '@fukuro/game/view'
import { Hud, Pace } from '../../studio/src/ui/App.tsx'
import { LevelsWindow } from '../../studio/src/gui/LevelsWindow.tsx'
import { QualityWindow } from '../../studio/src/gui/QualityWindow.tsx'
import { CharacterScreen } from '../../studio/src/gui/making/Screen.tsx'
import { Loading } from '../../studio/src/gui/Loading.tsx'
import { Notes } from '../../studio/src/gui/Notes.tsx'
import { Playing } from '../../studio/src/gui/Playing.tsx'
import { LostPicture, News, Reports } from '../../studio/src/ui/Reports.tsx'
import { Table } from '../../studio/src/ui/Table.tsx'
import { code, type Studio } from '../../studio/src/studio.ts'
import type { GameInfo, SaveInfo } from '../wire.ts'
import type { Around } from './main.tsx'
import { Begin } from './Begin.tsx'
import type { FirstPress } from './first-press.ts'
import { Options } from './Options.tsx'
import type { Player } from './player.ts'
import { Saves } from './Saves.tsx'
import { Sheet } from './Sheet.tsx'

export interface Shown { studio: Studio; player: Player; around: Around; game: GameInfo; first: FirstPress }
export const when = (at: string): string => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export const saveTitle = (save: SaveInfo): string => (save.kind === 'named' ? save.name : `${save.name}, ${save.place}`)

export function Screens(all: Shown) {
  const { studio, player, around, first } = all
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
  // Behind the title nothing covers the table but the menu below its middle.
  useEffect(() => { if (mode === 'edit' && !making) studio.cover(0, 0, 0, 0) }, [mode, studio, making])
  return (
    <Glossaries value={studio.glossary}>
    <div className="game" data-playing={player.playing || undefined} data-waiting={first.waits || undefined}>
      <GameStyles css={code.css} />
      <Table key={studio.picture} studio={studio} />
      <Hud studio={studio} />
      {mode === 'play' && <Playing studio={studio} />}
      {mode === 'play' && !making && !studio.tale?.showing && (
        <div className="corner" data-bare={studio.bare || undefined}>
          {studio.settings.showPace && <div className="panel px-2 py-1"><Pace studio={studio} /></div>}
          <button className="btn menu-button" onClick={() => player.toggle()} title="Menu (Escape)" aria-label="Menu" data-pad="menu" data-ui-skip><i /><i /><i /></button>
        </div>
      )}
      {/* A new key begins the little film anew. */}
      {player.playing && player.kept > 0 && <span key={player.kept} className="kept-sign" role="status">Saved</span>}
      {screens.picture !== null && <img className="still" src={screens.picture} alt="" />}
      {screens.now && <ScreenView screens={screens} calls={calls} />}
      {studio.making && <CharacterScreen studio={studio} making={studio.making} />}
      {first.waits && <Begin first={first} name={screens.now ? null : all.game.name} />}
      {page === 'title' && !first.waits && !screens.now && !studio.making && !studio.leveling && <Title {...all} onReports={showReports} />}
      {page === 'pause' && !screens.now && <Pause {...all} />}
      {page === 'options' && <Options {...all} onReports={showReports} />}
      {page === 'saves' && <Saves {...all} />}
      {page === 'confirm' && player.question && (
        <Sheet studio={studio} name="confirm" title={player.question.title} wide={32} onBack={() => player.back()}>
          <p className="g-words">{player.question.text}</p>
          <Ways ways={[{ words: 'No, go back', back: true, run: () => player.back() }, { words: player.question.yes, run: () => void player.agree(player.question!.act) }]} />
        </Sheet>
      )}
      {studio.leveling && <LevelsWindow studio={studio} page={studio.leveling} />}
      {studio.tuning && <QualityWindow studio={studio} />}
      {reports && <Reports studio={studio} onClose={() => setReports(false)} />}
      {/* Nobody could press it below a page of the menus. The title has a line of its own for it. */}
      {!page || (page === 'title' && screens.now) ? <News studio={studio} onShow={showReports} /> : null}
      {!studio.guard.ok && <LostPicture studio={studio} />}
      <Notes />
      <Loading studio={studio} />
      {/* A window of the browser lies above everything, so the words have to be inside of one too. */}
      {notice && <Words key={page ?? 'play'} text={notice.text} bad={notice.bad} onClose={() => studio.say(null)} />}
    </div>
    </Glossaries>
  )
}
function Words({ text, bad, onClose }: { text: string; bad: boolean; onClose: () => void }) {
  return <button ref={(it) => { if (it && !it.matches(':popover-open')) it.showPopover?.() }} popover="manual" role="status" className="notice" data-bad={bad || undefined} onClick={onClose}>{text}</button>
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
  const line = (name: string, act: () => void, note?: string, first?: true) => <Row data-first={first ? '' : undefined} disabled={player.busy} onClick={act}><span className="words"><b>{name}</b>{note && <small>{note}</small>}</span></Row>
  return (
    <Sheet key="title" studio={studio} name="title" kind="title" onBack={null}>
      <h1>{game.name}</h1>
      <nav>
        {latest && line('Continue', () => void player.resume(), `${saveTitle(latest)}, ${when(latest.at)}`, true)}
        {line('New game', () => player.newGame(), undefined, latest ? undefined : true)}
        {line('Load', () => player.open('saves'))}
        {line('Options', () => player.open('options'))}
        {code.screens.some((it) => it.name === 'credits') && line('Credits', () => { studio.backstage.screens.open('credits') })}
        {install !== 'none' && line(install === 'button' ? 'Install' : 'Put it on the home screen', () => around.link.tell({ do: 'install' }))}
        {studio.news && line('Show the error report', onReports, studio.news.kind === 'error' ? 'Something went wrong' : 'The last visit ended badly')}
        {update && line('Start the new version', () => around.link.tell({ do: 'update' }))}
      </nav>
      <p className="g-version">Version {game.version}</p>
    </Sheet>
  )
}
function Pause({ studio, player }: Shown) {
  const quick = player.saves.find((it) => it.kind === 'quick')
  const full = useFullScreen()
  const line = (name: string, act: () => void, note?: string, first?: true) => <Row data-first={first ? '' : undefined} onClick={act}><span className="words"><b>{name}</b>{note && <small>{note}</small>}</span></Row>
  return (
    <Sheet key="pause" studio={studio} name="pause" title="Pause" onBack={() => player.back()}>
      <nav className="g-menu-rows" data-large>
        {line('Go on', () => player.back(), undefined, true)}
        {line('Save and load', () => player.open('saves'))}
        {line('Quick save', () => { player.back(); void player.quickSave() }, 'F5')}
        {quick && line('Quick load', () => player.quickLoad(), `F9. ${quick.place}, ${when(quick.at)}`)}
        {line('Options', () => player.open('options'))}
        {line('Hide the interface', () => { player.back(); studio.hideAll(true) }, 'F8, Esc or a tap brings it back')}
        {full && line(full.on ? 'Leave full screen' : 'Full screen', full.turn)}
        {line('Back to the title', () => void player.leave(), 'Saves by itself')}
      </nav>
    </Sheet>
  )
}
/** Not every phone has it: then this is null. */
export function useFullScreen(): { on: boolean; turn: () => void } | null {
  const [on, setOn] = useState(document.fullscreenElement !== null)
  useEffect(() => {
    const look = () => setOn(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', look)
    return () => document.removeEventListener('fullscreenchange', look)
  }, [])
  if (!document.fullscreenEnabled) return null
  return { on, turn: () => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}) }
}
