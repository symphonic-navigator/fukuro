// The controls of scripts in any file of a game: what is found in the text, and that a slider changes one value and nothing else.
import { defineScript } from '@fukuro/game/scripts'
import type { AnyHandler } from '@fukuro/rules'
import { HANDLERS } from '@fukuro/rules-data'
import { expect, test } from 'vitest'
import { z } from 'zod'
import { giveTo, knowing, paramsOfSchema, usesIn, type AllScripts } from '../src/controls.ts'

const wail = defineScript({
  name: 'wail', at: 'turn.started', doc: 'Something wails.',
  params: { share: { kind: 'share', doc: 'How loud', default: 0.5 }, every: { kind: 'span', doc: 'Seconds', from: 1, to: 60, unit: 's' }, how: { kind: 'choice', doc: 'How', options: ['low', 'high'], default: 'low' } },
  run(ctx) { ctx.note(ctx.params.how) },
})
const storm = { name: 'storm', doc: 'A storm.', params: { power: { kind: 'share', doc: 'How strong', default: 1 } } } as const
const nothing: AllScripts = { shows: [], music: [], fights: [], lines: [], combat: [], hooks: [], handlers: [], own: [] }
const knows = knowing({
  ...nothing, shows: [storm, { name: 'plain', doc: 'Wants nothing.' }], music: [{ name: 'twice', doc: 'For music.', params: { day: { kind: 'music', doc: 'By day' } } }], fights: [{ name: 'twice', doc: 'For fights.', params: { points: { kind: 'number', doc: '' } } }],
  combat: [{ name: 'glow', doc: 'Glows.', params: { below: { kind: 'share', doc: '', default: 0.5 } } }], own: [wail], handlers: [(wail.made.it as AnyHandler), ...HANDLERS],
})

const scene = `name: Moor # the wet one
music: { calm: { script: twice, params: { day: birds } } }
shows:
  - { show: plain }
  - show: storm # comes from the west
    during: calm
fights:
  - key: siege
    orders:
      - { who: champion, script: twice, with: { points: 2 } }
combat: { scripts: { glow: { below: 0.3 } } }
`
test('every script of a file is found where it is named, and "script" means what the place says', () => {
  const uses = usesIn(scene, knows)
  expect(uses.map((it) => [it.known.doc, it.about, it.line, it.given])).toEqual([
    ['For music.', 'calm', 2, { day: 'birds' }], ['A storm.', 'shows', 5, {}], ['For fights.', 'orders, champion', 10, { points: 2 }], ['Glows.', 'every fight', 11, { below: 0.3 }],
  ])
})
test('a control changes its value and leaves the rest of the file as it was', () => {
  const of = (text: string, name: string) => usesIn(text, knows).find((it) => it.known.name === name)!
  const loud = giveTo(scene, of(scene, 'storm'), 'power', 0.4)!
  expect(loud).toBe(scene.replace('    during: calm\n', '    during: calm\n    with: { power: 0.4 }\n'))
  expect(giveTo(loud, of(loud, 'storm'), 'power', 0.7)).toBe(loud.replace('0.4', '0.7'))
  expect(giveTo(loud, of(loud, 'storm'), 'power', undefined)).toBe(scene)
  expect(giveTo(scene, of(scene, 'glow'), 'below', 0.1)).toBe(scene.replace('0.3', '0.1'))
})
test('content of the rules has the controls that its script asks for, in every document of the file', () => {
  const text = `id: feature.a\nname: A\n---\nid: feature.b\non:\n  turn.started:\n    - { handler: wail, params: { every: [2, 8] } }\n`
  const [use] = usesIn(text, knows)
  expect([use!.about, use!.document, use!.known.params['every']]).toMatchObject(['feature.b, turn.started', 1, { kind: 'span', to: 60 }])
  expect(giveTo(text, use!, 'every', [2, 9])).toBe(text.replace('[2, 8]', '[2, 9]'))
  expect(giveTo(text, use!, 'how', 'high')).toBe(text.replace('[2, 8]', '[2, 8], how: high'))
})
test('a schema of zod gives controls as far as it can, and says what is left', () => {
  const { params, rest } = paramsOfSchema(z.strictObject({ dc: z.number().int().min(5).max(30).describe('How hard'), who: z.enum(['me', 'you']).default('me'), once: z.boolean().optional(), from: z.record(z.string(), z.string()) }))
  expect(params).toEqual({ dc: { kind: 'number', from: 5, to: 30, step: 1, doc: 'How hard' }, who: { kind: 'choice', options: ['me', 'you'], default: 'me', doc: '' }, once: { kind: 'yes-no', doc: '' } })
  expect(rest).toEqual(['from'])
})
test('no file of the engine breaks the search', () => {
  for (const text of ['', 'just words', 'show: [', '- show: storm', 'handler: wail\nparams: 3']) expect(() => usesIn(text, knows)).not.toThrow()
})
