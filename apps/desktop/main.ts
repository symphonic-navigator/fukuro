// The Studio in a window of its own. It shows the built pages and works in the folder "scenes" of the game that FUKURO_GAME names, or of this repository.
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, net, protocol, safeStorage, shell } from 'electron'
import { DESK_LIMIT, PainterDesk } from '../studio/painter-desk.ts'
import { keysIn } from '../studio/painter-keys.ts'
import { GameFiles } from '../studio/files-folder.ts'
import { gameFolder } from '../studio/game-folder.ts'
import { Projects } from '../studio/projects-folder.ts'
import { Plain, run } from '../studio/projects-git.ts'
import { answer } from '../studio/scenes-folder.ts'

const STUDIO = fileURLToPath(new URL('../studio', import.meta.url))
const PAGES = join(STUDIO, 'dist')
/** The game that is open. The Studio can change over to another one. */
let game = gameFolder()
let files = new GameFiles(game)
const scenesFolder = () => process.env['FUKURO_SCENES'] ?? game.scenes
const projects = new Projects({
  open: () => game.dir,
  house: {
    // The pages hold the stories and the code of the game, so they are built anew.
    async show(dir) {
      const { code, err } = await run('pnpm', ['exec', 'vite', 'build'], STUDIO, 10 * 60_000, { FUKURO_GAME: dir })
      if (code !== 0) throw new Plain(`The Studio could not be built with this game. ${err.trim().split('\n').slice(-4).join(' ')}`)
      process.env['FUKURO_GAME'] = dir
      game = gameFolder(dir)
      files = new GameFiles(game)
      setTimeout(() => BrowserWindow.getAllWindows()[0]?.webContents.reloadIgnoringCache(), 1500)
    },
    renewed: async () => 'Please close the Studio and start it again with "pnpm studio", so that it uses the new engine.',
  },
})
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }

// An address of its own, so that saves and settings have a home and nothing listens on the network.
protocol.registerSchemesAsPrivileged([{ scheme: 'fukuro', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
/** Holds the key of the painter, encrypted by the system where it can do that. */
let desk: PainterDesk | null = null
function painterDesk(): PainterDesk {
  const safe = safeStorage.isEncryptionAvailable()
  const locks = safe ? { lock: (text: string) => safeStorage.encryptString(text).toString('base64'), unlock: (text: string) => safeStorage.decryptString(Buffer.from(text, 'base64')) } : {}
  return (desk ??= new PainterDesk({ keys: keysIn(join(app.getPath('userData'), safe ? 'painters.json' : 'painters-open.json'), locks), fetch: ((url, init) => net.fetch(String(url), init)) as typeof fetch }))
}
async function serve(request: Request): Promise<Response> {
  const path = decodeURIComponent(new URL(request.url).pathname)
  if (path === '/__scenes' || path.startsWith('/__scenes/')) {
    const { status, body } = answer(scenesFolder(), request.method, path.slice('/__scenes/'.length), request.method === 'PUT' ? await request.text() : '', true)
    return json(status, body)
  }
  if (path === '/__files' || path.startsWith('/__files/')) {
    const { pathname, search } = new URL(request.url)
    const { status, body } = files.answer(request.method, pathname.slice('/__files/'.length) + search, request.method === 'PUT' ? await request.text() : '')
    return json(status, body)
  }
  if (path === '/__music' || path.startsWith('/__music/')) {
    const { status, body } = answer(game.music, request.method, path.slice('/__music/'.length), request.method === 'PUT' ? await request.text() : '', true)
    return json(status, body)
  }
  if (path.startsWith('/__projects/')) {
    const { status, body } = await projects.answer(request.method, path.slice('/__projects/'.length), request.method === 'POST' ? await request.text() : '')
    return json(status, body)
  }
  if (path.startsWith('/__painter/')) {
    const text = request.method === 'GET' ? '' : await request.text()
    if (text.length > DESK_LIMIT) return json(413, { problem: 'This is too large for the painter.' })
    const { status, body } = await painterDesk().answer(request.method, path.slice('/__painter/'.length), text)
    return json(status, body)
  }
  const file = normalize(join(PAGES, path === '/' ? 'index.html' : path))
  if (!file.startsWith(PAGES)) return json(403, { problem: 'outside of the Studio' })
  try {
    return new Response(new Uint8Array(await readFile(file)), { headers: { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' } })
  } catch {
    return json(404, { problem: `there is no ${path}` })
  }
}
function open(): void {
  const window = new BrowserWindow({ width: 1500, height: 950, minWidth: 400, minHeight: 500, title: 'Fukuro', backgroundColor: '#171113', autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true } })
  // The program shows the Studio and nothing else; links go to the browser.
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event) => { if (!event.url.startsWith('fukuro://studio/')) event.preventDefault() })
  void window.loadURL('fukuro://studio/')
}
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(() => {
    protocol.handle('fukuro', serve)
    open()
  })
} else app.quit()
