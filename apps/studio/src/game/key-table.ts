// Every key of the keyboard and every use of the mouse, once. The line at the bottom of the screen, the page "Controls" and the help of the Studio read it, and
// test/key-table.test.ts looks whether a key that does something is missing here. What a controller does: BUTTONS in gui/Controls.tsx.
import type { Studio } from '../studio.ts'
import { chapters, goTo } from './book.ts'
import { hasSets } from './sets.ts'

export const PLACES_OF_KEYS = { everywhere: 'Everywhere', road: 'On the road', sight: 'When enemies come in sight', fight: 'In a fight', score: 'In the score', talk: 'In a conversation', window: 'In a window', menu: 'The game' } as const
export type KeyPlace = keyof typeof PLACES_OF_KEYS
export interface KeyLine {
  /** What stands on the key. Several that belong together: 'Q, E'. */
  key: string
  /** The keys as the browser calls them, in small letters. Not needed when it is `key` itself. */
  codes?: readonly string[]
  place: KeyPlace
  /** What it does, in the help. */
  what: string
  /** It does something only as long as it is held. */
  held?: true
  /** Only a finished game has it, not the Studio. */
  game?: true
}
/** What stands in the line at the bottom. */
export interface FootKey { key: string; words: string; held?: true; does(studio: Studio): void; /** Without it: always. */ when?(studio: Studio): boolean; /** Shines: this is the moment for it. */ urgent?(studio: Studio): boolean }

const MOVE = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']
export const KEYS: readonly KeyLine[] = [
  { key: 'Arrows, W A S D', codes: MOVE, place: 'everywhere', what: 'Move the camera. So does dragging with the mouse' },
  { key: 'Q, E', codes: ['q', 'e'], place: 'everywhere', what: 'Turn the camera. So does dragging with the right or the middle button, or with Ctrl' },
  { key: 'Wheel', codes: [], place: 'everywhere', what: 'Closer and farther' },
  { key: 'F', place: 'everywhere', what: 'The camera goes back to whoever goes first, or whose turn it is' },
  { key: 'Tab', place: 'everywhere', what: 'The next hero. With Shift the one before' },
  { key: '1 to 0, - and =', codes: [], place: 'everywhere', what: 'Use what lies there in the lower row. With Shift the upper row. A stance is locked by holding its number' },
  { key: 'X', place: 'everywhere', what: 'Into the skills' },
  { key: 'C', place: 'everywhere', what: 'The last skill again' },
  { key: 'Z', place: 'everywhere', what: 'Another weapon set, if there are any', held: true },
  { key: 'R', place: 'everywhere', what: 'The menu on a wheel: straight to a page', held: true },
  { key: 'B', place: 'everywhere', what: 'Open the book, or close it' },
  { key: 'Y', place: 'fight', what: 'Look closely at an enemy' },
  { key: 'G', place: 'everywhere', what: 'Show or hide the grid' },
  { key: 'L', place: 'everywhere', what: 'What happened so far' },
  { key: 'Esc', codes: ['escape'], place: 'everywhere', what: 'Never mind, back, close. If nothing is open: pause' },
  { key: 'Click', codes: [], place: 'road', what: 'Walk there, talk to them, use a door, open a chest, search the fallen' },
  { key: 'Alt', place: 'road', what: 'Show everything that can be used here, with its name', held: true },
  { key: 'O', place: 'road', what: 'Orders for the whole party on a wheel, the shape they walk in, and the potions', held: true },
  { key: 'V', place: 'road', what: 'Sneak, or walk upright again' },
  { key: 'P', place: 'road', what: 'Split up, so that everybody walks on their own, or call them together. With Shift only the selected hero. So does Ctrl and a click on a face' },
  { key: 'Shift H', codes: ['h'], place: 'road', what: 'A new level, if somebody has one to take' },
  { key: 'T', place: 'road', what: 'Walk in rounds, as in a fight. Enter ends a round' },
  { key: 'Y', place: 'road', what: 'Before a chest or somebody fallen: take all' },
  { key: 'Space', codes: [' '], place: 'road', what: 'Skip what is playing. Otherwise get the party ready, if somebody can prepare something' },
  { key: 'Z', place: 'road', what: 'Take back what the party has just got ready' },
  { key: 'Enter', place: 'sight', what: 'Sneak up on them. Or begin the fight, once it is said who strikes first' },
  { key: 'X', place: 'sight', what: 'Strike first: choose who, at whom, and with what' },
  { key: 'Arrows', codes: ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'], place: 'sight', what: 'What the first strike is: a blow, a charge, a spell. Only what works from there is offered' },
  { key: 'Tab', place: 'sight', what: 'Another hero strikes first. With Shift the one before' },
  { key: 'T', place: 'sight', what: 'Another enemy is struck. With Shift the one before' },
  { key: 'Esc', codes: ['escape'], place: 'sight', what: 'Walk on. Or one step back' },
  { key: 'Enter', codes: ['enter', ' ', 'escape'], place: 'fight', what: 'While a fight begins: go on. So does a click' },
  { key: 'Click', codes: [], place: 'fight', what: 'Walk there, strike them, or do what is chosen. A square beside you and nothing else is a 5-foot step' },
  { key: 'Right click', codes: [], place: 'fight', what: 'Take back the last target, or put away what is chosen' },
  { key: 'Enter', place: 'fight', what: 'Send off a spell for fewer than it could reach' },
  { key: 'Space', codes: [' '], place: 'fight', what: 'End the turn, or skip what is playing' },
  { key: 'P', place: 'fight', what: 'Score: write the turn down, then play it' },
  { key: 'T', place: 'fight', what: 'Gather: wait for the last of you, and act together from then on. Also in the score' },
  { key: 'O', place: 'fight', what: 'Another hero, or the potions, on a wheel', held: true },
  { key: 'Space', codes: [' '], place: 'score', what: 'Play it' },
  { key: 'Delete', codes: ['delete', 'backspace'], place: 'score', what: 'Take away the chosen note. Esc takes the last one back' },
  { key: '1 to 0', codes: [], place: 'talk', what: 'Give this answer' },
  { key: 'Space, Enter', codes: [' ', 'enter'], place: 'talk', what: 'Read on' },
  { key: 'Esc', codes: ['escape'], place: 'talk', what: 'Walk away, or skip a scene' },
  { key: 'Arrows, W A S D', codes: MOVE, place: 'window', what: 'Move the light. With Shift: mark what it passes' },
  { key: 'Enter', place: 'window', what: 'Press what the light is on' },
  { key: 'X', place: 'window', what: 'Mark it' },
  { key: 'Y', place: 'window', what: 'All that is marked, or shake on the deal' },
  { key: 'Q, E', codes: ['q', 'e'], place: 'window', what: 'Another page of the same screen' },
  { key: 'C', place: 'window', what: 'Explain the colored words. Then go from one to the next', held: true },
  { key: 'F', place: 'window', what: 'In the bag, a chest or a shop: only what this hero can wear. Once more: all. Elsewhere like Enter' },
  { key: 'U', place: 'window', what: 'In the bag, a chest or a shop: only what this hero can use up. Once more: all' },
  { key: 'N', place: 'window', what: 'In a shop or a chest: how many. Among the gear: put it in the place of another piece' },
  { key: 'Z', place: 'window', what: 'Take back a deal, or a change of spells or gear' },
  { key: '+, -', codes: ['+', '-'], place: 'window', what: 'On the map: closer and farther. Page up and Page down change the floor' },
  { key: 'F8', place: 'menu', what: 'Hide the interface, or bring it back. So does Esc, or a tap on a touch screen' },
  { key: 'F5', place: 'menu', what: 'Quick save', game: true },
  { key: 'F9', place: 'menu', what: 'Quick load', game: true },
]
/** All lines of the help, with the pages of the book, which a game can add to. */
export function keyLines(game: boolean): KeyLine[] {
  const pages = chapters().filter((it) => it.key !== '').map((it): KeyLine => ({ key: it.key, ...(it.key.startsWith('Shift ') ? { codes: [it.key.slice('Shift '.length).toLowerCase()] } : {}), place: 'menu', what: `${it.name}, or back to the world` }))
  return [...KEYS.filter((it) => game || !it.game), ...pages]
}
const CAMERA: Readonly<Record<string, string>> = { w: 'Camera up', a: 'Camera to the left', s: 'Camera down', d: 'Camera to the right', q: 'Turn the camera one way. In a window: the page before', e: 'Turn the camera the other way. In a window: the next page' }
/** The letters that do something in a finished game, each with the first thing it is for. The player can move them. */
export function movable(): { letter: string; what: string }[] {
  const lines = keyLines(true)
  const letters = [...new Set(lines.flatMap(codesOf))].filter((it) => /^[a-z]$/.test(it)).sort()
  return letters.map((letter) => ({ letter, what: CAMERA[letter] ?? [...new Set(lines.filter((it) => codesOf(it).includes(letter)).sort((a, b) => Number(b.place === 'menu') - Number(a.place === 'menu')).map((it) => it.what.split(/[.,]/)[0]!))].slice(0, 3).join('. ') }))
}
export const codesOf = ({ key, codes }: KeyLine): readonly string[] => codes ?? [key.toLowerCase()]

const isThere = ({ desk }: Studio): boolean => desk?.preparing.isThere === true
const SKILLS: FootKey = { key: 'X', words: 'Skills', does: (studio) => studio.enterBar() }
const AGAIN: FootKey = { key: 'C', words: 'Again', does: ({ desk }) => desk?.again() }
const MENU: FootKey = { key: 'R', words: 'Menu', held: true, does: ({ desk }) => desk?.setWheel({ kind: 'menu', picked: null }) }
const GATHER: FootKey = { key: 'T', words: 'Gather', does: ({ session }) => session?.score.meet(true), when: ({ session }) => session?.score.gathering != null }
/** The most important first: what does not fit into the line is left out from the end. */
export const FOOT: Readonly<Record<'road' | 'sight' | 'strike' | 'opening' | 'fight' | 'score', readonly FootKey[]>> = {
  sight: [
    { key: 'Enter', words: 'Sneak up', does: ({ tale }) => tale?.sneakUp(), when: ({ tale }) => !tale?.sneaking }, { key: 'Enter', words: 'Sneak on', does: ({ tale }) => tale?.sneakUp(), when: ({ tale }) => tale?.sneaking === true },
    { key: 'X', words: 'Strike first', does: ({ tale }) => tale?.planStrike(), when: ({ tale }) => tale?.canStrikeFirst === true }, { key: 'Esc', words: 'Walk on', does: ({ tale }) => tale?.goOnWalking(), when: ({ tale }) => !tale?.sneaking },
  ],
  strike: [
    { key: 'Enter', words: 'Begin the fight', does: ({ tale }) => tale?.strikeNow() }, { key: 'Arrows', words: 'Other skill', does: ({ tale }) => tale?.nextWay(1), when: ({ tale }) => (tale?.plan?.ways.length ?? 0) > 1 }, { key: 'Tab', words: 'Other hero', does: ({ tale }) => tale?.nextStriker(), when: ({ tale }) => (tale?.otherStrikers.length ?? 0) > 0 },
    { key: 'T', words: 'Other enemy', does: ({ tale }) => tale?.nextStruck(), when: ({ tale }) => (tale?.otherStruck.length ?? 0) > 0 }, { key: 'Esc', words: 'Not yet', does: ({ tale }) => tale?.goOnWalking() },
  ],
  opening: [{ key: 'Enter', words: 'Go on', does: ({ overture }) => overture.end() }],
  road: [
    { key: 'M', words: 'Map', does: (studio) => void goTo(studio, 'map') }, { key: 'J', words: 'Journal', does: (studio) => void goTo(studio, 'journal') }, { key: 'H', words: 'Hero', does: (studio) => void goTo(studio, 'hero') }, { key: 'I', words: 'Bag', does: (studio) => void goTo(studio, 'gear') },
    { key: 'N', words: 'Rest', does: (studio) => void goTo(studio, 'camp'), urgent: ({ tale }) => tale?.tired === true },
    { key: 'Alt', words: 'Look around', does: (studio) => studio.set({ showUses: !studio.settings.showUses }) }, SKILLS, { key: 'V', words: 'Sneak', does: ({ tale }) => tale?.sneak() },
    { key: 'Space', words: 'Get ready', does: ({ desk }) => desk?.preparing.open(), when: isThere },
    { key: 'P', words: 'Split up', does: ({ tale }) => tale?.split(), when: ({ desk, tale }) => (desk?.heroes.length ?? 0) > 1 && tale?.isSplit !== true },
    { key: 'P', words: 'All together', does: ({ tale }) => tale?.split(false), when: ({ tale }) => tale?.isSplit === true, urgent: () => true },
    { key: 'O', words: 'Orders', held: true, does: ({ desk }) => desk?.setWheel({ kind: 'orders', picked: null }) }, MENU, AGAIN, { key: 'Shift I', words: 'Potions', does: (studio) => void goTo(studio, 'potions') },
  ],
  fight: [
    { key: 'Space', words: 'End turn', does: ({ commander }) => commander?.endTurn() }, SKILLS, AGAIN, { key: 'I', words: 'Bag', does: (studio) => void goTo(studio, 'gear') }, { key: 'Shift I', words: 'Potions', does: (studio) => void goTo(studio, 'potions') },
    { key: 'Z', words: 'Weapon sets', held: true, does: ({ desk }) => desk?.setWheel({ kind: 'sets', picked: null }), when: hasSets },
    { key: 'Y', words: 'Look closely', does: (studio) => void studio.lookClosely() }, { key: 'P', words: 'Score', does: ({ session }) => session?.score.toggle() }, GATHER, { key: 'L', words: 'Combat log', does: (studio) => studio.showSide(studio.side === 'log' ? null : 'log') }, MENU,
  ],
  score: [
    SKILLS, { key: 'Tab', words: 'Next hero', does: ({ desk }) => desk?.next(1) }, { key: 'Y', words: 'Sheet', does: (studio) => studio.readSheet() }, { key: 'P', words: 'Put it away', does: ({ session }) => session?.score.close() }, GATHER,
    { key: 'Space', words: 'Play', does: ({ session }) => void session?.score.play(), when: ({ session }) => session?.score.ready === true },
  ],
}
