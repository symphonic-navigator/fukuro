// Requests of the Studio to the development server: only from this computer, and only from the Studio itself.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Answer } from './scenes-folder.ts'

export interface DevServer { middlewares: { use(path: string, handler: (req: IncomingMessage, res: ServerResponse) => void): void } }
/** A page elsewhere can let its own name point to this computer. Its requests still carry that name. */
const ourName = (host: string | undefined) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host ?? '')
/** Pages of other programs on this computer, such as another development server, are strangers too. */
const ourPage = ({ origin, host, 'sec-fetch-site': site }: IncomingMessage['headers']) => (origin === undefined || origin === `http://${host}` || origin === `https://${host}`) && (site === undefined || site === 'same-origin')
const local = (address: string | undefined) => address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'

export function serveLocally(server: DevServer, path: string, limit: number, reply: (method: string, name: string, text: string) => Answer | Promise<Answer>): void {
  server.middlewares.use(path, (req, res) => {
    const end = ({ status, body }: Answer) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    // Other pages cannot send this header without being asked.
    if (!local(req.socket.remoteAddress) || !ourName(req.headers.host) || !ourPage(req.headers) || req.headers['x-fukuro'] !== 'studio') return end({ status: 403, body: { problem: 'only from the Studio on this computer' } })
    let text = ''
    req.setEncoding('utf8')
    req.on('data', (chunk: string) => {
      text += chunk
      if (text.length > limit) req.destroy()
    })
    req.on('end', () => {
      Promise.resolve().then(() => reply(req.method ?? '', (req.url ?? '').slice(1), text)).then(end, (error: unknown) => {
        console.error(error)
        end({ status: 500, body: { problem: 'Something went wrong in the Studio.' } })
      })
    })
  })
}
