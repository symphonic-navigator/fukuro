import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { EVERY, movementFiles } from '../movements-plugin.ts'
import { movesOf, readRepertoire, setUses, unknownMovement } from '../src/movements.ts'

const files = (own: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'movements-'))
  for (const [name, text] of Object.entries(own)) writeFileSync(join(dir, `${name}.yaml`), text)
  return movementFiles(dir)
}
test('a game has those of the engine and its own, and its own go first', () => {
  const { all, scopes, uses, problems } = readRepertoire(files({ walk: 'name: Limp\nfollows: stroll\n', uses: 'Mira: { walk: walk }\n' }))
  expect(problems).toEqual([])
  expect([all['walk']!.name, scopes['walk'], scopes['run']]).toEqual(['Limp', 'game', 'every'])
  expect(uses).toEqual({ Mira: { walk: 'walk' } })
})
test('the engine itself has only one folder, and all of it is fine', () => {
  const found = movementFiles(EVERY)
  expect(found.game).toBeNull()
  expect(readRepertoire(found).problems).toEqual([])
})
test('what is wrong is said by file', () => {
  const { problems } = readRepertoire(files({ limp: 'name: Limp\nfollows: nobody\n', uses: 'Mira: { walk: gone }\n' }))
  expect(problems.join('\n')).toMatch(/limp.*nobody/)
  expect(problems.join('\n')).toMatch(/uses.*gone/)
})
test('what somebody was given goes before their name, that before their kind, and that before everybody', () => {
  setUses({ everybody: { idle: 'stand', walk: 'walk', run: 'run' }, 'figure.person-man': { walk: 'stroll', run: 'two-hops' }, Odo: { run: 'twirl' } })
  expect(movesOf('figure.person-man', 'Odo', { idle: 'look-around' }).moves).toBe('idle look-around, walk stroll, run twirl')
  expect(movesOf('figure.person-woman', 'Mira', {}).moves).toBe('idle stand, walk walk, run run')
  setUses({})
  expect(movesOf('figure.person-woman', 'Mira', {})).toEqual({})
})
test('a name that nobody knows gets a sentence with those there are', () => {
  const { all } = readRepertoire(movementFiles(EVERY))
  expect(unknownMovement('curtsy', all)).toBeNull()
  expect(unknownMovement('curtsey', all)).toMatch(/no movement called "curtsey". There are: .*curtsy/)
  expect(unknownMovement('toString', all)).not.toBeNull()
})
