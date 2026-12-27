// What the whole party can be told to do on the road: eight places of a wheel that never move, so that the thumb learns them.
// The buttons at the bottom of the screen and two places of the menu are made from the same list.
import { FORMATIONS } from '@fukuro/crpg'
import type { Spoke } from '@fukuro/ui'
import type { Tale } from '../story/tale.ts'
import type { Desk } from './desk.ts'

export interface PartyOrder extends Spoke {
  run: () => void
  /** Is it like that right now? */
  on: boolean
  /** The shape they walk in, if the order is about that. */
  formation?: string
}
const NOBODY = 'Nobody else is here'
/** To add or change one: docs/cookbook/add-a-controller-button.md. */
export function orderItems(tale: Tale, desk: Pick<Desk, 'party'>): PartyOrder[] {
  const busy = tale.roaming ? null : 'Not now'
  const company = busy ?? (desk.party.length > 1 ? null : NOBODY)
  const { leader, sneaking, inRounds, armed } = tale
  const waits = leader !== null && tale.isAlone(leader)
  return [
    { id: 'attack', name: 'Attack somebody', glyph: 'sword', note: 'Whoever goes first strikes first', on: armed, problem: busy, run: () => tale.arm() },
    { id: 'sneak', name: sneaking ? 'Walk upright' : 'Sneak', glyph: 'unseen', note: sneaking ? 'Everybody, at full pace' : 'Everybody on tiptoe, at half the pace', on: sneaking, problem: busy, run: () => tale.sneak() },
    { id: 'rounds', name: inRounds ? 'Let time run again' : 'Round by round', glyph: 'hourglass', note: inRounds ? 'No more rounds' : 'Hero by hero, six seconds at a time', on: inRounds, problem: busy, run: () => tale.setRounds() },
    { id: 'wait', name: waits ? 'Come along again' : 'Wait here', glyph: 'pin', note: leader ? waits ? `${tale.nameOf(leader)} follows again` : `The others go on without ${tale.nameOf(leader)}` : undefined, on: waits, problem: company, run: () => { if (leader) tale.stay(leader, !waits) } },
    ...Object.entries(FORMATIONS).map(([formation, { name }]): PartyOrder => {
      const on = tale.formation === formation
      return { id: formation, formation, name, note: on ? 'As you walk now' : 'How the others follow', on, problem: company, run: () => tale.form(formation) }
    }),
  ]
}
