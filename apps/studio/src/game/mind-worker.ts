// The inside of the worker.
import { serve, type Line } from './helper.ts'
import { tasks } from './minds.ts'

serve(self as unknown as Line, tasks())
