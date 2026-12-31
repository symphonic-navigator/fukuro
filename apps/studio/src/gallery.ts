// Every asset on one table, those of the game too, to look at. Open /gallery.html, with ?gl for WebGL 2 and ?mood=day.
// ?monsters shows every creature that has a look, ?monsters=devil,wolf those with these words in their names.
// ?poses=figure.brana&weapon=greatsword shows one figure frozen in all its poses. &look.<option>=… sets anything a look can say, such as look.shape=weight 1.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { HERO_ASSETS } from '@fukuro/assets-heroes'
import { BASICS, lay, type MoodDef } from '@fukuro/rules'
import { Catalog, Stage, withOwn, type ActorView, type FigureAsset, type Look, type PoseName, type QualityChoice } from '@fukuro/render'
import written from 'virtual:rules-data'
import { ownCode } from './own-code.ts'

const query = new URLSearchParams(location.search)
const without = (part: string) => query.get('without')?.split(',').includes(part) ?? false
/** Those of the game take the place of ours with the same name. */
const assets = withOwn([BASE_ASSETS, HERO_ASSETS], ownCode.assets).flat()
/** A figure that stands still in the middle of a pose. */
const frozen: FigureAsset = {
  id: 'figure.frozen', name: 'Frozen', group: 'figure',
  loading: (look) => (assets.find((a) => a.id === query.get('poses')) as FigureAsset).loading?.(look) ?? null,
  build(look) {
    const figure = (assets.find((a) => a.id === query.get('poses')) as FigureAsset).build(look)
    return { ...figure, pose: () => figure.pose(look['pose'] as PoseName, Number(look['t'])) }
  },
}
const catalog = new Catalog(assets, [frozen])
const stage = await Stage.create(document.getElementById('view')!, catalog, { forceWebGL: query.has('gl'), quality: (query.get('quality') as QualityChoice) ?? 'high' })
stage.setScene({
  size: [18, 14], floor: query.get('floor') ?? 'floor.flagstones', mood: (BASICS.find((it) => (it.data as MoodDef).id === `mood.${query.get('mood') ?? 'cellar'}`)?.data ?? {}) as MoodDef,
  walls: without('walls') ? [] : [
    { asset: 'wall.stone', from: [0.5, 0.5], to: [6, 0.5], thickness: 1 }, { asset: 'door.arch', from: [6.8, 0.5], to: [8.2, 0.5], thickness: 1 }, { asset: 'wall.brick', from: [9, 0.5], to: [13, 0.5], thickness: 1 },
    { asset: 'door.oak', from: [13.8, 0.5], to: [15.2, 0.5], thickness: 1 }, { asset: 'wall.timber', from: [0.5, 1.5], to: [0.5, 7], thickness: 1 }, { asset: 'wall.palisade', from: [0.5, 8], to: [0.5, 13], thickness: 1 },
  ],
  props: without('props') ? [] : catalog.list('prop', 'light', 'tree').map((asset, i) => ({ asset: asset.id, at: [2.5 + (i % 8) * 2, 2.6 + Math.floor(i / 8) * 1.9] as [number, number], turn: 0, scale: 1 })),
  difficult: ['16,12', '16,13'],
})
const people: [string, number, Look][] = [
  ['Fighter', 1, { asset: 'figure.humanoid', armor: 'heavy', hat: 'none', hair: '#6b3a1e', cloth: '#8c2f2b', cloak: '#6d1f24', weapon: 'greatsword', bulk: 1.1 }],
  ['Brana', 1, { asset: 'figure.brana', weapon: 'greatsword' }],
  ['Rogue', 1, { asset: 'figure.humanoid', height: 0.68, head: 1.25, armor: 'light', hat: 'hood', cloth: '#3f4a3a', weapon: 'sword', offHand: 'dagger' }],
  ['Cleric', 1, { asset: 'figure.humanoid', height: 0.8, bulk: 1.3, head: 1.15, armor: 'medium', hat: 'helmet', beard: '#b5642c', cloth: '#d8c48a', weapon: 'hammer', shield: 'heater' }],
  ['Wizard', 1, { asset: 'figure.humanoid', robe: true, hat: 'wizard', cloth: '#2f3f8a', trim: '#c9a13b', hair: '#d9d5cc', ears: 'pointed', weapon: 'staff' }],
  ['Goblin', 1, { asset: 'figure.humanoid', height: 0.66, head: 1.45, hunch: 0.5, ears: 'big', nose: 'long', skin: '#7d9444', armor: 'light', weapon: 'sword', shield: 'round', eyes: '#ffdf4a', cloth: '#6b4a2a' }],
  ['Orc', 1, { asset: 'figure.humanoid', height: 1.08, bulk: 1.3, hunch: 0.25, skin: '#6f8a5b', tusks: true, armor: 'light', weapon: 'falchion', cloth: '#4a3426', hair: '#181412' }],
  ['Skeleton', 1, { asset: 'figure.humanoid', bones: true, skin: '#d8cfb4', weapon: 'sword', eyes: '#7fe0ff' }],
  ['Ghoul', 1, { asset: 'figure.humanoid', hunch: 0.75, bulk: 0.8, arms: 1.25, skin: '#8d9a86', eyes: '#d6ff6a', claws: true, cloth: '#4a4438' }],
  ['Shadow', 1, { asset: 'figure.humanoid', ghost: true, skin: '#1b1430', cloth: '#1b1430', eyes: '#c08bff', arms: 1.2, height: 1.1 }],
  ['Archer', 1, { asset: 'figure.humanoid', armor: 'light', cloth: '#35523a', hair: '#c79a4a', weapon: 'bow', ears: 'pointed' }],
  ['Wolf', 1, { asset: 'figure.beast', kind: 'wolf', size: 0.55 }], ['Dog', 1, { asset: 'figure.beast', kind: 'dog', size: 0.42, fur: '#8a5a34', belly: '#c9a679' }],
  ['Rat', 1, { asset: 'figure.beast', kind: 'rat', size: 0.42, fur: '#54483e' }], ['Beetle', 1, { asset: 'figure.beast', kind: 'beetle', size: 0.5, fur: '#5b2c18' }], ['Spider', 1, { asset: 'figure.spider', size: 0.7 }],
  ['Ogre', 2, { asset: 'figure.humanoid', height: 1.75, bulk: 1.65, head: 0.85, hunch: 0.3, arms: 1.15, skin: '#b08a5a', armor: 'light', weapon: 'club', cloth: '#5b4630', tusks: true }],
  ['Troll', 2, { asset: 'figure.humanoid', height: 1.95, bulk: 1.15, head: 0.85, hunch: 0.7, arms: 1.4, skin: '#5f8a6a', nose: 'long', ears: 'big', claws: true, eyes: '#ffb84a', cloth: '#4a3b2a', hair: '#26352a' }],
]
const actors: ActorView[] = []
people.forEach(([label, space, look], i) => {
  const small = i < 16
  actors.push({ id: label, label, look, space, at: small ? { x: 2 + (i % 8) * 2, y: 8 + Math.floor(i / 8) * 1 + (i >= 8 ? 1 : 0) } : { x: 3 + (i - 16) * 4, y: 12 }, color: i < 4 ? '#4aa3ff' : '#e0523f', health: 1 - i * 0.05, posture: 'standing', facing: 45 })
})
if (query.has('poses')) {
  actors.length = 0
  const poses = (query.get('names')?.split(',') ?? ['idle', 'walk', 'swing', 'shoot', 'hurt', 'dodge']) as PoseName[]
  poses.forEach((pose, row) => {
    for (let i = 0; i < 8; i++) {
      const look: Look = { asset: 'figure.frozen', pose, t: i / (pose === 'walk' ? 10 : 7), weapon: query.get('weapon') ?? 'greatsword', ...Object.fromEntries([...query].filter(([key]) => key.startsWith('look.')).map(([key, value]) => [key.slice(5), value])) }
      actors.push({ id: `${pose} ${i}`, label: '', look, space: 1, at: { x: 1 + i * 2, y: 1 + row * 2 }, color: '#4aa3ff', posture: 'standing', facing: Number(query.get('facing') ?? 45) })
    }
  })
}
if (query.has('monsters')) {
  actors.length = 0
  const words = query.get('monsters')!.split(',')
  const drawn = lay(written).definitions.flatMap(({ data }) => {
    const { id, look } = data as { id?: string; look?: Look }
    return id?.startsWith('creature.') && typeof look?.asset === 'string' ? [[id, look] as const] : []
  })
  drawn.filter(([id]) => words.some((word) => id.includes(word))).forEach(([id, look], i) => {
    actors.push({ id, label: id.replace('creature.', ''), look, space: 1, at: { x: 1 + (i % 6) * 2.4, y: 3 + Math.floor(i / 6) * 2.4 }, color: '#e0523f', posture: 'standing', facing: 45 })
  })
}
const only = query.get('only')?.split(',')
stage.setActors(without('actors') ? [] : only ? actors.filter((a) => only.includes(a.id)) : actors)
stage.setOverlays({ active: 'Fighter', marked: ['Goblin'], squares: query.has('squares') ? { reach: ['3,7', '4,7', '5,7', '4,6', '4,8'], far: ['6,7', '6,8'], area: ['9,11', '10,11', '10,10', '9,10'], hover: ['4,7'] } : {}, path: query.has('squares') ? [{ x: 3.5, y: 7.5 }, { x: 4.5, y: 7.5 }] : [] })
Object.assign(globalThis, { stage })
