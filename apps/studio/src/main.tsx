import { watchPage } from '@fukuro/blackbox'
import { createRoot } from 'react-dom/client'
import { PAGE, Studio } from './studio.ts'
import './style.css'
import { App } from './ui/App.tsx'
import { Net } from './ui/Reports.tsx'

const studio = new Studio()
Object.assign(globalThis, { studio })
await watchPage(studio.recorder, PAGE)
try {
  await studio.start()
} catch (error) {
  studio.recorder.error(error, 'start')
}
// Vite is about to load the page anew, because a file has changed.
import.meta.hot?.on('vite:beforeFullReload', () => studio.hold())
addEventListener('pagehide', () => studio.draft.flush())
addEventListener('beforeunload', (event) => {
  studio.draft.flush()
  // Only where the browser keeps nothing. Otherwise everything is there again at the next start.
  if (studio.draft.refused && studio.editor.dirty) event.preventDefault()
})
createRoot(document.getElementById('root')!).render(<Net recorder={studio.recorder}><App studio={studio} /></Net>)
