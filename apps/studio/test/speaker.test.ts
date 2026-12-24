import { expect, test, vi } from 'vitest'
import type { Cue } from '@fukuro/render'

vi.mock('@fukuro/assets-heroes', () => ({ takesOf: (voice: string, moment: string) => (moment === 'won' ? [] : [`${voice}-${moment}-1`, `${voice}-${moment}-2`]) }))
const { Speaker } = await import('../src/game/speaker.ts')

function scene(chance = 0) {
  const said: string[] = []
  const clock = { now: 100 }
  const speaker = new Speaker({ voiceOf: (id) => (id === 'brana' ? 'b' : null), play: (file) => said.push(file), now: () => clock.now, random: () => chance })
  return { said, clock, speaker }
}
const strike = (who: string): Cue => ({ type: 'strike', who, target: 'goblin', style: 'swing' })
const step = (who: string): Cue => ({ type: 'move', who, to: { x: 1, y: 1 } })

test('only those with a voice speak, and takes alternate', () => {
  const { said, clock, speaker } = scene()
  speaker.heard(strike('goblin'))
  speaker.heard(strike('brana'))
  clock.now += 10
  speaker.heard(strike('brana'))
  expect(said).toEqual(['b-strike-1', 'b-strike-2'])
})
test('nobody talks without a pause, but going down is always heard', () => {
  const { said, clock, speaker } = scene()
  speaker.heard(strike('brana'))
  clock.now += 1
  speaker.heard({ type: 'hurt', who: 'brana' })
  speaker.heard({ type: 'posture', who: 'brana', posture: 'lying' })
  expect(said).toEqual(['b-strike-1', 'b-down-1'])
})
test('a walk of many squares is one chance to speak, and a push is none', () => {
  const { said, clock, speaker } = scene()
  speaker.heard({ ...step('brana'), push: true } as Cue)
  for (let i = 0; i < 6; i++) { speaker.heard(step('brana')); clock.now += 20 }
  expect(said).toEqual(['b-move-1'])
})
test('not every blow brings a line, and a missing recording is silence', () => {
  const { said, speaker } = scene(0.99)
  speaker.heard(strike('brana'))
  expect(speaker.say('brana', 'won')).toBe(false)
  expect(said).toEqual([])
})
