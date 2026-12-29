// What a creature is, in the words a painter gets: "human fighter in full plate, with a greatsword".
import { paintedAs } from './looks.ts'
import { inSlot, look, type Content, type GameState } from '@fukuro/rules'

export function kinOf(state: GameState, id: string, content: Content): string {
  const creature = state.creatures[id]!
  const classes = creature.progressions.filter((p) => p.id.startsWith('class.')).map((p) => content.progression(p.id).name)
  const kind = creature.ancestry ? [paintedAs(content, creature.ancestry), ...classes] : [creature.definition ? content.creature(creature.definition).name : 'creature']
  const [armor, weapon] = look(state, content, (w) => (['armor', 'main-hand'] as const).map((slot) => { const item = inSlot(w, id, slot); return item && content.item(item.base).name }))
  return `${kind.join(' ')}${armor ? ` in ${armor}` : ''}${weapon ? `, with a ${weapon}` : ''}`.toLowerCase()
}
