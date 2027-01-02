import game from 'virtual:game'
import written from 'virtual:rules-data'
import { fetchFilesWith } from '@fukuro/assets-heroes'
import { DifficultySchema, lay } from '@fukuro/rules'
import { setUiScale, skinOf } from '@fukuro/ui'
import { artifactKeeper, PlayLog, watchPage } from '@fukuro/blackbox'
import { lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { Dressing } from './dressing.ts'
import { fileWays } from './file-ways.ts'
import { OpenFiles, readKept } from './open-files.ts'
import { HAS_PROJECTS, projectsWereOpen, takeAim } from './project-ways.ts'
import { LevelDesk, plainLevel } from './level-desk.ts'
import { followLook } from './gui/look.ts'
import { followPlay } from './play-log.ts'
import { ownPlaces } from './own-looks.ts'
import { keep, listMovements, recall, storeMovement } from './storage.ts'
import { content, library, PAGE, rules, scripts, Studio } from './studio.ts'
import './style.css'
import { App } from './ui/App.tsx'
import { Workshop, type Draft } from './workshop.ts'
import { Net } from './ui/Reports.tsx'

// Only a page that was built with its recordings beside it asks for any.
fetchFilesWith(async (name) => {
  const answer = await fetch(name)
  if (!answer.ok) throw new Error(`"${name}" could not be fetched: ${answer.status}`)
  return answer.arrayBuffer()
})
const studio = new Studio()
Object.assign(globalThis, { studio })
setUiScale(studio.settings.size)
const ways = fileWays({ rules, scripts, stories: library.folders, game: studio.game }, () => studio.refreshPicture())
studio.dressing = new Dressing({
  canWrite: ways.canWrite, list: ways.list, read: ways.read, write: ways.write, changed: ways.changed,
  original: async (id) => (await import('./originals.ts')).original(id), keep: (it) => { keep('dressing', it) },
}, { look: skinOf(studio.interface), layout: ownPlaces }, recall('dressing', null))
const engineLevels = lay(written.filter((it) => it.layer === undefined)).definitions.flatMap(({ data }) => { const read = DifficultySchema.safeParse(data); return read.success && read.data.id.startsWith('difficulty.') ? [plainLevel(read.data)] : [] })
studio.levelDesk = new LevelDesk({
  canWrite: ways.canWrite, list: ways.list, read: ways.read, write: ways.write, changed: ways.changed,
  content, usual: () => studio.usualSettings(), engine: engineLevels, keep: (it) => { keep('level-desk', it) },
}, studio.choosing().rules, recall('level-desk', null))
followLook(studio)
studio.files = new OpenFiles(ways, readKept(recall('files', null)))
studio.workshop = new Workshop({
  list: listMovements, store: storeMovement, show: (all, uses) => studio.moveBy(all, uses),
  keep: (draft) => { keep('movement-draft', draft) }, recall: () => recall<Draft | null>('movement-draft', null),
})
/** Only whoever opens the files loads the editor for them. */
const Project = lazy(() => import('./ui/Project.tsx'))
const Interface = lazy(() => import('./ui/Dressing.tsx'))
const Levels = lazy(() => import('./ui/Levels.tsx'))
const Movements = lazy(() => import('./ui/Movements.tsx'))
const Projects = HAS_PROJECTS ? lazy(() => import('./ui/Projects.tsx')) : undefined
// Before anything is noted, so that the log begins with what went wrong the last time.
if (__PLAY_LOG__) followPlay(studio, studio.log = new PlayLog({ id: PAGE, now: () => performance.now(), date: () => new Date(), about: () => studio.about(), keep: artifactKeeper() }), content)
await watchPage(studio.recorder, PAGE)
try {
  await studio.start()
  const aim = HAS_PROJECTS ? takeAim(game.id) : null
  if (aim !== null && aim in studio.scenes && aim !== studio.editor.file) {
    // What is not saved in this game is asked about first, also if it was being played.
    if (studio.mode === 'play') studio.edit()
    await studio.go(aim)
  }
} catch (error) {
  studio.recorder.error(error, 'start')
}
// Vite is about to load the page anew, because a file has changed.
import.meta.hot?.on('vite:beforeFullReload', () => { studio.dressing?.leave(); studio.levelDesk?.leave(); studio.hold() })
addEventListener('pagehide', () => { studio.draft.flush(); studio.files?.flush() })
addEventListener('beforeunload', (event) => {
  studio.draft.flush()
  // Only where the browser keeps nothing. Otherwise everything is there again at the next start.
  if (studio.draft.refused && studio.editor.dirty) event.preventDefault()
})
createRoot(document.getElementById('root')!).render(<Net recorder={studio.recorder}><App studio={studio} Project={Project} Projects={Projects} Movements={Movements} Interface={Interface} Levels={Levels} begin={recall('workshop', null) ? 'movements' : HAS_PROJECTS && projectsWereOpen() ? 'projects' : null} /></Net>)
