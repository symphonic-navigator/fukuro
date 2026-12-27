// The recipe for a whole room, followed word for word in a game of its own: the check finds nothing, and one can fight there.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Stage } from '@fukuro/crpg'
import { afterAll, expect, it } from 'vitest'
import { openGame, sceneProblems, type Found } from '../game-check.ts'
import { gameFolder } from '../game-folder.ts'

const dir = mkdtempSync(join(tmpdir(), 'fukuro-room-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const recipe = readFileSync(new URL('../../../docs/cookbook/build-a-room-with-enemies.md', import.meta.url), 'utf8')
const yaml = [...recipe.matchAll(/^ {3}```yaml\n([\s\S]*?)^ {3}```$/gm)].map(([, code]) => code!.replaceAll(/^ {3}/gm, ''))

it('somebody who follows it gets a room that is fine', async () => {
  const [kind, creature, scene] = yaml
  for (const [file, text] of [['game.yaml', 'id: pantry\nname: Pantry\n'], ['content/kinds/lamp-eater.yaml', kind!], ['content/creatures/lamp-eater.yaml', creature!], ['scenes/dark-pantry.yaml', scene!]] as const) {
    mkdirSync(join(dir, file, '..'), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  const folder = gameFolder(dir)
  const found: Found[] = []
  expect(await sceneProblems(folder, () => undefined, (it) => found.push(it))).toEqual([])
  expect(found).toEqual([])
  const game = await openGame(folder)
  const g = new Stage(game.scene('dark-pantry'), game.content, game.catalog.footprint, { seed: 1 })
  for (let i = 0; i < 400 && !g.over; i++) g.next()
  expect(g.over).toBe(true)
})
