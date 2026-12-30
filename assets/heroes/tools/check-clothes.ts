// Looks at clothes on eleven bodies in seven poses from four sides, and counts what is wrong. No browser, no graphics chip.
// node tools/check-clothes.ts [name ...] [--write]. The numbers of accepted clothes lie in `clothes-accepted.json`; worse ones make it fail.
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { BodyFile, BodyShaper, bonesOf, Follower, placed, posed, settle, startShape, withShape, type Body, type BodyInfo, type Shape, type Turn, type Turns, type Vec, type WornInfo } from '@fukuro/body'
import sharp from 'sharp'
import { around, see, type Thing } from './look-at.ts'

const files = new URL('../files/', import.meta.url)
const accepted = new URL('./clothes-accepted.json', import.meta.url)
const open = <T extends BodyInfo | WornInfo>(name: string) => new BodyFile<T>(new Uint8Array(readFileSync(new URL(name, files))).buffer)

export const BODIES: Record<string, Shape> = {
  woman: startShape('woman'), man: startShape('man'),
  'heavy woman': withShape(startShape('woman'), { weight: 1.9 }), 'heavy man': withShape(startShape('man'), { weight: 1.9 }),
  'slim woman': withShape(startShape('woman'), { weight: -0.8, muscle: -0.4 }), 'slim man': withShape(startShape('man'), { weight: -0.8, muscle: -0.4 }),
  'curvy woman': withShape(startShape('woman'), { bust: 2.4, hips: 1.9, seat: 1.8, waist: -1.4 }), 'strong man': withShape(startShape('man'), { muscle: 2, shoulders: 1.6, height: 210 }), 'old man': withShape(startShape('man'), { age: 80 }),
  dwarf: withShape(startShape('man'), { height: 138, legs: 0.64, weight: 1.2, muscle: 1.2, shoulders: 1.2 }), halfling: withShape(startShape('woman'), { height: 106, legs: 0.88, weight: 0.2 }),
}
const bend = (axis: Vec, degrees: number): Turn => { const half = (degrees * Math.PI) / 360; return [axis[0] * Math.sin(half), axis[1] * Math.sin(half), axis[2] * Math.sin(half), Math.cos(half)] }
/** A clip at a moment, or turns of single bones. */
export const STANDS: Record<string, [clip: string, at: number] | Record<string, Turn>> = {
  stand: ['idle', 0.5], 'walk 1': ['walk', 0.4], 'walk 2': ['walk', 0.95], 'run 1': ['run', 0.1], 'run 2': ['run', 0.43],
  'arms up': { LeftArm: bend([0, 0, 1], 115), RightArm: bend([0, 0, 1], -115) },
  sit: { LeftUpLeg: bend([1, 0, 0], -95), RightUpLeg: bend([1, 0, 0], -95), LeftLeg: bend([1, 0, 0], 95), RightLeg: bend([1, 0, 0], 95) },
}
/** What can go wrong. In thousandths: of what one sees of the clothes, and `stretched` of their triangles. */
interface Marks { /** Skin that comes through cloth. */ skin: number; /** Cloth from below that comes through the cloth above. */ layers: number; /** Triangles that are more than a centimeter and twice as long as on the body they were made for. */ stretched: number; /** Nothing is drawn there, although something should be. */ holes: number }
const NAMES = ['skin', 'layers', 'stretched', 'holes'] as const
const SIZE = 420

/** Where one sees through somebody. Clothes may be tighter than the body that they hide, so what is missing at the outline is no gap, and neither is the air between arm and body. */
function gaps(now: Int32Array, whole: Int32Array): Uint8Array {
  const result = new Uint8Array(now.length)
  const known = new Uint8Array(now.length)
  for (let start = 0; start < now.length; start++) {
    if (known[start] || now[start]! >= 0) continue
    const area = [start]
    known[start] = 1
    for (let k = 0; k < area.length; k++) {
      const [x, y] = [area[k]! % SIZE, Math.floor(area[k]! / SIZE)]
      for (const [i, j] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const) {
        const at = j * SIZE + i
        if (i < 0 || j < 0 || i >= SIZE || j >= SIZE || known[at] || now[at]! >= 0) continue
        known[at] = 1
        area.push(at)
      }
    }
    if (area.filter((at) => whole[at]! >= 0).length > area.length * 0.7) for (const at of area) result[at] = 1
  }
  return result
}

async function check(name: string): Promise<Record<string, Marks>> {
  const worn = open<WornInfo>(`person-${name}.body`)
  const body = new BodyShaper(open<BodyInfo>('person.body'))
  const [bones, follower] = [bonesOf(body.file.info.skeleton), new Follower(worn)]
  const [skin, cloth] = [body.file, worn]
  const [skinPoint, skinCorners, point, corners] = [skin.raw(skin.info.point), skin.raw(skin.info.triangles), cloth.raw(cloth.info.point), cloth.raw(cloth.info.triangles)]
  const uv = Float32Array.from(cloth.raw(cloth.info.uv), (n) => n / 65535)
  const mask = await sharp(cloth.picture(cloth.info.pictures.mask)).resize(512, 512).removeAlpha().raw().toBuffer()
  const clear = (u: number, v: number) => mask[(Math.min(511, Math.floor(v * 512)) * 512 + Math.min(511, Math.floor(u * 512))) * 3 + 2]! < 128
  // The triangles that the game draws, and those that it could.
  const shows = Uint32Array.from(body.showing([worn]), (c) => skinPoint[c]!)
  const drawn = Uint32Array.from(cloth.raw(cloth.info.seen))
  const name3 = (list: ArrayLike<number>, t: number) => `${list[t * 3]} ${list[t * 3 + 1]} ${list[t * 3 + 2]}`
  const places = new Map(Array.from({ length: corners.length / 3 }, (_, t) => [name3(corners, t), t]))
  const order = Array.from({ length: drawn.length / 3 }, (_, t) => places.get(name3(drawn, t))!)
  const skinTriangles = Uint32Array.from(skinCorners, (c) => skinPoint[c]!)

  const stand = (made: Body, how: (typeof STANDS)[string]) => {
    const turns: Turns = new Map()
    let hips = made.joints['Hips']!
    if (Array.isArray(how)) {
      const clip = skin.info.clips[how[0]]!
      const i = Math.round((how[1] / clip.seconds) * (clip.times.count - 1))
      for (const [bone, slice] of Object.entries(clip.turns)) turns.set(bone, [...skin.numbers(slice).subarray(i * 4, i * 4 + 4)] as unknown as Turn)
      hips = [hips[0], hips[1] * skin.numbers(clip.hips!)[i * 3 + 1]!, hips[2]]
    } else for (const [bone, turn] of Object.entries(how)) turns.set(bone, turn)
    settle(turns, made, bones)
    return { hips, at: placed(bones, made.joints, turns, hips) }
  }
  const usual = cloth.numbers(cloth.info.place)
  const length = (place: ArrayLike<number>, a: number, b: number) => Math.hypot(place[a * 3]! - place[b * 3]!, place[a * 3 + 1]! - place[b * 3 + 1]!, place[a * 3 + 2]! - place[b * 3 + 2]!)
  /** Cloth that one sees on the plain woman in the same pose. */
  const outside = new Map<string, Uint8Array>()
  const result: Record<string, Marks> = {}
  for (const [who, shape] of Object.entries(BODIES)) {
    const made = body.shape(shape)
    const on = follower.on(made).place
    const marks: Marks = { skin: 0, layers: 0, stretched: 0, holes: 0 }
    let shown = 0
    for (const [pose, how] of Object.entries(STANDS)) {
      const { hips, at } = stand(made, how)
      const cloths = posed(on, cloth.raw(cloth.info.bones), cloth.raw(cloth.info.weights), bones, made.joints, at)
      const flesh: Thing & { triangles: Uint32Array } = { place: posed(made.place, skin.raw(skin.info.bones), skin.raw(skin.info.weights), bones, made.joints, at), triangles: skinTriangles }
      const spread = new Float32Array(point.length * 3)
      for (let i = 0; i < point.length; i++) for (let k = 0; k < 3; k++) spread[i * 3 + k] = cloths[point[i]! * 3 + k]!
      const garment: Thing = { place: spread, triangles: corners, uv, clear }
      if (who === 'woman') {
        const seen = new Uint8Array(corners.length / 3)
        for (const to of around(14)) for (const id of see([garment], { to, middle: [hips[0], 0.85, hips[2]], wide: 1.9, size: 640 }).id) if (id >= 0) seen[id] = 1
        // A neighbor of what is seen is no other layer.
        const near = new Uint8Array(cloth.info.points)
        for (let round = 0; round < 2; round++) {
          seen.forEach((it, t) => { if (it) for (let k = 0; k < 3; k++) near[point[corners[t * 3 + k]!]!] = 1 })
          seen.forEach((_, t) => { if ([0, 1, 2].some((k) => near[point[corners[t * 3 + k]!]!])) seen[t] = 1 })
        }
        outside.set(pose, seen)
      }
      for (let t = 0; t < corners.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const) {
        const [i, j] = [point[corners[t + a]!]!, point[corners[t + b]!]!]
        if (length(cloths, i, j) > Math.max(0.012, 2 * length(usual, i, j))) { marks.stretched++; break }
      }
      for (const to of [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]] as Vec[]) {
        const view = { to, middle: [hips[0], 0.85, hips[2]] as Vec, wide: 1.9, size: SIZE }
        const some: [Thing, Thing] = [{ ...garment, triangles: drawn }, { ...flesh, triangles: shows }]
        const [only, now, whole] = [see([some[0]], view), see(some, view), see([garment, flesh], view)]
        const outer = (thing: Thing, t: number): boolean => {
          const [a, b, c] = [0, 1, 2].map((k) => { const p = thing.triangles[t * 3 + k]! * 3; return [thing.place[p]!, thing.place[p + 1]!, thing.place[p + 2]!] as Vec }) as [Vec, Vec, Vec]
          const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as [Vec, Vec]
          return (u[1] * v[2] - u[2] * v[1]) * to[0] + (u[2] * v[0] - u[0] * v[2]) * to[1] + (u[0] * v[1] - u[1] * v[0]) * to[2] < 0
        }
        const through = gaps(now.id, whole.id)
        const [many, all] = [drawn.length / 3, corners.length / 3]
        for (let i = 0; i < now.id.length; i++) {
          const [id, below, full] = [now.id[i]!, only.id[i]!, whole.id[i]!]
          if (full < 0) continue
          // One looks through it, or into the inside of it, where the whole body would be.
          if (id < 0 && !through[i]) continue
          if (id < 0 || (full >= all && whole.far[i]! < now.far[i]! - 0.03 && !outer(some[id < many ? 0 : 1], id < many ? id : id - many))) { marks.holes++; continue }
          if (id < many) { shown++; if (!outside.get(pose)![order[id]!]) marks.layers++ }
          // Skin close in front of cloth whose outer side one would see. Behind an open collar one sees the inner side.
          else if (below >= 0 && now.far[i]! - only.far[i]! > -0.025 && outer(some[0], below)) marks.skin++
        }
      }
    }
    const share = (n: number) => Math.round((n / shown) * 10000) / 10
    result[who] = { skin: share(marks.skin), layers: share(marks.layers), stretched: Math.round((marks.stretched / (corners.length / 3) / Object.keys(STANDS).length) * 10000) / 10, holes: share(marks.holes) }
  }
  return result
}

const [names, write] = [process.argv.slice(2).filter((it) => !it.startsWith('--')), process.argv.includes('--write')]
if (names.length === 1 && process.send) {
  const answer = await check(names[0]!)
  process.send!(answer, undefined, {}, () => process.disconnect?.())
} else if (!existsSync(new URL('person.body', files))) console.log('There are no files of bodies here, so there is nothing to check.')
else {
  const kinds = names.length > 0 ? names : readdirSync(files).flatMap((file) => { const name = /^person-(.+)\.body$/.exec(file)?.[1]; return name && open<WornInfo>(file).info.kind === 'clothes' ? [name] : [] })
  const before = existsSync(accepted) ? (JSON.parse(readFileSync(accepted, 'utf8')) as Record<string, Record<string, Marks>>) : {}
  const found = Object.fromEntries(await Promise.all(kinds.map((name) => new Promise<[string, Record<string, Marks>]>((done, failed) => {
    const child = spawn(process.execPath, [import.meta.filename, name], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
    child.on('message', (message) => done([name, message as Record<string, Marks>]))
    child.on('exit', (code) => { if (code) failed(new Error(`${name} could not be checked`)) })
  }))))
  let worse = 0
  for (const [name, bodies] of Object.entries(found)) {
    console.log(`\n${name.padEnd(14)}${NAMES.map((it) => it.padStart(11)).join('')}`)
    for (const [who, marks] of Object.entries(bodies)) {
      const old = before[name]?.[who]
      const cells = NAMES.map((it) => { const bad = old !== undefined && marks[it] > old[it] * 1.15 + 0.5; if (bad) worse++; return `${bad ? '!' : ''}${marks[it]}‰`.padStart(11) })
      console.log(`${who.padEnd(14)}${cells.join('')}`)
    }
  }
  if (write) writeFileSync(accepted, `${JSON.stringify({ ...before, ...found }, null, 1).replace(/\{\n\s+("skin[^}]*?)\n\s+\}/g, (_, inner: string) => `{ ${inner.replace(/\n\s+/g, ' ')} }`)}\n`)
  else if (worse > 0) { console.log(`\n${worse} numbers are worse than those of the accepted clothes.`); process.exit(1) }
}
