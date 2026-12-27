// The broken fort: a scene with everything a directed fight can have, and the examples of the cookbook.
import { Stage } from '@fukuro/crpg'
import { look } from '@fukuro/rules'
import { beforeAll, expect, it } from 'vitest'
import { openGame, sceneProblems, type Found } from '../game-check.ts'
import { gameFolder } from '../game-folder.ts'

let game: Awaited<ReturnType<typeof openGame>>
beforeAll(async () => { game = await openGame(gameFolder()) }, 60_000)
const stage = (seed: number) => new Stage(game.scene('broken-fort'), game.content, game.catalog.footprint, { seed, scripts: game.code.fights, landOf: game.catalog.land })
const side = (g: Stage, id: string) => g.state.creatures[id]!.side

it('nobody waits for them, and in round 3 they come over the wall, on their own feet and minds', () => {
  const g = stage(1)
  const climbers = ['climber-1', 'climber-2'].map((key) => g.ids[key]!)
  expect(climbers.map((id) => g.state.creatures[id]!.controller)).toEqual(['ai', 'ai'])
  while (!g.over && g.state.encounter!.round < 3) g.next(side(g, g.actor!) === 'heroes' ? { type: 'end-turn', actor: g.actor! } : undefined)
  // The first hero of round 3 sees them come.
  if (!g.over) g.next(side(g, g.actor!) === 'heroes' ? { type: 'end-turn', actor: g.actor! } : undefined)
  for (const id of climbers) expect(g.state.encounter!.positions[id]).toMatchObject({ layer: 1 })
  expect(g.steps.flatMap((s) => s.said).map((s) => s.text).join()).toContain('over the wall')
})
it('the champion looks for the strongest, whoever is closer', () => {
  const g = stage(1)
  const me = g.ids['champion']!
  const script = game.code.fights.find((s) => s.name === 'duel')!
  const said = look(g.state, game.content, (w) => script.orders({ w, me, round: 1, with: { points: 2 }, creature: (key) => g.ids[key] ?? null, keyOf: () => null, place: () => [], happened: () => false }))
  // All heroes are of level 5. Brana has the most hit points.
  expect(said).toEqual({ points: { [g.ids['brana']!]: 2 } })
})
it('an inspection speaks to people and to programs', async () => {
  const [hints, found]: [string[], Found[]] = [[], []]
  const problems = await sceneProblems(gameFolder(), (text) => hints.push(text), (it) => found.push(it))
  expect(problems).toEqual([])
  expect(found.filter((it) => it.scene === 'broken-fort')).toEqual([])
  expect(found.length).toBe(hints.length)
  expect(found[0]).toMatchObject({ severity: 'hint', code: expect.any(String), where: expect.any(String), scene: expect.any(String), line: expect.stringMatching(/^scenes\//) })
}, 60_000)
