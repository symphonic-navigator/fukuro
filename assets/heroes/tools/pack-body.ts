// Makes the files of the body, its clothes and its hair from a study in the style of "Character forge": a folder with `model.js` and `data/`.
// node tools/pack-body.ts <folder of the study> <woman.glb with clips> <man.glb with clips> <folder for the files>
// Each piece of clothing and hair is a program of its own, so that all processors help. With names behind the folder it makes only those, and `body` for the body.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { NodeIO, type Animation, type Node as Bone } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { BodyFile, BodyShaper, bonesOf, FileWriter, Follower, placed, posed, settle, startShape, withShape, type Body, type BodyInfo, type Simple, type Turns, type Vec, type WornInfo } from '@fukuro/body'
import { MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { ageing, faceMarks, HIGH, WIDE, type Landmarks } from './face-marks.ts'
import { fist } from './fist.ts'
import { around, see, type Thing } from './look-at.ts'
import { shaveSide } from './shave-side.ts'
import { toStill } from './transfer.ts'
import { tuckIn } from './tuck-in.ts'

const [study, womanFile, manFile, out, ...only] = process.argv.slice(2)
if (!study || !womanFile || !manFile || !out) throw new Error('node tools/pack-body.ts <folder of the study> <woman.glb with clips> <man.glb with clips> <folder for the files>')
mkdirSync(out, { recursive: true })

/** How the things of the study are called in the game. The first word is the kind. */
const NAMES: Record<string, string> = { O1: 'traveller', O2: 'leather', O3: 'mage-coat', O4: 'flame-coat', O5: 'doublet', O6: 'cowl', O7: 'ragged-shawl', H1: 'tousled', H2: 'wavy', H3: 'half-up', H4: 'topknot', S3: 'sidecut' }
/** Triangles for clothes, hair, head and the rest of the body. */
const BUDGET: Record<Simple, { clothes: number; hair: number; head: number; body: number }> = { middle: { clothes: 11000, hair: 6500, head: 3600, body: 1800 }, far: { clothes: 5200, hair: 2000, head: 1100, body: 700 } }

// ---- the study ----

/** Where numbers lie in the study. `own`: they were made here. */
export interface Ref { o: number; n: number; t: 'i8' | 'u8' | 'i16' | 'u16' | 'u32' | 'f32'; s?: number; own?: ArrayLike<number> }
interface StudySkin { n: number; weld: Ref; uv: Ref; idx: Ref; ji: Ref; jw: Ref }
interface StudyWorn extends StudySkin { F: Ref; bi: Ref; bw: Ref; avg: Vec[]; body: Ref; /** Whose pictures it has, if not its own. */ from?: string; shaved?: number }
interface Study {
  shapes: Record<string, { i: Ref; F: Ref; M: Ref }>
  land: Record<'F' | 'M', Landmarks>
  joints: { names: string[]; parent: number[]; F: Vec[]; M: Vec[] }
  avg: Record<'F' | 'M', Record<'skin' | 'iris' | 'brow' | 'cloth', Vec>>
  outfits: Record<string, StudyWorn>
  hair: Record<string, StudyWorn>
  body: StudySkin & { F: Ref; M: Ref; regi: Ref; regw: Ref }
}
const text = readFileSync(join(study, 'model.js'), 'utf8')
const model = JSON.parse(text.slice(text.indexOf('=') + 1, text.indexOf(';\nexport const D'))) as Study
const packed = gunzipSync(Buffer.from(text.slice(text.indexOf('D="') + 3, text.lastIndexOf('"')), 'base64'))
const raw = packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.length)
const KINDS = { i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array }
const get = (ref: Ref): Float32Array => { const a = plain(ref); return Float32Array.from(a, (n: number) => n * (ref.s ?? 1)) }
const plain = (ref: Ref) => (ref.own ? KINDS[ref.t].from(ref.own) : new KINDS[ref.t](raw, ref.o, ref.n))
const picture = (name: string) => join(study, 'data', `${name}.webp`)
const pixels = async (name: string, size: number) => (await sharp(picture(name)).resize(size, size).removeAlpha().raw().toBuffer())
const webp = (data: Buffer, size: number, quality = 88) => sharp(data, { raw: { width: size, height: size, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer()
const smaller = (name: string, size: number, quality: number) => sharp(picture(name)).resize(size, size).removeAlpha().webp({ quality, effort: 6 }).toBuffer()

const skinOf = (writer: FileWriter, it: StudySkin) => ({ points: it.n, point: writer.put(plain(it.weld), 'u16'), uv: writer.put(plain(it.uv), 'u16'), triangles: writer.put(plain(it.idx), 'u16'), bones: writer.put(plain(it.ji), 'u8'), weights: writer.put(plain(it.jw), 'u8') })
const save = (name: string, data: Uint8Array) => { writeFileSync(join(out, name), data); console.log(`${name}: ${(data.length / 1e6).toFixed(2)} MB`) }

// ---- the body ----

const names = model.joints.names
const [woman, man] = [get(model.body.F), get(model.body.M)]
const [joint, weight] = [plain(model.body.ji), plain(model.body.jw)]
/** The hand and how it closes, on both sides. */
function fists() {
  const left = names.indexOf('LeftHand')
  const moved = (side: 1 | -1) => {
    const bone = names.indexOf(side === 1 ? 'LeftHand' : 'RightHand')
    const hand: number[] = []
    for (let i = 0; i < model.body.n; i++) for (let k = 0; k < 4; k++) if (joint[i * 4 + k] === bone && weight[i * 4 + k]! > 60) hand.push(i)
    // The right hand is looked at in a mirror.
    const seen = (from: Float32Array) => Float32Array.from(from, (n, i) => (i % 3 === 0 ? n * side : n))
    const [hers, his] = [fist(hand, seen(woman), model.joints.F[left]!, seen(woman), model.joints.F[left]!), fist(hand, seen(woman), model.joints.F[left]!, seen(man), model.joints.M[left]!)]
    const points = [...new Set([...hers.moves.keys(), ...his.moves.keys()])].sort((a, b) => a - b)
    const flat = (moves: Map<number, Vec>) => points.flatMap((i) => { const [x, y, z] = moves.get(i) ?? [0, 0, 0]; return [x * side, y, z] })
    return { points, woman: flat(hers.moves), man: flat(his.moves), grips: [hers.grip, his.grip].map((grip) => Object.fromEntries(Object.entries(grip).map(([key, [x, y, z]]) => [key, [x * side, y, z]]))) as unknown as [BodyInfo['grip']['woman'], BodyInfo['grip']['man']] }
  }
  return { right: moved(-1), left: moved(1) }
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const [womanDoc, manDoc] = [await io.read(womanFile), await io.read(manFile)]
/** The body in the middle between both, for which the clips are made. */
const middle = Object.fromEntries(names.map((name, i) => [name, model.joints.F[i]!.map((n, k) => (n + model.joints.M[i]![k]!) / 2) as Vec]))

async function packBody() {
  const writer = new FileWriter()
  const { right, left } = fists()
  const sparse = (points: ArrayLike<number>, hers: ArrayLike<number>, his: ArrayLike<number>) => {
    const most = Math.max(...Array.from(hers, Math.abs), ...Array.from(his, Math.abs)) / 32000
    return { points: writer.put(points, 'u16'), woman: writer.put(hers, 'i16', most), man: writer.put(his, 'i16', most) }
  }
  const clips: BodyInfo['clips'] = {}
  const clip = (doc: typeof womanDoc, from: string, name: string) => {
    const old = doc.getRoot().listAnimations().find((it) => it.getName() === from) as Animation
    const bones = new Map<string, Bone>(doc.getRoot().listNodes().map((node) => [node.getName(), node]))
    const { seconds, times, turns, hips } = toStill(old, bones, middle)
    clips[name] = { seconds, times: writer.put(times, 'f32'), turns: Object.fromEntries([...turns].map(([bone, values]) => [bone, writer.put(values, 'i16', 1 / 32000)])), hips: writer.put(hips, 'f32') }
  }
  for (const it of womanDoc.getRoot().listAnimations()) clip(womanDoc, it.getName(), it.getName())
  clip(manDoc, 'idle', 'idle-man')

  const SIZE = 1024
  const [clothF, clothM, faceF, faceM] = await Promise.all(['Fm', 'Mm', 'Fk', 'Mk'].map((name) => pixels(name, SIZE)))
  const [cloth, face] = [Buffer.alloc(SIZE * SIZE * 3), Buffer.alloc(SIZE * SIZE * 3)]
  let far = 0
  for (let i = 0; i < SIZE * SIZE * 3; i += 3) {
    cloth[i] = clothF![i]!; cloth[i + 1] = clothM![i]!; cloth[i + 2] = Math.max(clothF![i + 1]!, clothM![i + 1]!)
    face[i] = clothF![i + 2]!; face[i + 1] = clothM![i + 2]!; face[i + 2] = Math.max(faceF![i]!, faceM![i]!)
    if (Math.abs(clothF![i + 1]! - clothM![i + 1]!) > 60 || Math.abs(faceF![i]! - faceM![i]!) > 60) far++
  }
  if (far > 200) console.warn(`the eyes of woman and man lie in other places of the picture (${far} pixels)`)
  const [oldWoman, oldMan] = [ageing(woman, model.land.F), ageing(man, model.land.M)]
  const older = Array.from({ length: model.body.n }, (_, i) => i).filter((i) => [0, 1, 2].some((k) => Math.abs(oldWoman[i * 3 + k]!) + Math.abs(oldMan[i * 3 + k]!) > 2e-5))
  const of = (moves: Float32Array) => older.flatMap((i) => [moves[i * 3]!, moves[i * 3 + 1]!, moves[i * 3 + 2]!])
  const { wrinkles, marks } = faceMarks(model.land.F)
  const drawn = async (data: Buffer) => writer.picture(await sharp(data, { raw: { width: WIDE, height: HIGH, channels: 3 } }).webp({ quality: 86, effort: 6, smartSubsample: true }).toBuffer())
  const info: BodyInfo = {
    kind: 'body', version: 1, ...skinOf(writer, model.body), woman: writer.put(woman, 'i16', model.body.F.s), man: writer.put(man, 'i16', model.body.M.s),
    shapes: { ...Object.fromEntries(Object.entries(model.shapes).map(([key, it]) => [key, { points: writer.put(plain(it.i), 'u16'), woman: writer.put(get(it.F), 'i8', it.F.s), man: writer.put(get(it.M), 'i8', it.M.s) }])), age: sparse(older, of(oldWoman), of(oldMan)), fistRight: sparse(right.points, right.woman, right.man), fistLeft: sparse(left.points, left.woman, left.man) },
    skeleton: { names, parents: model.joints.parent, woman: model.joints.F, man: model.joints.M, around: writer.put(plain(model.body.regi), 'u16'), share: writer.put(plain(model.body.regw), 'u16') },
    grip: { woman: right.grips[0], man: right.grips[1] },
    usual: { woman: model.avg.F, man: model.avg.M }, clips, simple: {},
    pictures: {
      womanColor: writer.picture(readFileSync(picture('Fc'))), manColor: writer.picture(readFileSync(picture('Mc'))), womanNormal: writer.picture(await smaller('Fn', 1024, 88)), manNormal: writer.picture(await smaller('Mn', 1024, 88)),
      cloth: writer.picture(await webp(cloth, SIZE)), face: writer.picture(await webp(face, SIZE)), wrinkles: await drawn(wrinkles), marks: await drawn(marks),
    },
  }
  return { writer, info }
}

// ---- what is worn ----

await MeshoptSimplifier.ready
/** Fewer triangles of a surface. Points stay where they are; some are no longer used. */
function simpler(place: Float32Array, normal: Float32Array, point: ArrayLike<number>, uv: ArrayLike<number>, triangles: Uint32Array, count: number, { border = false, about = 0.35 } = {}): Uint32Array {
  if (triangles.length / 3 <= count) return triangles
  const corners = point.length
  const [at, more] = [new Float32Array(corners * 3), new Float32Array(corners * 5)]
  for (let i = 0; i < corners; i++) {
    for (let k = 0; k < 3; k++) { at[i * 3 + k] = place[point[i]! * 3 + k]!; more[i * 5 + k] = normal[point[i]! * 3 + k]! }
    more[i * 5 + 3] = uv[i * 2]! / 65535
    more[i * 5 + 4] = uv[i * 2 + 1]! / 65535
  }
  const make = (error: number) => MeshoptSimplifier.simplifyWithAttributes(triangles, at, 3, more, 5, [about, about, about, 0.6, 0.6], null, count * 3, error, border ? ['LockBorder'] : [])[0]
  const result = make(1)
  if (border || result.length / 3 < count * 2.6) return result
  // Many small pieces of the picture, as strands of hair have, cannot get simpler alone. So they are put together where they touch, and each corner takes the place of the picture that fits the others best.
  const welded = Uint32Array.from(triangles, (corner) => point[corner]!)
  const [joined] = MeshoptSimplifier.simplifyWithAttributes(welded, place, 3, normal, 3, [about, about, about], null, count * 3, 1, [])
  const same = new Map<number, number[]>()
  for (const corner of new Set(triangles)) same.set(point[corner]!, [...same.get(point[corner]!) ?? [], corner])
  const apart = (a: number, b: number) => Math.hypot(uv[a * 2]! - uv[b * 2]!, uv[a * 2 + 1]! - uv[b * 2 + 1]!)
  const list: number[] = []
  for (let t = 0; t < joined.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => same.get(joined[t + k]!)!) as [number[], number[], number[]]
    let [best, least] = [[a[0]!, b[0]!, c[0]!], Infinity]
    for (const i of a) for (const j of b) for (const k of c) { const all = apart(i, j) + apart(j, k) + apart(k, i); if (all < least) [best, least] = [[i, j, k], all] }
    list.push(...best)
  }
  return Uint32Array.from(list)
}
/** One body in one pose, for the search for what can be seen. */
interface Stand { body: Body; turns: Turns; hips: Vec }
function stands(body: BodyShaper): Stand[] {
  const shapes = [startShape('woman'), withShape(startShape('man'), {}), withShape(startShape('woman'), { weight: 1.2, bust: 0.8 })]
  const bones = bonesOf(body.file.info.skeleton)
  return shapes.flatMap((shape) => {
    const made = body.shape(shape)
    return [null, ['walk', 0.3], ['run', 0.1], ['run', 0.43], ['swing', 1.2]].map((use) => {
      const turns: Turns = new Map()
      let hips = made.joints['Hips']!
      if (use) {
        const [name, at] = use as [string, number]
        const clip = body.file.info.clips[name]!
        const i = Math.round((at / clip.seconds) * (clip.times.count - 1))
        for (const [bone, slice] of Object.entries(clip.turns)) turns.set(bone, [...body.file.numbers(slice).subarray(i * 4, i * 4 + 4)] as unknown as [number, number, number, number])
        const move = body.file.numbers(clip.hips!)
        hips = [hips[0], hips[1] * move[i * 3 + 1]!, hips[2]]
      }
      settle(turns, made, bones)
      return { body: made, turns, hips }
    })
  })
}
/** Which triangles of something worn one sees from anywhere around it, as it lies in the study. */
function shownOf(source: StudyWorn, mask: Uint8Array): Uint8Array {
  const [place, point, uv, triangles] = [get(source.F), plain(source.weld), Float32Array.from(plain(source.uv), (n) => n / 65535), Uint32Array.from(plain(source.idx))]
  const spread = new Float32Array(point.length * 3)
  for (let i = 0; i < point.length; i++) for (let k = 0; k < 3; k++) spread[i * 3 + k] = place[point[i]! * 3 + k]!
  const clear = (u: number, v: number) => mask[(Math.min(1023, Math.floor(v * 1024)) * 1024 + Math.min(1023, Math.floor(u * 1024))) * 3 + 2]! < 128
  const hits = new Uint32Array(triangles.length / 3)
  for (const to of around(26)) for (const id of see([{ place: spread, triangles, uv, clear }], { to, middle: [0, 0.85, 0], wide: 1.9, size: 1200 }).id) if (id >= 0) hits[id]!++
  // What only peeks out somewhere, as a shirt does in an armhole, may go below as well. In the open, a triangle would be seen from half of the sides, and there at half its size.
  const areas = new Float32Array(hits.length)
  const shown = Uint8Array.from(hits, (hit, t) => {
    const [a, b, c] = [0, 1, 2].map((k) => { const p = triangles[t * 3 + k]! * 3; return [spread[p]!, spread[p + 1]!, spread[p + 2]!] }) as [Vec, Vec, Vec]
    const [u, v] = [b.map((n, k) => n - a[k]!), c.map((n, k) => n - a[k]!)] as [number[], number[]]
    const area = Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2
    areas[t] = area
    return hit > 0.3 * area * (1200 / 1.9) ** 2 * 26 / 4 ? 1 : 0
  })
  // A patch smaller than a coin with nothing around it that one sees is the shirt coming through a worn spot of the vest.
  const at = new Map<number, number[]>()
  const corners = (t: number) => [0, 1, 2].map((k) => point[triangles[t * 3 + k]!]!)
  shown.forEach((it, t) => { if (it) for (const p of corners(t)) at.set(p, [...at.get(p) ?? [], t]) })
  const known = new Uint8Array(shown.length)
  for (let first = 0; first < shown.length; first++) {
    if (!shown[first] || known[first]) continue
    const patch = [first]
    known[first] = 1
    for (let i = 0; i < patch.length; i++) for (const p of corners(patch[i]!)) for (const t of at.get(p)!) if (!known[t]) { known[t] = 1; patch.push(t) }
    if (patch.reduce((sum, t) => sum + areas[t]!, 0) < 0.0006) for (const t of patch) shown[t] = 0
  }
  return shown
}
async function packWorn(name: string, kind: WornInfo['kind'], source: StudyWorn, body: BodyShaper): Promise<BodyFile<WornInfo>> {
  const writer = new FileWriter()
  const id = source.from ?? name
  const mask = await pixels(`${id}m`, 1024)
  const tidy = kind === 'clothes' ? tuckIn(get(source.F), plain(source.weld), plain(source.idx), shownOf(source, mask)) : { place: get(source.F), tucked: 0 }
  if (tidy.tucked) console.log(`${NAMES[name]}: ${Math.round(tidy.tucked * 100)} percent lie below other cloth and go deeper`)
  const info: WornInfo = {
    kind, version: 1, name: NAMES[name]!, ...(source.shaved ? { shaved: source.shaved } : {}), ...skinOf(writer, source), place: writer.put(tidy.place, 'i16', source.F.s), near: writer.put(plain(source.bi), 'u16'), share: writer.put(plain(source.bw), 'u8'),
    shows: writer.put(plain(source.body), 'u8'), usual: source.avg, seen: { at: 0, count: 0, as: 'u16' }, simple: { middle: { at: 0, count: 0, as: 'u16' }, far: { at: 0, count: 0, as: 'u16' } },
    pictures: {
      color: writer.picture(await smaller(`${id}c`, kind === 'hair' ? 1024 : 2048, 86)), normal: writer.picture(await smaller(`${id}n`, 1024, 86)), mask: writer.picture(await smaller(`${id}m`, 1024, 88)),
      ...(kind === 'clothes' ? { metal: writer.picture(readFileSync(picture(`${id}r`))) } : {}),
    },
  }
  const first = new BodyFile<WornInfo>(writer.file(info).buffer)
  const follower = new Follower(first)
  const [triangles, uv, point] = [first.raw(info.triangles), first.raw(info.uv), first.raw(info.point)]
  const bones = bonesOf(body.file.info.skeleton)
  const clear = (u: number, v: number) => mask[(Math.min(1023, Math.floor(v * 1024)) * 1024 + Math.min(1023, Math.floor(u * 1024))) * 3 + 2]! < 128
  const share = Float32Array.from(uv, (n) => n / 65535)
  const hits = new Uint32Array(triangles.length / 3)
  const shows = body.showing([first])
  const [bodyPoint, bodyInfo] = [body.file.raw(body.file.info.point), body.file.info]
  const bodyTriangles = Uint32Array.from(shows, (corner) => bodyPoint[corner]!)
  for (const { body: made, turns, hips } of stands(body)) {
    const stand = placed(bones, made.joints, turns, hips)
    const cloth = posed(follower.on(made).place, first.raw(info.bones), first.raw(info.weights), bones, made.joints, stand)
    const spread = new Float32Array(point.length * 3)
    for (let i = 0; i < point.length; i++) for (let k = 0; k < 3; k++) spread[i * 3 + k] = cloth[point[i]! * 3 + k]!
    const things: Thing[] = [{ place: spread, triangles, uv: share, clear }, { place: posed(made.place, body.file.raw(bodyInfo.bones), body.file.raw(bodyInfo.weights), bones, made.joints, stand), triangles: bodyTriangles }]
    const half: Vec = kind === 'hair' ? [stand.get('Head')!.at[0], stand.get('Head')!.at[1] - 0.05, stand.get('Head')!.at[2]] : [hips[0], 0.85, hips[2]]
    for (const to of around(kind === 'hair' ? 18 : 26)) for (const id of see(things, { to, middle: half, wide: kind === 'hair' ? 0.8 : 1.9, size: 640 }).id) if (id >= 0 && id < hits.length) hits[id]!++
  }
  // What is seen, and whatever touches it.
  const touched = new Uint8Array(info.points)
  hits.forEach((hit, t) => { if (hit) for (let k = 0; k < 3; k++) touched[point[triangles[t * 3 + k]!]!] = 1 })
  const seen: number[] = []
  hits.forEach((_, t) => { const three = [0, 1, 2].map((k) => triangles[t * 3 + k]!); if (three.some((c) => touched[point[c]!]) && (hits[t] || three.every((c) => touched[point[c]!]))) seen.push(...three) })
  // With fewer triangles the lower one of two layers that nearly touch would come through the upper one, because both get coarser. So what one hardly sees is left out there.
  const size = first.numbers(info.place)
  const mostly = (t: number) => {
    const [a, b, c] = [0, 1, 2].map((k) => { const p = point[triangles[t * 3 + k]!]! * 3; return [size[p]!, size[p + 1]!, size[p + 2]!] }) as [number[], number[], number[]]
    const [u, v] = [b.map((n, k) => n - a[k]!), c.map((n, k) => n - a[k]!)]
    const area = Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!) / 2
    return hits[t]! > 0.1 * area * PIXELS
  }
  const upper: number[] = []
  const PIXELS = (kind === 'hair' ? (640 / 0.8) ** 2 * 18 : (640 / 1.9) ** 2 * 26) * 15 / 2
  const open = new Uint8Array(info.points)
  hits.forEach((_, t) => { if (mostly(t)) for (let k = 0; k < 3; k++) open[point[triangles[t * 3 + k]!]!] = 1 })
  hits.forEach((_, t) => { const three = [0, 1, 2].map((k) => triangles[t * 3 + k]!); if (three.every((c) => open[point[c]!])) upper.push(...three) })
  const rest = { place: first.numbers(info.place), normal: follower.on({ moved: new Float32Array(body.file.info.points * 3) }).normal }
  const lists = (['middle', 'far'] as const).map((level) => simpler(rest.place, rest.normal, point, uv, Uint32Array.from(upper), BUDGET[level][kind]))
  info.seen = writer.put(seen, 'u16')
  info.simple = { middle: writer.put(lists[0]!, 'u16'), far: writer.put(lists[1]!, 'u16') }
  console.log(`${info.name}: ${triangles.length / 3} triangles, seen ${seen.length / 3}, mostly ${upper.length / 3}, middle ${lists[0]!.length / 3}, far ${lists[1]!.length / 3}`)
  const file = writer.file(info)
  save(`person-${info.name}.body`, file)
  return new BodyFile<WornInfo>(file.buffer)
}

model.hair['S3'] = shaveSide({ hair: model.hair['H3']!, skin: { place: woman, point: plain(model.body.weld), triangles: plain(model.body.idx) }, get, plain })
const { writer, info } = await packBody()
const shaper = new BodyShaper(new BodyFile<BodyInfo>(writer.file(info).buffer))
const all = [...Object.entries(model.outfits).map(([id, source]) => ({ id, source, kind: 'clothes' as const })), ...Object.entries(model.hair).map(([id, source]) => ({ id, source, kind: 'hair' as const }))]
for (const { id, source, kind } of all) if (only.includes(NAMES[id]!)) await packWorn(id, kind, source, shaper)
if (only.length > 0 && !only.includes('body')) process.exit(0)
if (only.length === 0) {
  const again = (name: string) => new Promise<void>((done, failed) => spawn(process.execPath, [...process.argv.slice(1), name], { stdio: 'inherit' }).on('exit', (code) => (code === 0 ? done() : failed(new Error(`${name} did not work`)))))
  await Promise.all(all.map(({ id }) => again(NAMES[id]!)))
}
const made = (kind: WornInfo['kind']) => all.filter((it) => it.kind === kind).map(({ id }) => join(out, `person-${NAMES[id]}.body`)).filter((file) => existsSync(file)).map((file) => new BodyFile<WornInfo>(new Uint8Array(readFileSync(file)).buffer))
const [clothes, hair] = [made('clothes'), made('hair')]

// The body has fewer triangles for each pair of what hides it. Head and body have shares of their own, so that the face keeps its features.
const [corner, uvs] = [shaper.file.raw(info.point), shaper.file.raw(info.uv)]
const rest = shaper.shape({ ...startShape('woman'), height: 170 })
for (const worn of [null, ...clothes]) for (const grown of [null, ...hair]) {
  const shows = shaper.showing([worn, grown].filter((it) => it !== null))
  const [head, body]: [number[], number[]] = [[], []]
  for (let t = 0; t < shows.length; t += 3) (woman[corner[shows[t]!]! * 3 + 1]! > 1.46 ? head : body).push(shows[t]!, shows[t + 1]!, shows[t + 2]!)
  const level = (which: Simple) => {
    const more = worn ? 1 : 3
    const list = [...simpler(rest.place, rest.normal, corner, uvs, Uint32Array.from(head), BUDGET[which].head, { border: true, about: 0.5 }), ...simpler(rest.place, rest.normal, corner, uvs, Uint32Array.from(body), BUDGET[which].body * more, { border: true })]
    return writer.put(list, 'u16')
  }
  const key = `${worn?.info.name ?? ''}+${grown?.info.name ?? ''}`
  info.simple[key] = { middle: level('middle'), far: level('far') }
  console.log(`body below ${key}: ${shows.length / 3} triangles, middle ${info.simple[key]!.middle.count / 3}, far ${info.simple[key]!.far.count / 3}`)
}
save('person.body', writer.file(info))
