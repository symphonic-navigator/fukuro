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
createRoot(document.getElementById('root')!).render(<Net recorder={studio.recorder}><App studio={studio} /></Net>)
