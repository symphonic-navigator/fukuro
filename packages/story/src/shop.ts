// What a merchant has on the shelf at this moment, and by which numbers it is traded. What things are worth, only the game knows.
import { evaluate } from './conditions.ts'
import type { Draft } from './draft.ts'
import { covers, runHook } from './run-hook.ts'
import { keyOf, type Json } from './names.ts'
import { secondsOf, type ArticleDef } from './schema.ts'

export interface Shelf {
  /** The entry in the stock. What was sold is counted by it. */
  id: string
  item: string
  /** Null: there is no end. */
  count: number | null
  price: number | null
  asks: number | null
  ratio: number | null
  as: Record<string, Json>
}
export interface Shop {
  merchant: string
  name: string
  character: string | null
  asks: number
  ratio: number
  /** The ratio for things that are only there to be sold. The game knows which. */
  goods: number
  shelf: Shelf[]
  /** Only those that count right now. The last one has the last word. */
  articles: { items: string[]; price: number | null; asks: number | null; ratio: number | null; refuses: string | null }[]
  /** After so many seconds the shelves are full again. */
  restock: number | null
}
export interface Terms { asks: number; ratio: number; price: number | null; refuses: string | null }

/** The terms for one item: those of the shop, then those of its articles, then those of the entry. `ratio`: another share to begin with, such as that for goods. */
export function termsFor(shop: Shop, item: string, entry?: Pick<Shelf, 'price' | 'asks' | 'ratio'>, ratio = shop.ratio): Terms {
  const terms: Terms = { asks: shop.asks, ratio, price: null, refuses: null }
  for (const it of [...shop.articles.filter((a) => a.items.includes(item)), ...(entry ? [{ ...entry, refuses: null }] : [])]) {
    if (it.asks !== null) terms.asks = it.asks
    if (it.ratio !== null) terms.ratio = it.ratio
    if (it.price !== null) terms.price = it.price
    if (it.refuses !== null) terms.refuses = it.refuses
  }
  return terms
}

export function openShop<W>(draft: Draft<W>, id: string, by?: string): Shop {
  const { content, host, world } = draft
  const def = content.get('merchant', id)
  const reader = draft.reader({ speaker: by ?? host.party(world).main })
  const now = (it: { when?: ArticleDef['when'] }) => !it.when || evaluate(it.when, reader).met
  const article = ({ of, price, asks, ratio, refuses }: Omit<ArticleDef, 'when'>): Shop['articles'][number] => ({ items: content.members(of), price: price ?? null, asks: asks ?? null, ratio: ratio ?? null, refuses: refuses ?? null })
  const { trade } = content.settings
  let shelf: Shelf[] = def.stock.filter(now).map((s) => ({ id: keyOf(s.id), item: s.item, count: s.count ?? null, price: s.price ?? null, asks: s.asks ?? null, ratio: s.ratio ?? null, as: s.as ?? {} }))
  const articles = def.articles.filter(now).map(article)
  for (const use of def.hooks) {
    // A hook that fails half way through leaves nothing behind.
    const done = runHook(draft, use, 'stock', reader, (hook, base) => {
      const mine = { shelf: [...shelf], articles: [...articles] }
      if (hook.at === 'stock') hook.run({
        ...base, merchant: id,
        offer({ key, item, count, price, asks, ratio, as }) {
          if (!content.find('item', item)) throw new Error(`it offers ${item}, which does not exist`)
          if (!covers(content, hook.writes, item)) throw new Error(`it offers ${item}, but "writes" does not say so`)
          mine.shelf.push({ id: `${hook.name}:${key}`, item, count: count ?? null, price: price ?? null, asks: asks ?? null, ratio: ratio ?? null, as: as ?? {} })
        },
        withdraw(entry) { mine.shelf = mine.shelf.filter((s) => s.id !== keyOf(entry) && s.id !== entry && s.item !== entry) },
        terms(of, terms) { mine.articles.push(article({ of, ...terms })) },
      })
      return mine
    })
    if (done) { shelf = done.shelf; articles.splice(0, articles.length, ...done.articles) }
  }
  return {
    merchant: id, name: def.name ?? (def.character ? content.nameOf(def.character) : id), character: def.character ?? null,
    asks: def.asks ?? trade.asks, ratio: def.ratio ?? trade.ratio, goods: def.goods ?? trade.goods, shelf, articles, restock: def.restock ? secondsOf(def.restock) : null,
  }
}
