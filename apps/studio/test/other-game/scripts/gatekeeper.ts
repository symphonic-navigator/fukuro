import { defineScript } from '@fukuro/game/scripts'

export const showTheGlove = defineScript({
  name: 'show-the-glove', at: 'options', doc: 'Whoever has a glove can show it.', reads: ['item.storm-glove'],
  run({ game, offer }) {
    if (game.test({ held: 'item.storm-glove' })) offer({ key: 'glove', text: `Look at my ${game.name('item.storm-glove')}.`, leave: true })
  },
})
