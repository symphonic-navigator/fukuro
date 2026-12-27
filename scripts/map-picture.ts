// Takes the picture that lies under the player's map: each scene straight from above, by day, without people.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pack, write } from '../apps/player/build.ts'
import { serve } from '../apps/player/serve.ts'
import type { GameFolder } from '../apps/studio/game-folder.ts'
import { browser } from './browser.ts'

/** Pixels for each square, and on the longest side. */
const [SCALE, MOST] = [20, 2048]
export async function mapPictures(game: GameFolder, scenes: readonly string[], tell: (file: string) => void): Promise<void> {
  const to = mkdtempSync(join(tmpdir(), 'fukuro-map-'))
  try {
    write(await pack(game), to)
    const server = await serve(to, 0)
    const chrome = await browser()
    try {
      const page = await chrome.newPage({ viewport: { width: 640, height: 400 } })
      const wrong: string[] = []
      page.on('pageerror', (error) => wrong.push(error.message))
      await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/?gl`)
      for (let i = 0; await page.evaluate("document.getElementById('opening') !== null"); i++) {
        if (i > 360) throw new Error(`The game did not start. ${wrong.join(' ')}`)
        await page.waitForTimeout(500)
      }
      const frame = page.frames().at(-1)!
      for (const scene of scenes) {
        const data = await frame.evaluate<string>(`studio.mapPicture(${JSON.stringify(scene)}, ${SCALE}, ${MOST})`)
        mkdirSync(join(game.dir, 'maps'), { recursive: true })
        const file = join(game.dir, 'maps', `${scene}.webp`)
        writeFileSync(file, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'))
        tell(file)
      }
    } finally {
      await chrome.close()
      server.close()
    }
  } finally {
    rmSync(to, { recursive: true, force: true })
  }
}
