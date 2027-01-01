// Scenes that can be read and still make no sense.
import { expect, it } from 'vitest'
import { loadRules } from '@fukuro/rules-data/node'
import { groundOf, journeyFaults, landFaults, passageFaults, sceneFaults, SceneSchema } from '../src/index.ts'

const faults = (raw: object) => { const scene = SceneSchema.parse({ name: 'x', size: [20, 10], creatures: [{ key: 'a', monster: 'creature.goblin', at: [2, 2] }, { key: 'b', monster: 'creature.goblin', at: [3, 2] }], ...raw }); return sceneFaults(scene, groundOf(scene, () => ({ blocks: 'sight', x: 0, y: 0 })), { 'group.bandits': {} }) }
it('groups need members, a home and a leader of their own', () => {
  expect(faults({ groups: [{ key: 'g', faction: 'group.bandits', members: ['a', 'b'], leader: 'a' }] })).toEqual([])
  expect(faults({ groups: [{ key: 'g', members: ['a', 'c'], leader: 'b' }, { key: 'h', faction: 'nobody', members: ['a'] }] })).toEqual([
    'Group "g": there is no creature "c" in this scene.', 'Group "g": its leader "b" is not one of its members.', 'Group "g" belongs to no faction. Add "faction", or say with "as" what it thinks of the party.',
    'Group "h": "a" belongs to the group "g" already.', 'Group "h": nobody has described the faction "nobody".',
  ])
})
it('a patrol needs a way', () => {
  const patrols = [{ key: 'watch', who: ['a'], points: [{ at: [2, 2] }, { at: [5, 2] }, { at: [16, 2] }] }]
  expect(faults({ patrols })).toEqual([])
  expect(faults({ patrols, walls: [{ asset: 'w', from: [10, 0], to: [10, 10] }] })).toEqual(['Patrol "watch": there is no way from point 2 to point 3.'])
  const door = (state: string) => ({ patrols, walls: [{ asset: 'w', from: [10, 0], to: [10, 1] }, { asset: 'w', from: [10, 3.5], to: [10, 10] }], objects: [{ kind: 'door', key: 'gate', from: [10, 1], to: [10, 3.5], state }] })
  expect(faults(door('closed'))).toEqual([])
  expect(faults(door('locked'))).toEqual(['Patrol "watch" stops at "gate": it is locked.'])
})
it('whoever poses as a thing needs an empty chest of its own', () => {
  const objects = [{ kind: 'chest', key: 'box', at: [5, 5] }, { kind: 'chest', key: 'full', at: [8, 5], money: 5 }, { kind: 'lever', key: 'lever', at: [12, 5] }]
  const who = (as: string, more = {}) => ({ key: `as-${as}`, monster: 'creature.goblin', at: [5, 5], 'poses-as': as, ...more })
  expect(faults({ objects, secrets: [{ key: 'marks', name: 'Marks', at: [5, 4] }], creatures: [who('box', { tell: 'marks' })] })).toEqual([])
  expect(faults({ objects, creatures: [who('box', { tell: 'marks' }), who('full'), who('lever')] })).toEqual([
    'Creature "as-box" is given away by "marks", which is not among the secrets.',
    'Chest "full" is really "as-full", so nobody ever looks into it. Put what is in it into the "loot" and "money" of "as-full".',
    'Creature "as-lever" poses as "lever", which is no chest of this scene.',
  ])
})
it('the player makes one hero, and no monster', () => {
  const hero = { name: 'Ann', ancestry: 'ancestry.human', scores: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, classes: [{ id: 'class.fighter', level: 1 }] }
  const creatures = [{ key: 'a', hero, chosen: true, at: [2, 2] }, { key: 'b', hero, at: [3, 2] }]
  expect(faults({ creatures })).toEqual([])
  expect(faults({ creatures: [creatures[0], { ...creatures[1], chosen: ['fighter'] }, { key: 'c', monster: 'creature.goblin', chosen: true, at: [5, 5] }] })).toEqual([
    '"c" has "chosen", but the player can only make a hero.', 'The player can only make one hero, but "a" and "b" have "chosen". Only "a" is asked for.',
  ])
})
it('a passage needs a place to stand, a door that is one, and a name of its own', () => {
  const objects = [{ kind: 'door', key: 'gate', from: [10, 1], to: [10, 3.5] }, { kind: 'lever', key: 'lever', at: [5, 5] }]
  expect(faults({ objects, passages: [{ key: 'out', name: 'Out', at: [18, 5], to: 'sea', through: 'gate' }] })).toEqual([])
  expect(faults({ objects, spots: [{ key: 'out', name: 'Well', at: [3, 3], opens: 'place.well' }], passages: [
    { key: 'out', name: 'Out', at: [18, 5], to: 'sea', through: 'lever', secret: 'crack' }, { key: 'far', name: 'Far', at: [40, 5], to: 'sea', through: 'door' },
  ] })).toEqual([
    'Passages: "out" is the name of two passages, spots, camps or landmarks. Nobody would know which one is meant.',
    'Passage "out" leads through "lever", which is no door and no trapdoor.', 'Passage "out" is hidden behind "crack", which is not among the secrets.',
    'Passage "far" leads through "door", which is not among the objects.', 'Passage "far": nobody can stand at [40, 5] or close to it.',
  ])
})

const scene = (name: string, more: object) => SceneSchema.parse({ name, size: [10, 10], ...more })
const way = (key: string, to: string, more = {}) => ({ key, name: key, at: [5, 5], to, ...more })
const all: Record<string, ReturnType<typeof scene>> = {
  inn: scene('Inn', { story: 'tale', passages: [way('down', 'cave')] }),
  cave: scene('Cave', { story: 'tale', passages: [way('up', 'inn')], objects: [{ kind: 'lever', key: 'lever', at: [2, 2] }], secrets: [{ key: 'niche', name: 'A niche', at: [3, 3], dc: 20 }] }),
  sea: scene('Sea', { story: 'other', spots: [{ key: 'pier', name: 'Pier', at: [1, 1], opens: 'place.pier' }] }),
}
const others = { names: [...Object.keys(all), 'broken'], find: (file: string) => all[file] ?? null }
it('a passage leads to a scene of the same story that leads back, or says where one arrives', () => {
  expect(passageFaults(all['inn']!, others, 'inn')).toEqual([])
  const odd = scene('Odd', { story: 'tale', passages: [way('a', 'moon'), way('b', 'cave'), way('c', 'cave', { arrive: 'well' }), way('d', 'sea', { arrive: 'pier' }), way('e', 'broken'), way('f', 'cave', { arrive: 'up' })] })
  expect(passageFaults(odd, others, 'odd')).toEqual([
    'Passage "a" leads to the scene "moon", which is not there. There are: inn, cave, sea, broken.',
    'Passage "b" leads to "cave", but no passage leads back from there. Add one, or say with "arrive" where they come out.',
    'Passage "c" arrives at "well", which is no passage, spot or camp of "cave".',
    'Passage "d" leads into the story "other", but this scene tells "tale". One story runs through all scenes that are joined.',
  ])
})
it('effects of a story know the scenes and what stands there', () => {
  const effects = [{ do: 'travel', with: { to: 'cave' } }, { options: [{ effects: [{ do: 'travel', with: { to: 'moon' } }, { do: 'set-object', with: { object: 'cave/lever', state: 'on' } }, { do: 'set-object', with: { object: 'cave/gate', state: 'open' } }] }] }]
  expect(journeyFaults(effects, others, 'x')).toEqual(['x: the journey leads to the scene "moon", which is not there. There are: inn, cave, sea, broken.', 'x: the scene "cave" has no object "gate".'])
})
it('a scene that somebody is sent to has a place for them', () => {
  const others = { names: ['inn', 'moon'], find: (name: string) => (name === 'inn' ? scene('Inn', { creatures: [{ key: 'tam', monster: 'creature.goblin', character: 'character.tam', at: [1, 1], away: true }] }) : null) }
  const send = (character: string, to: string) => ({ do: 'arrive', with: { character, in: to } })
  expect(journeyFaults([send('character.tam', 'inn'), send('character.host', 'inn'), send('character.tam', 'sea'), { do: 'arrive', with: { character: 'character.host' } }], others, 'x')).toEqual([
    'x: character.host is sent to the scene "inn", which has no place for them. Add a creature with this character there, with "away: true" if they are not there from the beginning.',
    'x: character.tam is sent to the scene "sea", which is not there.',
  ])
})
it('a hidden thing in another scene has to be there', () => {
  const effects = [{ do: 'show-secret', with: { secret: 'cave/niche' } }, { do: 'show-secret', with: { secret: 'cave/crack' } }, { do: 'show-secret', with: { secret: 'moon/crack' } }]
  expect(journeyFaults(effects, others, 'x')).toEqual(['x: the scene "cave" has no hidden thing "crack".', 'x: "moon/crack" lies in the scene "moon", which is not there.'])
})
it('whoever is sent across a scene needs something of that name', () => {
  const others = { names: ['inn', 'broken'], find: (name: string) => (name === 'inn' ? scene('Inn', { spots: [{ key: 'stove', name: 'Stove', at: [2, 2], opens: 'dialogue.stove' }] }) : null) }
  const go = (to: string) => ({ do: 'go-to', with: { character: 'character.tam', to } })
  expect(journeyFaults(['party', 'home', 'stove', 'oven'].map(go), others, 'x')).toEqual(['x: character.tam is sent to "oven", and no scene has a spot, an object or a passage of that name. Or write party, home, a character or a place such as [4, 7].'])
})
it('whoever is sent to somebody, to a place, or stays in a movement is looked at too', () => {
  const others = { names: [], find: () => null, movements: ['kneel'] }
  const go = (more: object) => ({ do: 'go-to', with: { character: 'character.tam', ...more } })
  const stay = (movement: string) => ({ do: 'stay-in', with: { character: 'character.tam', movement } })
  expect(journeyFaults([go({ to: [4, 7.5], facing: 90, exactly: true }), go({ to: 'character.host' }), go({ to: 'home', walks: true }), stay('kneel')], others, 'x')).toEqual([])
  expect(journeyFaults([go({ to: [4] }), go({ to: 'party', walks: true }), stay('neel')], others, 'x')).toEqual([
    'x: character.tam is sent to [4]. A place is two numbers, such as [4, 7].',
    'x: character.tam can only walk home by themselves. Leave out "walks", or show the way in a sequence.',
    'x: character.tam stays in the movement "neel", which is not there.',
  ])
})
it('a look of the interface that nobody has drawn is a fault, wherever a story asks for it', () => {
  const others = { names: [], find: () => null, skins: ['driftwood', 'other'] }
  const effects = [{ do: 'set-interface', with: { to: 'other' } }, { options: [{ effects: [{ do: 'set-interface', with: { to: 'glass' } }] }] }]
  expect(journeyFaults(effects, others, 'x')).toEqual(['x: the interface has no look "glass". There are: driftwood, other.'])
})
it('a kind of land that nothing in the rules knows is a fault', () => {
  expect(landFaults({ terrain: ['forest', 'underground'] }, loadRules())).toEqual([])
  expect(landFaults({ terrain: ['forrest'] }, loadRules())).toEqual(['Terrain: nothing in the rules knows "forrest". Did you mean "forest"?'])
})
