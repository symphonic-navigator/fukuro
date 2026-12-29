// Who is not their own master, at the table: whose hand they are in, how they look, and what the film says about it.
import { begin, prepare, SceneSchema } from '@fukuro/crpg'
import { change, currentActor, look } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { expect, test } from 'vitest'
import { Commander } from '../src/game/commander.ts'
import { cuesFor } from '../src/game/cues.ts'
import { colorOf, SIDE_COLORS } from '../src/game/looks.ts'
import { Session } from '../src/game/session.ts'

const content = loadRules()
const quiet = { setActors() {}, async play() {}, skip() {} }
const settled = () => new Promise((resolve) => setTimeout(resolve, 60))
async function table(who: string, feature: string, source: string) {
  const scene = SceneSchema.parse({ name: 'T', size: [16, 12], creatures: [{ key: 'a', hero: hero('fighter', 3), at: [3, 3] }, { key: 'b', hero: hero('cleric', 3), at: [5, 3] }, { key: 'c', monster: 'creature.orc', at: [10, 3] }, { key: 'd', monster: 'creature.orc', name: 'Other', at: [12, 3] }] })
  const prepared = prepare(scene, content, { seed: 2 })
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }))
  if (!begun.ok) throw new Error(begun.reason)
  const { state } = change(begun.state, content, (w) => {
    w.state.encounter!.acted = Object.keys(w.state.creatures)
    w.state.encounter!.order = ['a', 'b', 'c', 'd'].map((key, i) => ({ creature: prepared.ids[key]!, initiative: 20 - i }))
    // The turn before theirs, so that theirs begins in front of us.
    w.state.encounter!.current = (['a', 'b', 'c', 'd'].indexOf(who) + 3) % 4
    const now = w.state.encounter!.order[w.state.encounter!.current]!.creature
    w.state.encounter!.turns[now] ??= structuredClone(Object.values(w.state.encounter!.turns)[0]!)
    for (const key of ['a', 'b', 'c', 'd']) w.creature(prepared.ids[key]!).controller = 'player'
    w.applyFeature(prepared.ids[who]!, `feature.${feature}`, { source: prepared.ids[source]!, duration: { rounds: 5 }, state: { dc: 40 } })
    w.creature(prepared.ids['c']!).controller = w.creature(prepared.ids['d']!).controller = 'ai'
  })
  const session = new Session(content, quiet, { scene, ids: prepared.ids, state })
  return { session, commander: new Commander(session), id: prepared.ids, state }
}

test('a frightened hero runs without the player, and then it is the turn of the next one', async () => {
  const { session, commander, id } = await table('a', 'frightened', 'c')
  await session.start()
  while (currentActor(session.snapshot.state.encounter!) !== id['b']) await settled()
  expect(session.snapshot.state.encounter!.positions[id['a']!]!.x).toBeLessThan(3)
  expect(commander.actor).toBe(id['b'])
  expect(session.snapshot.log.map((l) => l.text)).toContain('Brana runs away in fear (Frightened, Orc).')
})
test('an enemy who serves a hero is played by the player, and their own computer goes on', async () => {
  const { session, commander, id } = await table('c', 'dominated', 'b')
  await session.start()
  await session.order({ type: 'end-turn', actor: currentActor(session.snapshot.state.encounter!)! })
  await settled()
  expect(currentActor(session.snapshot.state.encounter!)).toBe(id['c'])
  expect(commander.actor).toBe(id['c'])
})
test('the colour says on whose side somebody is now, and the film says what they do', async () => {
  const colour = async (who: string, feature: string, source: string) => { const { state, id } = await table(who, feature, source); return look(state, content, (w) => colorOf(w, w.creature(id[who]!))) }
  expect(await colour('a', 'dominated', 'c')).toBe(SIDE_COLORS.monsters)
  expect(await colour('a', 'berserk', 'a')).toBe(SIDE_COLORS.berserk)
  expect(await colour('c', 'charmed', 'b')).toBe(SIDE_COLORS.friends)
  expect(await colour('a', 'frightened', 'c')).toBe(SIDE_COLORS.heroes)
  const { state, id } = await table('a', 'dominated', 'c')
  expect(cuesFor([{ seq: 1, type: 'not-free', who: id['a']!, kind: 'serves', feature: 'feature.dominated', by: id['c']! }], state, content)).toEqual([[{ type: 'text', who: id['a'], text: 'obeys Orc', tone: 'harm' }]])
})
test('a blow that is lost says over the head of the target what swallowed it', async () => {
  const { state, id } = await table('a', 'frightened', 'c')
  const over = (why: string) => cuesFor([{ seq: 1, type: 'attack', attacker: id['a']!, target: id['c']!, weapon: 'natural:0', label: 'Bite', ranged: false, touch: false, opportunity: false, natural: 15, bonus: 5, total: 20, ac: 14, outcome: 'concealed', veil: { chance: 20, why, rolled: 13 }, confirm: null, parts: [], acParts: [], faces: '' }], state, content).flat().filter((cue) => cue.type === 'text').map((cue) => cue.text)
  expect(over('dim')).toEqual(['lost in dim light, 20%'])
  expect(over('feature.in-steam')).toEqual(['missed: in steam, 20%'])
})
