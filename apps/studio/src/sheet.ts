// A sheet of pictures of figures, to look at many at once. Open /sheet.html?rows=…, with JSON: a list of rows of `SheetCell`.
// `document.title` is "ready" when everything is drawn. `?gl` for WebGL 2, `?size=300` for the height of a cell in pixels, `?wide=0.6` for its width as a share of that.
import { BASE_ASSETS } from '@fukuro/assets-base'
import { HERO_ASSETS } from '@fukuro/assets-heroes'
import { Catalog, sheetOf, type SheetCell } from '@fukuro/render'

const query = new URLSearchParams(location.search)
const high = Number(query.get('size') ?? 360)
const wide = Math.round(high * Number(query.get('wide') ?? 0.62))
const draw = await sheetOf(new Catalog(BASE_ASSETS, HERO_ASSETS), { high, wide, forceWebGL: query.has('gl') })
const rows = JSON.parse(query.get('rows') ?? '[[{"look":{"asset":"figure.person-woman"}},{"look":{"asset":"figure.person-man"}}]]') as SheetCell[][]
const sheet = document.getElementById('sheet')!
sheet.style.gridTemplateColumns = `repeat(${Math.max(...rows.map((row) => row.length))}, ${wide}px)`
for (const row of rows) for (const cell of row) {
  const frame = document.createElement('figure')
  frame.append(await draw(cell), Object.assign(document.createElement('figcaption'), { textContent: cell.label ?? '' }))
  sheet.append(frame)
}
document.title = 'ready'
