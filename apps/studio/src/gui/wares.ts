// The bag beside something else, ready to be shown: a chest, a fallen enemy, a shop. What the buttons do: story/goods.ts.
import { coins, isFilter, passes, rankOf, showsAs } from '@fukuro/crpg'
import type { Pages, Sum, Ware } from '@fukuro/game'
import type { ItemLike } from '../game/desk.ts'
import { MONEY, placeName, placeOf, type Line, type Side } from '../story/goods.ts'
import type { Studio } from '../studio.ts'
import { changesFor, featsOfParty, fitFor, pounds, sheetOfThing, showsFit, sifted, siftingOf, siftingOrders, signOfFit, thingOf, verdictOf, type Fact } from './things.ts'
import { readyOf } from './weapon-sets.ts'

const likeOf = ({ spec: { item, ...rest } }: Line): ItemLike => ({ base: item, ...rest })

export function waresOf(studio: Studio): Pages['goods'] {
  const { desk: open, session, tale } = studio
  const [desk, goods] = [open!, tale!.goods!]
  const { content, snapshot: { state } } = session!
  const { trades, asking, sum, view, weight, kinds, marks } = goods
  const [who, money] = [desk.selected, goods.there]
  const say = (copper: number) => coins(copper, content)
  const sumOf = (after: number): Sum => ({ now: say(goods.purse), then: `${after < 0 ? '−' : ''}${say(Math.abs(after))}`, same: after === goods.purse, short: after < 0 })
  const tells = showsFit(studio)
  const fits = (line: Line) => fitFor(state, content, who, likeOf(line), line.items[0] ?? null, line.keeper ? line.items[0]! : line.key)
  const isOthers = (line: Line) => Boolean(line.keeper && line.keeper.creature !== who)
  const signs = (line: Line) => { const fit = isOthers(line) ? null : fits(line); return { fit: tells ? signOfFit(fit) : null, better: tells && fit?.level === 'good' && !fit.has } }
  const wareOf = (side: Side, line: Line): Ware => {
    const item = likeOf(line)
    const [laid, all] = [goods.on(side, line.id), line.left !== null ? line.count : 1]
    const forSale = side === 'bag' && goods.isForSale(line)
    const [marked, out] = [goods.isMarked(side, line.id), !isFilter(view.kind) && !showsAs(line, view.kind, forSale)]
    const together = !trades && marked && marks.ids.length > 1 ? ` these ${marks.ids.length}` : ''
    return {
      ...thingOf(item, content, { id: placeName(side, line.id), name: line.name, kind: line.category, count: all, problem: line.because, marked, out, ready: line.keeper ? readyOf(studio, who, state.items[line.items[0]!]!) : null, forSale, isNew: side === 'bag' && goods.isNew(line) }),
      deed: line.because !== null ? '' : trades ? (marked && laid >= line.most ? 'Take back' : line.most > 1 ? 'One on the counter' : 'On the counter') : `${side === 'there' ? 'Take' : 'Put in'}${together || (all > 1 ? ` all ${all}` : '')}`,
      also: !trades ? null : marked ? (all > 1 ? `All ${all} back` : 'Take back') : all > 1 ? `All ${all}` : 'On the counter',
      price: line.price === null ? null : say(line.price), most: line.because === null ? line.most : 0, laid, ...signs(line),
    }
  }
  const shelf = (side: Side) => sifted(goods.lines(side), who ? view.kind : null, (line, filter) => !isOthers(line) && passes(content, line.spec.item, fits(line), filter), (line) => rankOf(fits(line)))
  const [there, bag] = [shelf('there'), shelf('bag')]
  const passing = { name: who ? state.creatures[who]!.name : 'the hero', count: { usables: there.count.usables + bag.count.usables, wearable: there.count.wearable + bag.count.wearable }, hidden: there.hidden + bag.hidden }
  const at = placeOf(desk.chosen)
  const line = at && goods.line(at.side, at.id)
  const onMoney = at?.id === MONEY && money > 0
  const factsOf = (side: Side, it: Line): Fact[] => {
    const many = it.left !== null && it.count > 1
    const mine = side === 'there' ? goods.lines('bag').find((other) => other.key === it.key)?.count ?? 0 : 0
    return [
      ...(many ? [['How many', `${it.count}`] as Fact] : []), ...(it.price === null ? [] : [[trades ? (side === 'there' ? 'Price' : 'Brings') : 'Worth', say(it.price)] as Fact]),
      ...(it.weight > 0 ? [['Weight', `${pounds(it.weight)} lb${many ? `, together ${pounds(it.weight * it.count)} lb` : ''}`] as Fact] : []), ...(mine > 0 ? [['In your bag', `${mine}`] as Fact] : []),
    ]
  }
  const compare = line && who && state.creatures[who] ? { state, who, result: changesFor(state, content, who, likeOf(line)) } : null
  const character = goods.shop?.character
  const keeper = character ? tale!.game.world.creatures[character] : undefined
  const load = trades && sum ? sum.weight : weight.now
  const pays = sum ? sum.get - sum.give : 0
  const { sumThen } = goods
  const each = asking && sumThen ? line?.price ?? goods.line(asking.side, asking.id)?.price ?? 0 : 0
  const on = (id: string, run: (side: Side, id: string) => void) => { const place = placeOf(id); if (place) run(place.side, place.id) }
  return {
    data: {
      name: goods.name, trades, note: goods.beside.kind === 'containers' ? goods.beside.note ?? null : null, keeper: keeper && state.creatures[keeper] ? keeper : null,
      there: there.shown.map((it) => wareOf('there', it)), bag: bag.shown.map((it) => wareOf('bag', it)), money: money > 0 ? { id: placeName('there', MONEY), words: say(money), marked: goods.isMarked('there', MONEY) } : null,
      side: goods.side, sifting: siftingOf(kinds, view, passing), purse: say(goods.purse), weight: { now: pounds(load), most: weight.most === null ? null : pounds(weight.most), tooMuch: weight.most !== null && load > weight.most },
      now: line || onMoney ? desk.chosen : null, about: line && sheetOfThing(likeOf(line), content, compare, factsOf(at.side, line), line.category === 'quest', tells && who ? verdictOf(state, content, who, desk.party, likeOf(line), line.items[0] ?? null, line.keeper ? line.items[0]! : line.key) : null, tells ? featsOfParty(state, content, who, desk.party, likeOf(line).base) : []), canAsk: line !== null && line.most > 1 && line.because === null,
      marked: { side: marks.side, count: marks.ids.length }, canTakeAll: goods.canTakeAll, waiting: goods.waiting,
      counter: !sum ? null : {
        get: say(sum.get), give: say(sum.give), there: goods.laid('there').map((it) => wareOf('there', it.line)), bag: goods.laid('bag').map((it) => wareOf('bag', it.line)),
        pays: { you: pays >= 0, words: say(Math.abs(pays)) }, purse: sumOf(sum.after), empty: !goods.isLaid, problem: goods.problem,
      },
      canUndo: goods.canUndo, leaving: goods.leaving, canLookBack: studio.recap.fight !== null && !trades,
      asking: asking && { name: asking.name, n: asking.n, least: asking.least, most: asking.most, side: asking.side, cost: sumThen ? { each: say(each), all: say(each * asking.n), purse: sumOf(sumThen.after) } : null },
    },
    orders: {
      ...siftingOrders(kinds, view, (to) => goods.look(to)),
      lookBack: () => studio.recap.page(), face: (side) => goods.face(side), press: (id) => on(id, (side, it) => goods.press(side, it)), mark: (id, to) => on(id, (side, it) => goods.mark(side, it, to)), ask: (id) => on(id, (side, it) => goods.ask(side, it)),
      turn: (by) => goods.turn(by), settle: (yes) => goods.settle(yes), lay: (id, n) => on(id, (side, it) => goods.lay(side, it, n)), together: () => goods.together(), layOut: () => goods.layOut(), undo: () => goods.undo(),
      forSale: (id) => on(id, (side, it) => { const what = goods.line(side, it); if (what) goods.forSale([what.key]) }), leave: () => goods.leave(), stay: () => goods.stay(),
    },
  }
}
