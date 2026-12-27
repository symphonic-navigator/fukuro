// The parts of a scene that are more than walls and furniture: floors, stairs, doors, places, patrols. How they are drawn, found and moved.
import { SceneCampSchema, SceneFloorSchema, SceneHillSchema, SceneLinkSchema, SceneObjectSchema, ScenePassageSchema, ScenePlaceSchema, SceneStairsSchema, storeysOf, type Scene, type SceneLink, type SceneObject } from '@fukuro/crpg'

/** Kind of a part → the list of the scene it lies in. */
export const BLOCKS = { hill: 'hills', floor: 'floors', stairs: 'stairs', object: 'objects', place: 'places', patrol: 'patrols', camp: 'camps', passage: 'passages', link: 'links', group: 'groups', fight: 'fights' } as const
export type BlockKind = keyof typeof BLOCKS
export const isBlock = (kind: string): kind is BlockKind => kind in BLOCKS
type At = [number, number]
type Placed = Exclude<SceneObject['kind'], 'door'>
/** Slopes all around, a round one, or a slope on one side and cliffs on the others. */
export type HillShape = 'hill' | 'mound' | 'bluff'
/** What is drawn with a line or a rectangle. */
export type DrawTool = { type: 'hill'; shape: HillShape } | { type: 'floor'; asset: string } | { type: 'stairs'; asset: string } | { type: 'door'; asset: string } | { type: 'place'; means: string } | { type: 'link'; kind: SceneLink['kind'] }
export type PutTool = { type: 'object'; kind: Placed; asset: string } | { type: 'camp' } | { type: 'passage'; /** The file of the scene it leads to. */ to: string; name: string } | { type: 'patrol'; /** The one that gets another point. */ key: string }
export type BlockTool = DrawTool | PutTool
const DRAWN = ['hill', 'floor', 'stairs', 'door', 'place', 'link']
export const isDrawn = (tool: { type: string }): tool is DrawTool => DRAWN.includes(tool.type)

const half = (n: number) => Math.round(n * 2) / 2
const quarter = (n: number) => Math.round(n * 4) / 4
export function freeKey(base: string, among: readonly { key?: string | undefined }[]): string {
  const keys = new Set(among.map((it) => it.key))
  let n = 1
  while (keys.has(n === 1 ? base : `${base}-${n}`)) n++
  return n === 1 ? base : `${base}-${n}`
}
const up = (height: number) => (height === 0 ? {} : { height })
/** The next floor above, or as high as a room usually is. */
export const nextFloor = (scene: Scene, height: number): number => storeysOf(scene).find((s) => s.height > height + 2)?.height ?? height + 10

/** Adds what somebody draws from here to there. False: that is too little to be meant. */
export function draw(scene: Scene, tool: DrawTool, a: At, b: At, height: number): boolean {
  const [from, to]: [At, At] = [[half(a[0]), half(a[1])], [half(b[0]), half(b[1])]]
  const [w, d] = [Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])]
  const long = Math.hypot(w, d)
  const at: At = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
  switch (tool.type) {
    case 'hill': {
      if (w < 2 || d < 2) return false
      // Low enough that one can walk up, also where it is small.
      const slope = Math.min(3, half(Math.min(w, d) / 2))
      const wide = Math.min(6, w)
      scene.hills.push(SceneHillSchema.parse({ at, size: [w, d], ...(tool.shape === 'mound' ? { round: true } : {}), ...(tool.shape === 'bluff' ? { height: Math.min(10, wide * 3), slope: [0, 0, wide, 0] } : { height: Math.min(10, Math.max(1, slope * 3)), slope }) }))
      return true
    }
    case 'floor':
      if (w < 1 || d < 1) return false
      // On the ground there is a floor already: this is the next one.
      scene.floors.push(SceneFloorSchema.parse({ asset: tool.asset, at, size: [w, d], height: height === 0 ? nextFloor(scene, 0) : height }))
      return true
    case 'place':
      if (w < 1 || d < 1) return false
      scene.places.push(ScenePlaceSchema.parse({ key: freeKey(tool.means, scene.places), means: [tool.means], at, size: [w, d], ...up(height) }))
      return true
    case 'stairs':
      if (long < 1) return false
      scene.stairs.push(SceneStairsSchema.parse({ asset: tool.asset, from, to, bottom: height, top: nextFloor(scene, height) }))
      return true
    case 'door':
      if (long < 0.5) return false
      scene.objects.push(SceneObjectSchema.parse({ kind: 'door', key: freeKey('door', scene.objects), asset: tool.asset, from, to, ...up(height) }))
      return true
    case 'link':
      if (long < 0.5) return false
      scene.links.push(SceneLinkSchema.parse({ kind: tool.kind, from: [...from, height], to: [...to, tool.kind === 'teleport' || tool.kind === 'jump' ? height : nextFloor(scene, height)] }))
      return true
  }
}
/** Adds what somebody puts on a square. */
export function put(scene: Scene, tool: BlockTool, [x, y]: At, height: number): { kind: BlockKind; index: number } | null {
  const at: At = [Math.floor(x) + 0.5, Math.floor(y) + 0.5]
  if (tool.type === 'object') {
    scene.objects.push(SceneObjectSchema.parse({ kind: tool.kind, key: freeKey(tool.kind === 'device' ? tool.asset.split('.').at(-1)! : tool.kind, scene.objects), asset: tool.asset, at, ...up(height) }))
    return { kind: 'object', index: scene.objects.length - 1 }
  }
  if (tool.type === 'camp') {
    scene.camps.push(SceneCampSchema.parse({ key: freeKey('camp', scene.camps), at, ...up(height) }))
    return { kind: 'camp', index: scene.camps.length - 1 }
  }
  if (tool.type === 'passage') {
    scene.passages.push(ScenePassageSchema.parse({ key: freeKey(`to-${tool.to}`, scene.passages), name: tool.name, at, ...up(height), to: tool.to }))
    return { kind: 'passage', index: scene.passages.length - 1 }
  }
  if (tool.type === 'place') {
    scene.places.push(ScenePlaceSchema.parse({ key: freeKey(tool.means, scene.places), means: [tool.means], at, ...up(height) }))
    return { kind: 'place', index: scene.places.length - 1 }
  }
  if (tool.type === 'patrol') {
    const index = scene.patrols.findIndex((p) => p.key === tool.key)
    scene.patrols[index]?.points.push({ at: [Math.floor(x), Math.floor(y)], ...up(height), wait: 0, do: 'stand' })
    return index < 0 ? null : { kind: 'patrol', index }
  }
  return null
}
/** Sends somebody on a round that begins where they stand. */
export function sendOut(scene: Scene, key: string): number {
  const { at, height } = scene.creatures.find((c) => c.key === key)!
  const start: At = [Math.floor(at[0]), Math.floor(at[1])]
  const next: At = [Math.min(scene.size[0] - 1, start[0] + 4), start[1]]
  scene.patrols.push({ key: freeKey(`round-of-${key}`, scene.patrols), who: [key], route: 'there-and-back', pace: 30, points: [start, next[0] === start[0] ? [Math.max(0, start[0] - 4), start[1]] as At : next].map((p) => ({ at: p, ...up(height ?? 0), wait: 0, do: 'stand' as const })) })
  return scene.patrols.length - 1
}

export type Handle = { kind: BlockKind; index: number; /** A point of a patrol, or the end of a line: 0 or 1. */ piece?: number }
const far = (a: readonly number[], x: number, y: number) => Math.hypot(a[0]! - x, a[1]! - y)
function toLine(a: readonly number[], b: readonly number[], x: number, y: number): number {
  const [dx, dy] = [b[0]! - a[0]!, b[1]! - a[1]!]
  const share = Math.max(0, Math.min(1, ((x - a[0]!) * dx + (y - a[1]!) * dy) / Math.max(1e-6, dx * dx + dy * dy)))
  return Math.hypot(a[0]! + dx * share - x, a[1]! + dy * share - y)
}
const inside = ({ at, size, turn }: { at: At; size: At; turn: number }, x: number, y: number) => {
  const angle = (-turn * Math.PI) / 180
  const [dx, dy] = [x - at[0], y - at[1]]
  return Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle)) <= size[0] / 2 && Math.abs(dx * Math.sin(angle) + dy * Math.cos(angle)) <= size[1] / 2
}
/** Middle of the square a point of a patrol means. */
export const pointAt = (at: readonly number[]): At => [at[0]!, at[1]!].map((n) => (Number.isInteger(n) ? n + 0.5 : n)) as At
/** What lies under the pointer. `drawn`: also what only the map shows. `on`: whether a height belongs to the floor one looks at. */
export function blockAt(scene: Scene, x: number, y: number, on: (height: number) => boolean, drawn: boolean): Handle | null {
  const object = scene.objects.findIndex((o) => on(o.height ?? 0) && (o.kind === 'door' ? toLine(o.from, o.to, x, y) < 0.4 : o.kind === 'trapdoor' ? inside(o, x, y) : far(o.at, x, y) < 0.55))
  if (object >= 0) return { kind: 'object', index: object }
  const passage = scene.passages.findIndex((p) => on(p.height ?? 0) && far(p.at, x, y) < 0.6)
  if (passage >= 0) return { kind: 'passage', index: passage }
  if (!drawn) return null
  for (const [index, patrol] of scene.patrols.entries()) {
    const piece = patrol.points.findIndex((p) => on(p.height ?? 0) && far(pointAt(p.at), x, y) < 0.45)
    if (piece >= 0) return { kind: 'patrol', index, piece }
  }
  for (const [index, link] of scene.links.entries()) for (const [piece, end] of [link.from, link.to].entries()) if (on(end[2]) && far(end, x, y) < 0.45) return { kind: 'link', index, piece }
  const camp = scene.camps.findIndex((c) => on(c.height ?? 0) && far(c.at, x, y) < 0.6)
  if (camp >= 0) return { kind: 'camp', index: camp }
  // The smallest one, if several lie on top of each other.
  const place = scene.places.map((p, index) => ({ p, index })).filter(({ p }) => on(p.height ?? 0) && inside(p, x, y)).sort((a, b) => a.p.size[0] * a.p.size[1] - b.p.size[0] * b.p.size[1])[0]
  if (place) return { kind: 'place', index: place.index }
  const patrol = scene.patrols.findIndex((p) => p.points.some((q, i) => { const next = p.points[i + 1] ?? (p.route === 'circle' ? p.points[0] : undefined); return next && on(q.height ?? 0) && toLine(pointAt(q.at), pointAt(next.at), x, y) < 0.2 }))
  if (patrol >= 0) return { kind: 'patrol', index: patrol }
  const stairs = scene.stairs.findIndex((s) => (on(s.bottom) || on(s.top)) && toLine(s.from, s.to, x, y) < s.width / 2)
  if (stairs >= 0) {
    const ends = [scene.stairs[stairs]!.from, scene.stairs[stairs]!.to]
    const piece = ends.findIndex((end) => far(end, x, y) < 0.6)
    return { kind: 'stairs', index: stairs, ...(piece < 0 ? {} : { piece }) }
  }
  const floor = scene.floors.findIndex((f) => on(f.height) && inside(f, x, y))
  if (floor >= 0) return { kind: 'floor', index: floor }
  const hill = on(0) ? hillAt(scene, x, y) : -1
  return hill >= 0 ? { kind: 'hill', index: hill } : null
}

/** The hill at a place, the smallest of several. -1: there is none. */
export const hillAt = (scene: Scene, x: number, y: number): number => scene.hills.map((hill, index) => ({ hill, index })).filter(({ hill }) => inside(hill, x, y)).sort((a, b) => a.hill.size[0] * a.hill.size[1] - b.hill.size[0] * b.hill.size[1])[0]?.index ?? -1

/** Moves it, or one end of it. */
export function moveBlock(scene: Scene, { kind, index, piece }: Handle, dx: number, dy: number): void {
  const within = (at: readonly number[], step: (n: number) => number): At => [Math.max(0, Math.min(scene.size[0], step(at[0]! + dx))), Math.max(0, Math.min(scene.size[1], step(at[1]! + dy)))]
  if (kind === 'group' || kind === 'fight') return
  if (kind === 'patrol') {
    const { points } = scene.patrols[index]!
    for (const [i, p] of points.entries()) if (piece === undefined || piece === i) p.at = [Math.max(0, Math.min(scene.size[0] - 1, Math.round(p.at[0] + dx))), Math.max(0, Math.min(scene.size[1] - 1, Math.round(p.at[1] + dy)))]
    return
  }
  if (kind === 'link') {
    const link = scene.links[index]!
    if (piece !== 1) link.from = [...within(link.from, half), link.from[2]]
    if (piece !== 0) link.to = [...within(link.to, half), link.to[2]]
    return
  }
  const it = scene[BLOCKS[kind]][index]!
  if ('from' in it) {
    if (piece !== 1) it.from = within(it.from, half)
    if (piece !== 0) it.to = within(it.to, half)
  } else it.at = within(it.at, quarter)
}
/** Nobody asks any more for somebody or something that is gone. Rounds, groups and tasks without anybody go too. */
export function forget(scene: Scene, key: string): void {
  const without = (names: string[] | undefined) => names?.filter((name) => name !== key)
  scene.groups = scene.groups.flatMap((g) => { const members = without(g.members)!; const { leader, ...rest } = g; return members.length === 0 ? [] : [{ ...rest, members, ...(leader === undefined || leader === key ? {} : { leader }) }] })
  scene.patrols = scene.patrols.flatMap((p) => { const who = without(p.who)!; return who.length === 0 ? [] : [{ ...p, who }] })
  for (const place of scene.places) {
    place.post = without(place.post)!
    const who = without(place.who)
    if (who && who.length > 0) place.who = who
    else delete place.who
    if (place.object === key) delete place.object
  }
  for (const object of scene.objects) for (const it of [object.kind === 'lever' ? object : null, object['with-item']]) if (it) it.does = it.does.filter((d) => d.set !== key)
}

/** What "creatures.odo", "objects.gate", "links.2" or "at 3,5" means: what to select, and where to look. */
export function placeOf(scene: Scene, where: string): { selection?: { kind: 'creature'; key: string } | { kind: 'secret' | 'spot' | BlockKind; index: number }; at?: At } | null {
  const spot = /^at (-?\d+),(-?\d+)/.exec(where)
  if (spot) return { at: [Number(spot[1]) + 0.5, Number(spot[2]) + 0.5] }
  const [list, key] = where.split('.')
  if (list === 'creatures') {
    const it = scene.creatures.find((c) => c.key === key)
    return it ? { selection: { kind: 'creature', key: it.key }, at: [it.at[0] + 0.5, it.at[1] + 0.5] } : null
  }
  const kind = (Object.entries({ ...BLOCKS, secret: 'secrets', spot: 'spots' }) as [BlockKind | 'secret' | 'spot', 'objects'][]).find(([, name]) => name === list)
  if (!kind) return null
  const items = scene[kind[1]] as unknown as { key?: string; at?: At; from?: number[]; points?: { at: At }[] }[]
  const index = kind[0] === 'link' ? Number(key) - 1 : items.findIndex((it) => it.key === key)
  const it = items[index]
  if (!it) return null
  const at = it.at ?? it.points?.[0]?.at ?? it.from
  return { selection: { kind: kind[0], index }, ...(at ? { at: [at[0]!, at[1]!] as At } : {}) }
}

/** Everything in the scene that has a name, with the words `placeOf` understands. */
export function partsOf(scene: Scene, nameOf: (creature: string) => string): { where: string; name: string; kind: string }[] {
  const words = (key: string) => key.replaceAll('-', ' ')
  return [
    ...scene.creatures.map((c) => ({ where: `creatures.${c.key}`, name: nameOf(c.key), kind: c.hero ? 'hero' : 'creature' })),
    ...scene.objects.map((o) => ({ where: `objects.${o.key}`, name: o.name ?? words(o.key), kind: o.kind })),
    ...scene.secrets.map((s) => ({ where: `secrets.${s.key}`, name: s.name, kind: 'hidden' })),
    ...scene.spots.map((s) => ({ where: `spots.${s.key}`, name: s.name, kind: 'mark of the story' })),
    ...scene.places.map((p) => ({ where: `places.${p.key}`, name: p.name ?? words(p.key), kind: 'place' })),
    ...scene.patrols.map((p) => ({ where: `patrols.${p.key}`, name: words(p.key), kind: 'round' })),
    ...scene.camps.map((c) => ({ where: `camps.${c.key}`, name: c.name, kind: 'camp' })),
    ...scene.passages.map((p) => ({ where: `passages.${p.key}`, name: p.name, kind: 'way to another scene' })),
    ...scene.groups.map((g) => ({ where: `groups.${g.key}`, name: words(g.key), kind: 'group' })),
    ...scene.fights.map((f) => ({ where: `fights.${f.key}`, name: words(f.key), kind: 'plan for a fight' })),
  ]
}
