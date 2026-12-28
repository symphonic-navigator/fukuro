// The inside of the worker.
import gameScripts from 'virtual:game-scripts'
import stories from 'virtual:stories'
import { serve, type Line } from './helper.ts'
import { tasks } from './minds.ts'
import { scriptsOf } from './rules.ts'

serve(self as unknown as Line, tasks(scriptsOf(gameScripts), stories))
