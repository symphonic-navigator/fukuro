// The ground of several regions side by side: landscapes, plain floors and hills, drawn as one.
import type { Hill } from '@fukuro/world'
import { BoxGeometry, Group, Mesh, PointLight, type PerspectiveCamera } from 'three/webgpu'
import type { Catalog, FloorAsset, LandAsset, LandScape } from './catalog.ts'
import { disposeAll } from './effects.ts'
import { FOOT } from './actors.ts'
import { hillsIn, unitsAt } from './hills.ts'

/** A `land` that begins like this goes on with a description as JSON: `JoinedGround` in the package crpg. */
export const JOINED = 'joined '
type At = [number, number]
interface Piece { at: At; size: At; floor: string; land?: string }
interface Rect { at: At; size: At }

/** What is left of a rectangle when others are cut out of it. */
export function leftOver([width, height]: readonly [number, number], out: readonly Rect[]): Rect[] {
  const edges = (far: number, axis: 0 | 1) => [...new Set([0, far, ...out.flatMap(({ at, size }) => [at[axis], at[axis] + size[axis]])])].filter((n) => n >= 0 && n <= far).sort((a, b) => a - b)
  const [xs, ys] = [edges(width, 0), edges(height, 1)]
  const rows: Rect[] = []
  for (const [j, y] of ys.slice(0, -1).entries()) for (const [i, x] of xs.slice(0, -1).entries()) {
    if (out.some(({ at, size }) => x >= at[0] && x < at[0] + size[0] && y >= at[1] && y < at[1] + size[1])) continue
    const [wide, deep] = [xs[i + 1]! - x, ys[j + 1]! - y]
    const last = rows.at(-1)
    if (last && last.at[1] === y && last.at[0] + last.size[0] === x) last.size[0] += wide
    else rows.push({ at: [x, y], size: [wide, deep] })
  }
  return rows
}

/** A landscape that does not know where it lies would be drawn in the wrong place. Then the floor has to do. */
const drawn = ({ asset, at }: { asset?: LandAsset | undefined; at: At }) => asset !== undefined && (asset.anywhere === true || (at[0] === 0 && at[1] === 0))
/** Undefined if one of the landscapes is not there. */
export function joinedLand(id: string, catalog: Catalog): LandAsset | undefined {
  const { floor, size, regions, hills = [] } = JSON.parse(id.slice(JOINED.length)) as { floor: string; size: At; regions: Piece[]; hills?: Hill[] }
  const pieces = regions.map((it) => ({ ...it, asset: it.land === undefined ? undefined : catalog.land(it.land) }))
  if (pieces.some((it) => it.land !== undefined && !it.asset)) return undefined
  /** The landscape at a place, and where that is on it. Whoever builds the ground asks this for every bit of it. */
  const pieceAt = (x: number, y: number) => pieces.find(({ at, size: [width, height] }) => x >= at[0] && y >= at[1] && x < at[0] + width && y < at[1] + height)
  const on = <T>(x: number, y: number, ask: (land: LandAsset, x: number, y: number) => T, otherwise: T): T => {
    const piece = pieceAt(x, y)
    return piece?.asset ? ask(piece.asset, x - piece.at[0], y - piece.at[1]) : otherwise
  }
  const parts: Record<string, string[]> = Object.assign({}, ...pieces.map((it) => it.asset?.parts ?? {}))
  return {
    id, name: 'Several regions', group: 'land', size, parts,
    blocks: (x, y) => on(x, y, (land, i, j) => land.blocks(i, j), 'none'),
    rough: (x, y) => on(x, y, (land, i, j) => land.rough(i, j), false),
    height: (x, y) => on(x, y, (land, i, j) => land.height(i, j), unitsAt(hills, x, y)),
    rise: (x, y) => on(x, y, (land, i, j) => land.rise?.(i, j) ?? 0, 0),
    surface: (x, y) => { const piece = pieceAt(x, y); return piece?.asset?.surface?.(x - piece.at[0], y - piece.at[1]) ?? (catalog.get(piece?.floor ?? floor, 'floor'))?.surface },
    plain: (x, y) => on(x, y, () => false, true),
    top: Math.max(0, ...hills.map((it) => it.height * FOOT)),
    shelter: (x, y) => on(x, y, (land, i, j) => land.shelter?.(i, j) ?? false, false),
    glow: (x, y) => on(x, y, (land, i, j) => land.glow?.(i, j) ?? DARK, DARK),
    seats: Object.fromEntries(pieces.flatMap(({ at, asset }) => Object.entries(asset?.seats ?? {}).map(([name, seats]) => [name, seats.map((seat) => ({ ...seat, at: [seat.at[0] + at[0], seat.at[1] + at[1]] as const }))]))),
    lamps: pieces.flatMap(({ at, asset }) => (asset?.lamps ?? []).map((lamp) => ({ ...lamp, at: [lamp.at[0] + at[0], lamp.at[1] + at[1]] as At }))),
    build(quality) {
      const [object, plain] = [new Group(), new Group()]
      object.add(plain)
      const slabs = [...pieces.filter((it) => !drawn(it)), ...leftOver(size, pieces).map((rect) => ({ ...rect, floor }))]
      for (const { at: [x, y], size: [width, height], floor: name } of slabs) {
        const floors = catalog.list('floor') as FloorAsset[]
        const asset = catalog.get(name, 'floor') ?? floors[0]
        if (!asset) continue
        const material = asset.build()
        const { meshes, flat } = hillsIn(hills, [x, y, x + width, y + height], material, () => (floors.find((it) => it.cliffs) ?? asset).build())
        if (meshes.length > 0) {
          plain.add(...meshes)
          for (const { at: [i, j], size: [w, h] } of flat) {
            const slab = new Mesh(new BoxGeometry(w, 0.4, h).translate(i + w / 2, -0.2, j + h / 2), material)
            slab.receiveShadow = true
            plain.add(slab)
          }
          continue
        }
        const slab = new Mesh(new BoxGeometry(width, 0.4, height).translate(x + width / 2, -0.2, y + height / 2), material)
        slab.receiveShadow = true
        plain.add(slab)
      }
      const scapes = pieces.flatMap((piece) => {
        const { asset, at } = piece
        if (!asset || !drawn(piece)) return []
        const scape = asset.build(quality, at)
        scape.object.position.x += at[0]
        scape.object.position.z += at[1]
        object.add(scape.object)
        return [{ scape, at, parts: asset.parts ?? {}, eye: null as PerspectiveCamera | null, lamps: [] as PointLight[] }]
      })
      return {
        object,
        // There is one sky over all of them.
        get around() { return scapes.find(({ scape }) => scape.around)?.scape.around },
        update(now, camera, lamps, people = []) {
          for (const it of scapes) {
            const [x, y] = it.at
            if (x === 0 && y === 0) { it.scape.update(now, camera, lamps, people); continue }
            // Counted from its own corner, as if it lay alone in the world.
            const eye = (it.eye ??= camera.clone())
            eye.copy(camera, false)
            eye.position.set(camera.position.x - x, camera.position.y, camera.position.z - y)
            eye.updateMatrixWorld()
            while (it.lamps.length < lamps.length) it.lamps.push(new PointLight())
            const near = lamps.map((lamp, i) => { const own = it.lamps[i]!; own.position.set(lamp.position.x - x, lamp.position.y, lamp.position.z - y); own.color.copy(lamp.color); return Object.assign(own, { intensity: lamp.intensity, distance: lamp.distance, decay: lamp.decay }) })
            it.scape.update(now, eye, near, people.map((who) => ({ ...who, x: who.x - x, y: who.y - y })))
          }
        },
        resize(share) { for (const { scape } of scapes) scape.resize?.(share) },
        setParts(states) { for (const { scape, parts: own } of scapes) scape.setParts?.(Object.fromEntries(Object.entries(states).filter(([part]) => part in own))) },
        setSky(light) { for (const { scape } of scapes) scape.setSky?.(light) },
        files() {
          const each = scapes.map(({ scape }) => scape.files?.() ?? { all: 0, coming: 0 })
          return { all: each.reduce((sum, it) => sum + it.all, 0), coming: each.reduce((sum, it) => sum + it.coming, 0) }
        },
        dispose() {
          for (const { scape } of scapes) scape.dispose()
          disposeAll(plain)
        },
      } satisfies LandScape
    },
  }
}
const DARK: { light: [number, number, number]; from: [number, number, number] } = { light: [0, 0, 0], from: [0, 1, 0] }
