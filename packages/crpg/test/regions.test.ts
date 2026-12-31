// Several scene files that lie side by side and are played as one.
import { hero, loadRules } from '@fukuro/rules-data/node'
import { findWay, WALKER } from '@fukuro/world'
import { expect, it } from 'vitest'
import { groundOf, joined, musicAreaAt, passageFaults, prepare, regionFaults, surrounded, SceneSchema, standIn, type Scene } from '../src/index.ts'

const nothing = { blocks: 'none', x: 0, y: 0 } as const
const yard = SceneSchema.parse({
  name: 'The yard', size: [20, 10], floor: 'floor.meadow', music: { calm: 'by-day' }, difficult: ['3,4'],
  creatures: [{ key: 'brana', hero: hero('fighter', 2), at: [2, 5] }, { key: 'dog', monster: 'creature.dog', at: [3, 5], belongsTo: 'brana' }, { key: 'cook', hero: hero('cleric', 1), side: 'bystanders', at: [8, 5] }],
  walls: [{ asset: 'wall.stone', from: [5, 0], to: [5, 3] }],
  passages: [{ key: 'to-wood', name: 'Into the wood', at: [19, 5], to: 'wood' }, { key: 'cellar', name: 'Down', at: [10, 8], to: 'cellar' }],
  spots: [{ key: 'well', name: 'The well', at: [7, 7], opens: 'place.well' }],
})
const wood = SceneSchema.parse({
  name: 'The wood', size: [16, 10], floor: 'floor.meadow', difficult: ['1,1'],
  creatures: [{ key: 'brana', hero: hero('fighter', 5), at: [2, 5] }, { key: 'wolf', monster: 'creature.wolf', at: [10, 5] }],
  objects: [{ kind: 'door', key: 'hut', from: [8, 1], to: [8, 2] }, { kind: 'lever', key: 'stone', at: [4, 4], target: [5, 5, 0] }],
  floors: [{ at: [4, 8], size: [2, 2], height: 5 }], stairs: [{ from: [6, 8], to: [5, 8], top: 5 }],
  links: [{ kind: 'climb', from: [3, 8, 0], to: [4, 8, 5] }], secrets: [{ key: 'nest', name: 'A nest', at: [12, 3] }], camps: [{ key: 'glade', at: [14, 5] }],
  groups: [{ key: 'pack', as: 'foe', members: ['wolf', 'brana'] }], patrols: [{ key: 'round', who: ['wolf'], points: [{ at: [10, 5] }, { at: [10, 8] }] }],
  nights: [{ shapes: [{ at: [3, 3], size: [2, 2] }], raiders: ['wolf', 'brana'] }, { risk: 0.5, raiders: ['pack'], camps: { raiders: ['brana'] } }],
  places: [{ key: 'bush', means: ['hide'], at: [11, 2], post: ['wolf'] }], fights: [{ key: 'howl' }],
  'music-areas': [{ key: 'brook', shapes: [{ at: [3, 3], size: [2, 2] }], music: { calm: 'water' } }],
})
const coast = SceneSchema.parse({ name: 'The coast', size: [36, 10], floor: 'floor.meadow', mood: 'day', regions: [{ scene: 'yard', at: [0, 0] }, { scene: 'wood', at: [20, 0] }] })
const files: Record<string, Scene> = { yard, wood, coast }
const find = (file: string) => files[file] ?? null
const with_ = (more: object) => SceneSchema.parse({ ...coast, ...more })

it('everything of a region goes along to where the region lies', () => {
  const all = joined(coast, find)
  expect(all.regions).toEqual([])
  expect([all.name, all.mood, all.size]).toEqual(['The coast', 'day', [36, 10]])
  expect(all.creatures.map((c) => [c.key, ...c.at])).toEqual([['brana', 2, 5], ['dog', 3, 5], ['cook', 8, 5], ['wolf', 30, 5]])
  expect(all.difficult).toEqual(['3,4', '21,1'])
  expect(all.objects).toMatchObject([{ from: [28, 1], to: [28, 2] }, { at: [24, 4], target: [25, 5, 0] }])
  expect(all.floors[0]!.at).toEqual([24, 8])
  expect(all.stairs[0]).toMatchObject({ from: [26, 8], to: [25, 8], top: 5 })
  expect(all.links[0]).toMatchObject({ from: [23, 8, 0], to: [24, 8, 5] })
  expect([all.secrets[0]!.at, all.camps[0]!.at, all.places[0]!.at, all.spots[0]!.at]).toEqual([[32, 3], [34, 5], [31, 2], [7, 7]])
  expect(all.patrols[0]!.points.map((p) => p.at)).toEqual([[30, 5], [30, 8]])
  // What counted for the whole wood counts for the wood now, and its parts still have the last word.
  expect(all.nights).toEqual([{ shapes: [{ at: [28, 5], size: [16, 10] }], risk: 0.5, raiders: ['pack'], camps: { raiders: [] } }, { shapes: [expect.objectContaining({ at: [23, 3] })], raiders: ['wolf'] }])
  expect(all.land).toBeUndefined()
  expect(SceneSchema.parse(all)).toEqual(all)
  // The files themselves stay as they are.
  expect(wood.creatures[1]!.at).toEqual([10, 5])
})
it('there is one party, and nobody misses the others', () => {
  const all = joined(coast, find)
  expect(all.groups[0]!.members).toEqual(['wolf'])
  expect(Object.keys(prepare(all, loadRules()).ids)).toEqual(['brana', 'dog', 'cook', 'wolf'])
  // Heroes of the joined scene itself come first.
  const own = joined(with_({ creatures: [{ key: 'pell', hero: hero('rogue', 1), at: [18, 2] }] }), find)
  expect(own.creatures.map((c) => c.key)).toEqual(['pell', 'cook', 'wolf'])
})
it('ways between the regions are gone, all others stay', () => {
  expect(joined(coast, find).passages.map((p) => p.key)).toEqual(['cellar'])
})
it('a fight without names counts only in its own region', () => {
  expect(joined(coast, find).fights[0]!.with).toEqual(['wolf'])
})
it('every region keeps its music', () => {
  const areas = joined(coast, find)['music-areas']
  const at = (x: number, y: number) => areas.find((a) => a.key === musicAreaAt(areas, { x, y }, null))?.music.calm
  expect([at(10, 5), at(23, 3), at(30, 5)]).toEqual(['by-day', 'water', undefined])
})
it('one walks from one region into the other', () => {
  const ground = groundOf(joined(coast, find), () => nothing)
  expect(findWay(ground, standIn(ground, { at: [2, 5] }), standIn(ground, { at: [33, 5] }), { objects: { hut: 'closed', stone: 'up' } }, WALKER)).not.toBeNull()
})
it('the same files give the same scene, another file a new one', () => {
  expect(joined(coast, find)).toBe(joined(coast, find))
  const other = { ...yard }
  expect(joined(coast, (file) => (file === 'yard' ? other : find(file)))).not.toBe(joined(coast, find))
  expect(joined(yard, find)).toBe(yard)
})
it('landscapes and floors that differ become one ground', () => {
  const all = joined(coast, (file) => (file === 'wood' ? { ...wood, land: 'land.wood' } : find(file)))
  expect(all.land).toBe('joined {"floor":"floor.meadow","size":[36,10],"regions":[{"at":[0,0],"size":[20,10],"floor":"floor.meadow"},{"at":[20,0],"size":[16,10],"floor":"floor.meadow","land":"land.wood"}]}')
})
it('says what does not fit', () => {
  const faults = (more: object, others = files) => regionFaults(with_(more), (file) => others[file] ?? null).join(' ')
  expect(faults({})).toBe('')
  expect(faults({ regions: [{ scene: 'sea', at: [0, 0] }] })).toContain('"sea"')
  expect(faults({ size: [30, 10] })).toContain('[36, 10]')
  expect(faults({ regions: [{ scene: 'yard', at: [0, 0] }, { scene: 'wood', at: [19, 0] }] })).toContain('lie on top of each other')
  expect(faults({ regions: [{ scene: 'yard', at: [0, 0] }, { scene: 'yard', at: [0, 10] }], size: [40, 40] })).toContain('twice')
  expect(faults({}, { ...files, wood: { ...wood, objects: [{ ...wood.objects[0]!, key: 'hut' }], secrets: [], spots: [{ ...yard.spots[0]! }] } })).toContain('"well"')
  expect(faults({}, { ...files, wood: { ...wood, story: 'another' } })).toContain('"another"')
  expect(faults({}, { ...files, wood: { ...wood, regions: [{ scene: 'yard', at: [0, 0] }] } })).toContain('regions of its own')
  expect(faults({ land: 'land.wood' })).toContain('land')
  expect(() => joined(with_({ regions: [{ scene: 'sea', at: [0, 0] }] }), find)).toThrow('"sea"')
})
it('a way leads to the joined scene and not into a part of it', () => {
  const cellar = SceneSchema.parse({ name: 'The cellar', size: [8, 8], passages: [{ key: 'up', name: 'Up', at: [2, 2], to: 'coast' }] })
  const all: Record<string, Scene> = { ...files, cellar }
  const others = { names: Object.keys(all), find: (file: string) => (all[file] ? joined(all[file], (f) => all[f] ?? null) : null), within: (file: string) => (file === 'yard' || file === 'wood' ? 'coast' : null) }
  expect(passageFaults(cellar, others, 'cellar')).toEqual([])
  expect(passageFaults(joined(coast, find), others, 'coast')).toEqual([])
  // The yard by itself: its neighbour is a part of the same scene, and the cellar leads back to all of it.
  expect(passageFaults(yard, others, 'yard')).toEqual([])
  expect(passageFaults({ ...cellar, passages: [{ ...cellar.passages[0]!, to: 'yard' }] }, others, 'cellar').join()).toContain('Write "coast"')
})
it('whoever builds a region sees what lies around it', () => {
  const { scene, neighbours } = surrounded(wood, 'wood', coast, find)
  expect(neighbours).toEqual([{ file: 'yard', name: 'The yard', at: [-20, 0], size: [20, 10] }])
  // The own things keep their numbers, so that the editor finds them.
  expect(scene.objects.slice(0, 2)).toEqual(wood.objects)
  expect(scene.walls.map((w) => [w.from, w.to])).toEqual([[[-15, 0], [-15, 3]]])
  expect(scene.difficult).toEqual(['1,1', '-17,4'])
  expect([scene.size, scene.creatures, scene.spots]).toEqual([wood.size, wood.creatures, wood.spots])
  expect(scene.land).toContain('"at":[-20,0]')
  // Not all of a wide country.
  const far = surrounded(wood, 'wood', with_({ size: [100, 10], regions: [{ scene: 'yard', at: [0, 0] }, { scene: 'wood', at: [60, 0] }] }), find)
  expect(far.neighbours).toEqual([])
  expect(far.scene.walls).toEqual([])
  expect(surrounded(yard, 'cellar', coast, find).scene).toBe(yard)
})
