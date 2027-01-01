import { describe, expect, it } from 'vitest'
import { Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry } from 'three/webgpu'
import { positionGeometry, sin, vec3 } from 'three/tsl'
import { atRest, BEFORE, swayed, sways } from '../src/land/sway.ts'

describe('Things that a shader moves', () => {
  const grass = () => swayed(new MeshStandardNodeMaterial(), (seconds) => positionGeometry.add(vec3(sin(seconds), 0, 0)) as never)

  it('knows where the corners are, and where they were', () => {
    const asked: unknown[] = []
    const material = swayed(new MeshStandardNodeMaterial(), (seconds) => { asked.push(seconds); return positionGeometry as never })
    expect(asked).toHaveLength(2)
    expect(asked[0]).not.toBe(asked[1])
    expect(material.positionNode).toBeTruthy()
    expect(material.userData[BEFORE]).toBeTruthy()
  })
  it('can be photographed: only then it covers what is behind it', () => {
    const material = grass()
    material.userData['shared'] = true
    const still = atRest(material)
    expect(still).not.toBe(material)
    expect([still.outputNode, still.positionNode, still.userData['shared']]).toEqual([null, material.positionNode, undefined])
    expect([material.userData['shared'], BEFORE in material.userData]).toEqual([true, true])
    const plain = new MeshStandardNodeMaterial()
    expect(atRest(plain)).toBe(plain)
  })
  it('is found in a landscape, however deep it lies', () => {
    const place = new Group()
    const inner = new Group()
    place.add(new Mesh(new PlaneGeometry(), new MeshStandardNodeMaterial()), inner)
    expect(sways(place)).toBe(false)
    inner.add(new Mesh(new PlaneGeometry(), [new MeshStandardNodeMaterial(), grass()]))
    expect(sways(place)).toBe(true)
  })
})
