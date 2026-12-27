// A thin line around a scene, on the ground, so that one sees where it ends while the picture goes on.
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicNodeMaterial } from 'three/webgpu'

const WIDE = 0.09
export function edgeLine([width, depth]: readonly [number, number], height: (x: number, y: number) => number): Mesh {
  const at: number[] = []
  /** One square of it, from one point to the next, as two triangles that look up. */
  const piece = (x0: number, y0: number, x1: number, y1: number) => {
    const [nx, ny] = x0 === x1 ? [WIDE, 0] : [0, WIDE]
    const up = (x: number, y: number) => Math.max(0, height(Math.min(width - 0.01, Math.max(0, x)), Math.min(depth - 0.01, Math.max(0, y)))) + 0.04
    const [a, b] = [up(x0, y0), up(x1, y1)]
    at.push(x0 - nx, a, y0 - ny, x0 + nx, a, y0 + ny, x1 + nx, b, y1 + ny, x0 - nx, a, y0 - ny, x1 + nx, b, y1 + ny, x1 - nx, b, y1 - ny)
  }
  for (let x = 0; x < width; x++) { piece(x, 0, x + 1, 0); piece(x, depth, x + 1, depth) }
  for (let y = 0; y < depth; y++) { piece(0, y, 0, y + 1); piece(width, y, width, y + 1) }
  const line = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3)), new MeshBasicNodeMaterial({ color: '#f2b45a', side: 2, transparent: true, opacity: 0.8, depthWrite: false }))
  line.renderOrder = 4
  return line
}
