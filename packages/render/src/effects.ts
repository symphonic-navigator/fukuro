// Short-lived things: projectiles, bursts of light, sparks. Everything is a mesh that glows and goes.
import { AdditiveBlending, Color, ConeGeometry, CylinderGeometry, Group, Light, Mesh, MeshBasicNodeMaterial, Object3D, SphereGeometry, Sprite, SpriteNodeMaterial, Vector3 } from 'three/webgpu'
import { float, max, mx_noise_float, normalView, positionGeometry, positionViewDirection, positionWorld, pow, sin, time, uniform, uv, vec3 } from 'three/tsl'

const glowing = (color: string, strength = 3) => {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
  const level = uniform(1)
  const tint = new Color(color)
  material.colorNode = vec3(tint.r, tint.g, tint.b).mul(strength)
  material.opacityNode = level
  return { material, level }
}

export function projectile(look: 'arrow' | 'bolt' | 'orb' | 'ray', color: string): Object3D {
  const group = new Group()
  if (look === 'orb') {
    const { material } = glowing(color, 4)
    group.add(new Mesh(new SphereGeometry(0.13, 16, 12), material))
    const halo = glowing(color, 1)
    halo.material.opacityNode = normalView.dot(positionViewDirection).clamp(0, 1).pow(2).mul(0.5)
    group.add(new Mesh(new SphereGeometry(0.32, 16, 12), halo.material))
    // It flies along z and drags a torn tail behind it.
    const tail = glowing(color, 2.6)
    const back = positionGeometry.z.negate().div(1.1).clamp(0, 1)
    const torn = mx_noise_float(positionGeometry.mul(vec3(7, 7, 3.2)).add(vec3(0, 0, time.mul(11)))).mul(0.5).add(0.5)
    tail.material.opacityNode = torn.smoothstep(back.mul(0.85), back.mul(0.85).add(0.3)).mul(float(1).sub(back)).mul(normalView.dot(positionViewDirection).clamp(0, 1))
    group.add(new Mesh(new ConeGeometry(0.17, 1.1, 12, 8, true).rotateX(-Math.PI / 2).translate(0, 0, -0.55), tail.material))
  } else if (look === 'arrow' || look === 'bolt') {
    const shaft = new MeshBasicNodeMaterial({ color: '#8a6a42' })
    const tip = new MeshBasicNodeMaterial({ color: '#d5dde6' })
    const length = look === 'arrow' ? 0.6 : 0.35
    group.add(new Mesh(new CylinderGeometry(0.012, 0.012, length, 6).rotateX(Math.PI / 2), shaft))
    group.add(new Mesh(new ConeGeometry(0.03, 0.09, 6).rotateX(Math.PI / 2).translate(0, 0, length / 2 + 0.04), tip))
  }
  return group
}
/** A beam between two points; returns how to fade it. */
export function beam(from: Vector3, to: Vector3, color: string): { object: Object3D; fade(level: number): void } {
  const { material, level } = glowing(color, 5)
  const length = from.distanceTo(to)
  const mesh = new Mesh(new CylinderGeometry(0.045, 0.045, length, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, length / 2), material)
  mesh.position.copy(from)
  mesh.lookAt(to)
  return { object: mesh, fade: (value) => { level.value = value } }
}
/** Light and smoke over a set of squares. */
export function burst(squares: string[], color: string, height: (x: number, y: number) => number): { object: Object3D; set(t: number): void } {
  const group = new Group()
  const age = uniform(0)
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
  const tint = new Color(color)
  const noise = mx_noise_float(positionWorld.mul(2.2).sub(vec3(0, time.mul(2.5), 0))).mul(0.5).add(0.5)
  const facing = normalView.dot(positionViewDirection).clamp(0, 1)
  material.colorNode = vec3(tint.r, tint.g, tint.b).mul(noise.mul(3).add(1))
  material.opacityNode = facing.pow(1.5).mul(noise.smoothstep(age.mul(0.9), age.mul(0.9).add(0.35))).mul(float(1).sub(age)).mul(0.8)
  const geometry = new SphereGeometry(0.75, 14, 10)
  for (const key of squares.slice(0, 160)) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    const puff = new Mesh(geometry, material)
    puff.position.set(x + 0.5, 0.3 + height(x + 0.5, y + 0.5), y + 0.5)
    group.add(puff)
  }
  return {
    object: group,
    set(t) {
      age.value = t
      const size = 0.35 + Math.sqrt(t) * 0.9
      for (const puff of group.children) puff.scale.set(size, size * (0.7 + t), size)
    },
  }
}
/** Motes that circle a caster. */
export function motes(color: string): { object: Object3D; set(t: number): void } {
  const group = new Group()
  const { material, level } = glowing(color, 4)
  const geometry = new SphereGeometry(0.035, 8, 6)
  for (let i = 0; i < 12; i++) group.add(new Mesh(geometry, material))
  return {
    object: group,
    set(t) {
      level.value = Math.sin(Math.PI * t)
      group.children.forEach((mote, i) => {
        const angle = (i / 12) * Math.PI * 2 + t * 7
        const radius = 0.55 * (1 - t * 0.6)
        mote.position.set(Math.cos(angle) * radius, 0.15 + t * 1.3 + Math.sin(i * 2.4) * 0.12, Math.sin(angle) * radius)
      })
    },
  }
}
/** The shine around somebody who carries a light. Nothing solid: what is in front of it stays as it is. */
export function aura(): { object: Sprite; show(color: Color, level: number): void } {
  const [color, level] = [uniform(new Color()), uniform(0)]
  const material = new SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending })
  const far = uv().sub(0.5).length().mul(2)
  material.colorNode = color.mul(pow(max(float(1).sub(far), 0), 2.4)).mul(level).mul(sin(time.mul(1.7)).mul(0.06).add(0.94))
  const object = new Sprite(material)
  object.renderOrder = 5
  return { object, show(now, share) { color.value.copy(now); level.value = share; object.visible = share > 0.001 } }
}
export function disposeAll(object: Object3D): void {
  object.removeFromParent()
  object.traverse((child) => {
    // A light holds the map of its shadow.
    if (child instanceof Light) return child.dispose()
    if (!(child instanceof Mesh)) return
    child.geometry.dispose()
    for (const material of [child.material].flat()) if (!material.userData['shared']) material.dispose()
  })
}
