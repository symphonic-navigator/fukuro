// The light wanders over many frames at once, up to sixty times a second. So it must not write more than it has to.
import { expect, it } from 'vitest'
import { shine, type Lights } from '../src/skin/lamp.ts'

function frame() {
  const written: string[] = []
  const lights = { parts: [{ style: { setProperty: (name: string, to: string) => written.push(`${name} ${to}`) } }], at: null } as unknown as Lights
  return { lights, written }
}
it('tells a frame where the light is, and only once as long as it stays there', () => {
  const { lights, written } = frame()
  shine(lights, { x: 12.34, y: 5 })
  shine(lights, { x: 12.32, y: 5.01 })
  expect(written).toEqual(['--lx 12.3px', '--ly 5.0px'])
})
it('puts out a frame that is too far away, once', () => {
  const { lights, written } = frame()
  shine(lights, { x: 1, y: 1 })
  shine(lights, null)
  shine(lights, null)
  expect(written.slice(2)).toEqual(['--lx -9999px', '--ly -9999px'])
})
