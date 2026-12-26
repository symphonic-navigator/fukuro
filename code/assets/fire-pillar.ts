// A pillar with an iron bowl on top. The coals in it glow by a shader of their own.
import { type Asset } from '@fukuro/game'
import { CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicNodeMaterial, MeshStandardNodeMaterial, Vector2 } from '@fukuro/game/three'
import { float, mix, mx_noise_float, positionLocal, positionWorld, time, vec3 } from '@fukuro/game/tsl'

/** Where the flame begins, in squares above the ground. */
export const BOWL = 2.55
export const FIRE_PILLAR = 'prop.fire-pillar'

export const firePillar: Asset = {
  id: FIRE_PILLAR, name: 'Pillar with a Fire Bowl', group: 'prop', height: 2.7, footprint: { blocks: 'movement', x: 0.42, y: 0.42, round: true },
  build() {
    const stone = new MeshStandardNodeMaterial({ roughness: 0.95 })
    stone.colorNode = mix(vec3(0.13, 0.12, 0.13), vec3(0.24, 0.22, 0.21), mx_noise_float(positionWorld.mul(3.1)).mul(0.5).add(0.5))
    const iron = new MeshStandardNodeMaterial({ color: '#2b2626', roughness: 0.5, metalness: 0.8 })
    const coals = new MeshBasicNodeMaterial()
    const glow = mx_noise_float(vec3(positionLocal.xz.mul(9), time.mul(0.5))).mul(0.5).add(0.5)
    coals.colorNode = mix(vec3(0.05, 0.015, 0.01), vec3(1, 0.22, 0.03), glow.pow(float(3)))
    const group = new Group()
    group.add(
      new Mesh(new CylinderGeometry(0.42, 0.48, 0.25, 8).translate(0, 0.125, 0), stone),
      new Mesh(new CylinderGeometry(0.27, 0.32, 1.95, 10).translate(0, 1.2, 0), stone),
      new Mesh(new CylinderGeometry(0.4, 0.28, 0.18, 8).translate(0, 2.25, 0), stone),
      new Mesh(new LatheGeometry([new Vector2(0.12, 0), new Vector2(0.36, 0.08), new Vector2(0.46, 0.28), new Vector2(0.42, 0.28), new Vector2(0.3, 0.12)], 14).translate(0, 2.34, 0), iron),
      new Mesh(new CylinderGeometry(0.4, 0.4, 0.04, 14).translate(0, 2.52, 0), coals),
    )
    return group
  },
}
