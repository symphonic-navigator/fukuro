// What a player is told the first time something comes up: one small card, once. How a game says it anew: docs/cookbook/tell-something-once.md

/** When a hint can come. The program knows what each of them looks like. */
export const HINT_MOMENTS = {
  road: 'The party stands on the road and nothing else happens.',
  around: 'Something close by can be used.',
  sign: 'Somebody has a speech bubble over their head.',
  turn: 'A hero of the player acts in a fight.',
  openings: 'What is pointed at would give enemies a free strike.',
  partner: 'A hero acts, and a friend stands in the fight as well.',
  ended: 'A hero has ended their turn and could still go back to it, because a friend acts next.',
  spells: 'A hero who can cast acts in a fight.',
  effect: 'A spell or a condition is at work on a hero.',
  down: 'A hero has fallen in a fight.',
  hurt: 'After a fight somebody of the party has lost a third of their hit points or more.',
  prepare: 'On the road, and somebody has a spell that the whole party can be got ready with. Only where the game has preparations.',
  level: 'A hero can go up a level.',
} as const
export type HintMoment = keyof typeof HINT_MOMENTS
export interface HintWords { keys: string; pad: string; touch: string }
export interface FirstHint {
  /** The same as one of ours: takes its place. */
  id: string
  at: HintMoment
  title: string
  /** One text for everybody, or one for each way to play. Null: this hint does not exist in this game. */
  text: string | HintWords | null
}
export const defineHint = (hint: FirstHint): FirstHint => hint
/** The first ones come first. */
export const HINTS: readonly FirstHint[] = [
  { id: 'walking', at: 'road', title: 'Walking', text: {
    keys: 'Click where you want to go. W A S D or the arrows move the picture, Q and E turn it, the wheel comes closer.',
    pad: 'The left stick walks, the right stick turns the picture and comes closer.',
    touch: 'Tap a place to see the way, tap it again to go there. Drag to move the picture, two fingers turn it.' } },
  { id: 'signs', at: 'sign', title: 'Somebody has something to say', text: 'Whoever has a speech bubble over their head is worth a visit. It goes when you have heard them.' },
  { id: 'around', at: 'around', title: 'What can be used', text: {
    keys: 'Hold Alt, and everything you could use or talk to here says its name.',
    pad: 'Hold the right stick down, and everything you could use or talk to here says its name.',
    touch: 'Tap the eye at the bottom, and everything you could use or talk to here says its name.' } },
  { id: 'turn', at: 'turn', title: 'Your turn', text: {
    keys: 'In one turn you have a move, an action and something swift. Point at a place or an enemy: you see what would happen before you click. Space ends the turn.',
    pad: 'In one turn you have a move, an action and something swift. Point at a place or an enemy: you see what would happen before you press. The line below says what each button does.',
    touch: 'In one turn you have a move, an action and something swift. The first tap shows what would happen, the second one does it.' } },
  { id: 'openings', at: 'openings', title: 'A free strike for the enemy', text: 'Whoever walks out of the reach of an enemy, or shoots, casts or drinks beside one, may be struck first. One single square is a careful step and always safe.' },
  { id: 'flanking', at: 'partner', title: 'Two are better than one', text: 'With one hero on each side of an enemy both strike with +2.' },
  { id: 'go-back', at: 'ended', title: 'Ended too early?', text: {
    keys: 'As long as only your heroes have acted since, a turn can still go on. Click the portrait with the check mark, or press Tab.',
    pad: 'As long as only your heroes have acted since, a turn can still go on. The left and the right trigger go from hero to hero, also back to the one with the check mark.',
    touch: 'As long as only your heroes have acted since, a turn can still go on. Tap the portrait with the check mark.' } },
  { id: 'spells', at: 'spells', title: 'Spells', text: 'Most spells are used up when they are cast, and come back after a rest. The small number on them says how many are left.' },
  { id: 'effects', at: 'effect', title: 'What is at work', text: 'The small signs over a portrait are spells and conditions. The number is how many rounds are left. The page of the hero has all of it.' },
  { id: 'down', at: 'down', title: 'Down, but not lost', text: 'Heal whoever lies on the ground, and they fight on. If the others win without them, they get up again.' },
  { id: 'rest', at: 'hurt', title: 'Wounds', text: {
    keys: 'Potions and spells heal, and a night’s rest does too. N opens the camp.',
    pad: 'Potions and spells heal, and a night’s rest does too. The camp is a page of the book: hold the right trigger.',
    touch: 'Potions and spells heal, and a night’s rest does too. The camp is a page of the book.' } },
  { id: 'get-ready', at: 'prepare', title: 'Get ready', text: {
    keys: 'One press casts all the lasting spells you have planned. Space opens the card, and there you also change the plan.',
    pad: 'One press casts all the lasting spells you have planned. Hold the top one of the four buttons on the right: that opens the card, and there you also change the plan.',
    touch: 'One tap casts all the lasting spells you have planned. The sign “Get ready” opens the card, and there you also change the plan.' } },
  { id: 'level', at: 'level', title: 'A new level', text: 'The arrow that blinks on a portrait means that this hero can learn something new. Press New level to choose. It can wait, and nothing is lost.' },
]
/** The hint that is due: one for these moments that nobody has read yet. */
export const hintFor = (hints: readonly FirstHint[], moments: ReadonlySet<HintMoment>, seen: readonly string[]): FirstHint | null => hints.find((it) => it.text !== null && moments.has(it.at) && !seen.includes(it.id)) ?? null
export const hintText = ({ text }: FirstHint, by: keyof HintWords): string => (text === null ? '' : typeof text === 'string' ? text : text[by])
