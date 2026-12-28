import { setUiScale } from '@fukuro/ui'
import { watchPage } from '@fukuro/blackbox'
import { lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { fileWays } from './file-ways.ts'
import { OpenFiles, readKept } from './open-files.ts'
import { HAS_PROJECTS, projectsWereOpen } from './project-ways.ts'
import { followLook } from './gui/look.ts'
import { keep, listMovements, recall, storeMovement } from './storage.ts'
import { library, PAGE, rules, scripts, Studio } from './studio.ts'
import './style.css'
import { App } from './ui/App.tsx'
import { Workshop, type Draft } from './workshop.ts'
import { Net } from './ui/Reports.tsx'

const studio = new Studio()
Object.assign(globalThis, { studio })
setUiScale(studio.settings.size)
followLook(studio)
studio.files = new OpenFiles(fileWays({ rules, scripts, stories: library.folders, game: studio.game }, () => studio.refreshPicture()), readKept(recall('files', null)))
studio.workshop = new Workshop({
  list: listMovements, store: storeMovement, show: (all, uses) => studio.moveBy(all, uses),
  keep: (draft) => { keep('movement-draft', draft) }, recall: () => recall<Draft | null>('movement-draft', null),
})
/** Only whoever opens the files loads the editor for them. */
const Project = lazy(() => import('./ui/Project.tsx'))
const Movements = lazy(() => import('./ui/Movements.tsx'))
const Projects = HAS_PROJECTS ? lazy(() => import('./ui/Projects.tsx')) : undefined
await watchPage(studio.recorder, PAGE)
try {
  await studio.start()
} catch (error) {
  studio.recorder.error(error, 'start')
}
// Vite is about to load the page anew, because a file has changed.
import.meta.hot?.on('vite:beforeFullReload', () => studio.hold())
addEventListener('pagehide', () => { studio.draft.flush(); studio.files?.flush() })
addEventListener('beforeunload', (event) => {
  studio.draft.flush()
  // Only where the browser keeps nothing. Otherwise everything is there again at the next start.
  if (studio.draft.refused && studio.editor.dirty) event.preventDefault()
})
createRoot(document.getElementById('root')!).render(<Net recorder={studio.recorder}><App studio={studio} Project={Project} Projects={Projects} Movements={Movements} begin={recall('workshop', null) ? 'movements' : HAS_PROJECTS && projectsWereOpen() ? 'projects' : null} /></Net>)
