// A sheet of pictures of figures, to look at many at once. Open /sheet.html#…, with JSON behind the #: a list of rows of `SheetCell`.
// /sheet.html?clothes shows all clothes on six bodies in seven poses, ?clothes=leather only those.
// `document.title` is "ready" when everything is drawn. `?gl` for WebGL 2, `?size=300` for the height of a cell in pixels, `?wide=0.6` for its width as a share of that.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { CLOTHES, HERO_ASSETS, PEOPLE, PERSON_HAIR } from '@fukuro/assets-heroes'
import { Catalog, sheetOf, type SheetCell } from '@fukuro/render'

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
const clothes = query.get('clothes')
const people: SheetCell[][] = [Object.keys(PEOPLE).map((asset) => ({ look: { asset } }))]
const rows = clothes !== null ? clothesSheet(clothes ? clothes.split(',') : CLOTHES.map((it) => it.id)) : location.hash ? JSON.parse(decodeURIComponent(location.hash.slice(1))) as SheetCell[][] : people
const sheet = document.getElementById('sheet')!
sheet.style.gridTemplateColumns = `repeat(${Math.max(...rows.map((row) => row.length))}, ${wide}px)`
for (const row of rows) for (const cell of row) {
  const frame = document.createElement('figure')
  frame.append(await draw(cell), Object.assign(document.createElement('figcaption'), { textContent: cell.label ?? '' }))
  sheet.append(frame)
}
document.title = 'ready'
