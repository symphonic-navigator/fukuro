// During development the Studio reads and writes the folder "scenes" through the development server.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'

const NAME = /^[a-z0-9][a-z0-9-]{0,60}\.yaml$/
const LIMIT = 2_000_000
const local = (address: string | undefined) => address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'

export const readScenes = (dir: string): Record<string, string> =>
  Object.fromEntries(readdirSync(dir).filter((file) => NAME.test(file)).sort().map((file) => [file.replace('.yaml', ''), readFileSync(join(dir, file), 'utf8')]))

export function scenes(dir: string) {
  return {
    name: 'fukuro-scenes',
    resolveId: (id: string) => (id === 'virtual:scenes' ? '\0virtual:scenes' : undefined),
    load: (id: string) => (id === '\0virtual:scenes' ? `export default ${JSON.stringify(readScenes(dir))}` : undefined),
    configureServer(server: { middlewares: { use(path: string, handler: (req: IncomingMessage, res: ServerResponse) => void): void } }) {
      server.middlewares.use('/__scenes', (req, res) => {
        const end = (status: number, body: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json' })
          res.end(JSON.stringify(body))
        }
        // Only this computer, and only the Studio itself: other pages cannot send this header without being asked.
        if (!local(req.socket.remoteAddress) || req.headers['x-fukuro'] !== 'studio') return end(403, { problem: 'only from the Studio on this computer' })
        if (req.method === 'GET') return end(200, readScenes(dir))
        const file = `${(req.url ?? '').slice(1)}.yaml`
        if (req.method !== 'PUT' || !NAME.test(file)) return end(400, { problem: 'a scene needs a simple name' })
        let text = ''
        req.setEncoding('utf8')
        req.on('data', (chunk: string) => {
          text += chunk
          if (text.length > LIMIT) req.destroy()
        })
        req.on('end', () => {
          mkdirSync(dir, { recursive: true })
          writeFileSync(join(dir, file), text)
          end(200, { file })
        })
      })
    },
  }
}
