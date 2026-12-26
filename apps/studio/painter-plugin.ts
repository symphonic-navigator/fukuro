// During development the painter sits behind the development server. A build knows nothing of it.
import { serveLocally, type DevServer } from './local-api.ts'
import { DESK_LIMIT, PainterDesk } from './painter-desk.ts'
import { KEY_FILE, keysIn } from './painter-keys.ts'

export function painter() {
  return {
    name: 'fukuro-painter',
    configureServer(server: DevServer) {
      const desk = new PainterDesk({ keys: keysIn(KEY_FILE) })
      serveLocally(server, '/__painter', DESK_LIMIT, (method, name, text) => desk.answer(method, name, text))
    },
  }
}
