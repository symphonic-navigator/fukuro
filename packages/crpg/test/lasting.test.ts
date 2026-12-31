// What is at work on somebody: what it gives, how long it lasts, and that its end on the road is told.
import { expect, it } from 'vitest'
import { addItem, change, look, type GameState } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { act, begin, BEATS_PER_ROUND, describeAll, groundOf, isSerious, lastingOn, lastingWords, prepare, SceneSchema, sceneWorld, type RunDeps } from '../src/index.ts'

const content = loadRules()
const scene = SceneSchema.parse({ name: 'test', size: [30, 20], creatures: [{ key: 'mira', hero: hero('cleric', 1), at: [4, 5] }] })
const deps: RunDeps = { scene, ground: groundOf(scene, () => ({ blocks: 'none', x: 0.5, y: 0.5 })), content }
const { ids, ...prepared } = prepare(scene, content, { seed: 4 })
const mira = ids['mira']!
const put = (state: GameState, feature: string, rounds?: number) => change(state, content, (w) => { w.applyFeature(mira, feature, { source: mira, ...(rounds === undefined ? {} : { duration: { rounds } }) }) }).state
const on = (state: GameState) => look(state, content, (w) => lastingOn(w, mira))

it('says what a spell gives and how long it lasts', () => {
  const [ward] = on(put(sceneWorld(deps, { ids, ...prepared }).game, 'feature.shield-of-faith', 10))
  // "+2 deflection bonus to AC", for a minute per level.
  expect(ward).toMatchObject({ name: 'Shield of Faith', harms: false, rounds: 10, left: '10 more rounds', gives: ['armor class +2'] })
  expect(lastingWords(ward!)).toBe('Shield of Faith: armor class +2, 10 more rounds. A deflection bonus to AC.')
})
it('says the time in the fewest signs, in the same unit as in words', () => {
  const world = sceneWorld(deps, { ids, ...prepared }).game
  const both = (rounds?: number) => on(put(world, 'feature.bless', rounds)).map((it) => [it.brief, it.left])[0]
  // A round is six seconds: ten to the minute, six hundred to the hour.
  expect(both(1)).toEqual(['1r', 'one more round'])
  expect(both(3)).toEqual(['3r', '3 more rounds'])
  expect(both(50)).toEqual(['5m', '5 more minutes'])
  expect(both(24 * 600)).toEqual(['24h', '24 more hours'])
  expect(both()![0]).toBeNull()
})
it('keeps to its text what counts only against something', () => {
  expect(on(put(sceneWorld(deps, { ids, ...prepared }).game, 'feature.bless', 5))[0]!.gives).toEqual(['attack +1'])
})
it('has the same thing once, as long as the longer one lasts', () => {
  const twice = change(put(sceneWorld(deps, { ids, ...prepared }).game, 'feature.bless', 3), content, (w) => { w.applyFeature(mira, 'feature.bless', { source: 'somebody', duration: { rounds: 30 } }) }).state
  expect(on(twice).map((it) => it.rounds)).toEqual([30])
})
it('tells when it ends on the road', () => {
  const world = sceneWorld(deps, { ids, ...prepared })
  const done = act({ ...world, game: put(world.game, 'feature.shield-of-faith', 2) }, { do: 'pass', beats: 3 * BEATS_PER_ROUND }, deps)
  expect(done.ok).toBe(true)
  const told = done.ok ? done.events.flatMap((e) => (e.type === 'rules' ? [e.event] : [])) : []
  expect(told).toContainEqual(expect.objectContaining({ type: 'removed', target: mira, feature: 'feature.shield-of-faith', reason: 'over' }))
  expect(done.ok && describeAll(told, done.world.game, content).map((l) => l.text)).toEqual([`Shield of Faith ends for ${world.game.creatures[mira]!.name}.`])
})

it('knows what is so bad that nobody may miss it', () => {
  const world = sceneWorld(deps, { ids, ...prepared }).game
  const serious = (feature: string) => on(put(world, feature)).map((it) => it.serious)
  // What the condition does decides: no control, no sight, no chance to act, on the ground.
  for (const bad of ['dying', 'prone', 'paralyzed', 'stunned', 'asleep', 'blinded', 'frightened', 'dominated']) expect([bad, serious(`feature.${bad}`)]).toEqual([bad, [true]])
  // These say it themselves.
  for (const bad of ['injured', 'bleeding', 'burning', 'confused']) expect([bad, serious(`feature.${bad}`)]).toEqual([bad, [true]])
  for (const mild of ['shaken', 'entangled', 'bless']) expect([mild, serious(`feature.${mild}`)]).toEqual([mild, [false]])
})
it('lets the condition itself have the last word', () => {
  const prone = content.feature('feature.prone')
  expect([isSerious(prone), isSerious({ ...prone, serious: false })]).toEqual([true, false])
})

const band = SceneSchema.parse({ name: 'band', size: [30, 20], creatures: [{ key: 'lea', hero: hero('bard', 1, 'Lea'), at: [4, 5] }, { key: 'tom', hero: hero('fighter', 1, 'Tom'), at: [6, 5] }, { key: 'rat', monster: 'creature.dire-rat', at: [9, 5] }] })
const played = prepare(band, content, { seed: 4 })
const [lea, tom, rat] = ['lea', 'tom', 'rat'].map((key) => played.ids[key]!) as [string, string, string]
const fight = begin(band, played, content, () => ({ blocks: 'none', x: 0, y: 0 }))
if (!fight.ok) throw new Error(fight.reason)
const withOn = (who: string, feature: string, duration?: { rounds: number }) => change(fight.state, content, (w) => { w.applyFeature(who, feature, { source: who, ...(duration && { duration }) }) }).state
const signs = (state: GameState, who: string) => look(state, content, (w) => lastingOn(w, who))
it('shows on everybody what one of them lends to all', () => {
  // Inspire Courage: +1 on attack and damage for every ally who hears it, the bard too.
  const singing = withOn(lea, 'feature.song-of-courage')
  const attack = (state: GameState) => look(state, content, (w) => w.stat(tom, 'attack').total)
  expect(attack(singing)).toBe(attack(fight.state) + 1)
  expect(signs(singing, tom)).toMatchObject([{ name: 'Inspired', harms: false, gives: ['attack +1', 'damage +1'], left: 'as long as Lea keeps it up', brief: null, rounds: null }])
  expect(signs(singing, rat)).toEqual([])
})
it('has one sign on whoever lends it, with what it gives them', () => {
  expect(signs(withOn(lea, 'feature.song-of-courage'), lea)).toMatchObject([{ name: 'Song of Courage', gives: ['attack +1', 'damage +1'] }])
})
it('counts the rounds of a spell that reaches others', () => {
  expect(signs(withOn(lea, 'feature.magic-circle-against-evil', { rounds: 30 }), tom)).toMatchObject([{ name: 'Protection from Evil', rounds: 30, brief: '3m' }])
})
it('shows what the ground gives to whoever stands on it', () => {
  const misty = change(fight.state, content, (w) => { const { x, y } = w.state.encounter!.positions[tom]!; w.ground.pour('ground.mist', [`${x},${y}`], { source: lea }) }).state
  expect(signs(misty, tom)).toMatchObject([{ name: 'In the Mist', harms: true, left: 'as long as they stand there' }])
})
it('shows that a friend with a shield is near, and only then', () => {
  const learned = change(fight.state, content, (w) => { for (const who of [lea, tom]) { w.applyFeature(who, 'feature.shield-wall', { source: 'build' }); addItem(w, { item: 'item.heavy-shield' }, { at: 'worn', creature: who, slot: 'off-hand' }) } }).state
  const apart = (feet: number) => change(learned, content, (w) => { const { positions } = w.state.encounter!; positions[tom] = { ...positions[lea]!, x: positions[lea]!.x + feet / 5 }; w.touch() }).state
  // Two beside each other, shields on their arms.
  expect(signs(apart(5), tom)).toMatchObject([{ name: 'Shield Wall', left: 'as long as Lea is near' }])
  expect(signs(apart(20), tom)).toEqual([])
})
