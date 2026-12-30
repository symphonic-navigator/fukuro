// The check of the story finds what can only be right if one certain person has rolled.
import { expect, it } from 'vitest'
import { checkContent, readContent } from '../src/index.ts'
import { parseDefinitions } from '../src/node.ts'
import { host } from './helper.ts'

const STORY = `
{ id: character.ann, summary: Ann., name: Ann }
---
{ id: character.bo, summary: Bo comes along., name: Bo, dialogue: dialogue.bo }
---
{ id: bark.wow, summary: Wow., pick: all, lines: [{ id: wow~aaaaa1, voice: main, text: WOWEXTRA }] }
---
{ id: reaction.join, summary: Bo joins., when: { happened: entered }, effects: [{ do: join, with: { character: character.bo } }] }
---
id: dialogue.stone
summary: A stone.
voice: character.ann
start: [{ to: a }]
nodes:
  - { id: a~bbbbb1, text: Well?, options: [{ id: lift~bbbbb2, text: Lift it., aloud: false, summary: Somebody lifts it., check: { skill: SKILL, dc: 10, success: up, failure: down } }, { id: bye~bbbbb3, text: Bye., leave: true }] }
  - { id: up~bbbbb4, lines: [LINE], effects: [EFFECT], to: end }
  - { id: down~bbbbb5, voice: narrator, text: It stays where it is., to: end }
`
const found = (line: string, { skill = 'spot', rolls = 'by-skill', effect = '', extra = '' } = {}) => {
  const vocabulary = { ...host.vocabulary, kinds: { talking: ['charm'] } }
  const yaml = `${STORY.replace('SKILL', skill).replace('LINE', `{ id: x~ccccc1, ${line} }`).replace('EFFECT', effect).replace('WOWEXTRA', `Wow.${extra}`)}\n---\n{ id: settings, who-rolls: ${rolls} }`
  const { content, problems } = readContent({ definitions: parseDefinitions(yaml, 'test.yaml'), vocabulary })
  expect(problems).toEqual([])
  return checkContent(content).filter((p) => p.code === 'anybody-rolled')
}

it('a companion says or is named in what comes of a roll that anybody may make', () => {
  expect(found('voice: character.bo, text: Easy.')).toMatchObject([{ severity: 'warning', id: 'dialogue.stone', path: 'nodes.1.lines.0', message: expect.stringContaining('said by Bo') }])
  expect(found('voice: narrator, text: "Bo lifts it."')).toMatchObject([{ message: expect.stringContaining('names Bo') }])
  expect(found('voice: narrator, text: "<name> lifts it."')).toMatchObject([{ message: expect.stringContaining('names the main character') }])
})
it('the narrator and the other person may tell it', () => {
  expect(found('voice: narrator, text: "Up it goes, over the Border."')).toEqual([])
  expect(found('text: "Well done, all of you."')).toEqual([])
  expect(found('text: "Well done, Bo."')).toHaveLength(1)
})
it('nothing is said where it is clear who rolls', () => {
  const line = 'voice: character.bo, text: Easy.'
  expect(found(line, { skill: 'charm' })).toEqual([])
  expect(found(line, { rolls: 'main' })).toEqual([])
  expect(found(line, { rolls: 'speaker' })).toEqual([])
  expect(found(line, { skill: 'charm', rolls: 'best' })).toHaveLength(1)
  expect(found(line, { skill: '[charm, spot]' })).toHaveLength(1)
})
it('a line can be let off, and one that asks who has rolled is right anyway', () => {
  expect(found('voice: character.bo, text: Easy., whoever-rolled: true')).toEqual([])
  expect(found('voice: character.bo, text: Easy., when: { happened: check, with: { roller: character.bo } }')).toEqual([])
})
it('what somebody calls out then counts too', () => {
  const quiet = 'voice: narrator, text: Up it goes.'
  expect(found(quiet, { effect: '{ say: bark.wow }' })).toMatchObject([{ id: 'bark.wow', path: 'lines.0', message: expect.stringContaining('said by the main character') }])
  expect(found(quiet, { effect: '{ say: bark.wow }', extra: ', whoever-rolled: true' })).toEqual([])
})
it('somebody who may roll aloud for the main character needs a line that says so', () => {
  const warned = (settings: string, aloud: string, more = '') => {
    const yaml = `${STORY.replace('SKILL', 'spot').replace('LINE', '').replace('EFFECT', '').replace('WOWEXTRA', 'Wow.').replace('aloud: false', `aloud: ${aloud}`).replace('name: Bo,', `name: Bo, ${more}`)}\n---\n{ id: settings, ${settings} }`
    const { content } = readContent({ definitions: parseDefinitions(yaml, 'test.yaml'), vocabulary: { ...host.vocabulary, kinds: { talking: ['charm'] } } })
    return checkContent(content).filter((p) => ['nobody-steps-in', 'unknown-skill'].includes(p.code)).map((p) => [p.id, p.code])
  }
  expect(warned('who-talks: main', 'true')).toEqual([['dialogue.stone', 'nobody-steps-in']])
  expect(warned('who-talks: main', 'false')).toEqual([])
  expect(warned('who-talks: leader', 'true')).toEqual([])
  expect(warned('who-talks: main', 'true', 'steps-in: [{ id: in~ddddd1, text: Bo steps in. }],')).toEqual([])
  expect(warned('who-talks: main', 'true', 'steps-in: [{ id: in~ddddd1, for: [talking], text: Bo steps in. }],')).toEqual([['dialogue.stone', 'nobody-steps-in']])
  expect(warned('who-talks: main', 'true', 'steps-in: [{ id: in~ddddd1, for: [spott], text: Bo steps in. }],')).toContainEqual(['character.bo', 'unknown-skill'])
  const all = ', steps-in: [{ id: all~eeeee1, text: Your companion steps in. }]'
  expect(warned(`who-talks: main${all}`, 'true')).toEqual([])
  expect(warned('who-talks: main, steps-in: [{ id: all~eeeee1, for: [talking], text: Your companion steps in. }]', 'true')).toEqual([['dialogue.stone', 'nobody-steps-in']])
  expect(warned('steps-in: [{ id: all~eeeee1, for: [spott], text: Your companion steps in. }]', 'false')).toEqual([['settings', 'unknown-skill']])
})
