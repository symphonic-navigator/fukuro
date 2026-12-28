import { expect, it } from 'vitest'
import { taleKey } from '../src/story/keys.ts'

it('Space reads to the end before it goes on', () => {
  const did: string[] = []
  const tale = { ready: { open: false }, talk: { view: { options: [{ id: 'continue' }] } }, choose: (o: { id: string }) => did.push(o.id), readOn: (() => did.push('read')) as (() => void) | null }
  const press = () => taleKey({} as never, tale as never, { key: ' ', code: 'Space', repeat: false, shiftKey: false, target: null } as never)
  expect(press()).toBe(true)
  tale.readOn = null
  press()
  expect(did).toEqual(['read', 'continue'])
})
