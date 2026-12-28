// A sheet of pictures of figures, to look at many at once. Open /sheet.html#…, with JSON behind the #: a list of rows of `SheetCell`.
// /sheet.html?clothes shows all clothes on six bodies in seven poses, ?clothes=leather only those.
// /sheet.html?movement=walk shows a movement moment by moment, with &figure=, &wings=bat, &tail=cat, &count=8, &turns=0,90.
// `document.title` is "ready" when everything is drawn. `?gl` for WebGL 2, `?size=300` for the height of a cell in pixels, `?wide=0.6` for its width as a share of that.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { CLOTHES, HERO_ASSETS, PEOPLE, PERSON_HAIR, recordings, useMovements } from '@fukuro/assets-heroes'
import { Catalog, sheetOf, type SheetCell } from '@fukuro/render'
import { basis } from '@fukuro/movement'
import files from 'virtual:movements'
import { readRepertoire } from './movements.ts'

const { all } = readRepertoire(files, await recordings())
useMovements(all)
const query = new URLSearchParams(location.search)
const high = Number(query.get('size') ?? 360)
const wide = Math.round(high * Number(query.get('wide') ?? 0.62))
const draw = await sheetOf(new Catalog(BASE_ASSETS, HERO_ASSETS), { high, wide, forceWebGL: query.has('gl') })
/** All clothes that somebody shall look at, on bodies at both ends of the sliders. */
function clothesSheet(names: string[]): SheetCell[][] {
  const [woman, man] = ['figure.person-woman', 'figure.person-man']
  const bodies: [string, string, string][] = [['woman', woman, ''], ['man', man, ''], ['heavy woman', woman, 'weight 1.4'], ['heavy man', man, 'weight 1.4'], ['slim woman', woman, 'weight -0.8, muscle -0.4'], ['slim man', man, 'weight -0.8, muscle -0.4']]
  const poses: Partial<SheetCell>[] = [{ t: 0.5, turn: 25 }, { pose: 'walk', t: 0.1, turn: 60 }, { pose: 'walk', t: 0.42, turn: -120 }, { pose: 'swing', t: 0.3, turn: 20 }, { pose: 'talk', t: 1.2, turn: 180 }, { sit: 0.45, turn: 40 }, { pose: 'dodge', t: 0.5, turn: 0 }]
  const [skins, hairs, styles] = [['#e0ab88', '#a56c47', '#c98f66', '#f0c9a8', '#553322', '#c98f66'], ['#6b3a1e', '#16110f', '#c79a4a', '#8d8a86', '#a5522a', '#3b2417'], PERSON_HAIR.map((it) => it.id)]
  return poses.map((pose, row) => names.flatMap((clothes) => bodies.map(([label, asset, shape], i) => (
    { ...pose, label: row === 0 ? label : '', high: 1.32, look: { asset, shape, clothes, skin: skins[i]!, hair: hairs[i]!, style: styles[(i + 2) % styles.length]! } }))))
}
/** A movement as a strip: `?movement=walk`, 8 moments, from the front and from the side. */
function movementSheet(id: string): SheetCell[][] {
  const { seconds, loop } = basis(all, id)
  const count = Number(query.get('count') ?? 8)
  const figures = (query.get('figure') ?? 'figure.person-woman').split(',')
  const [wings, tail] = ['wings', 'tail'].map((it) => query.get(it) ?? undefined)
  const moments = Array.from({ length: count }, (_, i) => (seconds * i) / (loop ? count : count - 1))
  // Idle plays any movement as it is written, second by second.
  return figures.flatMap((asset) => (query.get('turns') ?? '0,90').split(',').map((turn) => moments.map((t): SheetCell => ({
    look: { asset, moves: `idle ${id}`, clothes: 'traveller', ...(wings ? { wings } : {}), ...(tail ? { tail } : {}) }, t, turn: Number(turn), high: Number(query.get('high') ?? 1.5), label: `${t.toFixed(2)} s`,
  }))))
}
const movement = query.get('movement')
if (movement !== null && !all[movement]) throw new Error(`there is no movement "${movement}"`)
const clothes = query.get('clothes')
const people: SheetCell[][] = [Object.keys(PEOPLE).map((asset) => ({ look: { asset } }))]
const rows = movement !== null ? movementSheet(movement) : clothes !== null ? clothesSheet(clothes ? clothes.split(',') : CLOTHES.map((it) => it.id)) : location.hash ? JSON.parse(decodeURIComponent(location.hash.slice(1))) as SheetCell[][] : people
const sheet = document.getElementById('sheet')!
sheet.style.gridTemplateColumns = `repeat(${Math.max(...rows.map((row) => row.length))}, ${wide}px)`
for (const row of rows) for (const cell of row) {
  const frame = document.createElement('figure')
  frame.append(await draw(cell), Object.assign(document.createElement('figcaption'), { textContent: cell.label ?? '' }))
  sheet.append(frame)
}
document.title = 'ready'
