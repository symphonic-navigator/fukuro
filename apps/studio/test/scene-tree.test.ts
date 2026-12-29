// The scenes as a tree: games are branches, scenes hang on them.
import { expect, test } from 'vitest'
import { leavesOf, sceneTree, searchTree, twigsOf, type SceneBranch } from '../src/scene-tree.ts'

const inn = 'name: "The Inn"\nstory: tale\n'
const tale: SceneBranch = { id: 'games/tale', game: 'tale', name: 'The Tale', open: false, scenes: leavesOf({ inn, mill: 'name: The Mill\n' }, 'inn') }
const demo = { game: 'fukuro', name: 'Fukuro', scenes: leavesOf({ cave: 'name: The Cave\n' }) }

test('a scene says its name, its story and whether the game begins there', () => {
  expect(leavesOf({ inn, bare: 'creatures: []\n' }, 'inn')).toEqual([{ file: 'inn', name: 'The Inn', story: 'tale', fight: false, first: true }, { file: 'bare', name: 'bare', story: null, fight: false, first: false }])
})
test('the scenes of a game hang together by story, and without one by how they begin', () => {
  const twigs = twigsOf(leavesOf({ inn, crypt: 'name: Crypt\nbegins: fight\n', mill: 'name: Mill\nbegins: walking\n', road: 'name: Road\nstory: alms\nbegins: fight\n', yard: 'name: Yard\n' }))
  expect(twigs.map((it) => [it.name, it.scenes.map((scene) => scene.file)])).toEqual([['Story: alms', ['road']], ['Story: tale', ['inn']], ['Fights without a story', ['crypt']], ['Places without a story', ['mill', 'yard']]])
  expect(twigsOf([])).toEqual([])
})
test('the open game comes first, with the scenes the Studio knows', () => {
  const tree = sceneTree(demo, [tale, { id: 'engine', game: 'fukuro', name: 'old', open: true, scenes: [] }])
  expect(tree.map((it) => [it.id, it.name, it.open, it.scenes.length])).toEqual([['engine', 'Fukuro', true, 1], ['games/tale', 'The Tale', false, 2]])
})
test('without a program behind the page there is the open game alone', () => {
  expect(sceneTree(demo, []).map((it) => it.name)).toEqual(['Fukuro'])
})
test('a search leaves branches with something in them, and the name of a game stands for all its scenes', () => {
  const found = (words: string) => searchTree(sceneTree(demo, [tale]), words).map((it) => [it.name, it.scenes.map((scene) => scene.file)])
  expect(found('mill')).toEqual([['The Tale', ['mill']]])
  expect(found('  TALE ')).toEqual([['The Tale', ['inn', 'mill']]])
  expect(found('the c')).toEqual([['Fukuro', ['cave']]])
  expect(found('nowhere')).toEqual([])
  expect(found('')).toHaveLength(2)
})
