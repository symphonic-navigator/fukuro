import { readFileSync } from 'node:fs'
import { VoicesSchema } from '@fukuro/crpg'
import { describe, expect, it } from 'vitest'
import { lookOfSpeaker } from '../src/speakers.ts'
import { rulesContent } from '@fukuro/rules-data'
import { loadDefinitions } from '@fukuro/rules-data/node'
import { loadFolder } from '@fukuro/story/node'
import { itemsOfStories } from '../src/story/library.ts'

const { hero } = VoicesSchema.parse({ hero: { 'hero-woman': { for: 'she' }, 'hero-man': { for: 'he' } } })
const tavern = readFileSync(new URL('../../../scenes/dry-cellar-tavern.yaml', import.meta.url), 'utf8')
const definitions = loadDefinitions()
const content = rulesContent(definitions, itemsOfStories({ tavern: { definitions: loadFolder(new URL('../../../stories/tavern', import.meta.url).pathname) } }, definitions))
const of = (speaker: string, scenes: Record<string, string> = { broken: 'creatures: [character.regular', tavern }) => lookOfSpeaker(speaker, { scenes, voices: { hero }, content })

describe('the look of whoever speaks', () => {
  it('comes from the scene they stand in, and a broken scene is passed over', () => {
    expect(of('character.regular')).toMatchObject({ asset: 'figure.person-man', style: 'shaved' })
  })
  it('the hero of the player looks as their voice sounds', () => {
    expect([of('hero-woman')?.asset, of('hero-man')?.asset]).toEqual(['figure.person-woman', 'figure.person-man'])
  })
  it('nobody has the look of the narrator, or of somebody who stands nowhere', () => {
    expect([of('narrator'), of('character.nobody'), of('character.regular', {})]).toEqual([null, null, null])
  })
})
