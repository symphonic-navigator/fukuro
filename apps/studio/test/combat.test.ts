// What the player sees of it that a fight begins, goes on and ends.
import type { CombatScript, GameView } from '@fukuro/game'
import { SettingsSchema } from '@fukuro/story'
import { expect, test } from 'vitest'
import { Combat, wordsAt, type Moment } from '../src/game/combat.ts'

const words = SettingsSchema.parse({ id: 'settings' }).combat
const at = (view: Partial<GameView>, more: Partial<Moment> = {}): Moment => ({ view: { scene: 'Hall', mode: 'calm', round: null, turn: null, hour: 12, day: 1, people: [], state: () => undefined, ...view }, words, surprise: null, edge: null, ...more })
const fight = (round: number) => ({ mode: 'fight' as const, round })
const broke: string[] = []
const calls = { run: (name: string, work: () => void) => { try { work() } catch { broke.push(name) } } }
const open = (...scripts: CombatScript[]) => ({ game: {}, combat: new Combat(scripts, calls as never) })

test('it says so once, and the edge stays as long as the fight does', () => {
  const { game, combat } = open()
  expect([combat.follow(game, at({})), combat.edge]).toEqual([null, null])
  expect(combat.follow(game, at(fight(1)))).toMatchObject({ kind: 'begin', title: 'Combat', sub: '' })
  expect(combat.edge).toEqual({ color: words.edge, strength: words.strength })
  expect(combat.follow(game, at(fight(2)))).toBeNull()
  expect([combat.follow(game, at({})), combat.edge]).toEqual([null, null])
  expect(combat.follow(game, at(fight(1), { surprise: 'ours' }))).toMatchObject({ title: 'Combat', sub: 'Surprise round' })
})
test('a surprise is the largest word, with the reason below it, and the edge is golden until the enemies understand', () => {
  const why = { how: 'strike', by: 'mira', whom: 'wolf', title: 'Mira strikes first', sub: 'At Wolf, 30 feet away', line: '' } as const
  const { game, combat } = open()
  expect(combat.follow(game, at(fight(1), { surprise: 'theirs', why }))).toMatchObject({ title: 'Surprise!', sub: 'Mira strikes first. At Wolf, 30 feet away' })
  const { color } = combat.edge!
  expect(color).not.toBe(words.edge)
  combat.follow(game, at(fight(2)))
  expect(combat.edge!.color).toBe(words.edge)
  // Words and colors of a game's own stay, and a game can leave this one out.
  const own = at(fight(1), { surprise: 'theirs', why })
  expect(combat.look('begin', { ...own, words: { ...words, begin: 'To arms' } })).toMatchObject({ title: 'To arms', sub: 'Surprise. Mira strikes first. At Wolf, 30 feet away' })
  expect(combat.look('begin', { ...own, words: { ...words, surprise: '' } })).toMatchObject({ title: 'Mira strikes first' })
  expect(combat.look('fight', { ...own, words: { ...words, edge: '#1e5f8c' } }).edge).toBe('#1e5f8c')
})
test('a fight that is loaded in the middle has begun already', () => {
  const { combat } = open()
  expect(combat.follow({}, at(fight(3)))).toBeNull()
  expect(combat.edge).not.toBeNull()
})
test('settings can say it otherwise, or not at all', () => {
  const { game, combat } = open()
  expect(combat.follow(game, at(fight(1), { words: { ...words, begin: '', edge: 'none' } }))).toBeNull()
  expect(combat.edge).toBeNull()
  expect(combat.look('won', at({}), 3)).toMatchObject({ title: 'Victory', sub: 'After 3 rounds' })
  expect(combat.look('parted', at({}), 1).sub).toBe('After 1 round')
})
test('scripts have a say, one after the other, and a broken one changes nothing', () => {
  const { game, combat } = open(
    { name: 'a', doc: '', look: ({ phase, usual }) => (phase === 'begin' ? { title: `${usual.title}!` } : null) },
    { name: 'b', doc: '', look: ({ phase, usual, game: { round } }) => (phase === 'begin' ? { title: `${usual.title}!` } : round === 2 ? { edge: '#00ff00', strength: 1 } : null) },
    { name: 'c', doc: '', look: () => { throw new Error('no') } },
  )
  expect(combat.follow(game, at(fight(1)))!.title).toBe('Combat!!')
  combat.follow(game, at(fight(2)))
  expect(combat.edge).toEqual({ color: '#00ff00', strength: 1 })
  expect(broke).toContain('the script "c"')
})
test('a show comes above all of them, also when nobody fights', () => {
  const { game, combat } = open()
  combat.follow(game, at({}, { edge: { color: '#0000ff', strength: 0.4 } }))
  expect(combat.edge).toEqual({ color: '#0000ff', strength: 0.4 })
  combat.follow(game, at(fight(1), { edge: { color: 'none', strength: 1 } }))
  expect(combat.edge).toBeNull()
})
test('another game does not begin with the words of the last one', () => {
  const { game, combat } = open()
  const { id } = combat.follow(game, at(fight(1)))!
  combat.clear(id + 1)
  expect(combat.banner).not.toBeNull()
  combat.follow({}, at({}))
  expect(combat.banner).toBeNull()
})
test('words and dice never lie over each other: the words ask for room, and go when a new die falls', () => {
  let asked = 0
  const combat = new Combat([], calls as never, () => { asked++ })
  combat.pop('won', 'Victory')
  expect([asked, combat.banner?.title]).toEqual([1, 'Victory'])
  combat.giveWay()
  expect(combat.banner).toBeNull()
})
test('a script gets what the settings give it, and the scene changes only what it names', () => {
  const glow: CombatScript = {
    name: 'glow', doc: '', params: { color: { kind: 'color', doc: '', default: '#111111' }, below: { kind: 'share', doc: '', default: 0.5 } },
    look: ({ params }) => ({ edge: String(params['color']), strength: Number(params['below']) }),
  }
  const edge = (given: Moment['words']) => open(glow).combat.look('fight', at({}, { words: given }), 1)
  expect(edge(words)).toMatchObject({ edge: '#111111', strength: 0.5 })
  const settings = { ...words, scripts: { glow: { color: '#222222', below: 0.2 } } }
  expect(edge(wordsAt(settings, { scripts: { glow: { below: 0.8 } } }))).toMatchObject({ edge: '#222222', strength: 0.8 })
  expect(wordsAt(settings, { begin: 'Now' })).toMatchObject({ begin: 'Now', won: words.won, scripts: settings.scripts })
})
test('it says why there is a fight, and own words stand above it', () => {
  const why = { how: 'noticed' as const, by: 'a', whom: 'b', title: 'Wolf has seen Mira', sub: '30 feet away', line: 'Nobody is surprised.' }
  const first = open()
  expect(first.combat.follow(first.game, at(fight(1), { why, stays: true }))).toMatchObject({ title: 'Wolf has seen Mira', sub: '30 feet away', line: 'Nobody is surprised.', stays: true })
  first.combat.over()
  expect(first.combat.banner).toBeNull()
  const own = open()
  expect(own.combat.follow(own.game, at(fight(1), { why, words: { ...words, begin: 'To arms' } }))).toMatchObject({ title: 'To arms', sub: 'Wolf has seen Mira. 30 feet away' })
  const without = open()
  expect(without.combat.follow(without.game, at(fight(1), { why, words: { ...words, reason: false } }))).toMatchObject({ title: 'Combat', sub: '' })
})
