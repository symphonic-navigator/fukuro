// Things in hands. A weapon has its grip at the origin and points up (+y); a shield faces +z.
import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, Shape, SphereGeometry, TorusGeometry, type BufferGeometry, type Material, type Object3D } from 'three/webgpu'
import { paint, wood } from './materials.ts'

const at = (geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  return mesh
}
const shaft = (length: number, r: number, material: Material, from = -length / 2) => at(new CylinderGeometry(r, r, length, 8), material, 0, from + length / 2)
const flat = (points: [number, number][], depth: number) => {
  const shape = new Shape()
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)))
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)
}
const steel = (glow?: string) => (glow ? paint(glow, { metal: 0.5, rough: 0.25, glow: 0.9 }) : paint('#c3ccd6', { metal: 0.85, rough: 0.28, noise: 0.06 }))
const blade = (length: number, width: number, material: Material, from: number) => at(flat([[-width, 0], [width, 0], [width * 0.8, length * 0.85], [0, length], [-width * 0.8, length * 0.85]], 0.014), material, 0, from)
const grip = () => paint('#3a2618', { rough: 0.9 })
const brass = () => paint('#b98f3e', { metal: 0.8, rough: 0.35 })
const sword = (length: number, width: number, hilt: number, glow?: string) => [
  blade(length, width, steel(glow), hilt * 0.5), at(new BoxGeometry(width * 7, 0.03, 0.035), brass(), 0, hilt * 0.5), shaft(hilt, 0.015, grip()), at(new SphereGeometry(0.024, 10, 8), brass(), 0, -hilt * 0.5),
]
const axeHead = (size: number, glow?: string) => at(flat([[0.01, -0.06], [size * 0.8, -size * 0.75], [size, 0], [size * 0.8, size * 0.75], [0.01, 0.06]], 0.02), steel(glow))

export const WEAPONS = ['sword', 'greatsword', 'falchion', 'dagger', 'axe', 'greataxe', 'hammer', 'club', 'mace', 'flail', 'spear', 'glaive', 'staff', 'bow', 'crossbow', 'sling', 'fishing-rod'] as const
export type WeaponShape = (typeof WEAPONS)[number]
export const SHIELDS = ['round', 'heater', 'tower'] as const
export type ShieldShape = (typeof SHIELDS)[number]
export const TWO_HANDED: ReadonlySet<string> = new Set(['greatsword', 'falchion', 'greataxe', 'spear', 'glaive', 'staff'])

export function weapon(kind: string, glow?: string): Object3D {
  const group = new Group()
  const haft = wood('#6b4a2c')
  switch (kind as WeaponShape) {
    case 'greatsword': group.add(...sword(0.86, 0.036, 0.26, glow)); break
    case 'falchion': group.add(at(flat([[-0.025, 0], [0.02, 0], [0.06, 0.5], [0.03, 0.72], [-0.035, 0.6]], 0.015), steel(glow), 0, 0.12), shaft(0.26, 0.016, grip()), at(new BoxGeometry(0.14, 0.025, 0.04), brass(), 0, 0.12)); break
    case 'dagger': group.add(...sword(0.22, 0.02, 0.1, glow)); break
    case 'axe': { const head = axeHead(0.17, glow); head.position.y = 0.38; group.add(shaft(0.55, 0.015, haft, -0.1), head); break }
    case 'greataxe': {
      const [a, b] = [axeHead(0.26, glow), axeHead(0.26, glow)]
      a.position.y = b.position.y = 0.66
      b.rotation.y = Math.PI
      group.add(shaft(1.1, 0.02, haft, -0.35), a, b)
      break
    }
    case 'hammer': group.add(shaft(0.58, 0.017, haft, -0.1), at(new BoxGeometry(0.21, 0.11, 0.11), steel(glow), 0, 0.44)); break
    case 'club': group.add(at(new CylinderGeometry(0.075, 0.024, 0.75, 9), wood('#5c4128'), 0, 0.28), ...[0.5, 0.42, 0.56].map((y, i) => at(new ConeGeometry(0.014, 0.05, 6).rotateZ(Math.PI / 2), steel(glow), 0.07 * (i % 2 ? -1 : 1), y))); break
    case 'mace': group.add(shaft(0.5, 0.016, haft, -0.1), at(new SphereGeometry(0.062, 8, 6), steel(glow), 0, 0.42), ...[0, 1, 2, 3].map((i) => at(new BoxGeometry(0.17, 0.09, 0.015).rotateY((i * Math.PI) / 4), steel(glow), 0, 0.42))); break
    case 'flail': group.add(shaft(0.45, 0.016, haft, -0.1), at(new CylinderGeometry(0.006, 0.006, 0.16, 5).rotateZ(0.9), steel(), 0.06, 0.39), at(new SphereGeometry(0.058, 9, 7), steel(glow), 0.14, 0.32)); break
    case 'spear': group.add(shaft(1.5, 0.014, haft, -0.6), at(new ConeGeometry(0.032, 0.17, 5).scale(1, 1, 0.45), steel(glow), 0, 0.98)); break
    case 'glaive': group.add(shaft(1.35, 0.016, haft, -0.55), at(flat([[-0.02, 0], [0.03, 0], [0.09, 0.28], [0.03, 0.44], [-0.02, 0.3]], 0.014), steel(glow), 0, 0.8)); break
    case 'staff': group.add(shaft(1.35, 0.018, wood('#5a4632'), -0.55), at(new TorusGeometry(0.05, 0.011, 6, 16, 4.6), haft, 0, 0.84), at(new SphereGeometry(0.032, 10, 8), paint(glow ?? '#8fd6ff', { glow: 2, noise: 0 }), 0, 0.84)); break
    case 'bow': {
      group.add(at(new TorusGeometry(0.36, 0.014, 6, 24, 2.1).rotateZ(-1.05).translate(-0.18, 0, 0), wood('#7a4f2a')), at(new CylinderGeometry(0.003, 0.003, 0.625, 4), paint('#e8e2d0')))
      break
    }
    case 'crossbow': group.add(at(new BoxGeometry(0.045, 0.5, 0.045), haft, 0, 0.12), at(new TorusGeometry(0.2, 0.013, 6, 18, 2).rotateZ(0.57), steel(glow), 0, 0.14)); break
    case 'sling': group.add(at(new CylinderGeometry(0.008, 0.008, 0.35, 5), grip(), 0, -0.15), at(new SphereGeometry(0.03, 8, 6), paint('#8a8478'), 0, -0.33)); break
    case 'fishing-rod': {
      // The line is hooked to the grip, as one carries it, with a red float.
      const line = (from: number, to: number) => { const slack = (y: number) => 0.012 + 0.09 * Math.sin(((y + 0.02) / 1.62) * Math.PI); const [a, b] = [slack(from), slack(to)]; return at(new CylinderGeometry(0.0025, 0.0025, Math.hypot(to - from, b - a), 4).rotateZ(Math.atan2(a - b, to - from)), paint('#d8d2c0', { noise: 0 }), (a + b) / 2, (from + to) / 2) }
      group.add(at(new CylinderGeometry(0.004, 0.015, 1.75, 7), wood('#8a6a3c'), 0, 0.73), shaft(0.24, 0.02, grip(), -0.12), ...Array.from({ length: 8 }, (_, i) => line(-0.02 + i * 0.2025, 0.1825 + i * 0.2025)))
      group.add(at(new SphereGeometry(0.026, 9, 7).scale(1, 1.4, 1), paint('#b5342a', { rough: 0.4 }), 0.075, 0.42), ...[0.62, 1, 1.32].map((y) => at(new TorusGeometry(0.012, 0.003, 5, 9), steel(), 0.012, y)))
      break
    }
    default: group.add(...sword(0.56, 0.026, 0.13, glow))
  }
  return group
}
export function shield(kind: ShieldShape, color: string): Object3D {
  const group = new Group()
  const rim = steel()
  if (kind === 'round') group.add(at(new CylinderGeometry(0.17, 0.17, 0.025, 24).rotateX(Math.PI / 2), paint(color, { rough: 0.6 })), at(new TorusGeometry(0.17, 0.013, 6, 28), rim))
  else {
    const [w, h] = kind === 'tower' ? [0.23, 0.4] : [0.19, 0.25]
    const outline: [number, number][] = kind === 'tower' ? [[-w, h], [w, h], [w, -h * 0.8], [0, -h], [-w, -h * 0.8]] : [[-w, h * 0.9], [0, h], [w, h * 0.9], [w * 0.9, -h * 0.1], [0, -h * 1.15], [-w * 0.9, -h * 0.1]]
    group.add(at(flat(outline.map(([x, y]) => [x * 1.08, y * 1.06]), 0.022), rim), at(flat(outline, 0.036), paint(color, { rough: 0.6 })))
  }
  return group.add(at(new SphereGeometry(0.045, 12, 8).scale(1, 1, 0.6), rim, 0, 0, 0.02))
}
