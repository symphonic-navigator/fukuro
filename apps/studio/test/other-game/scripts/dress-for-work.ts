import { defineScript } from '@fukuro/game/scripts'

const WORK = ['item.storm-glove', 'item.shell-belt']

export const dressForWork = defineScript({
  name: 'dress-for-work', at: 'reached', doc: 'Whoever talks puts on what they have for the work, the glove first.', reads: [...WORK, 'wears'], writes: ['equip'],
  params: { most: { kind: 'number', doc: 'So many things and no more', from: 1, to: 2, step: 1, default: 2 } },
  run({ game, params, effect }) {
    const missing = WORK.filter((it) => game.test({ held: it }) && !game.test({ fact: 'wears', of: 'main', includes: it.replace('item.', '') }))
    for (const item of missing.slice(0, params.most)) effect({ do: 'equip', with: { item } })
  },
})
