// How it stands with somebody dying. The numbers are those of the rulebook: Constitution against 10, harder by each point below 0, a 20 always works, dead at minus Constitution.
import { expect, it } from 'vitest'
import { change, look, setAid, type GameState, type World } from '@fukuro/rules'
import { hero, loadRules } from '@fukuro/rules-data/node'
import { begin, dyingOf, dyingWords, lastingOn, prepare, SceneSchema } from '../src/index.ts'

const content = loadRules()
const ben = { ...hero('fighter', 1), name: 'Ben', scores: { str: 10, dex: 10, con: 12, int: 10, wis: 10, cha: 10 }, equipment: [] }
const scene = SceneSchema.parse({ name: 'Yard', size: [12, 12], creatures: [{ key: 'ben', hero: ben, at: [2, 2] }, { key: 'ada', hero: { ...ben, name: 'Ada' }, at: [3, 2] }, { key: 'rat', monster: 'creature.dire-rat', at: [8, 8] }] })
const prepared = prepare(scene, content, { seed: 4 })
const id = prepared.ids['ben']!
function lying(below: number, partyCanDie: boolean, more: (w: World) => void = () => {}): GameState {
  const begun = begin(scene, prepared, content, () => ({ blocks: 'none', x: 0, y: 0 }), undefined, { partyCanDie })
  if (!begun.ok) throw new Error(begun.reason)
  return change(begun.state, content, (w) => { setAid(w, 'action.first-aid'); w.damage({ target: id, source: prepared.ids['rat']!, parts: [{ amount: w.hp(id) + below, type: 'fire', label: 'test' }] }); more(w) }).state
}
const con = (state: GameState) => look(state, content, (w) => w.stat(id, 'score.con').total)
const of = (state: GameState) => look(state, content, (w) => dyingOf(w, id))
const words = (state: GameState) => look(state, content, (w) => dyingWords(w, id))

it('tells how far it is to death, and what the next roll can do', () => {
  const state = lying(5, true)
  const mod = Math.floor((con(state) - 10) / 2)
  // 15 or more with the modifier.
  expect(of(state)).toMatchObject({ hp: -5, end: -con(state), share: 5 / con(state), deadly: true, stable: false, least: 15 - mod, chance: (21 - 15 + mod) * 5 })
})
it('leaves a 20, however deep they lie', () => {
  expect(of(lying(11, true, (w) => { w.creature(id).scores.con = 13; w.creature(id).abilityDamage.con = 0; w.touch() }))!.chance).toBeGreaterThanOrEqual(5)
})
it('says what is true in this game', () => {
  const [hard, mild] = [words(lying(3, true)), words(lying(3, false))]
  expect(hard).toMatch(/^−3 hit points, dead at −\d+\. Unconscious, and loses 1 each turn\./)
  expect(hard).toContain('First Aid or any healing stops it at once.')
  expect(mild).toContain('They do not die in this fight')
  expect(mild).not.toContain('dead at')
})
it('has nothing to roll for whoever is stable, and nothing at all for whoever stands', () => {
  const state = lying(3, true, (w) => { w.creature(id).stable = true })
  expect(of(state)).toMatchObject({ stable: true, chance: null, least: null })
  expect(words(state)).toContain('bleeds no more')
  expect(of(change(state, content, (w) => { w.heal(id, 3, id) }).state)).toBeNull()
})
it('stands in the text of the condition, too', () => {
  const state = lying(3, true)
  const found = look(state, content, (w) => lastingOn(w, id).find((it) => it.feature === 'feature.dying'))
  expect(found).toMatchObject({ left: 'bleeding', brief: '−3', text: words(state) })
})
