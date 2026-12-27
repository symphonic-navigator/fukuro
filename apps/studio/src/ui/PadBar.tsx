// What the buttons of the controller do right now, and the list of all of them for the help.
import { HintLine, type Control } from '@fukuro/ui'
import type { Studio } from '../studio.ts'

export const PAD_HELP: [Control[], string][] = [
  [['left-stick'], 'Between the fights: walk, or point after it was pressed. In a fight, point: at a place, a creature, a button, a piece of a wheel'], [['right-stick'], 'Turn the camera; forward and back for closer and farther. In a window: scroll'],
  [['a'], 'Use what is in front of you, talk to them, walk there, strike them, use the skill, press the button, take and put down'], [['b'], 'Take back, put away, close'],
  [['x', 'dpad'], 'Into the skill bar. X again: the book. In the book, X puts something on the bar'],
  [['y'], 'Hold: end the turn, or begin the fight. Short: play the score, send off a spell with fewer targets, skip what is playing. With the book open: empty a slot. Between the fights: the journal. At a chest: take all; in a shop: undo'],
  [['lb', 'rb'], 'Previous and next target, or the next one to talk to; in the bar, hero; in a window, page; while editing, turn a thing'],
  [['lt'], 'Short: next hero. Hold: the whole party on a wheel'], [['rt'], 'Short: numbers of the creature. Hold: pages and panels on a wheel. In a window LT and RT change the hero'],
  [['rs'], '5-foot step. Between the fights: back to the party'], [['ls'], 'Between the fights: change between walking and pointing. With the pointer, A sends the party there. In a fight: back to the one whose turn it is'], [['start'], 'To the buttons at the top'], [['back'], 'Between the fights: the map. There the left stick points, the right one comes closer, the D-pad goes from place to place, A walks there and Y shows the way to a quest. Otherwise: this help, which is also on the wheel of RT'],
]
export function PadBar({ studio }: { studio: Studio }) {
  const { pad } = studio
  return pad.active ? <HintLine hints={pad.hints} type={pad.type} holding={pad.holding} words={pad.hud ? pad.words : null} /> : null
}
