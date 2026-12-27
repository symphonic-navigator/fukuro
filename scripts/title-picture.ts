// Takes the picture that is on the screen while the game loads: its own title without the words and buttons on it.
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pack, write } from '../apps/player/build.ts'
import { serve } from '../apps/player/serve.ts'
import type { GameFolder } from '../apps/studio/game-folder.ts'
import { browser } from './browser.ts'

export async function titlePicture(game: GameFolder): Promise<string> {
  const to = mkdtempSync(join(tmpdir(), 'fukuro-title-'))
  try {
    write(await pack(game), to)
    const server = await serve(to, 0)
    const chrome = await browser()
    try {
      const page = await chrome.newPage({ viewport: { width: 1920, height: 1080 } })
      const wrong: string[] = []
      page.on('pageerror', (error) => wrong.push(error.message))
      await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/?gl`)
      // The page forbids what waitForFunction does.
      for (let i = 0; await page.evaluate("document.getElementById('opening') !== null"); i++) {
        if (i > 360) throw new Error(`The title did not show. ${wrong.join(' ')}`)
        await page.waitForTimeout(500)
      }
      const frame = page.frames().at(-1)!
      // As good as it can be, whatever this computer can do. And nothing but the table.
      await frame.evaluate(`(async () => {
        studio.set({ quality: 'high', upscale: false })
        document.head.append(Object.assign(document.createElement('style'), { textContent: 'body { visibility: hidden } canvas { visibility: visible }' }))
        await studio.stage.settle(6)
      })()`)
      const file = join(game.dir, 'title.jpg')
      await page.screenshot({ path: file, type: 'jpeg', quality: 78, timeout: 120_000 })
      return file
    } finally {
      await chrome.close()
      server.close()
    }
  } finally {
    rmSync(to, { recursive: true, force: true })
  }
}
