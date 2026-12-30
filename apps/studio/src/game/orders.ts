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
  const { isSplit: split } = tale
  // Orders reach whoever walks with the leader.
  const lone = leader !== null && split && tale.isAlone(leader)
  return [
    { id: 'attack', name: 'Attack somebody', glyph: 'sword', note: 'Whoever goes first strikes first', on: armed, problem: busy, run: () => tale.arm() },
    { id: 'sneak', name: sneaking ? 'Walk upright' : 'Sneak', glyph: 'unseen', note: `${lone ? `${tale.nameOf(leader!)} alone` : 'Everybody'}${sneaking ? ', at full pace' : ' on tiptoe, at half the pace'}`, on: sneaking, problem: busy, run: () => tale.sneak() },
    { id: 'rounds', name: inRounds ? 'Let time run again' : 'Round by round', glyph: 'hourglass', note: inRounds ? 'No more rounds' : 'Hero by hero, six seconds at a time', on: inRounds, problem: busy, run: () => tale.setRounds() },
    { id: 'split', name: split ? 'All together again' : 'Split up', glyph: split ? 'together' : 'apart', note: split ? `Everybody comes to ${leader ? tale.nameOf(leader) : 'the leader'}` : 'Everybody walks on their own', on: split, problem: company, run: () => tale.split() },
    ...Object.entries(FORMATIONS).map(([formation, { name }]): PartyOrder => {
      const on = tale.formation === formation
      return { id: formation, formation, name, note: on ? 'As you walk now' : 'How the others follow', on, problem: company, run: () => tale.form(formation) }
    }),
  ]
}
/** One hero on their own, or back to the others: Shift and P, Ctrl and a click on the face, the cross held to the left. */
export function aloneItem(tale: Tale, desk: Pick<Desk, 'party'>): PartyOrder {
  const { leader } = tale
  const on = leader !== null && tale.isAlone(leader)
  const name = leader === null ? '' : tale.nameOf(leader)
  return { id: 'alone', name: on ? `${name} joins the others` : `${name} goes alone`, glyph: 'pin', note: on ? 'Back to those who walk together' : 'The others stay where they are', on, problem: !tale.roaming ? 'Not now' : desk.party.length > 1 ? null : NOBODY, run: () => { if (leader !== null) tale.stay(leader, !on) } }
}
