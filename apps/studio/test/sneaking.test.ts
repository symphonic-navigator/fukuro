// Sneaking as the player reads it, and the dice on the table.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { groundOf, openStory, prepare, SceneSchema, type Spot, type Throw } from '@fukuro/crpg'
import { Catalog } from '@fukuro/render'
import { rulesContent } from '@fukuro/rules-data'
import { hero, loadDefinitions } from '@fukuro/rules-data/node'
import { withGameSettings } from '@fukuro/story'
import { expect, it } from 'vitest'
import { Session } from '../src/game/session.ts'
import { spotWords, standingWords } from '../src/story/sneaking.ts'
import { Tale } from '../src/story/tale.ts'

const content = rulesContent(loadDefinitions())
const { footprint, land } = new Catalog(BASE_ASSETS)
function open(seed = 5, light = 'dim') {
  const scene = SceneSchema.parse({ name: 'Yard', size: [30, 20], light, creatures: [
    { key: 'mira', hero: hero('rogue', 3, 'Mira'), at: [14, 4] }, { key: 'guard', hero: hero('fighter', 1, 'Guard'), side: 'monsters', at: [18, 6] },
  ] })
  const { ids, state } = prepare(scene, content, { seed })
  const rolled: Throw[][] = []
  let landed = () => {}
  const screen = { setActors() {}, play: async () => {}, roll: (throws: Throw[]) => { rolled.push(throws); return new Promise<void>((done) => { landed = done }) }, skip() {}, pose() {}, setStates() {} }
  const session = new Session(content, screen as never, { scene: { ...scene, creatures: [] }, ids, state } as never)
  const tale: Tale = new Tale({ story: openStory(content, { definitions: withGameSettings([], {} as never) }), scene, ids, ground: groundOf(scene, footprint, land), content, session, screen: screen as never, leader: () => ids['mira']!, changed() { if (tale) void [tale.overlays(), tale.footing, tale.standings] }, random: () => 0.5 })
  session.subscribe(() => void [tale.overlays(), tale.footing, tale.standings])
  const pass = async (seconds: number) => { for (let i = 0; i < seconds * 10; i++) { tale.tick(0.1); for (let j = 0; j < 5; j++) await Promise.resolve() } }
  return { tale, ids, rolled, pass, lands: () => landed() }
}
it('before the roll there is a chance, then the dice fall, and once they lie the place says what they are worth', async () => {
  const t = open()
  await t.tale.start()
  expect([t.tale.footing, t.tale.standings]).toEqual([null, []])
  t.tale.sneak()
  expect(t.tale.footing).toMatchObject({ tone: 'risky', there: false, title: expect.stringMatching(/^\d+% to stay unnoticed here$/), line: 'Dim light helps against Guard. Nobody has rolled yet' })
  await t.pass(0.6)
  expect(t.rolled).toHaveLength(1)
  expect(t.rolled[0]!.map((it) => it.title)).toEqual(['Perception', 'Stealth'])
  // Nothing says what has come of it as long as they fall.
  expect(t.tale.footing).toMatchObject({ tone: 'risky' })
  t.lands()
  await t.pass(0.1)
  expect(t.tale.footing!.tone).toBe(t.rolled[0]![1]!.good ? 'safe' : 'lost')
  await t.pass(5)
  expect(t.rolled).toHaveLength(1)
})
it('where the player points counts, and not where the hero stands', async () => {
  const t = open()
  await t.tale.start()
  t.tale.sneak()
  t.tale.point(t.tale.hitAt({ x: 1.5, y: 18.5, height: 0 }))
  expect(t.tale.footing).toMatchObject({ there: true })
  expect(t.tale.footing!.title).toMatch(/there$/)
})
it('in full view it says that no roll helps', async () => {
  const t = open(5, 'normal')
  await t.tale.start()
  t.tale.sneak()
  expect(t.tale.footing).toMatchObject({ tone: 'lost', title: 'In full view here', line: 'Guard sees this place clearly. No roll helps, only being quick' })
  expect(t.tale.standings).toMatchObject([{ id: t.ids['guard'], tone: 'lost', text: 'Sees you' }])
})
it('words for every kind of place', () => {
  const name = (id: string) => id
  const spot: Spot = { is: 'safe', chance: 100, by: 'Guard', known: true, how: 'light', who: 'Mira', of: 1, stealth: 17, perception: 12 }
  expect(spotWords(spot, false, name)).toEqual({ tone: 'safe', title: 'Unnoticed here', line: "Dim light helps against Guard. Mira's Stealth 17 beats 12" })
  expect(spotWords({ ...spot, is: 'lost', chance: 0, how: 'ears', known: false, stealth: 12 }, true, name)).toEqual({ tone: 'lost', title: 'Noticed there', line: "Somebody out of sight cannot see you there, but may hear you. Mira's Stealth 12 does not beat 12" })
  expect(spotWords({ ...spot, is: 'risky', chance: 65, how: 'cover', perception: null }, false, name).line).toBe("Cover helps against Guard. Mira's Stealth 17, they have yet to roll Perception")
  expect(spotWords({ ...spot, is: 'risky', chance: 65, how: 'cover', stealth: null }, false, name).line).toBe('Cover helps against Guard. Mira has yet to roll Stealth, and has to beat 12')
  expect(spotWords({ ...spot, is: 'risky', chance: 3, of: 4, stealth: null, perception: null }, false, name).line).toBe('Dim light helps against Guard. Nobody has rolled yet. Mira is the easiest to notice of you 4')
  expect(standingWords({ by: 'Guard', who: 'Mira', view: 'none', why: 'back', dice: { stealth: 17, perception: 12, left: 42 } }, name)).toEqual({ tone: 'safe', text: '17 beats 12', note: "Looks away. Mira's Stealth 17 against Perception 12. New dice in 42 s" })
})
it('the ground does not give the dice away while they fall', async () => {
  const t = open()
  await t.tale.start()
  t.tale.sneak()
  await t.pass(0.6)
  const squares = () => t.tale.overlays().squares as Record<'hidden' | 'glimpsed' | 'watched', string[]>
  expect(squares().glimpsed).toContain('14,4')
  t.lands()
  await t.pass(0.1)
  expect(squares()[t.rolled[0]![1]!.good ? 'hidden' : 'watched']).toContain('14,4')
})
