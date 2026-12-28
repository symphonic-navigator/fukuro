// The window around the page "goods": a chest, a fallen enemy, a shop. The page itself: parts/goods.tsx, or that of the game.
import type { Part } from '@fukuro/game'
import { Frame } from '@fukuro/ui'
import GOODS from '../parts/goods.tsx'
import type { Counter } from '../story/goods.ts'
import type { Studio } from '../studio.ts'
import { PartPage } from './PartPage.tsx'

export function GoodsWindow({ studio, goods }: { studio: Studio; goods: Counter }) {
  const words = goods.trades ? 'Leave' : 'Close'
  const own = studio.parts.find((it) => it.id === 'goods')
  const usual = <PartPage studio={studio} id={studio.desk!.selected ?? ''} part={GOODS as unknown as Part} />
  return (
    <div className="g-book" role="dialog" aria-label={goods.name} data-ui-window="goods">
      <Frame kind="big" className="g-window">
        <button type="button" tabIndex={-1} className="g-shut" data-ui-skip aria-label={words} title={`${words} (Esc)`} onClick={() => goods.leave()}>×</button>
        {own ? <PartPage studio={studio} id={studio.desk!.selected ?? ''} part={own} instead={usual} /> : usual}
      </Frame>
    </div>
  )
}
