// A line for a page: how close two people are, out of the story. docs/cookbook/add-a-line-to-a-page.md
import { defineLine } from '@fukuro/game'

const nameOf = (id: string | null, name: string) => id?.split('.').at(-1) ?? name.toLowerCase()
export const FRIENDSHIP = defineLine({
  name: 'friendship',
  doc: 'How close two people are. For Rowan and Brana it looks at the state "state.rowan-and-brana".',
  params: { most: { kind: 'number', doc: 'The closest they can be', from: 1, default: 100 } },
  value({ source, target, params, game }) {
    if (!target) return null
    const points = game.state(`state.${nameOf(source.character, source.name)}-and-${nameOf(target.character, target.name)}`)
    // No such state: no line.
    if (typeof points !== 'number') return null
    return { bar: points / Number(params['most']), text: `${points} of ${params['most']}` }
  },
})
