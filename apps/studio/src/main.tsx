import { createRoot } from 'react-dom/client'
import { Studio } from './studio.ts'
import './style.css'
import { App } from './ui/App.tsx'

const studio = new Studio()
Object.assign(globalThis, { studio })
await studio.start()
createRoot(document.getElementById('root')!).render(<App studio={studio} />)
