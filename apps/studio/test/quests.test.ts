// The page of a quest: what it shows, and that every button leaves a quest behind that the engine can read.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { referenceHost } from '@fukuro/story/testing'
import { checkContent, CONDITIONS, ConditionSchema, EFFECTS, EffectSchema, readContent, type Condition, type Effect, type QuestDef } from '@fukuro/story'
import { loadFolder, stamp } from '@fukuro/story/node'
import { parseDefinitions } from '@fukuro/story/yaml'
import { causesOf, deeds, freeName, knownIn, LOST, newQuest, pictureOf, questsIn, slug, tidy, toldNow, waysOf } from '../src/quests.ts'
import { CONDITION_FORMS, EFFECT_FORMS, effectFormOf, firstEffect, firstOf, formOf, named, NEW_FLAG, readPhrase, type ConditionForm, type EffectForm } from '../src/phrases.ts'
import { deedOf, wordsOf } from '../src/screenplay.ts'

const root = new URL('../../..', import.meta.url).pathname
const told = { definitions: loadFolder(`${root}/stories/tavern`, `${root}/stories`) }
const known = knownIn(told)
const text = readFileSync(`${root}/stories/tavern/dry-cellar.yaml`, 'utf8')
const only = (it: string): QuestDef => questsIn(it)[0]!.quest!
const quest = only(text)

test('reads a quest, with the line of every part', () => {
  const [page] = questsIn(text)
  expect(page!.quest!.stages.map((s) => s.objectives.length)).toEqual([2, 1, 1])
  expect(text.split('\n')[page!.lineOf(['stages', 1]) - 1]).toContain('rats~')
  expect(questsIn('id: quest.a\nname: A\n')[0]).toMatchObject({ quest: null, faults: [expect.any(String), expect.any(String), expect.any(String)] })
  expect(questsIn('id: [')).toEqual([])
})
test('says who brings something about, and what nobody does yet', () => {
  const [open, key] = quest.stages[0]!.objectives
  expect(causesOf(open!.done, known).by.length).toBeGreaterThan(0)
  expect(causesOf(open!.done, known).missing).toEqual([])
  expect(causesOf(key!.done, known).by.length).toBeGreaterThan(0)
  expect(causesOf(quest.stages[2]!.objectives[0]!.done, known).by[0]).toMatchObject({ words: expect.stringMatching(/^Hedda: “/), source: 'tavern/innkeeper.yaml' })
  expect(known.doers.get('quest.dry-cellar start')?.length).toBeGreaterThan(0)
  expect(causesOf({ state: 'state.not-there' }, known).missing).toEqual(['There is no “not there” in this story.'])
})
test('names answers by what they say', () => {
  expect(wordsOf(quest.stages[2]!.objectives[0]!.done, known.name)).not.toContain('report broken')
})
test('draws steps from left to right and the ends behind them', () => {
  const picture = pictureOf(quest, () => 'if')
  expect(picture.boxes.map((b) => [b.name, b.x, b.y])).toEqual([['Get in', 0, 0], ['Rats', 1, 0], ['Tell her', 2, 0], ['Open again', 3, 0], ['Open for good', 3, 1], ['Lost on the way', 3, 2]])
  expect(picture.boxes.every((b) => !b.alone)).toBe(true)
  expect(picture.boxes.at(-1)!.id).toBe(LOST)
  const back = structuredClone(quest)
  back.stages[1]!.then = [{ stage: back.stages[0]!.id }]
  expect(pictureOf(back, () => '').boxes.filter((b) => b.alone).map((b) => b.name)).toEqual(['Tell her', 'Open again', 'Open for good'])
})

const host = referenceHost()
/** Reads the text as a story of its own and says what does not fit together inside of the quest. */
const faults = (it: string) => {
  const { content, problems } = readContent({ definitions: [...told.definitions.filter((d) => d.source !== 'tavern/dry-cellar.yaml'), ...parseDefinitions(it)], vocabulary: host.vocabulary })
  return [...problems, ...checkContent(content)].filter((p) => p.severity === 'error' && p.id === 'quest.dry-cellar').map((p) => p.message)
}
test('every step of the page leaves a quest that fits together', () => {
  expect(faults(text)).toEqual([])
  const stages = deeds.addStage(text, quest, 'Drink to it', known)!
  expect(only(stages).stages.map((s) => s.then?.length)).toEqual([undefined, undefined, undefined, 2])
  expect(stages).toContain('id: state.drink-to-it\n')
  const objective = deeds.addObjective(text, quest, 1, 'Zähl die Fässer!', known)!
  expect(only(objective).stages[1]!.objectives[1]).toMatchObject({ id: expect.stringMatching(/^zahl-die-fasser~[a-z0-9]{6}$/), text: 'Zähl die Fässer!', done: { state: 'state.zahl-die-fasser' } })
  const outcome = deeds.addOutcome(text, quest, 'Everybody drinks.')!
  const ways = deeds.setWays(outcome, only(outcome), 0, [{ outcome: 'everybody-drinks', when: { state: 'state.rats-gone' } }, { stage: quest.stages[1]!.id }])!
  expect(waysOf(only(ways), 0)).toMatchObject({ written: true, ways: [{ outcome: 'everybody-drinks' }, { stage: quest.stages[1]!.id }] })
  const locked = deeds.addLockOut(text, quest, 'The tavern has burned down.', known)!
  const removed = [0, 1, 2].map((i) => deeds.removeStage(text, quest, i)!)
  for (const it of [stages, objective, outcome, ways, locked, ...removed]) expect(faults(it)).toEqual([])
  expect(only(removed[2]!).stages.at(-1)!.then).toHaveLength(2)
  // Nothing is left for the terminal to do.
  expect(stamp([{ path: 'a', text: locked }])[0]!.text).toBe(locked)
})
test('what would leave a way into nowhere is not done', () => {
  expect(deeds.removeOutcome(text, quest, 0)).toBeNull()
  const one = deeds.removeStage(deeds.removeStage(text, quest, 2)!, only(deeds.removeStage(text, quest, 2)!), 1)!
  expect(deeds.removeStage(one, only(one), 0)).toBeNull()
  const branching = deeds.setWays(text, quest, 0, [{ stage: quest.stages[2]!.id }])!
  expect(deeds.removeStage(branching, only(branching), 2)).toBeNull()
  expect(only(deeds.removeStage(branching, only(branching), 1)!).stages).toHaveLength(2)
})
test('a new quest is readable at once, only planned, and does not take a name that is taken', () => {
  const made = newQuest('The Dry Cellar', known)
  expect(made.id).toBe('quest.the-dry-cellar')
  expect(only(made.text)).toMatchObject({ name: 'The Dry Cellar', 'not-built-yet': true })
  const { problems, content } = readContent({ definitions: parseDefinitions(made.text), vocabulary: host.vocabulary })
  expect([...problems, ...checkContent(content)].filter((p) => p.severity === 'error')).toEqual([])
  expect(newQuest('Dry cellar!', known).id).toBe('quest.dry-cellar-2')
  expect([slug('Der größte Fisch, den es je gab: ein Märchen über das Meer'), slug('漁村'), freeName('a', ['a~123456', 'a-2'])]).toEqual(['der-grosste-fisch-den-es-je-gab-ein', '', 'a-3'])
})

test('what is not saved yet counts, and a flag goes with the only thing that asked for it', () => {
  const more = deeds.addObjective(text, quest, 1, 'Count the barrels', known)!
  const now = toldNow({ tavern: told }, new Map([['stories/tavern/dry-cellar.yaml', more], ['scenes/a.yaml', 'x']]))['tavern']!
  expect(knownIn(now).states.has('state.count-the-barrels')).toBe(true)
  expect(now.definitions.length).toBe(told.definitions.length + 1)
  const less = deeds.change(more, only(more), { at: ['stages', 1, 'objectives'], remove: 1 })!
  expect(tidy(more, less, now, 'tavern/dry-cellar.yaml')).toBe(text)
  // Somebody else sets this one.
  const loose = deeds.change(text, quest, { at: ['stages', 0, 'objectives'], remove: 0 })!
  expect(tidy(text, loose, told, 'tavern/dry-cellar.yaml')).toBe(loose)
})
test.each(Object.keys(CONDITION_FORMS).filter((it) => it !== 'text') as ConditionForm[])('the form "%s" begins with something valid and finds itself again', (form) => {
  const made = firstOf(form, knownIn(told, [{ data: { id: 'place.cellar', summary: 'Cool.' } }]), { held: 'item.beer' })!
  expect(ConditionSchema.safeParse(made).success).toBe(true)
  expect(formOf(made)).toBe(form)
  expect(wordsOf(made, known.name)).not.toMatch(/undefined/)
})
test.each((Object.keys(EFFECT_FORMS) as EffectForm[]).filter((it) => it !== 'text' && it !== 'change'))('so does the effect "%s"', (form) => {
  const made = firstEffect(form, known)!
  expect(EffectSchema.safeParse(made).success).toBe(true)
  expect(effectFormOf(made)).toBe(form)
  expect(deedOf(made, known.name)).not.toMatch(/undefined/)
})
test('every example of the reference has a form, and the text of it can be read', () => {
  for (const { example } of Object.values(CONDITIONS)) expect(readPhrase('condition', example)).toHaveProperty('value')
  for (const { example } of Object.values(EFFECTS)) expect(readPhrase('effect', example)).toHaveProperty('value')
  expect(formOf(parseDefinitions(CONDITIONS['since']!.example)[0]!.data as Condition)).toBe('text')
  expect(effectFormOf({ do: 'x', with: {} } as Effect)).toBe('text')
  expect(readPhrase('condition', '{ hold: item.a }')).toMatchObject({ fault: expect.stringContaining('Did you mean "held"') })
  expect(readPhrase('condition', '{ a: [')).toHaveProperty('fault')
  expect(named({ all: [{ state: NEW_FLAG }] }, 'state.x')).toEqual({ all: [{ state: 'state.x' }] })
  expect(firstOf('entered', knownIn({ definitions: [] }))).toBeNull()
})
